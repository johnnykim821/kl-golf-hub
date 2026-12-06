#!/usr/bin/env python3
"""
KL Fairway Golf Tour, Live Leaderboard & World Rankings Auto-Updater
- Pulls live public ESPN Golf scoreboard JSON for PGA, DP World Tour (eur), and LPGA.
- Captures real-time / latest tournament leaderboards (Pos, Player, Country, Active Round, Thru, Total)
  so users get instant fallback snapshots even on slow networks, while the browser also polls live!
- Pulls official OWGR Men's World Rankings Top 15 directly from apiweb.owgr.com.
- Always refreshes updatedAt whenever live tour/OWGR sync succeeds.
- Zero third-party pip dependencies (pure Python stdlib).
"""

import datetime
import json
import sys
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RANKINGS_JSON_PATH = ROOT_DIR / "src" / "data" / "rankings.json"

USER_AGENT = "Mozilla/5.0 (compatible; KLFairwayBot/1.1; +https://github.com/johnnykim821/kl-golf-hub)"

TOUR_ENDPOINTS = {
    "PGA": "https://site.api.espn.com/apis/site/v2/sports/golf/pga/scoreboard",
    "DP_WORLD": "https://site.api.espn.com/apis/site/v2/sports/golf/eur/scoreboard",
    "LPGA": "https://site.api.espn.com/apis/site/v2/sports/golf/lpga/scoreboard",
}

OWGR_API = (
    "https://apiweb.owgr.com/api/owgr/rankings/getRankings"
    "?regionId=0&pageSize=30&pageNumber=1&countryId=0&sortString=Rank+ASC"
)

KNOWN_ZH_NAMES = {
    "Scottie Scheffler": "斯科蒂·舍夫勒",
    "Rory McIlroy": "罗里·麦克罗伊",
    "Matt Fitzpatrick": "马特·菲茨帕特里克",
    "Xander Schauffele": "赞德·谢奥菲勒",
    "Jon Rahm": "琼·拉姆",
    "Tommy Fleetwood": "汤米·弗利特伍德",
    "Collin Morikawa": "科林·森川",
    "Viktor Hovland": "维克多·霍夫兰",
    "Hideki Matsuyama": "松山英树",
    "Ludvig Åberg": "卢德维格·阿伯格",
    "Ludvig Aberg": "卢德维格·阿伯格",
    "Wyndham Clark": "温德姆·克拉克",
    "Bryson DeChambeau": "布莱森·德尚博",
    "Cameron Young": "卡梅隆·杨",
    "Russell Henley": "罗素·亨利",
    "Robert MacIntyre": "罗伯特·麦金泰尔",
    "Justin Thomas": "贾斯汀·托马斯",
    "Patrick Cantlay": "帕特里克·坎特利",
    "Sam Burns": "萨姆·伯恩斯",
    "Si Woo Kim": "金时沅",
    "J.J. Spaun": "J.J. 斯鲍恩",
    "Chris Gotterup": "克里斯·戈特鲁普",
    "Keegan Bradley": "基根·布拉德利",
    "Shane Lowry": "肖恩·劳瑞",
    "Tyrrell Hatton": "泰瑞尔·哈顿",
    "Sepp Straka": "塞普·斯特拉卡",
    "Ben Griffin": "本·格里芬",
    "Maverick McNealy": "马弗里克·麦克尼利",
    "Jacob Bridgeman": "雅各布·布里奇曼",
    "Michael Brennan": "迈克尔·布伦南",
    "Justin Rose": "贾斯汀·罗斯",
    "Aaron Rai": "阿隆·莱",
    "Ryan Fox": "瑞安·福克斯",
    "Ryan Gerard": "瑞安·杰拉德",
    "Alex Noren": "亚历克斯·诺伦",
    "Min Woo Lee": "李旻宇",
    "Tom Kim": "金柱亨",
    "Corey Conners": "科里·康纳斯",
    "Sungjae Im": "任成宰",
    "Shane Lowry": "肖恩·劳瑞",
    "Jordan Spieth": "乔丹·斯皮思",
    "Akshay Bhatia": "阿克沙伊·巴蒂亚",
}

