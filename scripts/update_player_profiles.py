#!/usr/bin/env python3
"""
KL Fairway Golf Player Profiles & Headshots Auto-Updater
- Scans src/data/rankings.json for all ranked Men's Top 15, Women's Top 15,
  Tour Standings stars, and top Live Tournament leaders.
- Immediately downloads & optimizes local PNG headshots into public/players/<slug>.png
  for any newly ranked player (100% China no-VPN local delivery!).
- Refreshes recent tournament form & ranking context on every run, and refreshes
  full ESPN athlete bios every Monday (or when --force is passed).
- Optionally enriches new players' Chinese bios & play styles with local Ollama
  (--use-ollama --model qwen3.5:9b).
- Pure Python stdlib (zero third-party pip dependencies).
"""

import argparse
import datetime
import json
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RANKINGS_JSON_PATH = ROOT_DIR / "src" / "data" / "rankings.json"
CURATED_TS_PATH = ROOT_DIR / "src" / "data" / "playerProfiles.ts"
DYNAMIC_JSON_PATH = ROOT_DIR / "src" / "data" / "playerProfilesDynamic.json"
PLAYERS_IMG_DIR = ROOT_DIR / "public" / "players"

USER_AGENT = "Mozilla/5.0 (compatible; KLFairwayBot/1.2; +https://github.com/johnnykim821/kl-golf-hub)"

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
}


def clean_player_name(raw: str) -> str:
    s = re.sub(r"\([^)]*\)", "", raw or "")
    s = re.sub(r"（[^）]*）", "", s)
    return s.strip()


def extract_paren_zh(raw: str) -> str:
    m = re.search(r"[（(]([^)）]+)[)）]", raw or "")
    return m.group(1).strip() if m else ""


def to_slug(name_en: str) -> str:
    norm = re.sub(r"[^a-z0-9]+", " ", clean_player_name(name_en).lower()).strip()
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


def fetch_json(url: str, timeout: int = 10) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"[WARN] Fetch failed ({url}): {exc}", file=sys.stderr)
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
            # Resize cleanly on macOS if sips is available to keep bundle lightweight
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


def load_curated_slugs() -> set[str]:
    if not CURATED_TS_PATH.exists():
        return set()
    text = CURATED_TS_PATH.read_text(encoding="utf-8")
    return set(re.findall(r"slug:\s*'([a-z0-9-]+)'", text))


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

    for row in rankings.get("womenWorldRanking") or []:
        p = ensure(row.get("player", ""), row.get("country", ""), "LPGA Tour", row.get("playerZh", ""))
        pts = f"（{row.get('points')}分）" if row.get("points") else ""
        p["formNotes"].append(f"女子世界排名 Rolex #{row.get('rank')}{pts}")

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

        # Capture top-5 live/latest tournament form!
        for board in (tour.get("liveTournaments") or [])[:2]:
            b_state = board.get("state", "")
            b_name = board.get("nameZh") or board.get("nameEn") or ""
            for ldr in (board.get("leaders") or [])[:5]:
                p = ensure(ldr.get("player", ""), ldr.get("country", ""), tour_en)
                verb = "完赛" if b_state == "FINAL" else "暂列"
                p["formNotes"].append(f"{b_name} {verb} {ldr.get('pos')} ({ldr.get('total')})")

    return players


def main() -> int:
    parser = argparse.ArgumentParser(description="Auto-sync golf player profiles & local headshots")
    parser.add_argument("--use-ollama", action="store_true", help="Use local Ollama for Chinese bios")
    parser.add_argument("--model", default="qwen3.5:9b", help="Ollama model name")
    parser.add_argument("--force", action="store_true", help="Force refresh ESPN bios even if not Monday")
    args = parser.parse_args()

    if not RANKINGS_JSON_PATH.exists():
        print("[ERROR] rankings.json not found.", file=sys.stderr)
        return 1

    rankings = json.loads(RANKINGS_JSON_PATH.read_text(encoding="utf-8"))
    curated_slugs = load_curated_slugs()

    if DYNAMIC_JSON_PATH.exists():
        dynamic_doc = json.loads(DYNAMIC_JSON_PATH.read_text(encoding="utf-8"))
    else:
        dynamic_doc = {"updatedAt": "", "profiles": {}}

    profiles_map: dict[str, dict] = dynamic_doc.get("profiles") or {}

    myt = datetime.timezone(datetime.timedelta(hours=8))
    now_myt = datetime.datetime.now(myt)
    today_iso = now_myt.strftime("%Y-%m-%d")
    is_monday = now_myt.weekday() == 0

    ranked_players = collect_ranked_players(rankings)
    changed = False
    downloaded_photos = 0
    ollama_enriched = 0

    for slug, info in ranked_players.items():
        if not slug:
            continue
        existing = profiles_map.get(slug) or {}
        is_curated = slug in curated_slugs
        local_img = PLAYERS_IMG_DIR / f"{slug}.png"
        has_local = local_img.exists() and local_img.stat().st_size > 2000

        # Deduplicate & format recent form string
        dedup_notes: list[str] = []
        for n in info["formNotes"]:
            if n and n not in dedup_notes:
                dedup_notes.append(n)
        recent_form_zh = " · ".join(dedup_notes[:3])

        # Determine if we should hit ESPN for this player today:
        # 1) Missing local photo (except known no-photo players unless Monday/force)
        # 2) Brand-new uncurated player with no dynamic entry yet
        # 3) Weekly Monday refresh (or --force) and not yet synced today
        already_synced_today = existing.get("lastSynced") == today_iso
        need_espn = (
            args.force
            or (not is_curated and not existing)
            or (not has_local and not already_synced_today and (is_monday or not existing))
            or (is_monday and not already_synced_today)
        )

        espn_data = None
        if need_espn:
            espn_data = lookup_espn_player(info["nameEn"])
            if espn_data and espn_data.get("imageUrl") and (not has_local or args.force):
                if download_headshot(espn_data["imageUrl"], local_img):
                    has_local = True
                    downloaded_photos += 1

        country_code = info["country"] or existing.get("country") or ""
        country_zh = COUNTRY_CODE_TO_ZH.get(country_code, country_code or "国际球手")

        entry = {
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

        # Preserve or generate Chinese bio/style/tags for non-curated players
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

        # Compare excluding lastSynced to avoid noisy daily commits when nothing changed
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
            f"{downloaded_photos} new photos, {ollama_enriched} Ollama bios) at {dynamic_doc['updatedAt']}"
        )
    else:
        print(f"[OK] All {len(ranked_players)} ranked player profiles already up to date.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
