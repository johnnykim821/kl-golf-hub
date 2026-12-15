#!/usr/bin/env python3
"""
KL Fairway · 球具与杆身新品每日自动追踪脚本
- 定时扫描全球主流高尔夫装备媒体 RSS (MyGolfSpy / GolfWRX / Golf Monthly / Golf.com / National Club Golfer / Driving Range Heroes)
- 精准筛选各大品牌球杆（一号木/球道木/小鸡腿/铁杆/挖起杆/推杆）与杆身（Ventus / Tour AD / Diamana / Tensei / HZRDUS / Modus / KBS 等）最新新品发布
- 自动将新品实拍官图下载至 public/gear/ 本地托管（中国免梯直连可见），并自动清理过期旧图防止仓库膨胀
- 支持 --use-ollama --model qwen3.5:9b 本地精编中文技术解读，GitHub Actions 环境下自动回退轻量规则翻译
"""

from __future__ import annotations

import argparse
import datetime as dt
import email.utils
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_JSON = ROOT_DIR / "src" / "data" / "gearReleasesDynamic.json"
PUBLIC_GEAR_DIR = ROOT_DIR / "public" / "gear"

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

RSS_FEEDS = [
    ("MyGolfSpy", "https://mygolfspy.com/feed/"),
    ("GolfWRX", "https://www.golfwrx.com/feed/"),
    ("Golf Monthly", "https://www.golfmonthly.com/feeds/all"),
    ("National Club Golfer", "https://www.nationalclubgolfer.com/feed/"),
    ("Golf.com", "https://golf.com/feed/"),
]

BRAND_RULES: list[tuple[str, list[str]]] = [
    ("TaylorMade", ["taylormade", "qi4d", "qi35", "qi10", "stealth", "p790", "p770", "p7cb", "spider tour", "mg4", "mg5", "r7 quad"]),
    ("Titleist", ["titleist", "gt1", "gt2", "gt3", "gt4", "gt280", "vokey", "sm10", "sm11", "t100", "t150", "t200", "t250", "t350", "tsr"]),
    ("Callaway", ["callaway", "elyte", "quantum", "paradym", "ai smoke", "apex ai", "apex uw", "opus", "jaws raw"]),
    ("PING", [r"\bping\b", "g440", "g430", "g425", "i230", "i240", "i530", "s159", "s259", "g730"]),
    ("Mizuno", ["mizuno", "jpx925", "jpx 925", "jpx one", "mizuno pro", "st-max", "st-g"]),
    ("Srixon / Cleveland", ["srixon", "cleveland", "zxi", "zx5", "zx7", "rtz", "rtx 6", "rtx6", "cbx"]),
    ("Cobra", ["cobra", "ds-adapt", "darkspeed", "optm", "3dp tour", "king tour", "king tec", "aerojet"]),
    ("Scotty Cameron", ["scotty cameron", "studio style", "super select"]),
    ("Odyssey", ["odyssey", "ai-one", "square 2 square", "toulon", "jailbird", "tri-hot"]),
    ("L.A.B. Golf", ["l.a.b. golf", "lab golf", "df3", "oz.1", "mezz.1"]),
    ("Fujikura", ["fujikura", "ventus", "velocore", "speeder nx", "axiom"]),
    ("Graphite Design", ["graphite design", "tour ad"]),
    ("Mitsubishi", ["mitsubishi", "diamana", "tensei", "vanquish", "kuro kage"]),
    ("Project X / True Temper", ["project x", "true temper", "hzrdus", "denali", "dynamic gold"]),
    ("Nippon Shaft", ["nippon shaft", "modus", "n.s. pro", "ns pro"]),
    ("KBS", [r"\bkbs\b", "c-taper", "$-taper", "kbs td"]),
    ("UST Mamiya", ["ust mamiya", "lin-q", "recoil", "steelfiber", "aerotech"]),
    ("Tour Edge", ["tour edge", "exotics"]),
    ("FootJoy", ["footjoy", "premiere series", "pro/slx", "hyperflex"]),
    ("ECCO", ["ecco biom", "ecco lt1", "ecco golf"]),
    ("adidas Golf", ["adidas tour360", "codechaos", "adizero zg", "adidas golf"]),
    ("Nike / Jordan", ["nike golf", "victory tour", "infinity tour", "jordan 1 low g", "air jordan golf"]),
    ("G/FORE / PAYNTR", ["g/fore", "gfore", "gallivanter", "payntr"]),
    ("Garmin (佳明)", ["garmin", "approach s72", "approach s70", "approach s50", "approach s44", "approach g82", "approach g20", "approach r50", "approach r10", "approach z30", "approach j1", "approach ct1", "marq golfer"]),
    ("Bushnell", ["bushnell", "pro x3", "tour v7", "tour v6", "a1 slope", "wingman hd", "launch pro"]),
    ("TrackMan", ["trackman", "trackman 4", "trackman io"]),
    ("Foresight Sports", ["foresight", "gcquad", "quadmax", "gc3", "gc3s", "gchawk"]),
    ("GOLFZON", ["golfzon", "twovision", "gdr max", "gdr plus", "golfzon wave"]),
    ("Nikon / Voice Caddie / Shot Scope", ["nikon coolshot", "voice caddie", "shot scope", "blue tees"]),
    ("FlightScope / Uneekor / SkyTrak / Rapsodo", ["flightscope", "mevo", "uneekor", "eye mini", "eye xo", "skytrak", "st max", "rapsodo", "mlm2pro", "square golf", "protee vx", "full swing kit"]),
    ("电子球童 (MGI/Motocaddy/PowaKaddy/Stewart)", ["mgi zip", "mgi ai", "motocaddy", "powakaddy", "stewart golf", "caddytrek", "alphard club booster"]),
    ("Arccos / HackMotion", ["arccos", "hackmotion"]),
    ("Bettinardi / PXG / 其他名厂", ["pxg", "bettinardi", "wilson staff", "honma", "xxio", "yonex", "takomo", "sub 70"]),
]

