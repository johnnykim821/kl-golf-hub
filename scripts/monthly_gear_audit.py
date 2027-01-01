#!/usr/bin/env python3
"""
KL Fairway · 每月末高尔夫装备百科自动巡检脚本（本地 Ollama 版）
- 默认只在每月最后一天（Asia/Kuala_Lumpur）执行，非月末 0.05 秒直接退出；支持 --force 手动试跑
- 扫描过去 35 天主流高球装备媒体（MyGolfSpy / GolfWRX / PluggedInGolf）新品发布
- 结合正规高球 Shopify 商城核实独立产品官图与首发价，调用本地 Ollama (qwen3.5:9b) 生成中文结构化档案与人民币首发价
- 仅当抓到有效实拍官图且严格去重通过时，写入 src/data/gearAutoAdded.json 与 src/data/gearCatalogImages.json
"""

from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from content_quality import generate_local, publish

ROOT_DIR = SCRIPT_DIR.parent
DATA_DIR = ROOT_DIR / "src" / "data"
AUTO_ADDED_PATH = DATA_DIR / "gearAutoAdded.json"
IMAGE_MAP_PATH = DATA_DIR / "gearCatalogImages.json"
CATALOG_DIR = ROOT_DIR / "public" / "gear" / "catalog"

MYT = ZoneInfo("Asia/Kuala_Lumpur")
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

WP_SOURCES = [
    ("MyGolfSpy", "https://mygolfspy.com/wp-json/wp/v2/posts?per_page=30&_embed=wp:featuredmedia"),
    ("GolfWRX", "https://www.golfwrx.com/wp-json/wp/v2/posts?per_page=30&_embed=wp:featuredmedia"),
    ("PluggedInGolf", "https://pluggedingolf.com/wp-json/wp/v2/posts?per_page=20&_embed=wp:featuredmedia"),
]

SHOPIFY_STORES = [
    ("PlayBetter", "https://www.playbetter.com", 7.25),
    ("ShopIndoorGolf", "https://shopindoorgolf.com", 7.25),
    ("Golfio", "https://www.golfio.com", 7.25),
    ("MSTGolf", "https://mstgolf.com", 1.65),
    ("AffordableGolf", "https://www.affordablegolf.co.uk", 9.2),
]

RELEASE_TRIGGERS = [
    "launches", "unveils", "announces", "introduces", "new ", "first look",
    "releases", "debuts", "2026", "2027", "driver", "irons", "putter",
    "wedge", "shaft", "golf shoe", "launch monitor", "rangefinder", "gps watch",
    "electric trolley", "simulator",
]

SKIP_TITLES = [
    "deal", "sale", "best ", "buyers guide", "buyer's guide", "buying guide",
    "giveaway", "podcast", "forum", "member review", "how to", "why ",
    "what's in", "witb", "leaderboard", "ranking", "odds", "picks",
    "versus", " vs ", "compared", "comparison", "tested", "most wanted",
    "classifieds", "worth it used", "most-read", "stories you missed", "on a budget",
    "bag", "ball ", "balls", "glove", "apparel", "shirt", "jacket", "hat",
]

VALID_CLUB_BRANDS = {
    "TaylorMade", "Titleist", "Callaway", "PING", "Mizuno",
    "Srixon / Cleveland", "Cobra", "Scotty Cameron", "Odyssey", "L.A.B. Golf",
}
VALID_CLUB_CATS = {"driver", "fairway", "hybrid", "iron", "wedge", "putter"}

VALID_SHAFT_BRANDS = {
    "Fujikura (藤仓)", "Graphite Design (Tour AD)", "Mitsubishi Chemical (三菱)",
    "Project X / True Temper", "Aldila (阿迪拉)", "UST Mamiya / AeroTech",
    "Nippon Shaft (N.S. Pro)", "KBS", "AutoFlex / TPT / LA Golf",
}
VALID_SHAFT_USES = {"wood", "hybrid", "iron", "putter"}

VALID_SHOE_BRANDS = {
    "FootJoy (FJ)", "ECCO (爱步)", "adidas Golf", "Nike / Jordan",
    "G/FORE", "PAYNTR / PUMA / UA / NB",
}

VALID_TECH_BRANDS = {
    "TrackMan", "Foresight Sports", "GOLFZON", "Garmin (佳明)", "Bushnell",
    "Nikon / Voice Caddie / 其他测距",
    "FlightScope / Rapsodo / SkyTrak / Uneekor",
    "MGI / Motocaddy / Stewart 电子球童",
}
VALID_TECH_CATS = {
    "launch-monitor", "simulator", "rangefinder", "gps-watch",
    "electric-caddy", "smart-sensor",
}