COUNTRY_NAME_TO_CODE = {
    "USA": "USA",
    "United States": "USA",
    "England": "ENG",
    "Northern Ireland": "NIR",
    "Scotland": "SCO",
    "Ireland": "IRL",
    "Spain": "ESP",
    "Norway": "NOR",
    "Sweden": "SWE",
    "South Korea": "KOR",
    "Korea": "KOR",
    "Japan": "JPN",
    "China": "CHN",
    "Thailand": "THA",
    "Australia": "AUS",
    "Canada": "CAN",
    "Mexico": "MEX",
    "South Africa": "RSA",
    "Chile": "CHI",
    "Austria": "AUT",
    "France": "FRA",
    "Germany": "GER",
    "Italy": "ITA",
    "Denmark": "DEN",
    "New Zealand": "NZL",
    "Argentina": "ARG",
    "Colombia": "COL",
    "Belgium": "BEL",
    "Netherlands": "NED",
    "Taiwan": "TPE",
    "Chinese Taipei": "TPE",
    "Malaysia": "MAS",
    "India": "IND",
    "Venezuela": "VEN",
    "Finland": "FIN",
    "Poland": "POL",
}


def fetch_json(url: str) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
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


def normalize_country(raw: str) -> str:
    raw = (raw or "").strip()
    if not raw:
        return ""
    if raw in COUNTRY_NAME_TO_CODE:
        return COUNTRY_NAME_TO_CODE[raw]
    if len(raw) == 3 and raw.isupper():
        return raw
    return raw[:3].upper()