CATEGORY_RULES: list[tuple[str, str, list[str]]] = [
    ("tech", "高球电子", [
        "launch monitor", "golf simulator", "simulator", "rangefinder", "laser rangefinder",
        "gps watch", "golf watch", "golf gps", "electric trolley", "electric caddy",
        "remote trolley", "smart sensors", "club tracker", "wrist sensor",
        "trackman", "foresight", "gcquad", "quadmax", "gc3", "golfzon", "twovision",
        "gdr max", "flightscope", "mevo", "uneekor", "skytrak", "rapsodo", "mlm2pro",
        "square golf", "protee vx", "garmin approach", "bushnell", "coolshot",
        "voice caddie", "shot scope", "blue tees", "motocaddy", "powakaddy",
        "stewart golf", "mgi zip", "mgi ai", "caddytrek", "arccos", "hackmotion",
    ]),
    ("shaft", "杆身", ["shaft", "ventus", "velocore", "tour ad", "diamana", "tensei", "hzrdus", "denali", "modus", "dynamic gold", "steelfiber", "lin-q", "recoil", "graphite design", "fujikura", "nippon", "axiom"]),
    ("shoe", "球鞋", ["golf shoe", "golf shoes", "spikeless", "footjoy", "premiere series", "pro/slx", "tour360", "codechaos", "biom c4", "biom h5", "biom g5", "victory tour", "infinity tour", "gallivanter", "payntr"]),
    ("putter", "推杆", ["putter", "putters", "mallet", "zero torque", "zero-torque", "scotty cameron", "odyssey", "spider", "jailbird", "df3", "oz.1", "toulon", "studio style", "bettinardi"]),
    ("wedge", "挖起杆", ["wedge", "wedges", "vokey", "sm10", "sm11", "opus", "mg4", "mg5", "rtz", "s159", "s259"]),
    ("fairway", "球道木", ["fairway wood", "fairway woods", "3-wood", "5-wood", "7-wood", "mini spinner", "gt280", "ti 340"]),
    ("hybrid", "小鸡腿", ["hybrid", "hybrids", "rescue", "utility wood", "apex uw", "driving iron", "utility iron"]),
    ("iron", "铁杆", [r"\biron\b", r"\birons\b", "forged iron", "p790", "p770", "jpx", "zxi", "t100", "t150", "t200", "t250", "3dp tour"]),
    ("driver", "一号木", [r"\bdriver\b", r"\bdrivers\b", "mini driver", "460cc", "qi4d", "qi35", "elyte driver", "quantum driver", "ds-adapt"]),
]

GEAR_INCLUDE_KEYWORDS = [
    "driver", "fairway", "hybrid", "rescue", "iron", "irons", "wedge", "wedges",
    "putter", "putters", "shaft", "shafts", "ventus", "tour ad", "diamana",
    "tensei", "hzrdus", "denali", "modus", "vokey", "scotty cameron", "odyssey",
    "toulon", "qi4d", "qi35", "g440", "elyte", "quantum", "ds-adapt", "zxi",
    "jpx", "p790", "p770", "spider", "ai-one", "df3", "oz.1", "axiom",
    "launch monitor", "golf simulator", "rangefinder", "gps watch", "golf watch",
    "electric trolley", "electric caddy", "garmin", "bushnell", "trackman",
    "foresight", "golfzon", "flightscope", "uneekor", "skytrak", "rapsodo",
    "square golf", "protee", "voice caddie", "shot scope", "motocaddy", "powakaddy",
    "stewart golf", "caddytrek", "mgi", "arccos", "hackmotion",
    "unreleased", "spotted testing", "first look", "review", "unveils",
    "announces", "introduces", "launch", "release", "equipment", "witb",
]