def is_last_day_of_month(today: dt.date) -> bool:
    return (today + dt.timedelta(days=1)).day == 1


def http_get_json(url: str, timeout: int = 16):
    req = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,*/*"}
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="ignore"))


def clean_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:48]


def load_existing_fingerprints() -> tuple[set[str], str]:
    ids: set[str] = set()
    if IMAGE_MAP_PATH.exists():
        ids.update(json.loads(IMAGE_MAP_PATH.read_text("utf-8")).keys())
    corpus_parts: list[str] = []
    for p in DATA_DIR.rglob("*.ts"):
        try:
            corpus_parts.append(p.read_text("utf-8", errors="ignore").lower())
        except Exception:
            pass
    expanded_models_path = DATA_DIR / "clubs" / "expandedModels.json"
    if expanded_models_path.exists():
        try:
            expanded = json.loads(expanded_models_path.read_text("utf-8"))
            if isinstance(expanded, dict):
                for brand_name, rows in expanded.items():
                    for row in rows or []:
                        if isinstance(row, list) and len(row) >= 2 and isinstance(row[1], str):
                            corpus_parts.append(f"{brand_name} {row[1]}".lower())
        except Exception:
            pass
    if AUTO_ADDED_PATH.exists():
        try:
            auto_data = json.loads(AUTO_ADDED_PATH.read_text("utf-8"))
            for sec in ("clubs", "shafts", "shoes", "tech"):
                for item in auto_data.get(sec, []):
                    if item.get("id"):
                        ids.add(item["id"])
                    corpus_parts.append(f"{item.get('name', '')} {item.get('nameEn', '')}".lower())
        except Exception:
            pass
    return ids, "\n".join(corpus_parts)


def model_already_exists(model_en: str, existing_ids: set[str], corpus: str) -> bool:
    slug = slugify(model_en)
    if not slug or len(slug) < 4:
        return True
    if slug in existing_ids or f"tech-{slug}" in existing_ids:
        return True
    norm = re.sub(r"\s+", " ", model_en.strip().lower())
    if re.search(rf"(?<![a-z0-9]){re.escape(norm)}(?![a-z0-9])", corpus):
        return True
    # Strip trailing generic category/year words and require full core model match
    # (never collapse to only the first 2 tokens, which falsely collides e.g. "ecco biom" or "cobra 3dp").
    core = re.sub(
        r"\b(?:golf\s+shoes?|golf\s+shoe|shoes?|drivers?|fairway\s+woods?|fairways?|hybrids?|irons?|wedges?|putters?|shafts?|rangefinders?|launch\s+monitors?|gps\s+watch(?:es)?|review|202\d)\b",
        " ",
        norm,
    )
    core = re.sub(r"\s+", " ", core).strip()
    if len(core.split()) >= 2 and re.search(rf"(?<![a-z0-9]){re.escape(core)}(?![a-z0-9])", corpus):
        return True
    return False


def call_ollama_json(prompt: str, model: str, timeout: int = 150, retries: int = 2) -> dict | None:
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "think": False,
        "keep_alive": "30s",
        "format": "json",
        "options": {"temperature": 0.15, "num_predict": 1400},
    }
    for attempt in range(max(1, retries)):
        try:
            raw = (generate_local(payload, timeout=timeout) or "").strip()
            raw = re.sub(r"<think>.*?</think>", "", raw, flags=re.DOTALL).strip()
            m = re.search(r"\{.*\}", raw, flags=re.S)
            if not m:
                return None
            return json.loads(m.group(0))
        except Exception as exc:
            suffix = " (retrying)" if attempt + 1 < retries else ""
            print(f"[WARN] Ollama call failed: {exc}{suffix}", file=sys.stderr)
            if attempt + 1 < retries:
                time.sleep(2)
    return None


def search_shopify_product(query: str) -> tuple[str | None, str | None]:
    """Return (image_url, estimated_cny_price_hint) from verified golf Shopify stores."""
    q_tokens = [t for t in re.findall(r"[a-z0-9]+", query.lower()) if len(t) >= 2][:4]
    for _, base, fx in SHOPIFY_STORES:
        url = f"{base}/search/suggest.json?q={urllib.parse.quote(query)}&resources[type]=product&resources[limit]=6"
        try:
            time.sleep(0.35)
            data = http_get_json(url, timeout=12)
            products = data.get("resources", {}).get("results", {}).get("products", [])
            for p in products:
                title = (p.get("title") or "").lower()
                if any(bad in title for bad in ("headcover", "cover", "case", "strap", "band", "charger", "bundle", "bag", "towel", "hat", "cap", "grip", "weight kit", "adapter")):
                    continue
                hits = sum(1 for tok in q_tokens if tok in title)
                if hits >= max(1, min(2, len(q_tokens))):
                    img = (p.get("featured_image") or {}).get("url") or p.get("image")
                    price_raw = p.get("price")
                    price_hint = None
                    try:
                        val = float(str(price_raw).replace(",", ""))
                        if val > 20:
                            cny = int(round((val * fx) / 10.0) * 10)
                            price_hint = f"¥{cny:,}"
                    except Exception:
                        pass
                    if img:
                        return img, price_hint
        except Exception:
            continue
    return None, None


def download_and_compress_image(img_url: str, target_id: str) -> bool:
    if not img_url:
        return False
    if img_url.startswith("//"):
        img_url = "https:" + img_url
    CATALOG_DIR.mkdir(parents=True, exist_ok=True)
    out_jpg = CATALOG_DIR / f"{target_id}.jpg"
    tmp_path = CATALOG_DIR / f"{target_id}.tmp"
    try:
        req = urllib.request.Request(img_url, headers={"User-Agent": USER_AGENT, "Accept": "image/*,*/*"})
        with urllib.request.urlopen(req, timeout=18) as resp:
            raw = resp.read()
        if len(raw) < 6000 or len(raw) > 10_000_000:
            return False
        tmp_path.write_bytes(raw)
        sips_bin = shutil.which("sips")
        if sips_bin:
            res = subprocess.run(
                [sips_bin, "-s", "format", "jpeg", "-s", "formatOptions", "84", "-Z", "680", str(tmp_path), "--out", str(out_jpg)],
                capture_output=True,
                timeout=15,
            )
            tmp_path.unlink(missing_ok=True)
            return res.returncode == 0 and out_jpg.exists() and out_jpg.stat().st_size >= 6000
        tmp_path.replace(out_jpg)
        return out_jpg.exists() and out_jpg.stat().st_size >= 6000
    except Exception:
        tmp_path.unlink(missing_ok=True)
        return False