def parse_espn_live_tournaments(tour_obj: dict, espn_data: dict) -> list[dict]:
    events = espn_data.get("events") or []
    curated_by_name = {}
    for ev in (tour_obj.get("upcomingEvents") or []) + (tour_obj.get("pastEvents") or []):
        curated_by_name[ev.get("nameEn", "").lower()] = ev

    results = []
    for ev in events[:3]:
        name = (ev.get("name") or "").strip()
        if not name:
            continue
        comp = (ev.get("competitions") or [{}])[0]
        competitors = comp.get("competitors") or []
        if not competitors:
            continue

        ev_status_type = ev.get("status", {}).get("type", {}) or {}
        comp_status = comp.get("status") or {}
        comp_status_type = comp_status.get("type", {}) or {}

        ev_state = (ev_status_type.get("state") or "").lower()
        comp_state = (comp_status_type.get("state") or "").lower()
        comp_name = (comp_status_type.get("name") or "").upper()
        active_period = int(comp_status.get("period") or 1)

        if ev_state == "post" or ev_status_type.get("completed"):
            state_badge = "FINAL"
            status_label = "Final · 已完赛"
        elif ev_state == "in" and (comp_state == "post" or "COMPLETE" in comp_name):
            state_badge = "BREAK"
            status_label = comp_status_type.get("shortDetail") or f"R{active_period} 完赛休整"
        elif ev_state == "in":
            state_badge = "LIVE"
            status_label = comp_status_type.get("shortDetail") or f"Round {active_period} 激战中"
        else:
            state_badge = "UPCOMING"
            status_label = comp_status_type.get("shortDetail") or "即将开杆"

        # Determine highest round with actual score data
        max_scored_round = active_period
        for c in competitors[:10]:
            for r in c.get("linescores") or []:
                if r.get("displayValue") is not None and int(r.get("period") or 0) > max_scored_round:
                    max_scored_round = int(r.get("period") or 1)
        round_col_label = f"R{max_scored_round}"

        # Compute tied positions from score strings
        score_counts: dict[str, int] = {}
        raw_rows = []
        for idx, c in enumerate(competitors[:25]):
            score_str = str(c.get("score") or "E").strip()
            score_counts[score_str] = score_counts.get(score_str, 0) + 1
            raw_rows.append((idx, c, score_str))

        leaders = []
        last_score = None
        last_rank_num = 1
        for idx, c, score_str in raw_rows:
            if score_str != last_score:
                last_rank_num = idx + 1
                last_score = score_str
            pos_str = f"T{last_rank_num}" if score_counts.get(score_str, 0) > 1 else str(last_rank_num)

            ath = c.get("athlete") or {}
            full_name = ath.get("displayName") or ath.get("shortName") or "Unknown"
            short_name = ath.get("shortName") or full_name
            country_alt = (ath.get("flag") or {}).get("alt") or ""
            country_code = normalize_country(country_alt)

            linescores = c.get("linescores") or []
            rounds_map: dict[int, dict] = {}
            for r in linescores:
                p = int(r.get("period") or 0)
                if p > 0:
                    rounds_map[p] = r

            cur_r = rounds_map.get(max_scored_round)
            round_score = str(cur_r.get("displayValue")) if (cur_r and cur_r.get("displayValue") is not None) else "-"

            # Thru calculation
            if cur_r:
                holes_played = len(cur_r.get("linescores") or [])
                if holes_played >= 18 or (cur_r.get("value") is not None and holes_played == 0):
                    thru = "F"
                elif holes_played > 0:
                    thru = str(holes_played)
                else:
                    thru = "-"
            else:
                thru = "-"

            round_strokes = []
            for p_idx in (1, 2, 3, 4):
                rp = rounds_map.get(p_idx)
                val = rp.get("value") if rp else None
                round_strokes.append(int(val) if isinstance(val, (int, float)) else None)

            leaders.append(
                {
                    "pos": pos_str,
                    "player": full_name,
                    "shortName": short_name,
                    "country": country_code,
                    "roundScore": round_score,
                    "thru": thru,
                    "total": score_str,
                    "rounds": round_strokes,
                }
            )

        curated = curated_by_name.get(name.lower(), {})
        venue = (
            (comp.get("venue") or {}).get("fullName")
            or curated.get("venue")
            or f"{tour_obj.get('nameZh', '')}官方球场"
        )
        purse = curated.get("purse") or ""

        results.append(
            {
                "id": f"live-{ev.get('id', name[:12])}",
                "tourId": tour_obj["id"],
                "nameEn": name,
                "nameZh": curated.get("nameZh") or name,
                "dates": fmt_date_range(ev.get("date", ""), ev.get("endDate", "")),
                "venue": venue,
                "purse": purse,
                "state": state_badge,
                "statusLabel": status_label,
                "activeRound": max_scored_round,
                "roundColLabel": round_col_label,
                "totalPlayers": len(competitors),
                "leaders": leaders,
            }
        )

    return results


