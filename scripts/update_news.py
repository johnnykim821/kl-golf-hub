#!/usr/bin/env python3
"""
KL Fairway Daily Golf News Updater
- Fetches RSS feeds covering PGA, LPGA, DP World Tour, Players, and Golf Gear.
- Supports local Ollama (e.g., qwen3.5:9b / qwen2.5:14b) for Chinese translation & golfer takeaways.
- Also works cleanly in GitHub Actions (zero third-party pip dependencies required).
"""

import argparse
import datetime
import hashlib
import html
import json
import os
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
NEWS_JSON_PATH = ROOT_DIR / "src" / "data" / "news.json"

RSS_FEEDS = [
    {"name": "BBC Golf", "url": "https://feeds.bbci.co.uk/sport/golf/rss.xml", "default_cat": "DP_WORLD", "limit": 3},
    {"name": "ESPN Golf", "url": "https://www.espn.com/espn/rss/golf/news", "default_cat": "PGA", "limit": 3},
    {"name": "Sky Sports Golf", "url": "https://www.skysports.com/rss/12176", "default_cat": "DP_WORLD", "limit": 3},
    {"name": "Golf.com", "url": "https://golf.com/feed/", "default_cat": "PGA", "limit": 3},
    {"name": "Golf Monthly", "url": "https://www.golfmonthly.com/feeds/all", "default_cat": "PLAYERS", "limit": 3},
    {"name": "GolfWRX", "url": "https://www.golfwrx.com/feed/", "default_cat": "GEAR", "limit": 2},
    {"name": "MyGolfSpy", "url": "https://mygolfspy.com/feed/", "default_cat": "GEAR", "limit": 2},
]

USER_AGENT = "KLFairwayBot/1.0 (+https://github.com/kl-golf-hub)"


