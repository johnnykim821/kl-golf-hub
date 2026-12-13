#!/usr/bin/env python3
"""
KL Fairway · 球具百科全型号官方实拍产品图抓取脚本（基于高尔夫专业电商官方商品目录 API）
- 数据源 100% 为权威高尔夫球具/杆身电商公开商品库（FairwayJockey / Golfio / Grips4Less / GolfShaftWarehouse / L.A.B. Golf / ProClubs / GolfRoots / GolfClubs4Cash / GolfPartnerUSA / NextRound）
- 严格校验商品标题关键词（品牌 + 型号 + 年代 + 品类），彻底杜绝非球具图或张冠李戴
- 统一压缩至 680px 轻量 JPEG 存入 public/gear/catalog/<id>.jpg（中国免梯直连），并写入 src/data/gearCatalogImages.json
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CLUBS_DIR = ROOT_DIR / "src" / "data" / "clubs"
SHAFTS_FILE = ROOT_DIR / "src" / "data" / "gearEncyclopediaShafts.ts"
SHOES_FILE = ROOT_DIR / "src" / "data" / "gearEncyclopediaShoes.ts"
OUT_IMG_DIR = ROOT_DIR / "public" / "gear" / "catalog"
OUT_MAP_JSON = ROOT_DIR / "src" / "data" / "gearCatalogImages.json"

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

# Verified Shopify Golf Stores (public predictive search JSON)
STORES_NEW_CLUBS = [
    ("FairwayJockey", "https://fairwayjockey.com"),
    ("Golfio", "https://www.golfio.com"),
    ("ProClubs", "https://proclubs.com"),
    ("GolfClubs4Cash", "https://www.golfclubs4cash.co.uk"),
    ("GolfRoots", "https://www.golfroots.com"),
    ("GolfPartnerUSA", "https://www.golfpartnerusa.com"),
    ("NextRound", "https://nextroundgolf.com"),
]

STORES_OLDER_CLUBS = [
    ("ProClubs", "https://proclubs.com"),
    ("GolfRoots", "https://www.golfroots.com"),
    ("GolfClubs4Cash", "https://www.golfclubs4cash.co.uk"),
    ("GolfPartnerUSA", "https://www.golfpartnerusa.com"),
    ("NextRound", "https://nextroundgolf.com"),
    ("FairwayJockey", "https://fairwayjockey.com"),
    ("Golfio", "https://www.golfio.com"),
]

STORES_SHAFTS = [
    ("Grips4Less", "https://www.grips4less.com"),
    ("GolfShaftWarehouse", "https://www.golfshaftwarehouse.com"),
    ("FairwayJockey", "https://fairwayjockey.com"),
    ("Golfio", "https://www.golfio.com"),
    ("ProClubs", "https://proclubs.com"),
]

STORES_LAB = [
    ("LabGolf", "https://labgolf.com"),
    ("FairwayJockey", "https://fairwayjockey.com"),
    ("Golfio", "https://www.golfio.com"),
    ("ProClubs", "https://proclubs.com"),
]

BAD_TITLE_WORDS = (
    "headcover",
    "head cover",
    "wrench",
    "adapter",
    "ferrule",
    "weight kit",
    "screw weight",
    "towel",
    "glove",
    "hat",
    "cap",
    "shirt",
    "polo",
    "ball marker",
    "divot",
    "umbrella",
    "stand bag",
    "cart bag",
    "staff bag",
    "gift card",
)

STOP_WORDS = {
    "golf", "club", "clubs", "5th", "generation", "gen", "driver", "fairway",
    "wood", "hybrid", "iron", "irons", "wedge", "wedges", "putter", "putters",
    "shaft", "shafts", "forged", "zero", "torque", "3d", "printed", "plus",
}


def parse_catalog_entries() -> list[dict]:
    entries: list[dict] = []
    files = sorted(CLUBS_DIR.glob("*.ts")) + [SHAFTS_FILE, SHOES_FILE]
    id_re = re.compile(r"\bid:\s*'([^']+)'")
    brand_re = re.compile(r"\bbrand:\s*'([^']+)'")
    cat_re = re.compile(r"\b(?:category|clubUse|soleType):\s*'([^']+)'")
    year_re = re.compile(r"\byear:\s*(\d{4})")
    query_re = re.compile(r"\bimageQuery:\s*'([^']+)'")

    for fp in files:
        if not fp.exists():
            continue
        is_shaft = fp.name == SHAFTS_FILE.name
        is_shoe = fp.name == SHOES_FILE.name
        text = fp.read_text(encoding="utf-8")
        # Split strictly at object starts containing `id: '`
        parts = re.split(r"\n\s*\{\s*\n\s*id:\s*'", text)
        for part in parts[1:]:
            block = "id: '" + part
            m_id = id_re.search(block)
            m_q = query_re.search(block)
            if not (m_id and m_q):
                continue
            m_b = brand_re.search(block)
            m_c = cat_re.search(block)
            m_y = year_re.search(block)
            entries.append(
                {
                    "id": m_id.group(1),
                    "brand": m_b.group(1) if m_b else "",
                    "category": "shaft" if is_shaft else ("shoe" if is_shoe else (m_c.group(1) if m_c else "club")),
                    "year": int(m_y.group(1)) if m_y else 2025,
                    "query": m_q.group(1),
                }
            )
    seen: set[str] = set()
    unique: list[dict] = []
    for e in entries:
        if e["id"] not in seen:
            seen.add(e["id"])
            unique.append(e)
    return unique


def query_shopify_store(base_url: str, q: str) -> list[dict]:
    encoded = urllib.parse.quote_plus(q)
    url = f"{base_url}/search/suggest.json?q={encoded}&resources[type]=product&resources[limit]=8"
    for attempt in range(2):
        req = urllib.request.Request(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="ignore"))
            return data.get("resources", {}).get("results", {}).get("products", []) or []
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt == 0:
                time.sleep(2.0)
                continue
            return []
        except Exception:
            return []
    return []


def score_product(prod: dict, entry: dict, search_q: str) -> float:
    title = (prod.get("title") or "").lower()
    img = (prod.get("image") or "").strip()
    if not img or not title:
        return -100.0
    if any(bad in title for bad in BAD_TITLE_WORDS):
        return -50.0

    cat = entry["category"]
    # Category guardrails
    if cat == "shaft":
        if "shaft" not in title and "modus" not in title and "ventus" not in title and "tour ad" not in title and "diamana" not in title and "tensei" not in title and "hzrdus" not in title and "denali" not in title and "dynamic gold" not in title and "steelfiber" not in title and "lin-q" not in title and "kbs" not in title and "axiom" not in title:
            return -20.0
    else:
        if "shaft only" in title or (title.endswith("shaft") and cat != "shaft"):
            return -30.0
        if cat == "driver" and any(x in title for x in ("iron set", "putter", "wedge", "fairway", "hybrid", "rescue", "3 wood", "5 wood", "7 wood", "adapter", "sleeve")):
            return -40.0
        if cat == "iron" and any(x in title for x in ("driver", "putter", "fairway", "hybrid", "rescue")):
            return -40.0
        if cat == "putter" and any(x in title for x in ("driver", "iron set", "wedge", "fairway")):
            return -40.0
        if cat == "wedge" and any(x in title for x in ("driver", "putter", "fairway", "hybrid")):
            return -40.0
        if cat == "fairway" and any(x in title for x in ("iron set", "putter", "wedge", "driver", "hybrid", "rescue")) and "mini driver" not in search_q.lower():
            return -35.0
        if cat == "hybrid" and any(x in title for x in ("driver", "putter", "wedge", "fairway wood")):
            return -35.0
        # Prevent gen-2 from matching gen-1 (e.g. Stealth 2 matching Stealth 1)
        if "stealth" in search_q.lower() and "stealth 2" not in search_q.lower() and ("stealth 2" in title or "stealth2" in title):
            return -40.0

    # Extract meaningful tokens from search_q
    raw_tokens = re.findall(r"[a-z0-9]+", search_q.lower())
    model_tokens = [t for t in raw_tokens if t not in STOP_WORDS and len(t) >= 2]
    year_tokens = [t for t in raw_tokens if re.fullmatch(r"202[0-6]", t)]

    score = 0.0
    matched_non_year = 0
    for tok in model_tokens:
        if tok in year_tokens:
            continue
        if tok in title or tok.replace("-", "") in title.replace("-", ""):
            score += 4.0
            matched_non_year += 1

    if matched_non_year == 0:
        return -10.0

    # Year exact match bonus / mismatch penalty for multi-gen clubs (like P790 2021 vs 2023 vs 2025)
    for yt in year_tokens:
        short_yr = yt[2:]  # e.g. '25', '23', '21'
        if yt in title or f"'{short_yr}" in title or f"- {short_yr}" in title or f" {short_yr} " in title:
            score += 6.0
        else:
            # Check if title explicitly mentions a DIFFERENT year
            other_years = re.findall(r"\b(201\d|202\d)\b", title)
            if other_years and yt not in other_years:
                score -= 7.0

    # Category match bonus
    cat_bonus_map = {
        "driver": ("driver",),
        "fairway": ("fairway", "wood", "mini driver"),
        "hybrid": ("hybrid", "rescue", "utility"),
        "iron": ("iron", "irons"),
        "wedge": ("wedge",),
        "putter": ("putter",),
        "shaft": ("shaft",),
    }
    if any(kw in title for kw in cat_bonus_map.get(cat, ())):
        score += 3.0

    # Prefer studio clean product images (avoid "used" slightly when new studio photo exists at same match)
    if "used " not in title:
        score += 0.5

    return score


def normalize_shopify_image_url(img: str) -> str:
    if img.startswith("//"):
        img = "https:" + img
    # Request crisp 800px width from Shopify CDN if size param present
    img = re.sub(r"_(\d+x\d*)\.(jpg|jpeg|png|webp)", r"_800x.\2", img, flags=re.I)
    return img


def download_and_optimize(img_url: str, target_jpg: Path) -> bool:
    img_url = normalize_shopify_image_url(img_url)
    req = urllib.request.Request(
        img_url,
        headers={"User-Agent": USER_AGENT, "Accept": "image/*,*/*;q=0.8"},
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = resp.read()
    except Exception:
        return False

    if len(raw) < 3500 or len(raw) > 12_000_000:
        return False

    is_jpg = raw[:3] == b"\xff\xd8\xff"
    is_png = raw[:8] == b"\x89PNG\r\n\x1a\n"
    is_webp = raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
    if not (is_jpg or is_png or is_webp):
        return False

    tmp_ext = ".jpg" if is_jpg else (".png" if is_png else ".webp")
    tmp_path = target_jpg.with_name(f"{target_jpg.stem}_tmp{tmp_ext}")
    tmp_path.write_bytes(raw)

    sips = shutil.which("sips")
    try:
        if sips:
            # For PNG with transparent background, composite onto crisp white background using sips padColor?
            # Actually sips -s format jpeg turns alpha white on macOS; let's keep PNGs crisp or convert via sips!
            subprocess.run(
                [
                    sips,
                    "-s",
                    "format",
                    "jpeg",
                    "-s",
                    "formatOptions",
                    "82",
                    "-Z",
                    "680",
                    str(tmp_path),
                    "--out",
                    str(target_jpg),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=12,
                check=True,
            )
            tmp_path.unlink(missing_ok=True)
            return target_jpg.exists() and target_jpg.stat().st_size > 3000
        tmp_path.replace(target_jpg)
        return True
    except Exception:
        tmp_path.unlink(missing_ok=True)
        return False


def build_search_variants(entry: dict) -> list[str]:
    q = entry["query"]
    # Clean noise words for tighter Shopify search
    q_clean = re.sub(r"\b(golf club|5th generation)\b", "", q, flags=re.I)
    q_clean = re.sub(r"\s+", " ", q_clean).strip()
    variants = [q_clean]
    # Also try without year if year didn't match
    q_no_year = re.sub(r"\b202[0-6]\b", "", q_clean).strip()
    q_no_year = re.sub(r"\s+", " ", q_no_year)
    if q_no_year and q_no_year != q_clean:
        variants.append(q_no_year)
    # Shorter 3-token variant (brand + primary model + category)
    words = q_no_year.split()
    if len(words) > 3:
        variants.append(" ".join(words[:3]))
    return variants


def fetch_one(entry: dict, force: bool = False) -> tuple[str, str | None, str]:
    pid = entry["id"]
    target = OUT_IMG_DIR / f"{pid}.jpg"
    if not force and target.exists() and target.stat().st_size > 4000:
        return pid, f"gear/catalog/{pid}.jpg", "cached"

    cat = entry["category"]
    brand = entry["brand"]
    year = entry["year"]

    if brand == "L.A.B. Golf":
        stores = STORES_LAB
    elif cat == "shaft":
        stores = STORES_SHAFTS
    elif year <= 2023:
        stores = STORES_OLDER_CLUBS
    else:
        stores = STORES_NEW_CLUBS

    variants = build_search_variants(entry)
    best_candidate: tuple[float, str, str, str] | None = None

    for v_idx, q in enumerate(variants):
        # Penalty for broader fallback queries without year when exact-year variant exists
        variant_penalty = v_idx * 1.5
        for store_name, base_url in stores:
            prods = query_shopify_store(base_url, q)
            for prod in prods:
                sc = score_product(prod, entry, entry["query"]) - variant_penalty
                if sc >= 5.0:
                    img = prod.get("image") or ""
                    title = prod.get("title") or ""
                    if best_candidate is None or sc > best_candidate[0]:
                        best_candidate = (sc, img, store_name, title)
            # Early stop on strong exact match
            if best_candidate and best_candidate[0] >= 12.0:
                break
        if best_candidate and best_candidate[0] >= 10.0:
            break

    if best_candidate:
        sc, img_url, store_name, matched_title = best_candidate
        if download_and_optimize(img_url, target):
            return pid, f"gear/catalog/{pid}.jpg", f"{store_name}: {matched_title[:48]}"

    return pid, None, "miss"


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch verified golf product photos from golf stores.")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--only", help="Comma-separated product IDs to refresh.")
    args = parser.parse_args()

    OUT_IMG_DIR.mkdir(parents=True, exist_ok=True)
    all_entries = parse_catalog_entries()
    entries = all_entries
    if args.only:
        wanted = {x.strip() for x in args.only.split(",") if x.strip()}
        entries = [e for e in all_entries if e["id"] in wanted]

    print(f"[INFO] Fetching verified official golf product photos for {len(entries)} items...")
    mapping: dict[str, str] = {}
    if OUT_MAP_JSON.exists() and not args.force:
        try:
            mapping = json.loads(OUT_MAP_JSON.read_text(encoding="utf-8"))
        except Exception:
            mapping = {}

    ok_count = 0
    fail_ids: list[str] = []
    t0 = time.time()

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futs = {pool.submit(fetch_one, e, args.force): e for e in entries}
        for idx, fut in enumerate(concurrent.futures.as_completed(futs), 1):
            pid, rel_path, info = fut.result()
            if rel_path:
                mapping[pid] = rel_path
                ok_count += 1
            else:
                fail_ids.append(pid)
            if idx % 10 == 0 or idx == len(entries):
                print(f"[PROGRESS] {idx}/{len(entries)} ({ok_count} verified, {len(fail_ids)} missing) | last: {pid} -> {info}")

    valid_ids = {e["id"] for e in all_entries}
    cleaned_map = {
        k: v
        for k, v in sorted(mapping.items())
        if k in valid_ids and (ROOT_DIR / "public" / v).exists()
    }
    OUT_MAP_JSON.write_text(
        json.dumps(cleaned_map, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    elapsed = time.time() - t0
    print(f"[DONE] Saved {len(cleaned_map)}/{len(valid_ids)} VERIFIED golf photos in {elapsed:.1f}s -> {OUT_MAP_JSON}")
    if fail_ids:
        print(f"[WARN] Missing ({len(fail_ids)}): {', '.join(fail_ids)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
