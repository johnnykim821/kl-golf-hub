#!/usr/bin/env python3
"""
KL Fairway Golf Player Profiles, Headshots & Weekly WITB Auto-Updater
- Scans src/data/rankings.json for all ranked Men's Top 30, Women's Top 15,
  Tour Standings stars, and top Live Tournament leaders.
- Immediately downloads & optimizes local PNG headshots into public/players/<slug>.png
  for any newly ranked player (100% China no-VPN local delivery!).
- Weekly (every Monday) & for any newly ranked player lacking WITB (or via --sync-witb):
  1) Checks live WITB RSS articles (Golf Monthly, Golf.com, National Club Golfer) for
     fresh tournament-winner / pro WITB updates (optionally structured via local Ollama).
  2) Parses pgaclubtracker.com structured 5-column WITB tables (Club | Brand | Model | Loft | Shaft)
     with strict date comparison (NEVER overwrites a newer curated/synced WITB with older data!).
- Optionally enriches new players' Chinese bios & play styles with local Ollama
  (--use-ollama --model qwen3.5:9b).
- Pure Python stdlib (zero third-party pip dependencies).
"""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import datetime
import email.utils
import html
import json
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.parse
import xml.etree.ElementTree as ET
import urllib.request
from pathlib import Path

from content_quality import parse_bag

ROOT_DIR = Path(__file__).resolve().parent.parent
RANKINGS_JSON_PATH = ROOT_DIR / "src" / "data" / "rankings.json"
CURATED_TS_PATH = ROOT_DIR / "src" / "data" / "playerProfiles.ts"
DYNAMIC_JSON_PATH = ROOT_DIR / "src" / "data" / "playerProfilesDynamic.json"
PLAYERS_IMG_DIR = ROOT_DIR / "public" / "players"

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

WITB_RSS_FEEDS = [
    "https://www.golfmonthly.com/feeds/all",
    "https://www.golfwrx.com/feed/",
    "https://golf.com/feed/",
    "https://www.nationalclubgolfer.com/feed/",
]

COUNTRY_CODE_TO_ZH = {
    "USA": "美国",
    "NIR": "北爱尔兰",
    "ENG": "英格兰",
    "SCO": "苏格兰",
    "WAL": "威尔士",
    "IRL": "爱尔兰",
    "ESP": "西班牙",
    "NOR": "挪威",
    "SWE": "瑞典",
    "KOR": "韩国",
    "THA": "泰国",
    "JPN": "日本",
    "CHN": "中国",
    "AUS": "澳大利亚",
    "CAN": "加拿大",
    "MEX": "墨西哥",
    "RSA": "南非",
    "CHI": "智利",
    "AUT": "奥地利",
    "FRA": "法国",
    "GER": "德国",
    "ITA": "意大利",
    "DEN": "丹麦",
    "NZL": "新西兰",
    "ARG": "阿根廷",
    "COL": "哥伦比亚",
    "BEL": "比利时",
    "NED": "荷兰",
    "TPE": "中国台北",
    "MAS": "马来西亚",
    "IND": "印度",
    "VEN": "委内瑞拉",
    "FIN": "芬兰",
    "POL": "波兰",
    "PHI": "菲律宾",
    "SUI": "瑞士",
}

KNOWN_ALIAS_SLUGS = {
    "brooke m henderson": "brooke-henderson",
    "j j spaun": "jj-spaun",
    "jj spaun": "jj-spaun",
    "atthaya thitikul": "jeeno-thitikul",
    "hae ran ryu": "haeran-ryu",
    "hye jin choi": "hye-jin-choi",
    "hyo joo kim": "hyo-joo-kim",
    "si woo kim": "si-woo-kim",
    "sei young kim": "sei-young-kim",
    "matthew fitzpatrick": "matt-fitzpatrick",
    "eugenio lopez chacarra": "eugenio-chacarra",
    "ludvig aberg": "ludvig-aberg",
    "joaquin niemann": "joaquin-niemann",
}

