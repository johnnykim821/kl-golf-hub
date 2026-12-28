#!/usr/bin/env python3
"""
Pre-booking guard for weekly Saturday auto-booking.

Before crontab launches the Saturday booking script (Tuesday 23:58 MYT):
  1. Checks Supabase `kl_saturday_skips('list')` in real time.
  2. If Supabase is temporarily unreachable or not upgraded yet, falls back to
     the local cache synced every 25s by `booking_sync_worker.py`.
  3. If the target Saturday is marked skipped, logs and exits 0 without logging
     into the club API. Otherwise hands off directly to the booking command.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

if __package__:
    from .golf_edit_booking import load_env_files
else:
    SCRIPT_DIR = Path(__file__).resolve().parent
    if str(SCRIPT_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPT_DIR))
    from golf_edit_booking import load_env_files

KL = timezone(timedelta(hours=8))
CACHE_PATH = Path.home() / ".local/share/kl-golf-hub/skipped_saturdays.json"
RE_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def log(msg: str) -> None:
    ts = datetime.now(KL).strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{ts}] [saturday-guard] {msg}", flush=True)


def is_valid_saturday(day: str) -> bool:
    if not isinstance(day, str) or not RE_ISO_DATE.match(day):
        return False
    try:
        return date.fromisoformat(day).weekday() == 5
    except ValueError:
        return False


def normalize_days(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return []
    return sorted({d for d in raw if is_valid_saturday(d)})


def next_saturday_iso(now_dt: datetime | None = None) -> str:
    """Match golf_booking_733tee1_V2.py: strictly next Saturday in MYT."""
    current = now_dt.astimezone(KL) if now_dt else datetime.now(KL)
    days_ahead = 5 - current.weekday()
    if days_ahead <= 0:
        days_ahead += 7
    return (current + timedelta(days=days_ahead)).strftime("%Y-%m-%d")


def save_cache(days: list[str]) -> None:
    cleaned = normalize_days(days)
    CACHE_PATH.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    tmp = CACHE_PATH.with_suffix(".tmp")
    payload = {
        "days": cleaned,
        "updatedAt": datetime.now(KL).isoformat(timespec="seconds"),
    }
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fp:
            json.dump(payload, fp, ensure_ascii=False)
            fp.flush()
            os.fsync(fp.fileno())
        tmp.replace(CACHE_PATH)
    except Exception:
        tmp.unlink(missing_ok=True)
        raise


def load_cache() -> set[str]:
    if not CACHE_PATH.exists():
        return set()
    try:
        data = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return set()
    if isinstance(data, dict):
        return set(normalize_days(data.get("days")))
    return set(normalize_days(data))


def sync_skipped_saturdays(sb: Any) -> list[str]:
    """Called periodically by booking_sync_worker.py to refresh local skip cache."""
    raw = sb.rpc("kl_saturday_skips", {"p_action": "list"})
    if not isinstance(raw, list):
        raise ValueError("无效周六休战列表")
    days = normalize_days(raw)
    save_cache(days)
    return days


def fetch_live_skips(base_url: str, anon_key: str, *, timeout: int = 8) -> set[str] | None:
    cleaned = base_url.strip().rstrip("/")
    if cleaned.lower().endswith("/rest/v1"):
        cleaned = cleaned[: -len("/rest/v1")]
    if not cleaned or not anon_key.strip():
        return None
    try:
        resp = requests.post(
            f"{cleaned}/rest/v1/rpc/kl_saturday_skips",
            headers={
                "Content-Type": "application/json",
                "apikey": anon_key.strip(),
                "Authorization": f"Bearer {anon_key.strip()}",
            },
            json={"p_action": "list"},
            timeout=timeout,
        )
        if not resp.ok:
            return None
        parsed = resp.json()
        if not isinstance(parsed, list):
            return None
        days = normalize_days(parsed)
        try:
            save_cache(days)
        except OSError:
            pass
        return set(days)
    except (requests.RequestException, ValueError):
        return None


def should_skip_saturday(
    target_date: str,
    *,
    base_url: str | None = None,
    anon_key: str | None = None,
) -> tuple[bool, str]:
    """
    Returns (skip, source) where source is 'cloud' or 'cache'.
    Fails open for non-skipped Saturdays if neither cloud nor cache lists target_date.
    """
    if not is_valid_saturday(target_date):
        return False, "invalid-date"
    url = base_url if base_url is not None else os.environ.get("VITE_SUPABASE_URL", "")
    key = anon_key if anon_key is not None else os.environ.get("VITE_SUPABASE_ANON_KEY", "")
    live = fetch_live_skips(url, key)
    if live is not None:
        return (target_date in live), "cloud"
    cached = load_cache()
    return (target_date in cached), "cache"


def main(argv: list[str] | None = None) -> int:
    load_env_files()
    parser = argparse.ArgumentParser(description="周六自动抢坑休战前置拦截器")
    parser.add_argument("--check-only", action="store_true", help="仅核对目标周六状态，不启动抢坑脚本")
    parser.add_argument("--date", help="指定核对日期 (YYYY-MM-DD)，默认下一个周六")
    parser.add_argument("cmd", nargs=argparse.REMAINDER, help="用 -- 分隔要执行的抢坑命令")
    args = parser.parse_args(argv)

    target_date = (args.date or "").strip() or next_saturday_iso()
    skip, source = should_skip_saturday(target_date)

    if args.check_only:
        status = "休战(跳过)" if skip else "正常开打"
        log(f"核对 {target_date}: {status}（来源: {source}）")
        return 0

    if skip:
        log(f"本周六 ({target_date}) 已设为休战（来源: {source}），跳过本次自动抢坑。")
        return 0

    cmd = list(args.cmd)
    if cmd and cmd[0] == "--":
        cmd = cmd[1:]
    if not cmd:
        log(f"本周六 ({target_date}) 正常开打（来源: {source}），但未传入抢坑命令。")
        return 2

    log(f"本周六 ({target_date}) 正常开打（来源: {source}），启动抢坑脚本。")
    os.execv(cmd[0], cmd)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