def strip_html(text: str) -> str:
    clean = html.unescape(text or "")
    clean = re.sub(r"<[^>]+>", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def detect_category(title: str, summary: str, default_cat: str) -> str:
    blob = f"{title} {summary}".lower()
    if any(k in blob for k in ["lpga", "women's open", "nelly korda", "ruoning yin", "jeeno", "lydia ko", "cme group"]):
        return "LPGA"
    if any(k in blob for k in ["dp world", "european tour", "ryder cup", "dubai", "wentworth", "race to dubai"]):
        return "DP_WORLD"
    if any(k in blob for k in ["witb", "driver", "putter", "iron", "wedge", "shaft", "golf ball", "taylormade", "titleist", "ping", "callaway", "pxg", "cobra", "mizuno", "footjoy"]):
        return "GEAR"
    if any(k in blob for k in ["pga tour", "masters", "fedex", "rsm classic", "players championship", "scottie scheffler"]):
        return "PGA"
    if any(k in blob for k in ["mcilroy", "tiger woods", "scheffler", "rahm", "schauffele", "hatton", "fleetwood"]):
        return "PLAYERS"
    return default_cat


def fetch_feed(feed_cfg: dict, limit_per_feed: int = 4) -> list[dict]:
    req = urllib.request.Request(feed_cfg["url"], headers={"User-Agent": USER_AGENT})
    items = []
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = resp.read()
    except Exception as exc:
        print(f"[WARN] Failed to fetch {feed_cfg['name']}: {exc}", file=sys.stderr)
        return items

    try:
        root = ET.fromstring(raw)
    except ET.ParseError as exc:
        print(f"[WARN] XML parse error for {feed_cfg['name']}: {exc}", file=sys.stderr)
        return items

    for node in root.findall(".//item"):
        if len(items) >= limit_per_feed:
            break
        title = strip_html(node.findtext("title") or "")
        link = (node.findtext("link") or "").strip()
        desc = strip_html(node.findtext("description") or "")
        pub = node.findtext("pubDate") or ""
        if not title or not link:
            continue
        # Guard against multi-sport feeds leaking non-golf links
        if "skysports.com" in link and "/golf/" not in link:
            continue

        pub_date = datetime.date.today().isoformat()
        if pub:
            try:
                pub_date = parsedate_to_datetime(pub).date().isoformat()
            except Exception:
                pass

        cat = detect_category(title, desc, feed_cfg["default_cat"])
        uid = hashlib.sha1(link.encode("utf-8")).hexdigest()[:12]
        items.append(
            {
                "id": f"rss-{uid}",
                "category": cat,
                "titleEn": title,
                "rawDesc": desc[:420],
                "source": feed_cfg["name"],
                "publishedAt": pub_date,
                "url": link,
            }
        )
    return items


def summarize_with_ollama(item: dict, model: str, endpoint: str) -> dict | None:
    prompt = (
        "你是一位专业中文高尔夫媒体主编，精通 PGA、LPGA、DP World Tour（欧巡赛）与球具评测。\n"
        "高尔夫中文标准术语要求：driver 译为“一号木”，fairway wood 译为“球道木”，iron 译为“铁杆”，wedge 译为“挖起杆”，putter 译为“推杆”，shaft 译为“杆身”，skins game 译为“逐洞赛”。\n"
        "请将下面这条英文高尔夫新闻整理为严格纯 JSON 对象（不要 Markdown 代码块），字段如下：\n"
        '{"titleZh": "忠实原文、自然专业且吸引人的中文新闻标题（不要硬塞破90或地点）", '
        '"summaryZh": "2-3句客观流畅的中文新闻摘要，忠实传达原文核心信息，不编造未提及内容", '
        '"keyTakeaway": "球友启示：用1句接地气的话点出对业余球友实战、选杆或心态的启发（避免每篇套话重复）", '
        '"tags": ["2到3个精准中文标签，如赛事/球星/品牌名"]}\n\n'
        f"来源: {item['source']}\n"
        f"分类: {item['category']}\n"
        f"英文标题: {item['titleEn']}\n"
        f"英文简介: {item['rawDesc']}\n"
    )
    payload = json.dumps(
        {
            "model": model,
            "prompt": prompt,
            "stream": False,
            "think": False,
            "format": "json",
            "options": {"temperature": 0.3},
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        f"{endpoint.rstrip('/')}/api/generate",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            raw_resp = body.get("response", "{}")
            raw_resp = re.sub(r"<think>.*?</think>", "", raw_resp, flags=re.DOTALL).strip()
            parsed = json.loads(raw_resp)
            if parsed.get("titleZh") and parsed.get("summaryZh"):
                return {
                    "titleZh": str(parsed["titleZh"]).strip(),
                    "summaryZh": str(parsed["summaryZh"]).strip(),
                    "keyTakeaway": str(parsed.get("keyTakeaway") or "球友启示：关注巡回赛节奏与球具趋势，周末下场稳健发挥。").strip(),
                    "tags": [str(t).strip() for t in parsed.get("tags", [])[:3]] or [item["category"], item["source"]],
                }
    except Exception as exc:
        print(f"[WARN] Ollama summarize failed for {item['id']}: {exc}", file=sys.stderr)
    return None


def fallback_entry(item: dict) -> dict:
    cat_zh = {
        "PGA": "PGA 巡回赛",
        "LPGA": "LPGA 女子美巡",
        "DP_WORLD": "DP 欧巡赛",
        "PLAYERS": "球星动态",
        "GEAR": "球具新品与评测",
    }.get(item["category"], "高尔夫资讯")

    return {
        "id": item["id"],
        "category": item["category"],
        "titleZh": f"[{cat_zh}] {item['titleEn']}",
        "titleEn": item["titleEn"],
        "summaryZh": item["rawDesc"] or f"来自 {item['source']} 的最新 {cat_zh} 报道，点击原文查看完整赛况与技术细节。",
        "keyTakeaway": f"速报提示：来自 {item['source']} 的每日自动同步资讯（在 Mac 运行 --use-ollama 可自动精译为中文点评）。",
        "source": item["source"],
        "publishedAt": item["publishedAt"],
        "url": item["url"],
        "tags": [cat_zh, item["source"]],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Update KL Fairway daily golf news JSON.")
    parser.add_argument("--use-ollama", action="store_true", help="Translate and summarize using local Ollama")
    parser.add_argument("--model", default="qwen3.5:9b", help="Ollama model name (default: qwen3.5:9b)")
    parser.add_argument("--ollama-url", default="http://localhost:11434", help="Ollama base URL")
    parser.add_argument("--max-items", type=int, default=12, help="Max total news items to keep")
    parser.add_argument("--force", action="store_true", help="Re-translate even if item ID exists in cache")
    args = parser.parse_args()

    existing_items = []
    if NEWS_JSON_PATH.exists():
        try:
            existing_items = json.loads(NEWS_JSON_PATH.read_text(encoding="utf-8")).get("items", [])
        except Exception:
            existing_items = []

    fetched = []
    seen_urls = set()
    for feed in RSS_FEEDS:
        for item in fetch_feed(feed, limit_per_feed=feed.get("limit", 3)):
            if item["url"] not in seen_urls:
                seen_urls.add(item["url"])
                fetched.append(item)

    if not fetched:
        print("[INFO] No live RSS items fetched; keeping existing news.json intact.")
        return 0

    # Sort newest first and pick a category-balanced slice (avoid gear dominating all slots)
    fetched.sort(key=lambda x: x["publishedAt"], reverse=True)
    selected = []
    cat_counts: dict[str, int] = {}
    for item in fetched:
        cat = item["category"]
        cap = 4 if cat == "GEAR" else 4
        if cat_counts.get(cat, 0) < cap:
            selected.append(item)
            cat_counts[cat] = cat_counts.get(cat, 0) + 1
        if len(selected) >= args.max_items:
            break
    if len(selected) < args.max_items:
        selected_ids = {x["id"] for x in selected}
        for item in fetched:
            if item["id"] not in selected_ids:
                selected.append(item)
            if len(selected) >= args.max_items:
                break
    fetched = selected

    existing_by_id = {x["id"]: x for x in existing_items}
    results = []
    ollama_used = False

    for raw_item in fetched:
        # Reuse already-translated entry if ID already exists and has Chinese text
        cached = existing_by_id.get(raw_item["id"])
        if cached and not args.force and not cached["titleZh"].startswith("["):
            results.append(cached)
            continue

        if args.use_ollama:
            ai_data = summarize_with_ollama(raw_item, args.model, args.ollama_url)
            if ai_data:
                ollama_used = True
                results.append(
                    {
                        "id": raw_item["id"],
                        "category": raw_item["category"],
                        "titleZh": ai_data["titleZh"],
                        "titleEn": raw_item["titleEn"],
                        "summaryZh": ai_data["summaryZh"],
                        "keyTakeaway": ai_data["keyTakeaway"],
                        "source": raw_item["source"],
                        "publishedAt": raw_item["publishedAt"],
                        "url": raw_item["url"],
                        "tags": ai_data["tags"],
                    }
                )
                continue

        results.append(fallback_entry(raw_item))

    myt = datetime.timezone(datetime.timedelta(hours=8))
    now_str = datetime.datetime.now(myt).strftime("%Y-%m-%d %H:%M MYT")
    all_translated = bool(results) and all(not r["titleZh"].startswith("[") for r in results)
    engine = f"本地 Ollama ({args.model})" if (ollama_used or (args.use_ollama and all_translated)) else "GitHub Actions RSS 自动同步"

    output = {
        "updatedAt": now_str,
        "updatedBy": engine,
        "items": results,
    }

    NEWS_JSON_PATH.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Wrote {len(results)} news items to {NEWS_JSON_PATH} ({engine})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