CLUB_CATEGORY_ZH = {
    "driver": "一号木",
    "mini driver": "迷你一号木",
    "3-wood": "3号木",
    "3 wood": "3号木",
    "4-wood": "4号木",
    "5-wood": "5号木",
    "5 wood": "5号木",
    "7-wood": "7号木",
    "7 wood": "7号木",
    "9-wood": "9号木",
    "fairway wood": "球道木",
    "fairway woods": "球道木",
    "hybrid": "铁木杆",
    "utility": "长铁",
    "utility iron": "长铁",
    "iron": "铁杆组",
    "irons": "铁杆组",
    "wedge": "挖起杆",
    "wedges": "挖起杆",
    "putter": "推杆",
    "grip": "握把",
    "grips": "握把",
    "ball": "用球",
    "golf ball": "用球",
}


def strip_accents(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text or "")
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


def clean_player_name(raw: str) -> str:
    s = re.sub(r"\([^)]*\)", "", raw or "")
    s = re.sub(r"（[^）]*）", "", s)
    return s.strip()


def extract_paren_zh(raw: str) -> str:
    m = re.search(r"[（(]([^)）]+)[)）]", raw or "")
    return m.group(1).strip() if m else ""


def to_slug(name_en: str) -> str:
    norm = re.sub(r"[^a-z0-9]+", " ", strip_accents(clean_player_name(name_en)).lower()).strip()
    if norm in KNOWN_ALIAS_SLUGS:
        return KNOWN_ALIAS_SLUGS[norm]
    return re.sub(r"\s+", "-", norm)


def feet_inches_to_cm(raw: str) -> str:
    if not raw:
        return ""
    m = re.search(r"(\d+)\s*'\s*(\d+)", raw)
    if not m:
        return raw.strip()
    inches = int(m.group(1)) * 12 + int(m.group(2))
    return f"{round(inches * 2.54)} cm"


def fetch_text(url: str, timeout: int = 10) -> str | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read().decode("utf-8", "ignore")
    except Exception as exc:
        print(f"[WARN] Fetch failed ({url}): {exc}", file=sys.stderr)
        return None


def fetch_json(url: str, timeout: int = 10) -> dict | None:
    txt = fetch_text(url, timeout=timeout)
    if not txt:
        return None
    try:
        return json.loads(txt)
    except Exception:
        return None


