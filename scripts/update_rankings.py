#!/usr/bin/env python3
"""
KL Fairway Golf Tour & World Rankings Auto-Updater
- Pulls live public ESPN Golf scoreboard/calendar JSON for PGA, DP World Tour (eur), and LPGA.
- Merges newly completed winners & upcoming schedule items into src/data/rankings.json
  while preserving curated Chinese summaries and verified OWGR / Rolex World Rankings.
- Zero third-party pip dependencies (pure Python stdlib).
"""

import datetime
import json
import sys
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RANKINGS_JSON_PATH = ROOT_DIR / "src" / "data" / "rankings.json"

USER_AGENT = "KLFairwayBot/1.0 (+https://github.com/johnnykim821/kl-golf-hub)"

TOUR_ENDPOINTS = {
    "PGA": "https://site.api.espn.com/apis/site/v2/sports/golf/pga/scoreboard",
    "DP_WORLD": "https://site.api.espn.com/apis/site/v2/sports/golf/eur/scoreboard",
    "LPGA": "https://site.api.espn.com/apis/site/v2/sports/golf/lpga/scoreboard",
}


def fetch_json(url: str) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"[WARN] Failed to fetch {url}: {exc}", file=sys.stderr)
        return None


def fmt_date_range(start_iso: str, end_iso: str) -> str:
    s = (start_iso or "")[:10]
    e = (end_iso or "")[:10]
    if s and e and s != e:
        return f"{s} ~ {e[5:]}" if s[:4] == e[:4] else f"{s} ~ {e}"
    return s or e or "待定"


def sync_tour_events(tour_obj: dict, espn_data: dict) -> bool:
    changed = False
    events = espn_data.get("events") or []
    existing_past_names = {e["nameEn"].lower() for e in tour_obj.get("pastEvents", [])}
    existing_upcoming_names = {e["nameEn"].lower() for e in tour_obj.get("upcomingEvents", [])}

    for ev in events:
        name = (ev.get("name") or "").strip()
        if not name:
            continue
        state = (ev.get("status", {}).get("type", {}).get("state") or "").lower()
        date_str = fmt_date_range(ev.get("date", ""), ev.get("endDate", ""))
        comp = (ev.get("competitions") or [{}])[0]
        venue = comp.get("venue", {}).get("fullName") or "巡回赛官方球场"

        if state == "post" and name.lower() not in existing_past_names:
            competitors = comp.get("competitors") or []
            winner_name = ""
            winner_score = ""
            runner_up = ""
            if competitors:
                w = competitors[0]
                winner_name = w.get("athlete", {}).get("displayName", "")
                winner_score = str(w.get("score", ""))
            if len(competitors) > 1:
                r = competitors[1]
                runner_up = f"{r.get('athlete', {}).get('displayName', '')} ({r.get('score', '')})"

            entry = {
                "id": f"espn-{ev.get('id', name[:12])}",
                "nameZh": name,
                "nameEn": name,
                "dates": date_str,
                "venue": venue,
                "status": "PAST",
                "winner": winner_name or "已决出冠军",
                "winningScore": winner_score,
                "runnerUp": runner_up or None,
                "highlight": f"{tour_obj['nameZh']} 最新完赛战果，由自动赛程引擎同步自官方赛果数据。",
            }
            tour_obj["pastEvents"].insert(0, entry)
            tour_obj["pastEvents"] = tour_obj["pastEvents"][:5]
            existing_past_names.add(name.lower())
            # Also remove from upcoming if it finished
            tour_obj["upcomingEvents"] = [
                u for u in tour_obj.get("upcomingEvents", []) if u["nameEn"].lower() != name.lower()
            ]
            changed = True

        elif state in ("pre", "in") and name.lower() not in existing_upcoming_names:
            entry = {
                "id": f"espn-{ev.get('id', name[:12])}",
                "nameZh": name,
                "nameEn": name,
                "dates": date_str,
                "venue": venue,
                "status": "UPCOMING",
                "highlight": f"{tour_obj['nameZh']} {'正在激战中' if state == 'in' else '近期即将开杆'}，点击关注最新领先榜与赛况。",
            }
            tour_obj["upcomingEvents"].insert(0, entry)
            tour_obj["upcomingEvents"] = tour_obj["upcomingEvents"][:6]
            existing_upcoming_names.add(name.lower())
            changed = True

    return changed


def main() -> int:
    if not RANKINGS_JSON_PATH.exists():
        print(f"[ERR] Missing {RANKINGS_JSON_PATH}", file=sys.stderr)
        return 1

    data = json.loads(RANKINGS_JSON_PATH.read_text(encoding="utf-8"))
    any_updated = False

    for tour in data.get("tours", []):
        url = TOUR_ENDPOINTS.get(tour["id"])
        if not url:
            continue
        espn = fetch_json(url)
        if espn and sync_tour_events(tour, espn):
            any_updated = True

    if any_updated:
        myt = datetime.timezone(datetime.timedelta(hours=8))
        data["updatedAt"] = datetime.datetime.now(myt).strftime("%Y-%m-%d %H:%M MYT")
        RANKINGS_JSON_PATH.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(f"[OK] Updated tour events in {RANKINGS_JSON_PATH}")
    else:
        print("[INFO] Rankings & tour schedules are already up to date.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