def build_entry_via_ollama(
    article: dict, price_hint: str | None, model: str, year_now: int
) -> tuple[str, dict] | None:
    prompt = f"""你是专业高尔夫装备百科总编。请判断以下英文资讯是否介绍「单一品牌的一款具体高尔夫核心产品」（包括新品发布、首测或单品评测，品类限于球杆、杆身、高球鞋或高球电子产品；排除配件、二手/闲置、优惠折扣、多品牌横评/合集、年度盘点、球星WITB、高尔夫球、服饰或公司新闻）。

英文标题: {article['title']}
英文摘要: {article['excerpt'][:650]}
电商参考折合人民币价(如有): {price_hint or '未知，请按该品牌同类产品官方首发MSRP估算人民币价格'}

请返回严格 JSON：
1) 如果不是值得录入百科的全新单一主打产品，仅返回 {{"accept": false}}。
2) 如果是，请返回：
{{
  "accept": true,
  "section": "clubs" | "shafts" | "shoes" | "tech",
  "idSlug": "小写英文短横线ID，如 taylormade-qi5-driver-2027 或 tech-shot-scope-lm1",
  "year": {year_now},
  "nameEn": "精确英文型号名",
  "name": "中文展示名（保留核心英文型号）",
  "launchPriceCny": "¥数字（首发参考价，如 ¥4,680 或 ¥2,780 (单支)）",
  "brand": "必须严格从对应品类合法品牌中选一个",
  "categoryOrUse": "clubs填 driver/fairway/hybrid/iron/wedge/putter；shafts填 wood/hybrid/iron/putter；shoes填 spiked/spikeless；tech填 launch-monitor/simulator/rangefinder/gps-watch/electric-caddy/smart-sensor",
  "tagline": "一句中文核心卖点（30-55字）",
  "models": ["衍生型号1", "衍生型号2"],
  "spec1": "clubs=杆头重量与规格 / shafts=重量与硬度 / shoes=防水标准 / tech=核心传感或测距原理",
  "spec2": "clubs=倾角范围 / shafts=弹道倒旋 / shoes=系带方式 / tech=核心监测指标",
  "spec3": "clubs=顶盖与杆面材质 / shafts=扭矩 / shoes=中底科技 / tech=连接生态",
  "spec4": "clubs=配重调节 / shafts=弯曲曲线特征 / shoes=鞋底抓地 / tech=供电与续航",
  "spec5": "clubs=原厂Stock杆身 / shafts=巡回赛代表球星 / shoes=鞋楦宽窄 / tech=软件订阅与年费说明",
  "techHighlights": ["核心技术亮点1", "核心技术亮点2", "核心技术亮点3"],
  "targetPlayer": "适合哪类球友（25-45字）"
}}

合法品牌列表：
- clubs: {sorted(VALID_CLUB_BRANDS)}
- shafts: {sorted(VALID_SHAFT_BRANDS)}
- shoes: {sorted(VALID_SHOE_BRANDS)}
- tech: {sorted(VALID_TECH_BRANDS)}
"""
    res = call_ollama_json(prompt, model=model)
    if not res or not res.get("accept"):
        return None

    section = str(res.get("section") or "").strip()
    brand = str(res.get("brand") or "").strip()
    cat = str(res.get("categoryOrUse") or "").strip()
    name_en = str(res.get("nameEn") or "").strip()
    name_zh = str(res.get("name") or "").strip()
    slug = slugify(str(res.get("idSlug") or name_en))
    if not name_en or not name_zh or not slug:
        return None
    pub_year = year_now
    pub_raw = str(article.get("pubDate") or "").strip()
    released_at = pub_raw[:10] if re.fullmatch(r"\d{4}-\d{2}-\d{2}", pub_raw[:10]) else f"{year_now}-01-01"
    if len(pub_raw) >= 4 and pub_raw[:4].isdigit():
        pub_year = int(pub_raw[:4])
    added_at = dt.datetime.now(MYT).strftime("%Y-%m-%d")
    title_years = [int(y) for y in re.findall(r"\b(202\d)\b", str(article.get("title") or ""))]
    if title_years:
        year = max(2020, min(year_now + 1, title_years[-1]))
    else:
        try:
            year = int(res.get("year") or pub_year)
        except Exception:
            year = pub_year
        year = max(pub_year, min(year_now + 1, year))
    price_cny = str(res.get("launchPriceCny") or price_hint or "¥待定").strip()
    if not price_cny.startswith("¥"):
        price_cny = f"¥{price_cny}"
    models = [str(m).strip() for m in (res.get("models") or [name_en]) if str(m).strip()][:5]
    highlights = [str(h).strip() for h in (res.get("techHighlights") or []) if str(h).strip()][:4]
    if not highlights:
        highlights = [str(res.get("tagline") or name_zh)]

    if section == "clubs":
        if brand not in VALID_CLUB_BRANDS or cat not in VALID_CLUB_CATS:
            return None
        entry = {
            "id": slug,
            "brand": brand,
            **({"parentBrand": "Titleist"} if brand == "Scotty Cameron" else {}),
            **({"parentBrand": "Callaway"} if brand == "Odyssey" else {}),
            "category": cat,
            "year": year,
            "releasedAt": released_at,
            "addedAt": added_at,
            "name": name_zh,
            "nameEn": name_en,
            "launchPriceCny": price_cny,
            "models": models,
            "tagline": str(res.get("tagline") or ""),
            "headWeight": str(res.get("spec1") or "标准巡回赛克重配置"),
            "loftOptions": str(res.get("spec2") or "官方标准倾角矩阵"),
            "crownMaterial": str(res.get("spec3") or "多材料复合结构"),
            "weighting": str(res.get("spec4") or "低深重心优化配重"),
            "stockShafts": str(res.get("spec5") or "原厂标配定制杆身"),
            "launchSpin": "中弹道 / 均衡倒旋",
            "forgiveness": 4,
            "techHighlights": highlights,
            "targetPlayer": str(res.get("targetPlayer") or "追求最新一代球具科技的各差点球友"),
            "visualTheme": {
                "primary": "#0F172A",
                "secondary": "#1E293B",
                "accent": "#10B981",
                "badgeText": f"{year} NEW",
            },
            "imageQuery": name_en,
        }
        return "clubs", entry

    if section == "shafts":
        if brand not in VALID_SHAFT_BRANDS or cat not in VALID_SHAFT_USES:
            return None
        entry = {
            "id": slug,
            "brand": brand,
            "clubUse": cat,
            "year": year,
            "releasedAt": released_at,
            "addedAt": added_at,
            "name": name_zh,
            "series": name_en,
            "launchPriceCny": price_cny,
            "tagline": str(res.get("tagline") or ""),
            "weightFlex": str(res.get("spec1") or "50g–70g (R / S / X)"),
            "launchSpin": str(res.get("spec2") or "中弹道 · 中低倒旋"),
            "torque": str(res.get("spec3") or "3.0°–4.2°"),
            "bendProfile": str(res.get("spec4") or "中段稳定、杆头端精准控球"),
            "eiProfile": {"butt": 3, "mid": 4, "tip": 4},
            "techHighlights": highlights,
            "proUsers": str(res.get("spec5") or "巡回赛实测新品"),
            "targetPlayer": str(res.get("targetPlayer") or "希望升级最新一代碳纤维/钢杆身的球友"),
            "visualTheme": {
                "base": "#0F172A",
                "stripe": "#334155",
                "accent": "#38BDF8",
                "label": name_en[:16].upper(),
            },
            "imageQuery": name_en,
        }
        return "shafts", entry

    if section == "shoes":
        if brand not in VALID_SHOE_BRANDS or cat not in {"spiked", "spikeless"}:
            return None
        entry = {
            "id": slug,
            "brand": brand,
            "soleType": cat,
            "year": year,
            "releasedAt": released_at,
            "addedAt": added_at,
            "name": name_zh,
            "nameEn": name_en,
            "launchPriceCny": price_cny,
            "models": models,
            "tagline": str(res.get("tagline") or ""),
            "waterproof": str(res.get("spec1") or "防水透气鞋面（官方防水质保）"),
            "lacing": str(res.get("spec2") or "传统系带 / BOA 旋钮可选"),
            "midsoleTech": str(res.get("spec3") or "高回弹轻量缓震中底"),
            "outsoleTraction": str(res.get("spec4") or "多向防滑抓地大底"),
            "fitWidth": str(res.get("spec5") or "标准楦型，提供宽版可选"),
            "comfortRating": 5,
            "tractionRating": 4,
            "techHighlights": highlights,
            "proUsers": "巡回赛新款",
            "targetPlayer": str(res.get("targetPlayer") or "追求舒适走场与抓地力的球友"),
            "accentColor": "#047857",
            "imageQuery": name_en,
        }
        return "shoes", entry

    if section == "tech":
        if brand not in VALID_TECH_BRANDS or cat not in VALID_TECH_CATS:
            return None
        tech_id = slug if slug.startswith("tech-") else f"tech-{slug}"
        entry = {
            "id": tech_id,
            "brand": brand,
            "category": cat,
            "year": year,
            "releasedAt": released_at,
            "addedAt": added_at,
            "name": name_zh,
            "nameEn": name_en,
            "launchPriceCny": price_cny,
            "models": models,
            "tagline": str(res.get("tagline") or ""),
            "coreSensorTech": str(res.get("spec1") or "新一代高精度光学/雷达/GPS 传感引擎"),
            "keyMetrics": str(res.get("spec2") or "完整下场与练习核心数据指标"),
            "connectivity": str(res.get("spec3") or "蓝牙 / Wi-Fi / 官方 App 生态互联"),
            "batteryOrPower": str(res.get("spec4") or "内置可充电长续航锂电池"),
            "subscriptionInfo": str(res.get("spec5") or "基础功能免费，高阶球场/热图视官方政策订阅"),
            "techHighlights": highlights,
            "targetPlayer": str(res.get("targetPlayer") or "想第一时间体验最新一代高球智能电子设备的球友"),
            "accentColor": "#1E3A8A",
            "imageQuery": name_en,
        }
        return "tech", entry

    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Monthly month-end golf gear encyclopedia auto-audit.")
    parser.add_argument("--force", action="store_true", help="Run even if today is not the last day of the month.")
    parser.add_argument("--model", default="qwen3.5:9b", help="Local Ollama model name.")
    parser.add_argument("--days", type=int, default=35, help="Lookback window in days.")
    parser.add_argument("--max-add", type=int, default=10, help="Max new entries to admit in one monthly run.")
    args = parser.parse_args()

    now_myt = dt.datetime.now(MYT)
    if not args.force and not is_last_day_of_month(now_myt.date()):
        print(f"[SKIP] Today is {now_myt.date()} MYT (not month-end).")
        return 0

    print(f"=== [KL Fairway] Monthly Gear Audit started at {now_myt.strftime('%Y-%m-%d %H:%M MYT')} ===")
    existing_ids, corpus = load_existing_fingerprints()
    cutoff = now_myt - dt.timedelta(days=args.days)

    candidates: list[dict] = []
    seen_titles: set[str] = set()

    for source_name, url in WP_SOURCES:
        try:
            posts = http_get_json(url, timeout=16)
            if not isinstance(posts, list):
                continue
        except Exception as exc:
            print(f"[WARN] {source_name} fetch failed: {exc}", file=sys.stderr)
            continue

        for p in posts:
            pub_raw = p.get("date_gmt") or p.get("date") or ""
            try:
                pub_dt = dt.datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
                if pub_dt.tzinfo is None:
                    pub_dt = pub_dt.replace(tzinfo=dt.timezone.utc)
                pub_myt = pub_dt.astimezone(MYT)
            except Exception:
                pub_myt = now_myt
            if pub_myt < cutoff:
                continue

            title = clean_html((p.get("title") or {}).get("rendered", ""))
            tl = title.lower()
            if not title or tl in seen_titles:
                continue
            if any(bad in tl for bad in SKIP_TITLES):
                continue
            if not any(trig in tl for trig in RELEASE_TRIGGERS):
                continue

            seen_titles.add(tl)
            excerpt = clean_html((p.get("excerpt") or {}).get("rendered", ""))
            media = (p.get("_embedded") or {}).get("wp:featuredmedia") or []
            wp_img = media[0].get("source_url") if (isinstance(media, list) and media and isinstance(media[0], dict)) else None
            candidates.append(
                {
                    "source": source_name,
                    "title": title,
                    "excerpt": excerpt,
                    "wpImg": wp_img,
                    "pubDate": pub_myt.strftime("%Y-%m-%d"),
                }
            )

    print(f"[INFO] Found {len(candidates)} recent release candidates in the past {args.days} days.")

    if AUTO_ADDED_PATH.exists():
        auto_data = json.loads(AUTO_ADDED_PATH.read_text("utf-8"))
    else:
        auto_data = {"updatedAt": "", "lastCheckedAt": "", "clubs": [], "shafts": [], "shoes": [], "tech": []}

    img_map = json.loads(IMAGE_MAP_PATH.read_text("utf-8")) if IMAGE_MAP_PATH.exists() else {}

    added_count = 0
    for cand in candidates:
        if added_count >= args.max_add:
            break
        # Pre-check Shopify for standalone product photo + live retail price hint
        shop_img, price_hint = search_shopify_product(cand["title"][:60])
        built = build_entry_via_ollama(cand, price_hint, model=args.model, year_now=now_myt.year)
        if not built:
            continue
        section, entry = built
        if model_already_exists(entry.get("nameEn") or entry.get("series") or entry["name"], existing_ids, corpus):
            print(f"[DUP] Skip already cataloged: {entry['id']} ({entry['name']})")
            continue

        # Refine Shopify photo using exact extracted model name if needed
        if not shop_img:
            shop_img, refined_price = search_shopify_product(entry.get("imageQuery") or entry["name"])
            if refined_price and entry.get("launchPriceCny") == "¥待定":
                entry["launchPriceCny"] = refined_price

        chosen_img = shop_img or cand.get("wpImg")
        if not chosen_img or not download_and_compress_image(chosen_img, entry["id"]):
            print(f"[NO_IMG] Skip without verified photo: {entry['id']}")
            continue

        auto_data.setdefault(section, []).append(entry)
        img_map[entry["id"]] = f"gear/catalog/{entry['id']}.jpg"
        existing_ids.add(entry["id"])
        corpus += "\n" + (entry.get("nameEn") or entry["name"]).lower()
        added_count += 1
        print(f"[ADDED] ({section}) {entry['id']} | {entry['name']} | {entry.get('launchPriceCny')}")

    stamp = now_myt.strftime("%Y-%m-%d %H:%M MYT")
    auto_data["lastCheckedAt"] = stamp
    if added_count > 0:
        auto_data["updatedAt"] = stamp
        publish(IMAGE_MAP_PATH, dict(sorted(img_map.items())))
    publish(AUTO_ADDED_PATH, auto_data)

    print(f"=== [KL Fairway] Monthly Gear Audit done: +{added_count} new items added ===")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
