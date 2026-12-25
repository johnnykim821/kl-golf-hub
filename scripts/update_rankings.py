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

import csv
import datetime
import io
import json
import re
import sys
import urllib.request
from pathlib import Path

from tgl import sync_tgl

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
    "?regionId=0&pageSize=100&pageNumber=1&countryId=0&sortString=Rank+ASC"
)

OWGR_CHINA_API = (
    "https://apiweb.owgr.com/api/owgr/rankings/getRankings"
    "?regionId=0&pageSize=200&pageNumber=1&countryId=45&sortString=Rank+ASC"
)

WWGR_RANKINGS_URL = "https://www.wwgr.net/rankings"
WWGR_CSV_TEMPLATE = "https://www.wwgr.net/reports/weekrankings?weekId={week_id}&format=csv"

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
    # Chinese Men's Golfers
    "Haotong Li": "李昊桐",
    "Marty Dou Zecheng": "窦泽成",
    "Zecheng Dou": "窦泽成",
    "Zhou Yanhan": "周彦含",
    "Yanhan Zhou": "周彦含",
    "Ding Wenyi": "丁文一",
    "Wenyi Ding": "丁文一",
    "Wu Ashun": "吴阿顺",
    "Ashun Wu": "吴阿顺",
    "Yechun Carl Yuan": "袁也淳",
    "Carl Yuan": "袁也淳",
    "Zheng Sampson Yunhe": "郑蕴和",
    "Sampson Zheng": "郑蕴和",
    "Bo Peng": "彭博",
    "Peng Bo": "彭博",
    "Bowen Chai": "柴博文",
    "Zihao Jin": "金子豪",
    "Jin Zihao": "金子豪",
    "Andi Xu": "徐安迪",
    "Charles Wang": "王首谦",
    "Xiao Bowen": "肖博文",
    "Cao Tommy Senshou": "曹一",
    "Lin Yuxin": "林钰鑫",
    "Yuxin Lin": "林钰鑫",
    "Zhang Xinjun": "张新军",
    "Xinjun Zhang": "张新军",
    "Chen Guxin": "陈顾新",
    "Guxin Chen": "陈顾新",
    "Ye Wocheng": "叶沃诚",
    "Bai Zhengkai": "白政恺",
    "Liu Yanwei": "刘晏玮",
    "Zhang Huilin": "张蕙麟",
    "Luo Xuewen": "罗学文",
    "Wu Hongfu": "吴红富",
    "Zhou Guowu": "周国武",
    "Chang Yike": "昌熙桓",
    # Women's Global Stars & Chinese Women's Golfers
    "Nelly Korda": "内莉·科达",
    "Jeeno Thitikul": "阿塔雅·提提库",
    "Atthaya Thitikul": "阿塔雅·提提库",
    "Lydia Ko": "高宝璟",
    "Ruoning Yin": "殷若宁",
    "Haeran Ryu": "柳鲑澜",
    "Hae Ran Ryu": "柳鲑澜",
    "Hannah Green": "汉娜·格林",
    "Ayaka Furue": "古江彩佳",
    "Miyu Yamashita": "山下美梦有",
    "Hyojoo Kim": "金孝周",
    "Hyo Joo Kim": "金孝周",
    "Jin Young Ko": "高真荣",
    "Lilia Vu": "莉莉娅·乌",
    "Celine Boutier": "席琳·波蒂尔",
    "Charley Hull": "查莉·赫尔",
    "Mao Saigo": "西乡真央",
    "Minjee Lee": "李旻智",
    "Rio Takeda": "竹田丽央",
    "Angel Yin": "殷小雯/安吉尔·殷",
    "Maja Stark": "玛雅·斯塔克",
    "Lauren Coughlin": "劳伦·考夫林",
    "Yuka Saso": "笹生优花",
    "Brooke Henderson": "布鲁克·亨德森",
    "Brooke M. Henderson": "布鲁克·亨德森",
    "Hye-Jin Choi": "崔慧珍",
    "Hye Jin Choi": "崔慧珍",
    "Sei Young Kim": "金世煐",
    "A Lim Kim": "金阿林",
    "Ina Yoon": "尹伊娜",
    "Nasa Hataoka": "畑冈奈纱",
    "Chisato Iwai": "岩井千怜",
    "Akie Iwai": "岩井明爱",
    "Linn Grant": "林恩·格兰特",
    "Esther Henseleit": "埃丝特·亨塞莱特",
    "Yan Liu": "刘艳",
    "Miranda Wang": "王馨迎",
    "Ruixin Liu": "刘瑞欣",
    "Mary Liu": "刘依一",
    "Weiwei Zhang": "张维维",
    "Yu Liu": "刘钰",
    "Yujie Liu": "刘宇婕",
    "Michelle Zhang": "张雅惠",
    "Yijia Ren": "任怡嘉",
    "Liqi Zeng": "曾莉棋",
    "Ying Xu": "许赢",
    "Shuying Li": "李淑瑛",
    "Yuli Shi": "石昱莉",
    "Zixuan Wang": "王子璇",
    "Shiyuan Zhou": "周诗媛",
    "Yuting Shi": "石昱婷",
    "Yuai Ji": "纪钰爱",
    "Haruka Morita": "鲁婉遥",
    "Xiaowen Yin": "殷小雯",
    "Xiang Sui": "隋响",
    "Yahui Zhang": "张雅惠",
    "Runzhi Pang": "庞润芝",
    "Muni He": "何沐妮",
    "Xiyu Lin": "林希妤",
    "Jing Yan": "阎菁",
    "Xinyu Liu": "刘心语",
    "Yue Zhang": "张玥",
    "Siyun Liu": "刘思芸",
    "Wenbo Liu": "刘文博",
    "Xinyi Wang": "王心怡",
    "Zhiying Lin": "林芊惠",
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