EXCLUDE_KEYWORDS = [
    "betting odds", "how to watch", "tv times", "tee times", "purse", "payout",
    "prize money", "fantasy picks", "best deals", "amazon prime", "black friday",
    "cyber monday", "gift guide", "golf bag",
    "golf ball deal", "apparel", "polo", "hoodie", "sunglasses",
    "travel", "resort", "leaderboard", "giveaway", "advent calendar",
    "classifieds", "win a set", "competition", "viral coach", "nears sale",
]


def fetch_bytes(url: str, timeout: int = 16) -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/rss+xml, application/xml, text/xml, image/*, */*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def clean_html(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"<script[^>]*>.*?</script>", " ", raw, flags=re.S | re.I)
    text = re.sub(r"<style[^>]*>.*?</style>", " ", text, flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def parse_pubdate(raw: str) -> dt.datetime:
    if not raw:
        return dt.datetime.now(dt.timezone.utc)
    try:
        parsed = email.utils.parsedate_to_datetime(raw)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except Exception:
        pass
    for fmt in ("%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%d"):
        try:
            parsed = dt.datetime.strptime(raw.strip()[:25], fmt)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=dt.timezone.utc)
            return parsed.astimezone(dt.timezone.utc)
        except Exception:
            continue
    return dt.datetime.now(dt.timezone.utc)


def extract_image_url(item: ET.Element, html_blobs: list[str]) -> str | None:
    for child in item:
        tag = child.tag.lower()
        if tag.endswith("content") or tag.endswith("thumbnail") or tag.endswith("enclosure"):
            url = child.attrib.get("url") or child.attrib.get("href")
            mime = (child.attrib.get("type") or "").lower()
            if url and (not mime or "image" in mime or any(ext in url.lower() for ext in (".jpg", ".jpeg", ".png", ".webp"))):
                return url
    for blob in html_blobs:
        if not blob:
            continue
        m = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', blob, flags=re.I)
        if m:
            candidate = html.unescape(m.group(1))
            if candidate.startswith("http") and not any(skip in candidate.lower() for skip in ("gravatar", "avatar", "logo", "icon", "1x1", "pixel")):
                return candidate
    return None


def _matches_pattern(text_lower: str, pat: str) -> bool:
    if pat.startswith(r"\b"):
        return bool(re.search(pat, text_lower))
    return pat in text_lower


def detect_brand(text_lower: str) -> str | None:
    for brand, patterns in BRAND_RULES:
        for pat in patterns:
            if _matches_pattern(text_lower, pat):
                return brand
    return None


def detect_category(text_lower: str) -> tuple[str, str]:
    for cat_id, cat_label, patterns in CATEGORY_RULES:
        for pat in patterns:
            if _matches_pattern(text_lower, pat):
                return cat_id, cat_label
    return "gear", "球具新品"


def is_gear_article(title: str, summary: str) -> tuple[bool, str | None, str, str]:
    combined = f"{title} {summary}".lower()
    for bad in EXCLUDE_KEYWORDS:
        if bad in combined:
            return False, None, "gear", "球具新品"
    brand = detect_brand(combined)
    cat_id, cat_label = detect_category(combined)
    has_gear_kw = any(kw in combined for kw in GEAR_INCLUDE_KEYWORDS)
    # Require either a recognized equipment brand + gear keyword, or explicit club/shaft category + gear keyword
    if brand and (cat_id != "gear" or has_gear_kw):
        return True, brand, cat_id, cat_label
    if cat_id in ("driver", "fairway", "hybrid", "iron", "wedge", "putter", "shaft", "shoe", "tech") and any(
        w in combined for w in ("new ", "launch", "release", "unveil", "announce", "introduce", "first look", "2026", "2025", "review", "spotted")
    ):
        return True, brand or "综合新品", cat_id, cat_label
    return False, None, cat_id, cat_label