def download_headshot(url: str, dest: Path) -> bool:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = resp.read()
            if len(raw) < 2000:
                return False
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(raw)
            if shutil.which("sips"):
                subprocess.run(
                    ["sips", "-Z", "280", str(dest)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    check=False,
                )
            return True
    except Exception:
        return False


def load_curated_meta() -> dict[str, str]:
    """Returns {slug: witbAsOf} for all curated players in playerProfiles.ts."""
    if not CURATED_TS_PATH.exists():
        return {}
    text = CURATED_TS_PATH.read_text(encoding="utf-8")
    result: dict[str, str] = {}
    blocks = re.split(r"\{\s*\n\s*slug:\s*'", text)
    for blk in blocks[1:]:
        m_slug = re.match(r"([a-z0-9-]+)'", blk)
        if not m_slug:
            continue
        slug = m_slug.group(1)
        m_asof = re.search(r"witbAsOf:\s*'([^']+)'", blk)
        result[slug] = m_asof.group(1) if m_asof else "2026-01-01"
    return result


def lookup_espn_player(name_en: str) -> dict | None:
    q = urllib.parse.quote(name_en)
    search_url = f"https://site.web.api.espn.com/apis/common/v3/search?query={q}&limit=5&type=player&sport=golf"
    res = fetch_json(search_url, timeout=10)
    if not res:
        return None
    hit = next((it for it in (res.get("items") or []) if it.get("sport") == "golf"), None)
    if not hit or not hit.get("id"):
        return None

    espn_id = str(hit["id"])
    img_url = (hit.get("image") or {}).get("default") or (
        f"https://a.espncdn.com/i/headshots/golf/players/full/{espn_id}.png"
    )
    bio = fetch_json(f"https://sports.core.api.espn.com/v2/sports/golf/athletes/{espn_id}", timeout=10) or {}
    return {
        "espnId": espn_id,
        "displayName": hit.get("displayName") or name_en,
        "imageUrl": img_url,
        "dob": (bio.get("dateOfBirth") or "")[:10],
        "heightCm": feet_inches_to_cm(bio.get("displayHeight") or ""),
        "turnedPro": str(bio.get("turnedPro") or "").strip(),
    }


def map_club_category(raw_cat: str) -> str:
    low = raw_cat.strip().lower()
    if low in CLUB_CATEGORY_ZH:
        return CLUB_CATEGORY_ZH[low]
    for key, zh in CLUB_CATEGORY_ZH.items():
        if key in low:
            return zh
    return raw_cat.strip() or "球杆"


def parse_human_date_to_iso(raw_date: str) -> str:
    raw = (raw_date or "").strip()
    if not raw:
        return ""
    # Try "Jun 29, 2026" / "December 6, 2026"
    for fmt in ("%b %d, %Y", "%B %d, %Y", "%Y-%m-%d"):
        try:
            return datetime.datetime.strptime(raw, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    # Try RFC 2822 RSS pubDate
    try:
        dt = email.utils.parsedate_to_datetime(raw)
        if dt:
            return dt.strftime("%Y-%m-%d")
    except Exception:
        pass
    return ""


PGACLUBTRACKER_SLUG_ALIASES = {
    "marty-dou-zecheng": "zecheng-dou",
    "yechun-carl-yuan": "carl-yuan",
    "wu-ashun": "ashun-wu",
    "ding-wenyi": "wenyi-ding",
    "zhou-yanhan": "yanhan-zhou",
    "lin-yuxin": "yuxin-lin",
    "zheng-sampson-yunhe": "sampson-zheng",
    "brooke-m-henderson": "brooke-henderson",
    "hyojoo-kim": "hyo-joo-kim",
    "haeran-ryu": "hae-ran-ryu",
    "aki-iwai": "akie-iwai",
    "j-j-spaun": "jj-spaun",
    "j-t-poston": "jt-poston",
}


# Public tour names differ from the long forms in the ranking feed.
BAG_NAMES = {
    "benjamin-james": "ben-james",
    "nicolas-echavarria": "nico-echavarria",
    "john-keefer": "johnny-keefer",
}


def tracker_key(name):
    return re.sub(r"[^a-z0-9]+", "-", strip_accents(clean_player_name(name)).lower().replace("ø", "o")).strip("-")


def tracker_directory():
    # The player selector covers more people than the site's XML sitemap.
    page = fetch_text("https://www.pgaclubtracker.com/players") or ""
    directory = {}
    for slug, name in re.findall(
        r"""<option\s+value=["']/?players/([a-z0-9-]+)-witb-whats-in-the-bag["'][^>]*>([^<]+)""", page, re.I
    ):
        directory[tracker_key(html.unescape(name))] = slug
        directory[slug] = slug
    return directory


def fetch_pgaclubtracker_witb(slug_part: str) -> tuple[str, list[dict]] | None:
    url = f"https://www.pgaclubtracker.com/players/{slug_part}-witb-whats-in-the-bag"
    page = fetch_text(url, timeout=9)
    if not page:
        return None

    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S | re.I)
    if not rows:
        return None

    in_bag_table = False
    in_date_table = False
    bag_items: list[dict] = []
    latest_date = ""

    for row in rows:
        cells = [
            html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c))).strip()
            for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S | re.I)
        ]
        if not cells:
            continue
        header_sig = [c.lower() for c in cells]
        if len(cells) >= 5 and header_sig[0] == "club" and "shaft" in header_sig[-1]:
            in_bag_table = True
            in_date_table = False
            continue
        if len(cells) >= 2 and header_sig[0] == "date" and "driver" in header_sig[1]:
            in_bag_table = False
            in_date_table = True
            continue

        if in_bag_table and len(cells) >= 3:
            raw_cat, brand, model = cells[0], cells[1], cells[2]
            loft = cells[3] if len(cells) > 3 else ""
            shaft = cells[4] if len(cells) > 4 else ""
            if raw_cat.lower() == "grip":
                continue  # keep bag focused on clubs + ball
            cat_zh = map_club_category(raw_cat)
            club_parts = [p for p in [brand, model] if p]
            club_str = " ".join(club_parts).strip()
            if loft:
                clean_loft = loft.replace("degrees", "°").replace("degree", "°").strip()
                club_str = f"{club_str} ({clean_loft})" if club_str else clean_loft
            if club_str:
                item: dict = {"category": cat_zh, "club": club_str}
                if shaft:
                    item["shaft"] = shaft
                bag_items.append(item)
        elif in_date_table and not latest_date and cells:
            iso = parse_human_date_to_iso(cells[0])
            if iso:
                latest_date = iso
            in_date_table = False

    if len(bag_items) < 3:
        return None
    return (latest_date, bag_items) if latest_date else None