def fetch_text(url: str) -> str | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.read().decode("utf-8", errors="ignore")
    except Exception as exc:
        print(f"[WARN] Failed to fetch {url}: {exc}", file=sys.stderr)
        return None


def parse_owgr_row(row: dict, zh_map: dict[str, str]) -> dict | None:
    rank = int(row.get("rank") or 0)
    last_rank = int(row.get("lastWeekRank") or rank)
    player_obj = row.get("player") or {}
    full_name = (player_obj.get("fullName") or "").strip()
    if not rank or not full_name:
        return None

    country_obj = player_obj.get("country") or {}
    country_code = (
        country_obj.get("iocCode")
        or country_obj.get("code3")
        or normalize_country(country_obj.get("name") or "")
    )
    c_name = (country_obj.get("name") or "").lower()
    if c_name == "england":
        country_code = "ENG"
    elif c_name == "northern ireland":
        country_code = "NIR"
    elif c_name == "scotland":
        country_code = "SCO"
    elif c_name == "wales":
        country_code = "WAL"

    pts_avg = row.get("pointsAverage")
    pts_str = f"{float(pts_avg):.2f}" if isinstance(pts_avg, (int, float)) else None

    diff = last_rank - rank
    if diff > 0:
        change_str = f"▲{diff}"
    elif diff < 0:
        change_str = f"▼{abs(diff)}"
    else:
        change_str = "-"

    entry: dict = {
        "rank": rank,
        "player": full_name,
        "country": country_code,
    }
    if zh_map.get(full_name):
        entry["playerZh"] = zh_map[full_name]
    if pts_str:
        entry["points"] = pts_str
    entry["change"] = change_str
    return entry


def sync_owgr_men_rankings(data: dict) -> bool:
    owgr = fetch_json(OWGR_API)
    if not owgr or not owgr.get("rankingsList"):
        return False

    existing_zh = {
        item.get("player", ""): item.get("playerZh", "")
        for item in (data.get("menWorldRanking", []) + data.get("menChinaOutsideTop100", []))
        if item.get("playerZh")
    }
    zh_map = {**KNOWN_ZH_NAMES, **existing_zh}

    updated_list = []
    top100_names = set()
    for row in owgr["rankingsList"][:100]:
        entry = parse_owgr_row(row, zh_map)
        if entry:
            updated_list.append(entry)
            top100_names.add(entry["player"].lower())

    # Also pull ALL officially ranked Chinese men players beyond #100 (countryId=45, points > 0)
    chn_outside = []
    owgr_chn = fetch_json(OWGR_CHINA_API)
    if owgr_chn and owgr_chn.get("rankingsList"):
        for row in owgr_chn["rankingsList"]:
            rank = int(row.get("rank") or 0)
            pts = row.get("pointsAverage") or 0
            if rank <= 100 or not isinstance(pts, (int, float)) or pts <= 0:
                continue
            entry = parse_owgr_row(row, zh_map)
            if entry and entry["player"].lower() not in top100_names:
                entry["country"] = "CHN"
                chn_outside.append(entry)

    if len(updated_list) >= 50:
        data["menWorldRanking"] = updated_list
        if chn_outside:
            data["menChinaOutsideTop100"] = chn_outside
        myt = datetime.timezone(datetime.timedelta(hours=8))
        today_str = datetime.datetime.now(myt).strftime("%Y-%m-%d")
        data["menRankingAsOf"] = f"{today_str} (OWGR 官方实时同步)"
        print(f"[OK] OWGR Men synced: Top {len(updated_list)} + {len(chn_outside)} CHN outside Top 100")
        return True
    return False