def download_gear_image(img_url: str, slug: str) -> str | None:
    if not img_url or not img_url.startswith("http"):
        return None
    PUBLIC_GEAR_DIR.mkdir(parents=True, exist_ok=True)
    target = PUBLIC_GEAR_DIR / f"{slug}.jpg"
    if target.exists() and target.stat().st_size > 4096:
        return f"gear/{slug}.jpg"
    try:
        raw = fetch_bytes(img_url, timeout=14)
        if len(raw) < 3500 or len(raw) > 8_000_000:
            return None
        # Basic magic byte check (JPEG / PNG / WEBP)
        is_jpg = raw[:3] == b"\xff\xd8\xff"
        is_png = raw[:8] == b"\x89PNG\r\n\x1a\n"
        is_webp = raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
        if not (is_jpg or is_png or is_webp):
            return None

        tmp_ext = ".jpg" if is_jpg else (".png" if is_png else ".webp")
        tmp_path = PUBLIC_GEAR_DIR / f"{slug}_tmp{tmp_ext}"
        tmp_path.write_bytes(raw)

        sips_bin = shutil.which("sips")
        if sips_bin and tmp_ext in (".jpg", ".png"):
            try:
                subprocess.run(
                    [sips_bin, "-s", "format", "jpeg", "-s", "formatOptions", "78", "-Z", "760", str(tmp_path), "--out", str(target)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=10,
                    check=True,
                )
                tmp_path.unlink(missing_ok=True)
                if target.exists() and target.stat().st_size > 2048:
                    return f"gear/{slug}.jpg"
            except Exception:
                pass

        # Fallback: keep original file with proper extension
        final_path = PUBLIC_GEAR_DIR / f"{slug}{tmp_ext}"
        tmp_path.replace(final_path)
        return f"gear/{slug}{tmp_ext}"
    except Exception:
        return None


def translate_with_ollama(title_en: str, summary_en: str, brand: str, category_label: str, model: str) -> tuple[str, str] | None:
    prompt = (
        "你是资深高尔夫球具与高球电子编辑。请将下面这条英文高尔夫球具/杆身/球鞋/高球电子新品资讯翻译并精编为专业中文，返回严格 JSON："
        '{"titleZh":"中文标题(28字以内，保留英文型号如Qi4D/GT3/Ventus/Approach S72/TrackMan)","summaryZh":"中文技术要点摘要(70-110字，突出材质、配重、杆身、传感测距或核心技术卖点)"}。\n'
        f"品牌: {brand}\n品类: {category_label}\n英文标题: {title_en}\n英文摘要: {summary_en[:600]}"
    )
    payload = json.dumps(
        {
            "model": model,
            "prompt": prompt,
            "stream": False,
            "format": "json",
            "options": {"temperature": 0.25},
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "http://127.0.0.1:11434/api/generate",
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        raw_out = (data.get("response") or "").strip()
        m = re.search(r"\{.*\}", raw_out, flags=re.S)
        if not m:
            return None
        parsed = json.loads(m.group(0))
        t_zh = str(parsed.get("titleZh") or "").strip()
        s_zh = str(parsed.get("summaryZh") or "").strip()
        if t_zh and s_zh:
            return t_zh[:80], s_zh[:220]
    except Exception:
        return None
    return None


def fallback_chinese(title_en: str, summary_en: str, brand: str, category_label: str) -> tuple[str, str]:
    clean_t = title_en.strip()
    title_zh = f"【{brand} · {category_label}】{clean_t}"
    snippet = summary_en.strip()
    if len(snippet) > 155:
        snippet = snippet[:152].rstrip(" ,.;:") + "..."
    if not snippet:
        snippet = f"{brand} 最新 {category_label} 装备资讯，点击查看原文完整技术拆解与实测参数。"
    return title_zh, snippet


def load_existing_cache() -> dict[str, dict]:
    if not OUTPUT_JSON.exists():
        return {}
    try:
        data = json.loads(OUTPUT_JSON.read_text(encoding="utf-8"))
        return {item["url"]: item for item in data.get("items", []) if item.get("url")}
    except Exception:
        return {}


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch latest golf club & shaft releases.")
    parser.add_argument("--max-items", type=int, default=15)
    parser.add_argument("--use-ollama", action="store_true")
    parser.add_argument("--model", default="qwen3.5:9b")
    args = parser.parse_args()

    existing_by_url = load_existing_cache()
    raw_candidates: list[dict] = []
    seen_urls: set[str] = set()
    active_sources = 0

    for source_name, feed_url in RSS_FEEDS:
        try:
            xml_bytes = fetch_bytes(feed_url, timeout=16)
            root = ET.fromstring(xml_bytes)
            active_sources += 1
        except Exception as exc:
            print(f"[WARN] Feed failed ({source_name}): {exc}", file=sys.stderr)
            continue

        items = root.findall(".//item")
        if not items:
            items = root.findall(".//{http://www.w3.org/2005/Atom}entry")

        for item in items[:35]:
            title = clean_html(
                item.findtext("title")
                or item.findtext("{http://www.w3.org/2005/Atom}title")
                or ""
            )
            link = (
                item.findtext("link")
                or (item.find("{http://www.w3.org/2005/Atom}link").attrib.get("href")
                    if item.find("{http://www.w3.org/2005/Atom}link") is not None
                    else "")
                or ""
            ).strip()
            if not title or not link or link in seen_urls:
                continue

            desc_raw = (
                item.findtext("description")
                or item.findtext("{http://www.w3.org/2005/Atom}summary")
                or ""
            )
            content_raw = (
                item.findtext("{http://purl.org/rss/1.0/modules/content/}encoded")
                or item.findtext("{http://www.w3.org/2005/Atom}content")
                or ""
            )
            summary = clean_html(desc_raw or content_raw)
            pub_raw = (
                item.findtext("pubDate")
                or item.findtext("{http://www.w3.org/2005/Atom}published")
                or item.findtext("{http://www.w3.org/2005/Atom}updated")
                or ""
            )

            ok, brand, cat_id, cat_label = is_gear_article(title, summary)
            if not ok:
                continue

            seen_urls.add(link)
            pub_dt = parse_pubdate(pub_raw)
            img_url = extract_image_url(item, [content_raw, desc_raw])

            raw_candidates.append(
                {
                    "titleEn": title,
                    "summaryEn": summary[:600],
                    "url": link,
                    "source": source_name,
                    "brand": brand or "主流品牌",
                    "category": cat_id,
                    "categoryLabel": cat_label,
                    "pubDt": pub_dt,
                    "imgUrl": img_url,
                }
            )

    # Sort newest first and cap to max_items
    raw_candidates.sort(key=lambda x: x["pubDt"], reverse=True)
    selected = raw_candidates[: args.max_items]

    final_items: list[dict] = []
    kept_image_files: set[str] = set()

    for entry in selected:
        slug = hashlib.sha1(entry["url"].encode("utf-8")).hexdigest()[:12]
        cached = existing_by_url.get(entry["url"])

        # Reuse cached Ollama translation if it already has Chinese summary (no 【Brand】 fallback prefix)
        title_zh = ""
        summary_zh = ""
        if cached and cached.get("titleZh") and not str(cached["titleZh"]).startswith("【"):
            title_zh = cached["titleZh"]
            summary_zh = cached.get("summaryZh", "")
        elif args.use_ollama:
            translated = translate_with_ollama(
                entry["titleEn"],
                entry["summaryEn"],
                entry["brand"],
                entry["categoryLabel"],
                args.model,
            )
            if translated:
                title_zh, summary_zh = translated

        if not title_zh or not summary_zh:
            title_zh, summary_zh = fallback_chinese(
                entry["titleEn"],
                entry["summaryEn"],
                entry["brand"],
                entry["categoryLabel"],
            )

        local_img = None
        if cached and cached.get("image"):
            existing_path = ROOT_DIR / "public" / cached["image"]
            if existing_path.exists():
                local_img = cached["image"]
        if not local_img and entry["imgUrl"]:
            local_img = download_gear_image(entry["imgUrl"], slug)
        if local_img:
            kept_image_files.add(Path(local_img).name)

        myt_dt = entry["pubDt"].astimezone(dt.timezone(dt.timedelta(hours=8)))
        final_items.append(
            {
                "id": f"gear-{slug}",
                "brand": entry["brand"],
                "category": entry["category"],
                "categoryLabel": entry["categoryLabel"],
                "titleZh": title_zh,
                "titleEn": entry["titleEn"],
                "summaryZh": summary_zh,
                "publishedAt": myt_dt.strftime("%Y-%m-%d"),
                "source": entry["source"],
                "url": entry["url"],
                **({"image": local_img} if local_img else {}),
            }
        )

    # Preserve existing items if network totally failed
    if not final_items and existing_by_url:
        print("[WARN] No new gear items fetched; keeping existing cache.", file=sys.stderr)
        return 0

    # Prune stale gear images no longer referenced
    if PUBLIC_GEAR_DIR.exists():
        for file_path in PUBLIC_GEAR_DIR.iterdir():
            if file_path.is_file() and file_path.name not in kept_image_files:
                file_path.unlink(missing_ok=True)

    now_myt = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime("%Y-%m-%d %H:%M MYT")
    payload = {
        "updatedAt": now_myt,
        "sourceCount": active_sources or len(RSS_FEEDS),
        "items": final_items,
    }
    OUTPUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Saved {len(final_items)} gear releases ({len(kept_image_files)} local images) -> {OUTPUT_JSON}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
