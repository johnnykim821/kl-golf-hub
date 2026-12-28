#!/usr/bin/env python3
"""
Bukit Jalil Golf & Country Resort — 已有订单修改脚本 (GolfEditBooking)

功能：
  1. 登录球场 App 账号获取 Token (OnlineValidateLogin)
  2. 查询账号下已有的预订订单 (GolfGetBooking & GolfGetBookingDetail)
  3. 校验目标球友的会员号状态是否 ACTIVE (GolfCheckMemberStatus)
  4. 锁定编辑态 (Action=0) -> 删除占位 Guest 并写入最多 3 位球友会员号 (GolfEditBooking) -> 解锁 (Action=1)
  5. 重新拉取订单详情，确认最终 4 人名单

安全说明：
  - 球场账号密码与球友会员号映射默认从项目根目录 `.env.local`（已被 .gitignore 忽略）或环境变量读取，
    不会硬编码进仓库，避免推送 GitHub 时泄露敏感信息。

常用示例：
  # 1) 查看当前账号下所有已预订订单及人员明细
  python3 scripts/golf_edit_booking.py --list

  # 2) 使用球友代号改单（自动删 2 个 Guest，填入 3 位会员号，先 --dry-run 演练）
  python3 scripts/golf_edit_booking.py --members jhm,adx,clt --dry-run

  # 3) 正式提交修改（支持直接传会员号或球友代号，支持指定订单号或日期）
  python3 scripts/golf_edit_booking.py --members jhm,adx,clt
  python3 scripts/golf_edit_booking.py --booking-id 09122026-024 --members BJ2835-N,BJ0576-N,BJ5982-N

  # 4) 输出结构化 JSON（便于后续与网页 / Supabase 任务队列联动）
  python3 scripts/golf_edit_booking.py --members jhm,adx,clt --json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import requests

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_ENV_FILES = [ROOT_DIR / ".env.local", ROOT_DIR / ".env"]

LOGIN_URL = "http://bj.albatrozz.com:8080/ClubApp/json/Default.aspx"
API_URL = "http://bj.albatrozz.com:8080/ClubApp/json/default.aspx"
APP_VERSION = "1.5.0"
APP_USER_AGENT = "BukitJalilGolfandCountryResort/44 CFNetwork/3896.200.61 Darwin/27.2.0"
CLIENT_IP = "02:00:00:00:00:00"
PROXIES = {"http": None, "https": None}

SQUAD_ENV_PREFIX = "BJ_MEMBER_"


def load_env_files() -> None:
    """加载 .env.local / .env 中未在系统环境变量设置的键值对。"""
    for env_path in DEFAULT_ENV_FILES:
        if not env_path.exists():
            continue
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val


def load_member_alias_map() -> dict[str, str]:
    """
    从环境变量读取球友代号 -> 球场会员号映射：
      - 支持 BJ_MEMBER_JMH=BJ6052-N 这种单条配置
      - 也支持 BJ_MEMBER_MAP='{"jhm":"BJ2835-N",...}' JSON 配置
    """
    alias_map: dict[str, str] = {}

    raw_json = os.environ.get("BJ_MEMBER_MAP", "").strip()
    if raw_json:
        try:
            parsed = json.loads(raw_json)
            if isinstance(parsed, dict):
                for k, v in parsed.items():
                    if str(v).strip():
                        alias_map[str(k).strip().lower()] = str(v).strip().upper()
        except json.JSONDecodeError as exc:
            raise ValueError(f"环境变量 BJ_MEMBER_MAP 不是合法 JSON: {exc}") from exc

    for key, val in os.environ.items():
        if key.startswith(SQUAD_ENV_PREFIX) and key != "BJ_MEMBER_MAP":
            code = key[len(SQUAD_ENV_PREFIX) :].strip().lower()
            clean_val = val.strip().upper()
            if code and clean_val:
                alias_map[code] = clean_val

    return alias_map


def log(msg: str, *, quiet: bool = False) -> None:
    if not quiet:
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        print(f"[{ts}] {msg}", flush=True)


def normalize_txn_date(raw_date: str) -> str:
    """将 '2026-12-09T00:00:00' 或 '2026-12-09' 转为接口要求的 '2026/12/09'。"""
    date_part = raw_date.strip().split("T")[0].replace("-", "/")
    return date_part


def normalize_iso_date(raw_date: str) -> str:
    """将各种日期字符串统一为 'YYYY-MM-DD' 方便比较。"""
    return raw_date.strip().split("T")[0].replace("/", "-")


def format_tee_time(raw_time: str) -> str:
    """将 '1899-12-30T08:33:00' 转为 '08:33' 用于展示。"""
    if "T" in raw_time:
        return raw_time.split("T", 1)[1][:5]
    return raw_time


def get_next_saturday_iso() -> str:
    today = datetime.now()
    days_ahead = 5 - today.weekday()
    if days_ahead < 0:
        days_ahead += 7
    return (today + timedelta(days=days_ahead)).strftime("%Y-%m-%d")


class BukitJalilClient:
    def __init__(self, username: str, password: str, *, timeout: int = 15) -> None:
        self.username = username.strip().upper()
        self.password = password
        self.timeout = timeout
        self.token: str | None = None
        self.session = requests.Session()

    def _headers(self, *, with_token: bool = True) -> dict[str, str]:
        headers = {
            "version": APP_VERSION,
            "type": "IOS",
            "Content-Type": "text/plain",
            "User-Agent": APP_USER_AGENT,
            "Accept": "application/json, text/plain, */*",
            "Accept-Encoding": "gzip, deflate",
            "Accept-Language": "en-US,en;q=0.9",
            "Connection": "keep-alive",
        }
        if with_token and self.token:
            headers["token"] = self.token
        return headers

    def _post(self, url: str, payload: dict[str, Any], *, with_token: bool = True) -> dict[str, Any]:
        resp = self.session.post(
            url,
            headers=self._headers(with_token=with_token),
            json=payload,
            proxies=PROXIES,
            timeout=self.timeout,
        )
        resp.raise_for_status()
        return resp.json()

    def login(self) -> dict[str, Any]:
        payload = {
            "Type": "OnlineValidateLogin",
            "Input": {
                "UserName": self.username,
                "Password": self.password,
            },
        }
        data = self._post(LOGIN_URL, payload, with_token=False)
        if not isinstance(data, dict):
            raise ValueError("登录响应格式异常")
        if not data.get("Status") or not data.get("Token"):
            reason = data.get("Reason") or "未知错误"
            raise RuntimeError(f"登录球场账号 {self.username} 失败: {reason}")
        self.token = data["Token"]
        return data

    def booking_response(self) -> dict[str, Any]:
        """Preserve the server status for callers that must distinguish errors from no bookings."""
        payload = {
            "Type": "GolfGetBooking",
            "Input": {
                "AccountID": self.username,
                "BookingID": "",
                "ChitID": "",
            },
        }
        return self._post(API_URL, payload)

    def get_bookings(self) -> list[dict[str, Any]]:
        data = self.booking_response()
        if not data.get("Status") or not data.get("Result"):
            return []
        return list(data["Result"])

    def get_booking_detail(self, booking_id: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        payload = {
            "Type": "GolfGetBookingDetail",
            "Input": {"BookingID": booking_id},
        }
        data = self._post(API_URL, payload)
        if not data.get("Status") or not data.get("Result"):
            reason = data.get("Reason") or "未找到订单详情"
            raise RuntimeError(f"获取订单 {booking_id} 详情失败: {reason}")
        header = data["Result"][0]
        players = list(data.get("ResultDetail") or [])
        return header, players

    def check_member_status(self, member_id: str) -> dict[str, Any]:
        payload = {
            "Type": "GolfCheckMemberStatus",
            "Input": {
                "AccountID": member_id,
                "VerifyType": "Golf Reservation/Registration",
            },
        }
        data = self._post(API_URL, payload)
        result = data.get("Result") or []
        if not data.get("Status") or not result:
            reason = data.get("Reason") or "未查询到该会员号"
            raise RuntimeError(f"会员号 {member_id} 校验失败: {reason}")
        info = result[0]
        status = str(info.get("AccountStatus") or "").upper()
        if status != "ACTIVE":
            raise RuntimeError(
                f"会员号 {member_id} ({info.get('FullName', '')}) 状态异常: {status}"
            )
        return info

    def set_slot_lock(
        self,
        *,
        course_id: str,
        txn_date: str,
        session_name: str,
        tee_box: str,
        tee_time: str,
        action: int,
    ) -> dict[str, Any]:
        """action=0 锁定编辑；action=1 释放锁定。"""
        payload = {
            "Type": "GolfCheckTeeTimeStatus",
            "Input": {
                "CourseID": course_id,
                "TxnDate": txn_date,
                "Session": session_name,
                "TeeBox": str(tee_box),
                "TeeTime": tee_time,
                "UserName": self.username,
                "IPAddress": CLIENT_IP,
                "Action": action,
            },
        }
        return self._post(API_URL, payload)

    def edit_booking(
        self,
        *,
        booking_id: str,
        course_id: str,
        txn_date: str,
        session_name: str,
        tee_box: str,
        tee_time: str,
        partner_member_ids: list[str],
        extra_guests: int = 0,
        require_buggy: bool = False,
        holes: int = 18,
        caddies: list[str] | None = None,
    ) -> dict[str, Any]:
        padded_members = (partner_member_ids + ["", "", ""])[:3]
        padded_caddies = ((caddies or []) + ["", "", "", ""])[:4]
        total_pax = 1 + len(partner_member_ids) + extra_guests
        if total_pax > 4:
            raise ValueError(f"单组最多 4 人，当前计算总人数为 {total_pax}")

        payload = {
            "Type": "GolfEditBooking",
            "Input": {
                "BookingID": booking_id,
                "CourseID": course_id,
                "TxnDate": txn_date,
                "Session": session_name,
                "TeeBox": str(tee_box),
                "TeeTime": tee_time,
                "AccountID": self.username,
                "TotalGuest": total_pax,
                "Golfer2MemberID": padded_members[0],
                "Golfer3MemberID": padded_members[1],
                "Golfer4MemberID": padded_members[2],
                "Golfer1Caddy": padded_caddies[0],
                "Golfer2Caddy": padded_caddies[1],
                "Golfer3Caddy": padded_caddies[2],
                "Golfer4Caddy": padded_caddies[3],
                "RequireBuggy": require_buggy,
                "IPaddress": CLIENT_IP,
                "Holes": holes,
            },
        }
        return self._post(API_URL, payload)


def resolve_member_assignments(
    raw_items: list[str],
    alias_map: dict[str, str],
    primary_account: str,
) -> list[dict[str, str | None]]:
    """
    解析命令行传入的 1~3 位同组球友（支持代号或会员号），并分配不重复的球场会员号：
      - 若两位球友共用同一会员号（如 CLT/CSL 共用 BJ5982-N、LMZ/LJ 共用 BG9236-N）且同时上场，
        第二位球友会自动借用本场未上场球友的空闲会员号。
    返回列表每项：{"input": 原始输入, "code": 球友代号或None, "memberId": 最终提交会员号, "borrowedFrom": 被借用球友代号或None}
    """
    tokens: list[str] = []
    for item in raw_items:
        for part in item.split(","):
            cleaned = part.strip()
            if cleaned:
                tokens.append(cleaned)

    if not tokens or len(tokens) > 3:
        raise ValueError(f"请传入 1~3 位同组球友（当前收到 {len(tokens)} 位）。")

    primary_upper = primary_account.strip().upper()
    seen_tokens: set[str] = set()
    parsed: list[dict[str, str | None]] = []

    for token in tokens:
        lower = token.lower()
        if lower in seen_tokens:
            raise ValueError(f"球友列表存在重复项: {token}")
        seen_tokens.add(lower)

        if lower in alias_map:
            own_id = alias_map[lower].upper()
            code: str | None = lower
        else:
            own_id = token.upper()
            code = None

        if own_id == primary_upper:
            raise ValueError(
                f"球友 {token} ({own_id}) 是主订人本人，只需传入同组其他 1~3 位球友即可。"
            )
        parsed.append({"input": token, "code": code, "ownId": own_id})

    # 第一轮：优先给每位球友分配自己的会员号（未冲突者直接落位）
    used_member_ids: set[str] = {primary_upper}
    assignments: list[dict[str, str | None] | None] = [None] * len(parsed)
    pending_indices: list[int] = []

    for idx, item in enumerate(parsed):
        own_id = str(item["ownId"])
        if own_id not in used_member_ids:
            used_member_ids.add(own_id)
            assignments[idx] = {
                "input": item["input"],
                "code": item["code"],
                "memberId": own_id,
                "borrowedFrom": None,
            }
        else:
            if item["code"] is None:
                # 直接传入两个相同裸会员号属于误操作，报错提示
                raise ValueError(f"球友列表存在重复会员号: {own_id}")
            pending_indices.append(idx)

    # 第二轮：若有共号球友同时上场，从未上场球友池中借用空闲会员号
    if pending_indices:
        selected_codes = {str(item["code"]) for item in parsed if item["code"]}
        preferred_pool_order = ["jhm", "adx", "clt", "csl", "lmz", "lj"]
        ordered_pool_codes = [c for c in preferred_pool_order if c in alias_map] + [
            c for c in sorted(alias_map.keys()) if c not in preferred_pool_order
        ]

        spare_pool: list[tuple[str, str]] = []
        seen_spare_ids: set[str] = set()
        for c in ordered_pool_codes:
            if c in selected_codes:
                continue
            mid = alias_map[c].upper()
            if mid in used_member_ids or mid in seen_spare_ids:
                continue
            seen_spare_ids.add(mid)
            spare_pool.append((c, mid))

        for idx in pending_indices:
            if not spare_pool:
                raise ValueError(
                    f"球友 {parsed[idx]['input']} 与同组球友共用会员号，且没有可用的未上场球友空闲会员号可借用。"
                )
            donor_code, spare_mid = spare_pool.pop(0)
            used_member_ids.add(spare_mid)
            assignments[idx] = {
                "input": parsed[idx]["input"],
                "code": parsed[idx]["code"],
                "memberId": spare_mid,
                "borrowedFrom": donor_code,
            }

    return [a for a in assignments if a is not None]


def parse_member_inputs(
    raw_items: list[str],
    alias_map: dict[str, str],
    primary_account: str,
) -> list[str]:
    """解析命令行传入的球友代号或会员号，返回最终不重复的 1~3 个球场会员号列表。"""
    return [
        str(a["memberId"])
        for a in resolve_member_assignments(raw_items, alias_map, primary_account)
    ]


def select_target_booking(
    bookings: list[dict[str, Any]],
    *,
    booking_id: str | None,
    target_date: str | None,
) -> dict[str, Any]:
    if not bookings:
        raise RuntimeError("当前账号下没有任何已预订的 Booking 订单。")

    if booking_id:
        for b in bookings:
            if str(b.get("BookingID", "")).strip() == booking_id.strip():
                return b
        ids = ", ".join(str(b.get("BookingID")) for b in bookings)
        raise RuntimeError(f"未找到订单 {booking_id}，当前账号已有订单: {ids}")

    if target_date:
        want = normalize_iso_date(target_date)
        matched = [b for b in bookings if normalize_iso_date(str(b.get("TxnDate", ""))) == want]
        if len(matched) == 1:
            return matched[0]
        if len(matched) > 1:
            ids = ", ".join(str(b.get("BookingID")) for b in matched)
            raise RuntimeError(f"日期 {want} 下有多个订单 ({ids})，请用 --booking-id 明确指定。")
        dates = ", ".join(
            f"{b.get('BookingID')}({normalize_iso_date(str(b.get('TxnDate', '')))})" for b in bookings
        )
        raise RuntimeError(f"未找到日期为 {want} 的订单，当前已有订单: {dates}")

    if len(bookings) == 1:
        return bookings[0]

    # 若存在多个订单，优先自动匹配本周六唯一订单
    sat = get_next_saturday_iso()
    sat_matches = [b for b in bookings if normalize_iso_date(str(b.get("TxnDate", ""))) == sat]
    if len(sat_matches) == 1:
        return sat_matches[0]

    summary = "; ".join(
        f"{b.get('BookingID')} ({normalize_iso_date(str(b.get('TxnDate', '')))} "
        f"{format_tee_time(str(b.get('TeeTime', '')))} Tee {b.get('TeeBox')})"
        for b in bookings
    )
    raise RuntimeError(f"当前账号有多个订单，请使用 --booking-id 或 --date 指定目标订单: {summary}")


def format_players_summary(players: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "counter": p.get("Counter"),
            "guestType": p.get("GuestType"),
            "memberNo": p.get("MemberNo") or "",
            "name": p.get("Name") or "",
            "caddy": p.get("Caddy") or "",
        }
        for p in players
    ]


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="编辑 Bukit Jalil 已有 18 洞 Booking：删除占位 Guest 并写入同组球友会员号"
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="仅查询并展示当前账号下所有已预订订单及球员名单",
    )
    parser.add_argument(
        "--booking-id",
        help="指定要修改的 BookingID（例如 09122026-024）；不传时若只有 1 个订单或本周六唯一订单则自动选中",
    )
    parser.add_argument(
        "--date",
        help="按日期筛选目标订单（YYYY-MM-DD 或 YYYY/MM/DD）",
    )
    parser.add_argument(
        "--members",
        nargs="+",
        help="同组另外 1~3 位球友，支持球友代号或会员号，逗号或空格分隔（如 jhm,adx,clt 或 BJ2835-N,BJ0576-N,BJ5982-N）",
    )
    parser.add_argument(
        "--extra-guests",
        type=int,
        default=0,
        choices=[0, 1, 2],
        help="除上述会员外是否保留额外 Guest 名额（默认 0，即删除全部占位 Guest）",
    )
    buggy_group = parser.add_mutually_exclusive_group()
    buggy_group.add_argument("--buggy", action="store_true", help="强制勾选需要球车 (RequireBuggy=true)")
    buggy_group.add_argument("--no-buggy", action="store_true", help="强制取消球车 (RequireBuggy=false)")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="演练模式：执行登录、查单与会员号状态校验，但不提交 GolfEditBooking",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="以单行 JSON 格式输出结果（供网站后台/自动化流程调用）",
    )
    return parser


def main() -> int:
    load_env_files()
    parser = build_arg_parser()
    args = parser.parse_args()

    username = os.environ.get("BJ_USERNAME", "").strip()
    password = os.environ.get("BJ_PASSWORD", "").strip()
    if not username or not password:
        msg = "缺少球场账号环境变量 BJ_USERNAME / BJ_PASSWORD，请先配置在 .env.local 或环境变量中。"
        if args.json:
            print(json.dumps({"ok": False, "error": msg}, ensure_ascii=False))
        else:
            print(f"[ERROR] {msg}", file=sys.stderr)
        return 1

    alias_map = load_member_alias_map()
    client = BukitJalilClient(username, password)
    quiet = bool(args.json)

    try:
        log(f"正在登录球场账号 {client.username} ...", quiet=quiet)
        client.login()
        log("登录成功，已获取 Token。", quiet=quiet)

        bookings = client.get_bookings()

        if args.list:
            detailed = []
            for b in bookings:
                bid = str(b.get("BookingID", ""))
                header, players = client.get_booking_detail(bid)
                detailed.append(
                    {
                        "bookingId": bid,
                        "date": normalize_iso_date(str(header.get("BookingDate", b.get("TxnDate", "")))),
                        "teeTime": format_tee_time(str(header.get("TeeTime", ""))),
                        "teeBox": str(header.get("TeeBox", "")),
                        "session": header.get("Session"),
                        "holes": header.get("Hole", 18),
                        "pax": header.get("Pax"),
                        "requireBuggy": bool(header.get("RequireBuggy", False)),
                        "players": format_players_summary(players),
                    }
                )
            if args.json:
                print(json.dumps({"ok": True, "bookings": detailed}, ensure_ascii=False))
            else:
                if not detailed:
                    log("当前账号下暂无有效 Booking 订单。")
                for item in detailed:
                    log(
                        f"订单 {item['bookingId']} | {item['date']} {item['teeTime']} "
                        f"Tee {item['teeBox']} ({item['session']}) | {item['pax']}人 | "
                        f"Buggy={'是' if item['requireBuggy'] else '否'}"
                    )
                    for p in item["players"]:
                        tag = p["memberNo"] if p["memberNo"] else p["guestType"]
                        log(f"   #{p['counter']} [{tag}] {p['name']}")
            return 0

        if not args.members:
            raise ValueError("请通过 --members 指定 1~3 位同组球友（例如 --members jhm,adx,clt），或使用 --list 查看订单。")

        assignments = resolve_member_assignments(args.members, alias_map, client.username)
        partner_ids = [str(a["memberId"]) for a in assignments]
        for a in assignments:
            if a.get("borrowedFrom"):
                log(
                    f"共号自动分配: {str(a['code'] or a['input']).upper()} 借用未上场球友 "
                    f"{str(a['borrowedFrom']).upper()} 的会员号 {a['memberId']}",
                    quiet=quiet,
                )
        target = select_target_booking(bookings, booking_id=args.booking_id, target_date=args.date)
        booking_id = str(target["BookingID"])

        header, before_players = client.get_booking_detail(booking_id)
        course_id = str(header.get("CourseID") or target.get("CourseID") or "BJ01")
        txn_date = normalize_txn_date(str(header.get("BookingDate") or target.get("TxnDate") or ""))
        session_name = str(header.get("Session") or target.get("Session") or "Morning")
        tee_box = str(header.get("TeeBox") or target.get("TeeBox") or "1")
        tee_time = str(header.get("TeeTime") or target.get("TeeTime") or "")
        holes = int(header.get("Hole") or target.get("Hole") or 18)

        if args.buggy:
            require_buggy = True
        elif args.no_buggy:
            require_buggy = False
        else:
            require_buggy = bool(header.get("RequireBuggy", False))

        log(
            f"目标订单: {booking_id} | {txn_date} {format_tee_time(tee_time)} Tee {tee_box} ({session_name})",
            quiet=quiet,
        )
        log("修改前名单:", quiet=quiet)
        for p in before_players:
            log(f"   #{p.get('Counter')} [{p.get('MemberNo') or p.get('GuestType')}] {p.get('Name')}", quiet=quiet)

        # 校验每位待写入球友的会员状态（与 App 实际请求流程一致）
        verified_members: list[dict[str, Any]] = []
        for mid in partner_ids:
            info = client.check_member_status(mid)
            verified_members.append(
                {
                    "memberNo": info.get("ID", mid),
                    "fullName": info.get("FullName", ""),
                    "status": info.get("AccountStatus", ""),
                }
            )
            log(
                f"会员校验通过: {info.get('ID', mid)} -> {info.get('FullName', '')} ({info.get('AccountStatus', '')})",
                quiet=quiet,
            )

        if args.dry_run:
            summary = {
                "ok": True,
                "dryRun": True,
                "bookingId": booking_id,
                "date": normalize_iso_date(txn_date),
                "teeTime": format_tee_time(tee_time),
                "teeBox": tee_box,
                "totalPax": 1 + len(partner_ids) + args.extra_guests,
                "primaryMember": client.username,
                "verifiedPartners": verified_members,
                "extraGuests": args.extra_guests,
                "requireBuggy": require_buggy,
            }
            if args.json:
                print(json.dumps(summary, ensure_ascii=False))
            else:
                log("Dry-Run 演练通过，未向球场提交修改。计划提交阵容:")
                log(f"   #1 [{client.username}] 主订人")
                for idx, m in enumerate(verified_members, start=2):
                    log(f"   #{idx} [{m['memberNo']}] {m['fullName']}")
            return 0

        # 锁定编辑态 (Action=0) -> 提交 GolfEditBooking -> 无论成功与否都释放锁 (Action=1)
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
        log("已锁定订单编辑态 (Action: 0)，正在提交 GolfEditBooking ...", quiet=quiet)

        try:
            edit_resp = client.edit_booking(
                booking_id=booking_id,
                course_id=course_id,
                txn_date=txn_date,
                session_name=session_name,
                tee_box=tee_box,
                tee_time=tee_time,
                partner_member_ids=partner_ids,
                extra_guests=args.extra_guests,
                require_buggy=require_buggy,
                holes=holes,
            )
            if not edit_resp.get("Status") or edit_resp.get("Reason") != "Successful":
                raise RuntimeError(
                    f"GolfEditBooking 提交失败: Reason={edit_resp.get('Reason')}, Result={edit_resp.get('Result')}"
                )
            log(f"🎉 GolfEditBooking 提交成功！订单号: {booking_id}", quiet=quiet)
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
                log("已释放订单编辑锁 (Action: 1)。", quiet=quiet)
            except Exception as unlock_err:  # pragma: no cover
                log(f"⚠️ 释放编辑锁时出现异常（订单已提交）: {unlock_err}", quiet=quiet)

        # 二次回查确认最新阵容
        after_header, after_players = client.get_booking_detail(booking_id)
        final_result = {
            "ok": True,
            "bookingId": booking_id,
            "date": normalize_iso_date(str(after_header.get("BookingDate") or txn_date)),
            "teeTime": format_tee_time(str(after_header.get("TeeTime") or tee_time)),
            "teeBox": str(after_header.get("TeeBox") or tee_box),
            "session": after_header.get("Session") or session_name,
            "pax": after_header.get("Pax"),
            "requireBuggy": bool(after_header.get("RequireBuggy", require_buggy)),
            "players": format_players_summary(after_players),
        }

        if args.json:
            print(json.dumps(final_result, ensure_ascii=False))
        else:
            log("修改后最新名单已确认:")
            for p in final_result["players"]:
                tag = p["memberNo"] if p["memberNo"] else p["guestType"]
                log(f"   #{p['counter']} [{tag}] {p['name']}")
        return 0

    except Exception as exc:
        if args.json:
            print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        else:
            print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