def sync_wwgr_women_rankings(data: dict) -> bool:
    landing = fetch_text(WWGR_RANKINGS_URL)
    if not landing:
        return False
    m = re.search(r"/reports/weekrankings\?weekId=(\d+)", landing)
    if not m:
        print("[WARN] Could not find WWGR weekId on wwgr.net", file=sys.stderr)
        return False
    week_id = m.group(1)
    csv_txt = fetch_text(WWGR_CSV_TEMPLATE.format(week_id=week_id))
    if not csv_txt:
        return False

    existing_zh = {
        item.get("player", ""): item.get("playerZh", "")
        for item in (data.get("womenWorldRanking", []) + data.get("womenChinaOutsideTop100", []))
        if item.get("playerZh")
    }
    zh_map = {**KNOWN_ZH_NAMES, **existing_zh}

    lines = csv_txt.splitlines()
    as_of_date = ""
    if lines:
        dm = re.search(r"as of\s+(\d{1,2})/(\d{1,2})/(\d{4})", lines[0], re.I)
        if dm:
            as_of_date = f"{dm.group(3)}-{int(dm.group(1)):02d}-{int(dm.group(2)):02d}"

    # Find CSV header line starting with Week,WwgrId,Rank
    start_idx = 0
    for idx, line in enumerate(lines[:5]):
        if line.strip().lower().startswith("week,"):
            start_idx = idx
            break

    reader = csv.DictReader(io.StringIO("\n".join(lines[start_idx:])))
    top100 = []
    chn_outside = []
    for row in reader:
        try:
            rank = int((row.get("Rank") or "0").strip())
        except ValueError:
            continue
        name = (row.get("Name") or "").strip()
        country = normalize_country(row.get("Country") or "")
        if not rank or not name:
            continue

        avg_raw = (row.get("AveragePoints") or "").strip()
        try:
            pts_str = f"{float(avg_raw):.2f}" if avg_raw else None
        except ValueError:
            pts_str = None

        wc_raw = (row.get("WeekChange") or "0").strip()
        try:
            wc = int(wc_raw)
        except ValueError:
            wc = 0
        change_str = f"▲{wc}" if wc > 0 else (f"▼{abs(wc)}" if wc < 0 else "-")

        entry: dict = {
            "rank": rank,
            "player": name,
            "country": country,
        }
        if zh_map.get(name):
            entry["playerZh"] = zh_map[name]
        if pts_str:
            entry["points"] = pts_str
        entry["change"] = change_str

        if rank <= 100:
            top100.append(entry)
        elif country == "CHN":
            chn_outside.append(entry)

    if len(top100) >= 50:
        data["womenWorldRanking"] = top100
        data["womenChinaOutsideTop100"] = chn_outside
        myt = datetime.timezone(datetime.timedelta(hours=8))
        date_label = as_of_date or datetime.datetime.now(myt).strftime("%Y-%m-%d")
        data["womenRankingAsOf"] = f"{date_label} (Rolex WWGR 官方实时同步)"
        print(f"[OK] WWGR Women synced: Top {len(top100)} + {len(chn_outside)} CHN outside Top 100")
        return True
    return False


def main() -> int:
    if not RANKINGS_JSON_PATH.exists():
        print(f"[ERR] Missing {RANKINGS_JSON_PATH}", file=sys.stderr)
        return 1

    data = json.loads(RANKINGS_JSON_PATH.read_text(encoding="utf-8"))
    failed = []

    for tour in data.get("tours", []):
        url = TOUR_ENDPOINTS.get(tour["id"])
        if not url:
            continue
        espn = fetch_json(url)
        if not espn:
            failed.append(tour["id"])
        else:
            sync_tour_events(tour, espn)

    if not sync_owgr_men_rankings(data):
        failed.append("OWGR")
    if not sync_wwgr_women_rankings(data):
        failed.append("WWGR")

    if failed:
        print("[ERROR] Ranking feed failed, retained previous snapshot:", failed, file=sys.stderr)
        return 1
    sync_tgl(data, fetch_text)
    myt = datetime.timezone(datetime.timedelta(hours=8))
    data["updatedAt"] = datetime.datetime.now(myt).strftime("%Y-%m-%d %H:%M MYT")
    RANKINGS_JSON_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"[OK] Updated live leaderboards, OWGR rankings & events in {RANKINGS_JSON_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