def sync_tour_events(tour_obj: dict, espn_data: dict) -> bool:
    changed = False
    events = espn_data.get("events") or []
    existing_past_names = {e["nameEn"].lower() for e in tour_obj.get("pastEvents", [])}
    existing_upcoming_names = {e["nameEn"].lower() for e in tour_obj.get("upcomingEvents", [])}

    # Always refresh liveTournaments snapshot
    live_list = parse_espn_live_tournaments(tour_obj, espn_data)
    if live_list:
        tour_obj["liveTournaments"] = live_list
        changed = True

    for ev in events:
        name = (ev.get("name") or "").strip()
        if not name:
            continue
        state = (ev.get("status", {}).get("type", {}).get("state") or "").lower()
        date_str = fmt_date_range(ev.get("date", ""), ev.get("endDate", ""))
        comp = (ev.get("competitions") or [{}])[0]
        venue = (comp.get("venue") or {}).get("fullName") or "巡回赛官方球场"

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
            tour_obj["upcomingEvents"] = [
                u for u in tour_obj.get("upcomingEvents", []) if u["nameEn"].lower() != name.lower()
            ]
            changed = True

        elif state == "in":
            # Currently live/in-progress tournaments belong in liveTournaments, not upcomingEvents
            before_len = len(tour_obj.get("upcomingEvents", []))
            tour_obj["upcomingEvents"] = [
                u for u in tour_obj.get("upcomingEvents", []) if u["nameEn"].lower() != name.lower()
            ]
            if len(tour_obj["upcomingEvents"]) != before_len:
                existing_upcoming_names.discard(name.lower())
                changed = True

        elif state == "pre" and name.lower() not in existing_upcoming_names:
            entry = {
                "id": f"espn-{ev.get('id', name[:12])}",
                "nameZh": name,
                "nameEn": name,
                "dates": date_str,
                "venue": venue,
                "status": "UPCOMING",
                "highlight": f"{tour_obj['nameZh']} 近期即将开杆，点击卡片可查看官方参赛选手名单。",
            }
            tour_obj["upcomingEvents"].insert(0, entry)
            tour_obj["upcomingEvents"] = tour_obj["upcomingEvents"][:6]
            existing_upcoming_names.add(name.lower())
            changed = True

    return changed


def sync_owgr_men_rankings(data: dict) -> bool:
    owgr = fetch_json(OWGR_API)
    if not owgr or not owgr.get("rankingsList"):
        return False

    existing_zh = {
        item.get("player", ""): item.get("playerZh", "")
        for item in data.get("menWorldRanking", [])
        if item.get("playerZh")
    }
    zh_map = {**KNOWN_ZH_NAMES, **existing_zh}

    updated_list = []
    for row in owgr["rankingsList"][:30]:
        rank = int(row.get("rank") or 0)
        last_rank = int(row.get("lastWeekRank") or rank)
        player_obj = row.get("player") or {}
        full_name = (player_obj.get("fullName") or "").strip()
        if not rank or not full_name:
            continue

        country_obj = player_obj.get("country") or {}
        country_code = (
            country_obj.get("iocCode")
            or country_obj.get("code3")
            or normalize_country(country_obj.get("name") or "")
        )
        # Keep England / Northern Ireland crisp flags
        if (country_obj.get("name") or "").lower() == "england":
            country_code = "ENG"
        elif (country_obj.get("name") or "").lower() == "northern ireland":
            country_code = "NIR"

        pts_avg = row.get("pointsAverage")
        pts_str = f"{float(pts_avg):.2f}" if isinstance(pts_avg, (int, float)) else None

        diff = last_rank - rank
        if diff > 0:
            change_str = f"▲{diff}"
        elif diff < 0:
            change_str = f"▼{abs(diff)}"
        else:
            change_str = "-"

        entry = {
            "rank": rank,
            "player": full_name,
            "country": country_code,
        }
        if zh_map.get(full_name):
            entry["playerZh"] = zh_map[full_name]
        if pts_str:
            entry["points"] = pts_str
        entry["change"] = change_str
        updated_list.append(entry)

    if len(updated_list) >= 10:
        data["menWorldRanking"] = updated_list
        myt = datetime.timezone(datetime.timedelta(hours=8))
        today_str = datetime.datetime.now(myt).strftime("%Y-%m-%d")
        data["menRankingAsOf"] = f"{today_str} (OWGR 官方实时同步)"
        return True
    return False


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

    if sync_owgr_men_rankings(data):
        any_updated = True

    if any_updated:
        myt = datetime.timezone(datetime.timedelta(hours=8))
        data["updatedAt"] = datetime.datetime.now(myt).strftime("%Y-%m-%d %H:%M MYT")
        RANKINGS_JSON_PATH.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        print(f"[OK] Updated live leaderboards, OWGR rankings & events in {RANKINGS_JSON_PATH}")
    else:
        print("[WARN] No upstream feeds reachable; kept existing rankings.json.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