def archive_candidates():
    """Only use links actually listed by the publisher, newest index pages first."""
    root = fetch_text('https://golfwrx.com/wp-sitemap.xml') or ''
    pages = re.findall(r'<loc>(https://golfwrx.com/wp-sitemap-posts-post-\d+\.xml)</loc>', root)
    candidates = {}
    for page in reversed(pages[-3:]):
        xml = fetch_text(page) or ''
        for url, key in reversed(re.findall(
            r'<loc>(https://golfwrx.com/\d+/([a-z0-9-]+?)-(?:winning-)?witb-20\d\d-[a-z0-9-]+/)</loc>', xml
        )):
            candidates.setdefault(key, url)
    return candidates


def read_archive(key, url):
    page = fetch_text(url) or ''
    title = re.search(r'<h1[^>]*>(.*?)</h1>', page, re.S)
    date = re.search(r'itemprop="datePublished" datetime="(\d{4}-\d{2}-\d{2})"', page)
    body = re.search(r'id="mvp-content-main"[^>]*>(.*?)<!--mvp-content-main-->', page, re.S)
    if not (title and date and body):
        return None
    headline = tracker_key(html.unescape(re.sub('<[^>]*>', '', title[1])))
    if not re.match(rf'^{re.escape(key)}-(?:s-)?(?:winning-)?witb\b', headline):
        return None
    # Bound the extraction to the first article, excluding related players below it.
    text = html.unescape(re.sub(r'<[^>]+>', ' ', body[1]))
    text = re.sub(r'\s+', ' ', text).replace(' :', ':')
    items = parse_bag(text)
    as_of = parse_human_date_to_iso(date[1])
    if as_of and len(items) >= 4 and items[0]['category'] == '一号木':
        return as_of, items
    return None


def fetch_rss_witb_articles() -> list[dict]:
    found = []
    for feed_url in WITB_RSS_FEEDS:
        try:
            root = ET.fromstring(fetch_text(feed_url, timeout=12) or "")
        except ET.ParseError:
            continue
        for item in root.findall(".//item")[:35]:
            title = html.unescape(item.findtext("title") or "").strip()
            if not re.search(r"\bWITB\b|What.?s In The Bag|Winning Bag", title, re.I):
                continue
            published = parse_human_date_to_iso(item.findtext("pubDate") or "")
            body = item.findtext("{http://purl.org/rss/1.0/modules/content/}encoded") or item.findtext("description") or ""
            plain = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", body))).strip()
            if len(plain) > 120 and published:
                found.append({"title": title, "date": published, "text": plain[:3200]})
    return sorted(found, key=lambda a: a["date"], reverse=True)


