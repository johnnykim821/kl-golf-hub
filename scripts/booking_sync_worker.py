#!/usr/bin/env python3
"""
KL Fairway · 本机 Mac 球场改单自动联动 Worker

作用：
  1. 轮询 Supabase `kl_bot_pull_booking_tasks`，发现 JMH 队长在网站「球友页」提交的待改单任务后，
     自动调用 golf_edit_booking.py 的 GolfEditBooking 逻辑：删除占位 Guest、写入所选 1~3 位会员号，
     并把最终确认结果回写到 Supabase（网页 5 秒内自动刷新为绿灯已同步）。
  2. 定期（默认每 10 分钟或手动加 --sync-bookings）只读查询球场已有订单 (GolfGetBooking)，
     自动把最新的 BookingID / TeeTime / TeeBox / 当前名单同步上墙到网页出征卡。

配置（写入项目根目录 .env.local，已在 .gitignore 中忽略）：
  VITE_SUPABASE_URL=https://你的项目.supabase.co
  VITE_SUPABASE_ANON_KEY=你的anon-key
  BOOKING_BOT_SECRET=执行 supabase/upgrade_booking.sql 后生成的密钥
  BJ_USERNAME=BJ6052-N
  BJ_PASSWORD=...
  BJ_MEMBER_JMH=BJ6052-N
  ...

用法：
  # 单次检查待改单任务 + 同步球场订单（适合测试或 launchd 定时调用）
  /opt/homebrew/bin/python3 scripts/booking_sync_worker.py --once --sync-bookings

  # 持续常驻模式（每 20 秒检查一次网页提交的改单任务，每 10 分钟同步一次球场订单）
  /opt/homebrew/bin/python3 scripts/booking_sync_worker.py --daemon --interval 20
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from datetime import datetime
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
    parse_member_inputs,
    select_target_booking,
)

LAST_SYNC_STAMP = Path("/tmp/kl-golf-booking-last-sync.ts")
DEFAULT_BOOKING_SYNC_INTERVAL_SEC = 600  # 每 10 分钟主动拉一次已有订单同步上墙


def log(msg: str) -> None:
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{ts}] [booking-worker] {msg}", flush=True)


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
) -> list[dict[str, Any]]:
    """
    把球场返回的人员列表脱敏成网页展示数据（绝不上传真实球场会员号）。
    若遇到共用会员号（CLT/CSL 或 LMZ/LJ），优先匹配本次勾选的球友代号。
    """
    member_no_to_codes: dict[str, list[str]] = {}
    for code, mno in alias_map.items():
        member_no_to_codes.setdefault(mno.upper(), []).append(code.lower())

    preferred_set = {c.lower() for c in (preferred_partners or [])}
    sanitized: list[dict[str, Any]] = []
    for p in players:
        raw_mno = str(p.get("MemberNo") or "").strip().upper()
        matched_code: str | None = None
        if raw_mno and raw_mno in member_no_to_codes:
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
    selected_partners = [str(x).strip().lower() for x in (task.get("selectedPartners") or []) if str(x).strip()]
    require_buggy = bool(task.get("requireBuggy", False))

    log(f"开始处理改单任务: playDate={play_date}, bookingId={requested_booking_id or '自动'}, partners={selected_partners}")

    try:
        partner_member_ids = parse_member_inputs(selected_partners, alias_map, bj_username)

        client = BukitJalilClient(bj_username, bj_password)
        client.login()

        bookings = client.get_bookings()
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

        # 二次回查并脱敏回写 Supabase
        after_header, after_players = client.get_booking_detail(booking_id)
        web_players = sanitize_players_for_web(after_players, alias_map, selected_partners)
        lineup_str = " / ".join(["JMH"] + [p.upper() for p in selected_partners])
        msg = (
            f"🎉 已自动同步到 Bukit Jalil 订单 #{booking_id}（"
            f"{format_tee_time(str(after_header.get('TeeTime') or tee_time))} · "
            f"Tee {after_header.get('TeeBox') or tee_box}）：{lineup_str}"
        )

        sb.report_sync(
            play_date=play_date,
            booking_id=booking_id,
            tee_time=format_tee_time(str(after_header.get("TeeTime") or tee_time)),
            tee_box=str(after_header.get("TeeBox") or tee_box),
            session_name=str(after_header.get("Session") or session_name),
            pax=int(after_header.get("Pax") or (1 + len(partner_member_ids))),
            require_buggy=bool(after_header.get("RequireBuggy", require_buggy)),
            synced_players=web_players,
            edit_status="synced",
            edit_message=msg,
        )
        log(msg)

    except Exception as exc:
        err_msg = f"自动改单失败：{exc}"
        log(f"❌ {err_msg}")
        try:
            sb.report_sync(
                play_date=play_date,
                booking_id=requested_booking_id or "",
                edit_status="failed",
                edit_message=err_msg,
            )
        except Exception as report_err:
            log(f"❌ 回写失败状态也出错: {report_err}")


def sync_active_bookings_to_web(
    *,
    bj_username: str,
    bj_password: str,
    alias_map: dict[str, str],
    sb: SupabaseBotClient,
) -> None:
    """只读拉取球场已有订单，自动同步 BookingID / TeeTime / TeeBox 上墙。"""
    client = BukitJalilClient(bj_username, bj_password)
    client.login()
    bookings = client.get_bookings()
    if not bookings:
        log("球场当前暂无已预订订单可同步。")
        return

    for b in bookings:
        bid = str(b.get("BookingID") or "").strip()
        if not bid:
            continue
        header, players = client.get_booking_detail(bid)
        play_date = normalize_iso_date(str(header.get("BookingDate") or b.get("TxnDate") or ""))
        tee_time = format_tee_time(str(header.get("TeeTime") or b.get("TeeTime") or ""))
        tee_box = str(header.get("TeeBox") or b.get("TeeBox") or "")
        session_name = str(header.get("Session") or b.get("Session") or "Morning")
        pax = int(header.get("Pax") or b.get("Pax") or len(players) or 3)
        require_buggy = bool(header.get("RequireBuggy", False))
        web_players = sanitize_players_for_web(players, alias_map)

        sb.report_sync(
            play_date=play_date,
            booking_id=bid,
            tee_time=tee_time,
            tee_box=tee_box,
            session_name=session_name,
            pax=pax,
            require_buggy=require_buggy,
            synced_players=web_players,
        )
        log(f"已同步球场订单上墙: {play_date} #{bid} {tee_time} Tee {tee_box} ({pax}人)")


def should_run_periodic_booking_sync(sync_interval_sec: int) -> bool:
    try:
        if not LAST_SYNC_STAMP.exists():
            return True
        last_ts = float(LAST_SYNC_STAMP.read_text(encoding="utf-8").strip())
        return (time.time() - last_ts) >= sync_interval_sec
    except Exception:
        return True


def mark_periodic_booking_sync_done() -> None:
    try:
        LAST_SYNC_STAMP.write_text(str(time.time()), encoding="utf-8")
    except Exception:
        pass


def run_cycle(
    *,
    sb: SupabaseBotClient,
    bj_username: str,
    bj_password: str,
    alias_map: dict[str, str],
    force_sync_bookings: bool,
    sync_interval_sec: int,
) -> None:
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
        if not force_sync_bookings:
            mark_periodic_booking_sync_done()
            return

    if force_sync_bookings or should_run_periodic_booking_sync(sync_interval_sec):
        try:
            sync_active_bookings_to_web(
                bj_username=bj_username,
                bj_password=bj_password,
                alias_map=alias_map,
                sb=sb,
            )
            mark_periodic_booking_sync_done()
        except Exception as sync_err:
            log(f"⚠️ 同步球场已有订单上墙失败（稍后重试）: {sync_err}")


def main() -> int:
    load_env_files()

    parser = argparse.ArgumentParser(description="KL Fairway 本机 Mac 球场改单联动 Worker")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--once", action="store_true", help="执行一轮检查并退出（默认，适合 launchd）")
    mode.add_argument("--daemon", action="store_true", help="常驻循环运行")
    parser.add_argument("--interval", type=int, default=20, help="daemon 模式轮询间隔秒数（默认 20）")
    parser.add_argument(
        "--sync-interval",
        type=int,
        default=DEFAULT_BOOKING_SYNC_INTERVAL_SEC,
        help="自动只读同步球场订单上墙的间隔秒数（默认 600 秒）",
    )
    parser.add_argument(
        "--sync-bookings",
        action="store_true",
        help="本轮强制同步一次球场已有订单到网页出征卡",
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

    if args.daemon:
        log(f"启动常驻监听模式：每 {args.interval}s 检查网页改单队列，每 {args.sync_interval}s 同步球场订单。")
        while True:
            try:
                run_cycle(
                    sb=sb,
                    bj_username=bj_username,
                    bj_password=bj_password,
                    alias_map=alias_map,
                    force_sync_bookings=False,
                    sync_interval_sec=args.sync_interval,
                )
            except Exception as loop_err:
                log(f"⚠️ 本轮检查异常: {loop_err}")
            time.sleep(max(5, args.interval))

    run_cycle(
        sb=sb,
        bj_username=bj_username,
        bj_password=bj_password,
        alias_map=alias_map,
        force_sync_bookings=bool(args.sync_bookings),
        sync_interval_sec=args.sync_interval,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
