#!/usr/bin/env python3
"""
KL Fairway · 本机 Mac 球场改单自动联动 Worker（零轮询球场登录版）

工作机制：
  1. 【只读本地日志，不登录球场 App】：检查 `/Users/minhao/bin/golf_booking.log` 是否有新抢到的周六坑位，
     解析出目标日期、开球时间、TeeBox 和订单号，自动同步上墙到网站「球友」页。
     —— 绝不会定时轮询登录球场 App！
  2. 【仅在网页提交改单时才登录球场】：每 25 秒轻量查询一次 Supabase 待改单队列
     (`kl_bot_pull_booking_tasks`)。只有当 JMH 队长在网站勾选 1~3 位球友并点击「提交」后，
     才调用 golf_edit_booking.py 登录球场完成 `GolfEditBooking`（删 2 Guest + 写 3 会员号）
     并把最终确认结果回写到网页。

配置（写入项目根目录 .env.local，已在 .gitignore 中忽略）：
  VITE_SUPABASE_URL=https://你的项目.supabase.co
  VITE_SUPABASE_ANON_KEY=你的anon-key
  BOOKING_BOT_SECRET=执行 supabase/upgrade_booking.sql 后生成的密钥
  BOOKING_LOG_PATH=/Users/minhao/bin/golf_booking.log
  BJ_USERNAME=BJ6052-N
  BJ_PASSWORD=...
  BJ_MEMBER_JMH=BJ6052-N
  ...

用法：
  # 单次检查（读本地日志同步新抢到的坑位 + 处理网页提交的改单任务）
  /opt/homebrew/bin/python3 scripts/booking_sync_worker.py --once

  # 强制重新解析本地日志并同步最近记录到网页
  /opt/homebrew/bin/python3 scripts/booking_sync_worker.py --once --sync-log
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import requests

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from golf_edit_booking import (  # noqa: E402
    BukitJalilClient,
    format_tee_time,
    load_env_files,
    load_member_alias_map,
    normalize_iso_date,
    normalize_txn_date,
    resolve_member_assignments,
    select_target_booking,
)

DEFAULT_BOOKING_LOG_PATH = Path("/Users/minhao/bin/golf_booking.log")
LOG_SYNC_STATE_PATH = Path("/tmp/kl-golf-booking-log-state.json")
MASTERS_DATE = "2026-12-26"

RE_TARGET_DATE = re.compile(r"目标日期[:：]\s*(\d{4}[/-]\d{2}[/-]\d{2})")
RE_LOCK_TARGET = re.compile(
    r"(?:尝试锁单|尝试锁定时间[:：]?)\s*([0-9T:\-]+)\s*\(TeeBox[:：]\s*([0-9A-Za-z]+)",
    re.IGNORECASE,
)
RE_SUCCESS = re.compile(
    r"(?P<leader>预约大获成功|LMZ 预约成功).*?时间[:：]\s*(?P<time>[^\s,，]+).*?订单号[:：]\s*(?P<bid>[A-Za-z0-9\-]+)"
)
RE_INLINE_TEEBOX = re.compile(r"Tee\s*Box[:：]?\s*([0-9A-Za-z]+)", re.IGNORECASE)
RE_BOOKING_ID_DATE = re.compile(r"^(\d{2})(\d{2})(\d{4})-")
RE_BOOKING_ID_TOKEN = re.compile(r"\b\d{8}-\d+\b")
RE_MEMBER_ID_TOKEN = re.compile(r"\b[A-Z]{2}\d{3,6}(?:-[A-Z0-9]+)?\b", re.IGNORECASE)
RE_SAME_DAY_BOOKING = re.compile(
    r"Member\s+number\s+([A-Z0-9\-]+)\s+have\s+booking\s+in\s+the\s+same\s+day",
    re.IGNORECASE,
)


def log(msg: str) -> None:
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{ts}] [booking-worker] {msg}", flush=True)


def is_saturday_iso(play_date: str) -> bool:
    try:
        return datetime.strptime(play_date, "%Y-%m-%d").weekday() == 5
    except ValueError:
        return False


def sanitize_booking_id_in_text(text: str, extra_id: str | None = None) -> str:
    cleaned = RE_BOOKING_ID_TOKEN.sub("[已隐藏订单号]", text)
    if extra_id:
        cleaned = cleaned.replace(extra_id, "[已隐藏订单号]")
    return cleaned


def sanitize_edit_error(
    raw_err: str,
    *,
    alias_map: dict[str, str],
    assignments: list[dict[str, str | None]] | None = None,
    hide_booking_id: bool = False,
    extra_id: str | None = None,
) -> str:
    """脱敏球场改单错误信息：绝不把真实会员号（及加场订单号）写入公开 Supabase 状态。"""
    id_to_code: dict[str, str] = {}
    for code, mno in alias_map.items():
        clean = str(mno or "").strip().upper()
        if clean and clean not in id_to_code:
            id_to_code[clean] = str(code).strip().upper()
    for a in assignments or []:
        clean = str(a.get("memberId") or "").strip().upper()
        code = str(a.get("code") or "").strip().upper()
        if clean and code:
            id_to_code[clean] = code

    same_day = RE_SAME_DAY_BOOKING.search(raw_err)
    if same_day:
        raw_mid = same_day.group(1).strip().upper()
        who = id_to_code.get(raw_mid, "同组球友")
        return f"{who} 当天在球场已有其他订单，无法重复加入本组，请先处理其原订单或调整本场名单后重试。"

    cleaned = raw_err
    for mid, code in sorted(id_to_code.items(), key=lambda kv: len(kv[0]), reverse=True):
        cleaned = re.sub(re.escape(mid), code, cleaned, flags=re.IGNORECASE)
    cleaned = RE_MEMBER_ID_TOKEN.sub("[已隐藏会员号]", cleaned)
    if hide_booking_id:
        cleaned = sanitize_booking_id_in_text(cleaned, extra_id)
    return cleaned


def date_from_booking_id(booking_id: str) -> str | None:
    """从订单号 DDMMYYYY-NNN（如 05122026-010）反推 YYYY-MM-DD（2026-12-05）。"""
    m = RE_BOOKING_ID_DATE.match(booking_id.strip())
    if not m:
        return None
    dd, mm, yyyy = m.group(1), m.group(2), m.group(3)
    return f"{yyyy}-{mm}-{dd}"


def parse_booking_log(log_path: Path) -> list[dict[str, Any]]:
    """
    解析 /Users/minhao/bin/golf_booking.log 中的抢坑成功记录。
    按日期汇总成功记录。年终赛额外按主订人保留两组，锁位和待核实日志不算成交。
    """
    if not log_path.exists():
        return []

    current_target_date: str | None = None
    last_lock_time: str | None = None
    last_lock_teebox: str | None = None
    records_by_date: dict[str, dict[str, Any]] = {}

    for raw_line in log_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line:
            continue

        m_date = RE_TARGET_DATE.search(line)
        if m_date:
            current_target_date = normalize_iso_date(m_date.group(1))
            last_lock_time = None
            last_lock_teebox = None
            continue

        m_lock = RE_LOCK_TARGET.search(line)
        if m_lock:
            last_lock_time = m_lock.group(1).strip()
            last_lock_teebox = m_lock.group(2).strip()
            continue

        m_ok = RE_SUCCESS.search(line)
        if m_ok:
            raw_time = m_ok["time"]
            booking_id = m_ok["bid"]
            is_lmz = m_ok["leader"].startswith("LMZ")
            tee_time = format_tee_time(raw_time)

            m_inline_tb = RE_INLINE_TEEBOX.search(line)
            if m_inline_tb:
                tee_box = m_inline_tb.group(1).strip()
            elif last_lock_teebox and (
                not last_lock_time or format_tee_time(last_lock_time) == tee_time
            ):
                tee_box = last_lock_teebox
            else:
                tee_box = last_lock_teebox or ""

            play_date = date_from_booking_id(booking_id) or current_target_date
            if not play_date or (is_lmz and play_date != MASTERS_DATE):
                continue

            if play_date == MASTERS_DATE:
                if not m_inline_tb or not re.fullmatch(r"[0-9]{2}:[0-9]{2}", tee_time):
                    continue
                record = records_by_date.setdefault(play_date, {
                    "playDate": play_date, "bookingId": "", "teeTime": "", "teeBox": "",
                    "sessionName": "Morning", "mastersFlights": {},
                })
                flight = {"bookingId": booking_id, "teeTime": tee_time, "teeBox": tee_box}
                record["mastersFlights"]["lmz" if is_lmz else "jmh"] = flight
                if not is_lmz:
                    record.update(flight)
                continue

            hour_str = tee_time.split(":")[0] if ":" in tee_time else "07"
            session_name = "Afternoon" if hour_str.isdigit() and int(hour_str) >= 12 else "Morning"

            records_by_date[play_date] = {
                "playDate": play_date,
                "bookingId": booking_id,
                "teeTime": tee_time,
                "teeBox": tee_box,
                "sessionName": session_name,
            }

    return sorted(records_by_date.values(), key=lambda x: x["playDate"])


def load_log_sync_state() -> dict[str, Any]:
    try:
        if LOG_SYNC_STATE_PATH.exists():
            return json.loads(LOG_SYNC_STATE_PATH.read_text(encoding="utf-8"))
    except Exception:
        pass
    return {"mtime": 0, "size": 0, "syncedIds": []}


def save_log_sync_state(state: dict[str, Any]) -> None:
    try:
        LOG_SYNC_STATE_PATH.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass


class SupabaseBotClient:
    def __init__(self, base_url: str, anon_key: str, bot_secret: str) -> None:
        cleaned = base_url.strip().rstrip("/")
        if cleaned.lower().endswith("/rest/v1"):
            cleaned = cleaned[: -len("/rest/v1")]
        self.base_url = cleaned
        self.anon_key = anon_key.strip()
        self.bot_secret = bot_secret.strip()
        self.session = requests.Session()

    def rpc(self, fn_name: str, payload: dict[str, Any]) -> Any:
        url = f"{self.base_url}/rest/v1/rpc/{fn_name}"
        resp = self.session.post(
            url,
            headers={
                "Content-Type": "application/json",
                "apikey": self.anon_key,
                "Authorization": f"Bearer {self.anon_key}",
            },
            json=payload,
            timeout=15,
        )
        if not resp.ok:
            raise RuntimeError(f"Supabase RPC {fn_name} 失败 ({resp.status_code}): {resp.text}")
        if not resp.text.strip():
            return None
        return resp.json()

    def pull_pending_tasks(self) -> list[dict[str, Any]]:
        data = self.rpc("kl_bot_pull_booking_tasks", {"p_bot_secret": self.bot_secret})
        return list(data or [])

    def pull_pending_extra_tasks(self) -> list[dict[str, Any]]:
        """
        查找已出开球时间且有待改单阵容的临时加场任务（不依赖 Supabase 公开 booking_id）。
        若当前无已出开球时间的活跃临时球局，不额外拉取完整 kl_get_state。
        """
        extra_state = self.rpc("kl_extra_games", {"p_action": "list"})
        rounds = extra_state.get("rounds") if isinstance(extra_state, dict) else None
        booked_extra_dates = {
            str(r.get("date") or "").strip()
            for r in (rounds or [])
            if isinstance(r, dict)
            and str(r.get("date") or "").strip()
            and str(r.get("teeTime") or "").strip()
            and str(r.get("date") or "").strip() != MASTERS_DATE
            and not is_saturday_iso(str(r.get("date") or "").strip())
        }
        if not booked_extra_dates:
            return []

        state = self.rpc("kl_get_state", {})
        bookings = state.get("weeklyBookings") if isinstance(state, dict) else None
        tasks: list[dict[str, Any]] = []
        for row in bookings or []:
            if not isinstance(row, dict):
                continue
            play_date = str(row.get("playDate") or "").strip()
            if play_date not in booked_extra_dates:
                continue
            if row.get("editStatus") != "pending":
                continue
            if row.get("manualOnly"):
                continue
            if str(row.get("bookingId") or "").strip():
                continue
            partners = [
                str(x).strip().lower()
                for x in (row.get("selectedPartners") or [])
                if str(x).strip()
            ]
            if not partners:
                continue
            tasks.append(
                {
                    "playDate": play_date,
                    "bookingId": "",
                    "selectedPartners": partners,
                    "requireBuggy": bool(row.get("requireBuggy", False)),
                    "isExtraRound": True,
                }
            )
        return sorted(tasks, key=lambda x: x["playDate"])

    def report_sync(
        self,
        *,
        play_date: str,
        booking_id: str = "",
        tee_time: str = "",
        tee_box: str = "",
        session_name: str = "Morning",
        pax: int = 3,
        require_buggy: bool = False,
        synced_players: list[dict[str, Any]] | None = None,
        edit_status: str | None = None,
        edit_message: str | None = None,
    ) -> Any:
        return self.rpc(
            "kl_bot_report_booking_sync",
            {
                "p_bot_secret": self.bot_secret,
                "p_play_date": play_date,
                "p_booking_id": booking_id,
                "p_tee_time": tee_time,
                "p_tee_box": tee_box,
                "p_session_name": session_name,
                "p_pax": pax,
                "p_require_buggy": require_buggy,
                "p_synced_players": synced_players or [],
                "p_edit_status": edit_status,
                "p_edit_message": edit_message,
            },
        )


def sanitize_players_for_web(
    players: list[dict[str, Any]],
    alias_map: dict[str, str],
    preferred_partners: list[str] | None = None,
    assignments: list[dict[str, str | None]] | None = None,
) -> list[dict[str, Any]]:
    """
    把球场返回的人员列表脱敏成网页展示数据（绝不上传真实球场会员号）。
    若本次存在共号借用，优先按 assignments 精确映射回实际出场球友代号。
    """
    assignment_by_mno: dict[str, str] = {}
    for a in assignments or []:
        mno = str(a.get("memberId") or "").strip().upper()
        code = str(a.get("code") or "").strip().lower()
        if mno and code:
            assignment_by_mno[mno] = code

    member_no_to_codes: dict[str, list[str]] = {}
    for code, mno in alias_map.items():
        member_no_to_codes.setdefault(mno.upper(), []).append(code.lower())

    preferred_set = {c.lower() for c in (preferred_partners or [])}
    sanitized: list[dict[str, Any]] = []
    for p in players:
        raw_mno = str(p.get("MemberNo") or "").strip().upper()
        matched_code: str | None = None
        if raw_mno and raw_mno in assignment_by_mno:
            matched_code = assignment_by_mno[raw_mno]
        elif raw_mno and raw_mno in member_no_to_codes:
            candidates = member_no_to_codes[raw_mno]
            for c in candidates:
                if c in preferred_set or c == "jmh":
                    matched_code = c
                    break
            if matched_code is None:
                matched_code = candidates[0]

        sanitized.append(
            {
                "counter": p.get("Counter"),
                "guestType": p.get("GuestType") or "",
                "name": p.get("Name") or "",
                "squadMemberId": matched_code,
            }
        )
    return sanitized


def sync_from_booking_log(
    *,
    log_path: Path,
    sb: SupabaseBotClient,
    force: bool = False,
) -> None:
    """
    读取本地 golf_booking.log，把新抢到的订单（时间、发球台、订单号）同步到网页。
    完全不登录球场 App。
    """
    if not log_path.exists():
        return

    stat = log_path.stat()
    state = load_log_sync_state()
    if not force and stat.st_mtime == state.get("mtime") and stat.st_size == state.get("size"):
        return

    records = parse_booking_log(log_path)
    synced_ids = set(state.get("syncedIds") or [])
    synced_masters = state.get("mastersFlights")

    # 同步所有未来的订单 + 最近 7 天内的最新订单（方便周日也能看到刚打完的记录）
    cutoff_iso = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")
    candidates = [r for r in records if r["playDate"] >= cutoff_iso]

    changed = False
    for rec in candidates:
        if rec["playDate"] == MASTERS_DATE:
            # 同一日期只有一行。两组一次写入，次组稍后到达时也会重新同步。
            flights = rec["mastersFlights"]
            # 同一订单号不能证明两组成交。只保留第一组，另一组留待核实。
            if len(flights) == 2 and flights["jmh"]["bookingId"] == flights["lmz"]["bookingId"]:
                flights = {"jmh": flights["jmh"]}
            players = [
                {
                    "counter": index, "guestType": "MEMBER", "name": code.upper(),
                    "squadMemberId": code,
                    "flight": {"teeTime": flights[code]["teeTime"], "teeBox": flights[code]["teeBox"]},
                }
                for index, code in enumerate(("jmh", "lmz"), start=1) if code in flights
            ]
            if not force and players == synced_masters:
                continue
            # 公共状态只发布主订人代号和发球信息。留空订单号，避免触发普通改单。
            sb.report_sync(play_date=MASTERS_DATE, pax=3 * len(players), synced_players=players)
            synced_masters = players
            changed = True
            log(f"年终赛已同步 {len(players)} 组开球信息。")
            continue

        bid = rec["bookingId"]
        if not force and bid in synced_ids:
            continue

        placeholder_players = [
            {"counter": 1, "guestType": "MEMBER", "name": "JMH", "squadMemberId": "jmh"},
            {"counter": 2, "guestType": "待定", "name": "空位", "squadMemberId": None},
            {"counter": 3, "guestType": "待定", "name": "空位", "squadMemberId": None},
        ]
        result = sb.report_sync(
            play_date=rec["playDate"],
            booking_id=bid,
            tee_time=rec["teeTime"],
            tee_box=rec["teeBox"],
            session_name=rec["sessionName"],
            pax=3,
            require_buggy=False,
            synced_players=placeholder_players,
        )
        synced_ids.add(bid)
        changed = True
        if isinstance(result, dict) and result.get("skipped"):
            log(f"保留网站已有球局，跳过旧抢坑记录: {rec['playDate']}")
            continue
        log(
            f"从本地日志同步抢坑结果上墙: {rec['playDate']} "
            f"{rec['teeTime']} Tee {rec['teeBox'] or '?'}"
        )

    save_log_sync_state(
        {
            "mtime": stat.st_mtime,
            "size": stat.st_size,
            "syncedIds": sorted(synced_ids)[-50:],
            "mastersFlights": synced_masters,
        }
    )
    if force and not changed:
        log("本地日志暂无新的近期订单需要同步。")


def execute_edit_task(
    task: dict[str, Any],
    *,
    bj_username: str,
    bj_password: str,
    alias_map: dict[str, str],
    sb: SupabaseBotClient,
) -> None:
    play_date = str(task.get("playDate") or "").strip()
    requested_booking_id = str(task.get("bookingId") or "").strip() or None
    is_extra_round = bool(task.get("isExtraRound"))
    hide_booking_id = is_extra_round and not requested_booking_id

    if task.get("manualOnly"):
        log(f"跳过外部订场任务 {play_date}：仅网站展示，不触发球场自动改单。")
        return
    if play_date == MASTERS_DATE or date_from_booking_id(requested_booking_id or "") == MASTERS_DATE:
        # 保护已在旧页面排队的任务，禁止按普通单组名单改写大赛订单。
        sb.report_sync(play_date=play_date, edit_status="failed",
                       edit_message="年终赛采用独立双组订场，未执行周六约球改单。")
        return
    if is_extra_round and is_saturday_iso(play_date):
        return
    selected_partners = [str(x).strip().lower() for x in (task.get("selectedPartners") or []) if str(x).strip()]
    require_buggy = bool(task.get("requireBuggy", False))

    if not requested_booking_id and not is_extra_round:
        # 兜底防护：若数据库尚未同步到订单号，绝不提前登录球场 App，保持 pending 等周三出单
        log(f"跳过待改单任务 {play_date}：尚未同步到订单号，恢复 pending 等抢到坑后再执行。")
        try:
            sb.report_sync(
                play_date=play_date,
                edit_status="pending",
                edit_message="已预留本场阵容，待订场确认后同步。",
            )
        except Exception as revert_err:
            log(f"⚠️ 恢复 pending 状态失败: {revert_err}")
        return

    extra_lock_fp = None
    local_private_bid: str | None = None
    if hide_booking_id:
        try:
            if __package__:
                from . import extra_rounds as extra_mod
            else:
                import extra_rounds as extra_mod
            extra_lock_fp = extra_mod.edit_lock(play_date)
            local_private_bid = extra_mod.local_booking_id(play_date)
        except BlockingIOError:
            log(f"跳过临时加场改单任务 {play_date}：本机已有进行中的改单进程。")
            return
        sb.report_sync(
            play_date=play_date,
            edit_status="running",
            edit_message="正在同步更新本场名单...",
        )

    log(
        f"收到网页改单触发: playDate={play_date}, "
        f"bookingId={'[local-extra]' if hide_booking_id else requested_booking_id}, "
        f"partners={selected_partners}"
    )

    assignments: list[dict[str, str | None]] | None = None
    try:
        assignments = resolve_member_assignments(selected_partners, alias_map, bj_username)
        partner_member_ids = [str(a["memberId"]) for a in assignments]
        borrowed_notes = [
            f"{str(a['code']).upper()}借用{str(a['borrowedFrom']).upper()}空闲号"
            for a in assignments
            if a.get("borrowedFrom") and a.get("code")
        ]
        if borrowed_notes:
            log(f"共号同场自动借号: {', '.join(borrowed_notes)}")

        client = BukitJalilClient(bj_username, bj_password)
        client.login()

        bookings = client.get_bookings()
        if hide_booking_id:
            if local_private_bid:
                try:
                    target = select_target_booking(bookings, booking_id=local_private_bid, target_date=None)
                except RuntimeError:
                    target = select_target_booking(bookings, booking_id=None, target_date=play_date)
            else:
                target = select_target_booking(bookings, booking_id=None, target_date=play_date)
        else:
            target = select_target_booking(
                bookings,
                booking_id=requested_booking_id,
                target_date=play_date if not requested_booking_id else None,
            )
        booking_id = str(target["BookingID"])
        header, _ = client.get_booking_detail(booking_id)

        course_id = str(header.get("CourseID") or target.get("CourseID") or "BJ01")
        txn_date = normalize_txn_date(str(header.get("BookingDate") or target.get("TxnDate") or play_date))
        session_name = str(header.get("Session") or target.get("Session") or "Morning")
        tee_box = str(header.get("TeeBox") or target.get("TeeBox") or "1")
        tee_time = str(header.get("TeeTime") or target.get("TeeTime") or "")
        holes = int(header.get("Hole") or target.get("Hole") or 18)

        # 逐个校验会员号状态
        for mid in partner_member_ids:
            client.check_member_status(mid)

        # 锁定 -> 提交 GolfEditBooking -> 解锁
        lock_resp = client.set_slot_lock(
            course_id=course_id,
            txn_date=txn_date,
            session_name=session_name,
            tee_box=tee_box,
            tee_time=tee_time,
            action=0,
        )
        if not lock_resp.get("Status"):
            raise RuntimeError(f"锁定订单编辑态失败: {lock_resp.get('Reason') or lock_resp}")

        try:
            edit_resp = client.edit_booking(
                booking_id=booking_id,
                course_id=course_id,
                txn_date=txn_date,
                session_name=session_name,
                tee_box=tee_box,
                tee_time=tee_time,
                partner_member_ids=partner_member_ids,
                extra_guests=0,
                require_buggy=require_buggy,
                holes=holes,
            )
            if not edit_resp.get("Status") or edit_resp.get("Reason") != "Successful":
                raise RuntimeError(
                    f"球场返回失败: {edit_resp.get('Reason') or edit_resp.get('Result')}"
                )
        finally:
            try:
                client.set_slot_lock(
                    course_id=course_id,
                    txn_date=txn_date,
                    session_name=session_name,
                    tee_box=tee_box,
                    tee_time=tee_time,
                    action=1,
                )
            except Exception as unlock_err:
                log(f"⚠️ 解锁异常（订单已提交）: {unlock_err}")

        # 二次回查并脱敏回写 Supabase（网页文案不暴露共号/借号或脚本细节）
        after_header, after_players = client.get_booking_detail(booking_id)
        web_players = sanitize_players_for_web(
            after_players, alias_map, selected_partners, assignments=assignments
        )
        lineup_str = " / ".join(["JMH"] + [p.upper() for p in selected_partners])
        tee_label = format_tee_time(str(after_header.get("TeeTime") or tee_time))
        box_label = str(after_header.get("TeeBox") or tee_box)
        if hide_booking_id:
            msg = f"✅ 已确认 Bukit Jalil 球局（{tee_label} · Tee {box_label}）：{lineup_str}"
        else:
            msg = f"✅ 已确认 Bukit Jalil 订单 #{booking_id}（{tee_label} · Tee {box_label}）：{lineup_str}"

        sb.report_sync(
            play_date=play_date,
            booking_id="" if hide_booking_id else booking_id,
            tee_time=tee_label,
            tee_box=box_label,
            session_name=str(after_header.get("Session") or session_name),
            pax=int(after_header.get("Pax") or (1 + len(partner_member_ids))),
            require_buggy=bool(after_header.get("RequireBuggy", require_buggy)),
            synced_players=web_players,
            edit_status="synced",
            edit_message=msg,
        )
        log(msg)

    except Exception as exc:
        raw_err = str(exc)
        safe_err = sanitize_edit_error(
            raw_err,
            alias_map=alias_map,
            assignments=assignments,
            hide_booking_id=hide_booking_id,
            extra_id=local_private_bid,
        )
        err_msg = f"名单更新未完成：{safe_err}"
        log(f"❌ {err_msg}")
        try:
            sb.report_sync(
                play_date=play_date,
                booking_id="" if hide_booking_id else (requested_booking_id or ""),
                edit_status="failed",
                edit_message=err_msg,
            )
        except Exception as report_err:
            log(f"❌ 回写失败状态也出错: {report_err}")
    finally:
        if extra_lock_fp is not None:
            try:
                extra_lock_fp.close()
            except OSError:
                pass


def run_cycle(
    *,
    sb: SupabaseBotClient,
    bj_username: str,
    bj_password: str,
    alias_map: dict[str, str],
    log_path: Path,
    force_sync_log: bool,
) -> None:
    # 1. 先检查本地 golf_booking.log（纯本地文件读取，不登录球场 App）
    try:
        sync_from_booking_log(log_path=log_path, sb=sb, force=force_sync_log)
    except Exception as log_err:
        log(f"⚠️ 读取本地抢坑日志失败: {log_err}")

    try:
        from extra_rounds import sync_jobs
        sync_jobs(sb)
    except Exception as error:
        # Extra-round deployment or connectivity must not block Saturday's roster.
        log(f"临时加场服务未就绪，下轮重试 ({type(error).__name__})")

    try:
        from saturday_guard import sync_skipped_saturdays
        sync_skipped_saturdays(sb)
    except Exception:
        # Saturday skip sync must never block regular Saturday booking or roster edits.
        pass

    # 2. 检查网页是否有 JMH 提交的待改单任务（有任务时才登录球场执行 GolfEditBooking）
    tasks = sb.pull_pending_tasks()
    if tasks:
        log(f"领到 {len(tasks)} 条网页待改单任务。")
        for task in tasks:
            execute_edit_task(
                task,
                bj_username=bj_username,
                bj_password=bj_password,
                alias_map=alias_map,
                sb=sb,
            )

    # 3. 检查已出开球时间的临时加场待改单任务（使用本机私密订单号或按日期匹配，不公开订单号）
    try:
        extra_tasks = sb.pull_pending_extra_tasks()
    except Exception as error:
        log(f"临时加场改单队列检查失败，下轮重试 ({type(error).__name__})")
        extra_tasks = []
    if isinstance(extra_tasks, list) and extra_tasks:
        log(f"领到 {len(extra_tasks)} 条临时加场待改单任务。")
        for task in extra_tasks:
            execute_edit_task(
                task,
                bj_username=bj_username,
                bj_password=bj_password,
                alias_map=alias_map,
                sb=sb,
            )


def main() -> int:
    load_env_files()

    parser = argparse.ArgumentParser(description="KL Fairway 本机 Mac 球场改单联动 Worker")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--once", action="store_true", help="执行一轮检查并退出（默认，适合 launchd）")
    mode.add_argument("--daemon", action="store_true", help="常驻循环运行")
    parser.add_argument("--interval", type=int, default=20, help="daemon 模式轮询间隔秒数（默认 20）")
    parser.add_argument(
        "--log-path",
        default=os.environ.get("BOOKING_LOG_PATH", str(DEFAULT_BOOKING_LOG_PATH)),
        help="周二定时抢坑脚本输出日志路径（默认 /Users/minhao/bin/golf_booking.log）",
    )
    parser.add_argument(
        "--sync-log",
        action="store_true",
        help="忽略文件修改时间缓存，强制重新解析本地日志并同步近期订单到网页",
    )
    args = parser.parse_args()

    sb_url = os.environ.get("VITE_SUPABASE_URL", "").strip()
    sb_key = os.environ.get("VITE_SUPABASE_ANON_KEY", "").strip()
    bot_secret = os.environ.get("BOOKING_BOT_SECRET", "").strip()
    bj_username = os.environ.get("BJ_USERNAME", "").strip()
    bj_password = os.environ.get("BJ_PASSWORD", "").strip()

    missing = [
        name
        for name, val in [
            ("VITE_SUPABASE_URL", sb_url),
            ("VITE_SUPABASE_ANON_KEY", sb_key),
            ("BOOKING_BOT_SECRET", bot_secret),
            ("BJ_USERNAME", bj_username),
            ("BJ_PASSWORD", bj_password),
        ]
        if not val
    ]
    if missing:
        print(
            f"[ERROR] .env.local 或环境变量缺少以下配置: {', '.join(missing)}",
            file=sys.stderr,
        )
        return 1

    alias_map = load_member_alias_map()
    sb = SupabaseBotClient(sb_url, sb_key, bot_secret)
    log_path = Path(args.log_path).expanduser()

    if args.daemon:
        log(f"启动常驻监听模式：每 {args.interval}s 检查本地日志 ({log_path}) 与网页改单队列。")
        while True:
            try:
                run_cycle(
                    sb=sb,
                    bj_username=bj_username,
                    bj_password=bj_password,
                    alias_map=alias_map,
                    log_path=log_path,
                    force_sync_log=False,
                )
            except Exception as loop_err:
                log(f"⚠️ 本轮检查异常: {loop_err}")
            time.sleep(max(5, args.interval))

    run_cycle(
        sb=sb,
        bj_username=bj_username,
        bj_password=bj_password,
        alias_map=alias_map,
        log_path=log_path,
        force_sync_log=bool(args.sync_log),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