def extract_witb_from_article_with_ollama(
    model: str,
    player_name: str,
    article_text: str,
) -> list[dict] | None:
    prompt = (
        f"从以下关于职业高尔夫球手 {player_name} 的最新球包(WITB)英文报道中，提取完整球杆与杆身列表。\n"
        "严格输出 JSON 数组（不要 markdown 代码块），每项格式："
        '{"category":"一号木/3号木/5号木/7号木/铁木杆/长铁/铁杆组/挖起杆/推杆/用球","club":"品牌型号与角度","shaft":"杆身型号与硬度(无则省略)"}。\n'
        f"报道正文：{article_text[:2400]}"
    )
    payload = json.dumps(
        {
            "model": model,
            "prompt": prompt,
            "stream": False,
            "think": False,
            "options": {"temperature": 0.15},
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "http://127.0.0.1:11434/api/generate",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=50) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            raw_text = (body.get("response") or "").strip()
            m = re.search(r"\[[\s\S]*\]", raw_text)
            if not m:
                return None
            parsed = json.loads(m.group(0))
            if isinstance(parsed, list) and len(parsed) >= 4:
                clean_list = []
                for it in parsed:
                    if isinstance(it, dict) and it.get("category") and it.get("club"):
                        row = {
                            "category": str(it["category"]).strip(),
                            "club": str(it["club"]).strip(),
                        }
                        if it.get("shaft"):
                            row["shaft"] = str(it["shaft"]).strip()
                        clean_list.append(row)
                if len(clean_list) >= 4:
                    return clean_list
    except Exception as exc:
        print(f"[WARN] Ollama WITB parse skipped for {player_name}: {exc}", file=sys.stderr)
    return None


def generate_chinese_bio_with_ollama(
    model: str,
    name_en: str,
    name_zh: str,
    country_zh: str,
    tour: str,
    recent_form: str,
) -> dict | None:
    prompt = (
        f"你是一位资深高尔夫中文体育编辑。请为职业高尔夫球手 {name_en}（中文名：{name_zh or '请给出常用中文译名'}，"
        f"国籍：{country_zh}，巡回赛：{tour}，近期动态：{recent_form or '活跃于国际职业巡回赛'}）"
        "输出严格 JSON（不要 markdown 代码块，不要多余解释），字段如下：\n"
        '{"nameZh": "标准中文译名", "playStyle": "15-28字球风特点", '
        '"bioZh": "70-110字客观真实的中文高尔夫球星介绍", "tags": ["标签1", "标签2", "标签3"]}'
    )
    payload = json.dumps(
        {
            "model": model,
            "prompt": prompt,
            "stream": False,
            "think": False,
            "options": {"temperature": 0.35},
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "http://127.0.0.1:11434/api/generate",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            raw_text = (body.get("response") or "").strip()
            m = re.search(r"\{[\s\S]*\}", raw_text)
            if not m:
                return None
            parsed = json.loads(m.group(0))
            if isinstance(parsed, dict) and parsed.get("bioZh"):
                return parsed
    except Exception as exc:
        print(f"[WARN] Ollama bio generation skipped for {name_en}: {exc}", file=sys.stderr)
    return None


def collect_ranked_players(rankings: dict) -> dict[str, dict]:
    """Collects every ranked player & computes fresh ranking/tournament form notes."""
    players: dict[str, dict] = {}

    def ensure(name_raw: str, country: str, tour: str, name_zh: str = "") -> dict:
        clean_en = clean_player_name(name_raw)
        slug = to_slug(clean_en)
        if slug not in players:
            players[slug] = {
                "slug": slug,
                "nameEn": clean_en,
                "nameZh": name_zh or extract_paren_zh(name_raw),
                "country": (country or "").upper(),
                "tour": tour,
                "formNotes": [],
            }
        else:
            if name_zh and not players[slug]["nameZh"]:
                players[slug]["nameZh"] = name_zh
            if country and not players[slug]["country"]:
                players[slug]["country"] = country.upper()
        return players[slug]

    for row in rankings.get("menWorldRanking") or []:
        p = ensure(row.get("player", ""), row.get("country", ""), "PGA Tour", row.get("playerZh", ""))
        p["formNotes"].append(f"男子世界排名 OWGR #{row.get('rank')}")
        p["menRank"] = int(row.get("rank") or 9999)

    for row in rankings.get("menChinaOutsideTop100") or []:
        p = ensure(row.get("player", ""), row.get("country", "CHN"), "国际职业巡回赛 / 中巡赛", row.get("playerZh", ""))
        p["formNotes"].append(f"男子世界排名 OWGR #{row.get('rank')}（中国球手）")
        p["menRank"] = int(row.get("rank") or 9999)

    for row in rankings.get("womenWorldRanking") or []:
        p = ensure(row.get("player", ""), row.get("country", ""), "LPGA Tour", row.get("playerZh", ""))
        pts = f"（{row.get('points')}分）" if row.get("points") else ""
        p["formNotes"].append(f"女子世界排名 Rolex #{row.get('rank')}{pts}")
        p["womenRank"] = int(row.get("rank") or 9999)

    for row in rankings.get("womenChinaOutsideTop100") or []:
        p = ensure(row.get("player", ""), row.get("country", "CHN"), "LPGA / 女子中巡", row.get("playerZh", ""))
        pts = f"（{row.get('points')}分）" if row.get("points") else ""
        p["formNotes"].append(f"女子世界排名 Rolex #{row.get('rank')}{pts}（中国球手）")
        p["womenRank"] = int(row.get("rank") or 9999)

    for tour in rankings.get("tours") or []:
        tid = tour.get("id", "")
        if tid in ("GTOUR", "WGTOUR"):
            continue
        tour_en = tour.get("nameEn") or tid
        for s in tour.get("standings") or []:
            p = ensure(s.get("player", ""), s.get("country", ""), tour_en)
            note = f"{tour.get('nameZh', tour_en)} 积分榜 #{s.get('rank')}"
            if s.get("points"):
                note += f"（{s.get('points')}）"
            p["formNotes"].append(note)

        for board in (tour.get("liveTournaments") or [])[:2]:
            b_state = board.get("state", "")
            b_name = board.get("nameZh") or board.get("nameEn") or ""
            for ldr in (board.get("leaders") or [])[:5]:
                p = ensure(ldr.get("player", ""), ldr.get("country", ""), tour_en)
                verb = "完赛" if b_state == "FINAL" else "暂列"
                p["formNotes"].append(f"{b_name} {verb} {ldr.get('pos')} ({ldr.get('total')})")

    # Keep the same profile and photo when a TGL player drops out of the world top 100.
    for roster, tour in (("tglRoster", "PGA Tour / TGL"), ("wtglRoster", "LPGA Tour / WTGL")):
        for members in rankings.get(roster, {}).get("teams", {}).values():
            for member in members:
                ensure(member["name"], member["country"], tour)
    return players


def main() -> int:
    parser = argparse.ArgumentParser(description="Auto-sync golf player profiles, headshots & weekly WITB")
    parser.add_argument("--use-ollama", action="store_true", help="Use local Ollama for Chinese bios & RSS WITB parsing")
    parser.add_argument("--model", default="qwen3.5:9b", help="Ollama model name")
    parser.add_argument("--force", action="store_true", help="Force refresh ESPN bios even if not Monday")
    parser.add_argument("--sync-witb", action="store_true", help="Force run weekly WITB check today")
    parser.add_argument("--backfill-bags", action="store_true", help="Look up missing bags in the public archive")
    args = parser.parse_args()

    if not RANKINGS_JSON_PATH.exists():
        print("[ERROR] rankings.json not found.", file=sys.stderr)
        return 1

    rankings = json.loads(RANKINGS_JSON_PATH.read_text(encoding="utf-8"))
    curated_meta = load_curated_meta()

    if DYNAMIC_JSON_PATH.exists():
        dynamic_doc = json.loads(DYNAMIC_JSON_PATH.read_text(encoding="utf-8"))
    else:
        dynamic_doc = {"updatedAt": "", "profiles": {}}

    profiles_map: dict[str, dict] = dynamic_doc.get("profiles") or {}

    myt = datetime.timezone(datetime.timedelta(hours=8))
    now_myt = datetime.datetime.now(myt)
    today_iso = now_myt.strftime("%Y-%m-%d")
    is_monday = now_myt.weekday() == 0
    run_witb_sweep = is_monday or args.sync_witb

    ranked_players = collect_ranked_players(rankings)
    rss_witb_articles = fetch_rss_witb_articles() if args.use_ollama else []

    changed = False
    downloaded_photos = 0
    ollama_enriched = 0
    witb_updated = 0

    # Pre-fetch ESPN bios & headshots concurrently for newly ranked players so 400+ players sync fast!
    espn_tasks: list[tuple[str, str, Path, bool]] = []
    for slug, info in ranked_players.items():
        if not slug:
            continue
        existing = profiles_map.get(slug) or {}
        is_curated = slug in curated_meta
        local_img = PLAYERS_IMG_DIR / f"{slug}.png"
        has_local = local_img.exists() and local_img.stat().st_size > 2000
        already_synced_today = existing.get("lastSynced") == today_iso
        need_espn = (
            args.force
            or (not is_curated and not existing)
            or (not has_local and not already_synced_today and (is_monday or not existing))
            or (is_monday and not already_synced_today)
        )
        if need_espn:
            espn_tasks.append((slug, info["nameEn"], local_img, (not has_local or args.force)))

    espn_results: dict[str, tuple[dict | None, bool]] = {}
    if espn_tasks:
        print(f"[INFO] Fetching ESPN profiles & headshots for {len(espn_tasks)} players concurrently...")
        def _fetch_one(task: tuple[str, str, Path, bool]) -> tuple[str, dict | None, bool]:
            t_slug, t_name, t_img, t_dl = task
            data_out = lookup_espn_player(t_name)
            dl_ok = False
            if data_out and data_out.get("imageUrl") and t_dl:
                dl_ok = download_headshot(data_out["imageUrl"], t_img)
            return t_slug, data_out, dl_ok

        with ThreadPoolExecutor(max_workers=10) as pool:
            futs = [pool.submit(_fetch_one, t) for t in espn_tasks]
            for fut in as_completed(futs):
                try:
                    r_slug, r_data, r_dl = fut.result()
                    espn_results[r_slug] = (r_data, r_dl)
                    if r_dl:
                        downloaded_photos += 1
                except Exception:
                    pass

    # Resolve exact names against the source index before making any player requests.
    directory = tracker_directory()
    tracker_tasks = {}
    missing = set()
    for slug, info in ranked_players.items():
        rank = int(info.get("menRank") or 9999)
        priority = (rank <= 100 or (info.get("country") == "CHN" and rank <= 800)
                    or (slug in curated_meta and not info.get("womenRank")))
        if not priority:
            continue
        if slug not in curated_meta and not profiles_map.get(slug, {}).get("witb"):
            missing.add(slug)
        if run_witb_sweep or slug in missing:
            key = tracker_key(info["nameEn"])
            source = directory.get(key) or directory.get(PGACLUBTRACKER_SLUG_ALIASES.get(key)) or directory.get(BAG_NAMES.get(key))
            if source:
                tracker_tasks[slug] = source

    tracker_results = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = {pool.submit(fetch_pgaclubtracker_witb, source): source for source in set(tracker_tasks.values())}
        for job in as_completed(jobs):
            tracker_results[jobs[job]] = job.result()
    errors = sum(not result for result in tracker_results.values())
    archives = {}
    if missing and (args.backfill_bags or run_witb_sweep):
        candidates = archive_candidates()
        if not candidates:
            errors += 1
            print("[ERROR] No GolfWRX archive index.", file=sys.stderr)
        with ThreadPoolExecutor(max_workers=3) as pool:
            jobs = {}
            for slug in sorted(missing):
                key = tracker_key(ranked_players[slug]["nameEn"])
                key = BAG_NAMES.get(key, key)
                if key in candidates:
                    jobs[pool.submit(read_archive, key, candidates[key])] = slug
            for job in as_completed(jobs):
                result = job.result()
                if result:
                    archives[jobs[job]] = result
        print(f"[INFO] Verified {len(archives)} of {len(jobs)} archived WITB candidates.")
    print(f"[INFO] WITB directory matches {len(tracker_tasks)}, invalid pages {errors}, RSS articles {len(rss_witb_articles)}")

    for slug, info in ranked_players.items():
        if not slug:
            continue
        existing = profiles_map.get(slug) or {}
        is_curated = slug in curated_meta
        curated_witb_asof = curated_meta.get(slug, "")
        local_img = PLAYERS_IMG_DIR / f"{slug}.png"
        has_local = local_img.exists() and local_img.stat().st_size > 2000

        dedup_notes: list[str] = []
        for n in info["formNotes"]:
            if n and n not in dedup_notes:
                dedup_notes.append(n)
        recent_form_zh = " · ".join(dedup_notes[:3])

        need_espn = slug in espn_results
        espn_data = espn_results[slug][0] if need_espn else None
        if need_espn and espn_results[slug][1]:
            has_local = True

        country_code = info["country"] or existing.get("country") or ""
        country_zh = COUNTRY_CODE_TO_ZH.get(country_code, country_code or "国际球手")

        entry: dict = {
            "slug": slug,
            "nameEn": info["nameEn"],
            "nameZh": info["nameZh"] or existing.get("nameZh") or "",
            "country": country_code,
            "countryZh": country_zh,
            "tour": info["tour"] or existing.get("tour") or "国际职业巡回赛",
            "dob": (espn_data or {}).get("dob") or existing.get("dob") or "",
            "heightCm": (espn_data or {}).get("heightCm") or existing.get("heightCm") or "",
            "turnedPro": (espn_data or {}).get("turnedPro") or existing.get("turnedPro") or "",
            "recentFormZh": recent_form_zh,
            "hasLocalPhoto": has_local,
            "espnId": (espn_data or {}).get("espnId") or existing.get("espnId") or "",
            "lastSynced": today_iso if (need_espn or not existing.get("lastSynced")) else existing.get("lastSynced"),
        }

        # Preserve any previously synced dynamic WITB
        if existing.get("witb"):
            entry["witb"] = existing["witb"]
            entry["witbAsOf"] = existing.get("witbAsOf") or ""

        # Weekly WITB Sync (Men's Top 100, Women's Top 60, top China players & curated stars)
        baseline_witb_date = max(curated_witb_asof, entry.get("witbAsOf", ""))
        key = tracker_key(info["nameEn"])
        names = {key, BAG_NAMES.get(key, key)}
        matched_article = next((a for a in rss_witb_articles if any(
            name and re.search(rf"(?:^|-){re.escape(name)}-(?:s-)?(?:winning-)?witb(?:-|$)", tracker_key(a["title"]))
            for name in names)), None)
        if slug in archives and archives[slug][0] > baseline_witb_date:
            entry["witbAsOf"], entry["witb"] = archives[slug]
            baseline_witb_date = entry["witbAsOf"]
            witb_updated += 1
        if matched_article or slug in tracker_tasks:
            if (
                matched_article
                and args.use_ollama
                and (not baseline_witb_date or (matched_article["date"] and matched_article["date"] > baseline_witb_date))
            ):
                parsed_witb = parse_bag(matched_article["text"])
                if len(parsed_witb) < 4:
                    parsed_witb = extract_witb_from_article_with_ollama(
                        args.model, info["nameEn"], matched_article["text"]
                    )
                if parsed_witb:
                    entry["witb"] = parsed_witb
                    entry["witbAsOf"] = matched_article["date"] or today_iso
                    baseline_witb_date = entry["witbAsOf"]
                    witb_updated += 1

            # 2) Use pre-fetched pgaclubtracker.com structured 5-column table (strict anti-downgrade date guard!)
            tracker_res = tracker_results.get(tracker_tasks.get(slug))
            if tracker_res:
                tracker_date, tracker_items = tracker_res
                if (not is_curated and not entry.get("witb")) or (
                    tracker_date and tracker_date > baseline_witb_date
                ):
                    entry["witb"] = tracker_items
                    entry["witbAsOf"] = tracker_date or today_iso
                    witb_updated += 1

        if not is_curated:
            bio_zh = existing.get("bioZh") or ""
            play_style = existing.get("playStyle") or ""
            tags = existing.get("tags") or []

            if args.use_ollama and (not bio_zh or args.force):
                ai = generate_chinese_bio_with_ollama(
                    args.model,
                    entry["nameEn"],
                    entry["nameZh"],
                    country_zh,
                    entry["tour"],
                    recent_form_zh,
                )
                if ai:
                    if ai.get("nameZh") and not entry["nameZh"]:
                        entry["nameZh"] = str(ai["nameZh"]).strip()
                    bio_zh = str(ai.get("bioZh") or "").strip()
                    play_style = str(ai.get("playStyle") or "").strip()
                    if isinstance(ai.get("tags"), list) and ai["tags"]:
                        tags = [str(t).strip() for t in ai["tags"][:4] if str(t).strip()]
                    ollama_enriched += 1

            if not bio_zh:
                bio_zh = (
                    f"{entry['nameEn']} 是来自{country_zh}的职业高尔夫球手，目前征战 {entry['tour']}。"
                    + (f"最新排名与赛况：{recent_form_zh}。" if recent_form_zh else "")
                )
            if not tags:
                tags = [t for t in [country_zh, entry["tour"].split("/")[0].strip(), "榜单球星"] if t]

            entry["bioZh"] = bio_zh
            if play_style:
                entry["playStyle"] = play_style
            entry["tags"] = tags

        prev_cmp = {k: v for k, v in existing.items() if k != "lastSynced"}
        next_cmp = {k: v for k, v in entry.items() if k != "lastSynced"}
        if prev_cmp != next_cmp:
            profiles_map[slug] = entry
            changed = True
        elif not existing:
            profiles_map[slug] = entry
            changed = True

    if changed or not DYNAMIC_JSON_PATH.exists():
        dynamic_doc["updatedAt"] = now_myt.strftime("%Y-%m-%d %H:%M MYT")
        dynamic_doc["profiles"] = dict(sorted(profiles_map.items()))
        DYNAMIC_JSON_PATH.write_text(
            json.dumps(dynamic_doc, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(
            f"[OK] Player profiles synced ({len(profiles_map)} players, "
            f"{downloaded_photos} new photos, {witb_updated} WITB updated, "
            f"{ollama_enriched} Ollama bios) at {dynamic_doc['updatedAt']}"
        )
    else:
        print(f"[INFO] No verified changes among {len(ranked_players)} ranked player profiles.")

    uncovered = sum(not profiles_map.get(slug, {}).get("witb") for slug in missing)
    print(f"[INFO] WITB still unavailable for {uncovered} priority players. No placeholder equipment added.")
    if not directory or errors:
        print("[ERROR] WITB directory or listed player data unavailable.", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
