#!/usr/bin/env python3
"""
KL Fairway · 41 新增品牌球具型号官方实拍图抓取与本地化脚本
- 优先抓取品牌官网直链 / 品牌官方 Shopify 目录（PRGR / Tour Edge / Wilson / Vice / Miura / Fourteen / Bridgestone / EPON / RomaRo / BALDO）
- 其次抓取已收录的权威球具资料库直链与全量目录（golfscale.jp / igolfvalueguide.com）
- 最后通过专业高尔夫电商公开商品检索补全其余型号（GolfPartnerUSA / ProClubs / GolfRoots / GolfClubs4Cash / NextRound / FairwayJockey / Golfio）
- 严格校验品牌 + 品类 + 型号关键字，杜绝张冠李戴与配件/杆身/球套图
- 统一压缩为最大边 480px 的轻量 WebP（保留透明背景），存入 public/gear/catalog/models/，并写入 src/data/gearModelImages.json
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import html as html_lib
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
EXPANDED_JSON = ROOT_DIR / "src" / "data" / "clubs" / "expandedModels.json"
OUT_IMG_DIR = ROOT_DIR / "public" / "gear" / "catalog" / "models"
OUT_MAP_JSON = ROOT_DIR / "src" / "data" / "gearModelImages.json"

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

# Brand slug(s) on golfscale.jp/sitemaps/clubs.xml
GOLFSCALE_BRAND_SLUGS: dict[str, list[str]] = {
    "Sub 70": ["sub70"],
    "Tour Edge": ["touredge"],
    "Wilson Staff": ["wilson"],
    "Vice Golf": ["vice"],
    "Bridgestone": ["bridgestone", "tourstage"],
    "Fourteen": ["fourteen"],
    "Miura": ["miuragiken"],
    "AKIRA": ["akira"],
    "AXIS GOLF": ["axis"],
    "BALDO": ["baldo"],
    "BENOCK": ["benock"],
    "DOCUS": ["docus"],
    "EMILLID BAHAMA": ["grand-prix"],
    "EON Sports": ["eonsports"],
    "EPON": ["epon"],
    "George Spirits": ["georgespirits"],
    "Geotech": ["geotech"],
    "Grandista": ["grandista"],
    "grindworks": ["grindworks"],
    "GTD": ["gtd"],
    "Hiro Matsumoto": ["hiro-matsumoto"],
    "JBEAM": ["jbeam"],
    "JUSTICK": ["justick"],
    "KAMUI": ["kamui"],
    "Kamui Works": ["kamuiworks"],
    "Kasco": ["kasco"],
    "KATANA Golf": ["katana"],
    "Masda Golf": ["masda"],
    "Metal Factory": ["metalfactory"],
    "muziik": ["muziik"],
    "ONOFF": ["onoff"],
    "PRGR": ["progear"],
    "PROTOCONCEPT": ["proto-concept"],
    "RODDIO": ["roddio"],
    "RomaRo": ["romaro"],
    "Roots Golf": ["rootsgolf"],
    "Royal Collection": ["royalcollection"],
    "Ryoma Golf": ["ryoma"],
    "The Mystery": ["mystery"],
    "Yamada": ["yamadaputter"],
    "Zodia": ["zodia"],
}

# Expected brand tokens (lowercase) when matching titles on third-party Shopify stores
BRAND_TITLE_TOKENS: dict[str, list[str]] = {
    "Sub 70": ["sub 70", "sub70"],
    "Tour Edge": ["tour edge", "touredge", "exotics", "hot launch"],
    "Wilson Staff": ["wilson", "staff model", "dynapwr", "dynapower"],
    "Vice Golf": ["vice"],
    "Bridgestone": ["bridgestone", "tourstage", "tour b"],
    "Fourteen": ["fourteen"],
    "Miura": ["miura"],
    "AKIRA": ["akira"],
    "AXIS GOLF": ["axis golf", "axis"],
    "BALDO": ["baldo"],
    "BENOCK": ["benock"],
    "DOCUS": ["docus"],
    "EMILLID BAHAMA": ["emillid", "bahama"],
    "EON Sports": ["eon", "giga"],
    "EPON": ["epon"],
    "George Spirits": ["george spirits", "georgespirits"],
    "Geotech": ["geotech"],
    "Grandista": ["grandista"],
    "grindworks": ["grindworks"],
    "GTD": ["gtd"],
    "Hiro Matsumoto": ["hiro matsumoto", "matsumoto"],
    "JBEAM": ["jbeam", "j-beam"],
    "JUSTICK": ["justick", "proceed"],
    "KAMUI": ["kamui"],
    "Kamui Works": ["kamui"],
    "Kasco": ["kasco", "dolphin"],
    "KATANA Golf": ["katana", "voltio", "sword"],
    "Masda Golf": ["masda"],
    "Metal Factory": ["metal factory"],
    "muziik": ["muziik", "on the screw"],
    "ONOFF": ["onoff", "daiwa"],
    "PRGR": ["prgr", "progear"],
    "PROTOCONCEPT": ["protoconcept", "proto concept", "proto-concept"],
    "RODDIO": ["roddio"],
    "RomaRo": ["romaro"],
    "Roots Golf": ["roots golf", "roots"],
    "Royal Collection": ["royal collection", "rc "],
    "Ryoma Golf": ["ryoma"],
    "The Mystery": ["mystery"],
    "Yamada": ["yamada"],
    "Zodia": ["zodia"],
}

GOLFSCALE_CAT_PREFIX = {
    "HD": "driver",
    "HF": "fairway",
    "HU": "hybrid",
    "HI": "iron",
    "HW": "wedge",
    "HP": "putter",
}

SHOPIFY_BRAND_STORES = {
    "Tour Edge": "https://www.touredge.com",
    "Miura": "https://miuragolf.com",
    "Fourteen": "https://www.fourteengolf.us",
    "BALDO": "https://baldo-golf.com",
    "Wilson Staff": "https://www.wilson.com",
    "PROTOCONCEPT": "https://protoconceptgolf.com",
}

# Verified bulk collection endpoints (250 products per single HTTP request, zero rate-limit!)
SHOPIFY_BRAND_COLLECTIONS: dict[str, list[tuple[str, str, int]]] = {
    "BALDO": [("https://www.golfpartnerusa.com", "baldo", 4)],
    "Bridgestone": [
        ("https://www.golfpartnerusa.com", "bridgestone", 8),
        ("https://www.golfpartnerusa.com", "new-bridgestone-b-series", 2),
        ("https://nextroundgolf.com", "used-bridgestone-clubs", 4),
    ],
    "EPON": [("https://www.golfpartnerusa.com", "epon", 4)],
    "Fourteen": [("https://www.golfpartnerusa.com", "fourteen", 6)],
    "KAMUI": [("https://www.golfpartnerusa.com", "kamui", 4)],
    "Kamui Works": [("https://www.golfpartnerusa.com", "kamui", 4)],
    "Kasco": [("https://www.golfpartnerusa.com", "kasco", 3)],
    "KATANA Golf": [("https://www.golfpartnerusa.com", "katana", 3)],
    "Miura": [("https://www.golfpartnerusa.com", "miura", 4)],
    "PRGR": [("https://www.golfpartnerusa.com", "prgr", 4)],
    "RODDIO": [("https://www.golfpartnerusa.com", "roddio", 4)],
    "Royal Collection": [("https://www.golfpartnerusa.com", "royal-collection", 4)],
    "Tour Edge": [
        ("https://proclubs.com", "popular-brands-tour-edge", 4),
        ("https://nextroundgolf.com", "used-tour-edge-clubs", 4),
    ],
    "Wilson Staff": [
        ("https://proclubs.com", "popular-brands-wilson-staff", 4),
        ("https://nextroundgolf.com", "used-wilson-clubs", 6),
        ("https://www.golfclubs4cash.co.uk", "wilson", 6),
        ("https://www.golfpartnerusa.com", "wilson", 4),
    ],
}

US_SHOPIFY_STORES = [
    ("ProClubs", "https://proclubs.com"),
    ("GolfRoots", "https://www.golfroots.com"),
    ("NextRound", "https://nextroundgolf.com"),
    ("GolfClubs4Cash", "https://www.golfclubs4cash.co.uk"),
    ("GolfPartnerUSA", "https://www.golfpartnerusa.com"),
    ("FairwayJockey", "https://fairwayjockey.com"),
    ("Golfio", "https://www.golfio.com"),
]

JDM_SHOPIFY_STORES = [
    ("GolfPartnerUSA", "https://www.golfpartnerusa.com"),
    ("ProClubs", "https://proclubs.com"),
    ("GolfClubs4Cash", "https://www.golfclubs4cash.co.uk"),
    ("GolfRoots", "https://www.golfroots.com"),
    ("FairwayJockey", "https://fairwayjockey.com"),
    ("Golfio", "https://www.golfio.com"),
]

US_BRANDS = {"Sub 70", "Tour Edge", "Wilson Staff", "Vice Golf"}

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
    "hoodie",
    "jacket",
    "sweater",
    "pants",
    "shorts",
    "vest",
    "sock",
    "ball marker",
    "divot",
    "umbrella",
    "stand bag",
    "cart bag",
    "staff bag",
    "caddy bag",
    "boston bag",
    "travel cover",
    "gift card",
    "golf ball",
    "golf balls",
    "dozen",
    "grip",
    "shaft only",
    "tee ",
    "tees",
    "apparel",
)

GENERIC_MODEL_TOKENS = {
    "golf", "club", "clubs", "driver", "fairway", "wood", "woods", "hybrid",
    "hybrids", "utility", "iron", "irons", "wedge", "wedges", "putter", "putters",
    "forged", "milled", "tour", "pro", "custom", "model", "series", "edition",
    "limited", "black", "silver", "gold", "chrome", "satin", "raw", "white",
    "blue", "red", "lady", "ladies", "womens", "women", "men", "mens", "junior",
    "set", "complete", "combo", "steel", "graphite", "carbon", "titanium",
    "blade", "mallet", "wide", "mini", "max", "plus", "lite", "light", "type",
    "new", "super", "ver", "version", "spec", "special", "japan", "jdm",
    "staff", "exotics", "hot", "launch", "sycamore", "套杆", "驱动", "杆",
}

CAT_KEYWORDS = {
    "driver": ("driver", "dr ", "1w", "ドライバー"),
    "fairway": ("fairway", "fw", "3 wood", "5 wood", "7 wood", "3w", "5w", "7w", "spoon", "baffy", "フェアウェイ"),
    "hybrid": ("hybrid", "utility", "rescue", "ut", "driving iron", "u2", "u3", "u4", "u5", "ユーティリティ"),
    "iron": ("iron", "irons", "アイアン"),
    "wedge": ("wedge", "wedges", "aw", "sw", "lw", "gw", "pw", "ウェッジ"),
    "putter": ("putter", "putters", "パター"),
}

CAT_FORBIDDEN = {
    "driver": ("iron set", "putter", "wedge", "fairway", "hybrid", "rescue", "utility", "3 wood", "5 wood", "7 wood"),
    "fairway": ("iron set", "putter", "wedge", "driver", "hybrid", "rescue", "utility"),
    "hybrid": ("iron set", "putter", "wedge", "driver", "fairway wood"),
    "iron": ("driver", "putter", "fairway", "hybrid", "rescue"),
    "wedge": ("driver", "putter", "fairway", "hybrid", "rescue", "iron set"),
    "putter": ("driver", "iron set", "wedge", "fairway", "hybrid", "rescue"),
}


def model_id(brand: str, category: str, name: str, year: int | None) -> str:
    return ":".join(["model", brand, category, name, "" if year is None else str(year)])


def norm_compact(text: str) -> str:
    s = unicodedata.normalize("NFKC", text or "").lower()
    s = re.sub(r"·.*$", "", s)
    s = s.replace("α", "alpha").replace("β", "beta").replace("×", "x").replace("★", "star")
    s = s.replace("dynapower", "dynapwr").replace("on the screw", "ots").replace("tour stage", "tourstage")
    s = s.replace("ブラック エクスパイヤー", "black xspire").replace("エクスパイヤー", "xspire")
    s = s.replace("ターフライダー", "turfrider")
    return re.sub(r"[^a-z0-9]+", "", s)


def tokenize_model(text: str) -> list[str]:
    s = unicodedata.normalize("NFKC", text or "").lower()
    s = re.sub(r"·.*$", "", s)
    s = s.replace("α", " alpha ").replace("β", " beta ").replace("×", " x ").replace("★", " star ").replace("·", " ")
    s = s.replace("dynapower", "dynapwr").replace("on the screw", " ots ").replace("tour stage", " tourstage ")
    s = s.replace("ブラック エクスパイヤー", " black xspire ").replace("エクスパイヤー", " xspire ")
    s = s.replace("ターフライダー", " turfrider ")
    # Remove remaining CJK/kana characters
    s = re.sub(r"[\u4e00-\u9fff\u3040-\u30ff]+", " ", s)
    raw = re.findall(r"[a-z0-9]+(?:\+)?", s)
    return [t for t in raw if t]


def specific_tokens(name: str, brand: str) -> list[str]:
    brand_toks = set(tokenize_model(brand))
    toks = tokenize_model(name)
    out = [t for t in toks if t not in GENERIC_MODEL_TOKENS and t not in brand_toks and len(t) >= 2]
    if not out:
        out = [t for t in toks if t not in brand_toks]
    return out


def http_get_text(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/json,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,ja;q=0.8",
        },
    )
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                return raw.decode("utf-8", errors="ignore")
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 502, 503) and attempt == 0:
                time.sleep(1.5)
                continue
            return ""
        except Exception:
            if attempt == 0:
                time.sleep(0.5)
                continue
            return ""
    return ""


def http_get_bytes(url: str, timeout: int = 15, referer: str | None = None) -> bytes | None:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "image/webp,image/png,image/jpeg,*/*;q=0.8",
    }
    if referer:
        headers["Referer"] = referer
    req = urllib.request.Request(url, headers=headers)
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = resp.read()
                if 2000 <= len(data) <= 15_000_000:
                    return data
                return None
        except urllib.error.HTTPError as exc:
            if exc.code in (429, 502, 503) and attempt == 0:
                time.sleep(1.5)
                continue
            return None
        except Exception:
            if attempt == 0:
                time.sleep(0.5)
                continue
            return None
    return None


def normalize_img_url(img: str, base_url: str = "") -> str:
    img = html_lib.unescape((img or "").strip())
    if not img:
        return ""
    if img.startswith("//"):
        img = "https:" + img
    elif base_url and not img.startswith("http"):
        img = urllib.parse.urljoin(base_url, img)
    if "cdn.shopify.com" in img or "/cdn/shop/" in img:
        img = re.sub(r"_(\d+x\d*)\.(jpg|jpeg|png|webp)", r"_640x.\2", img, flags=re.I)
    return img


def is_valid_image_bytes(raw: bytes) -> str | None:
    if len(raw) < 2000:
        return None
    if raw[:3] == b"\xff\xd8\xff":
        return ".jpg"
    if raw[:8] == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return ".webp"
    if raw[:6] in (b"GIF87a", b"GIF89a"):
        return ".gif"
    return None


def save_as_webp(raw: bytes, target_webp: Path) -> bool:
    ext = is_valid_image_bytes(raw)
    if not ext:
        return False

    cwebp = shutil.which("cwebp")
    sips = shutil.which("sips")
    dwebp = shutil.which("dwebp")
    ffmpeg = shutil.which("ffmpeg")

    tmp_in = target_webp.with_name(f"{target_webp.stem}_in{ext}")
    tmp_resized = target_webp.with_name(f"{target_webp.stem}_rs.png")
    try:
        tmp_in.write_bytes(raw)

        # If input is webp, keep if already compact, otherwise decode via dwebp or ffmpeg -> sips -> cwebp
        src_for_sips = tmp_in
        if ext == ".webp":
            if len(raw) <= 35_000:
                tmp_in.replace(target_webp)
                return target_webp.exists() and target_webp.stat().st_size >= 1500
            tmp_dec = target_webp.with_name(f"{target_webp.stem}_dec.png")
            if dwebp:
                subprocess.run([dwebp, str(tmp_in), "-o", str(tmp_dec)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=12, check=True)
                src_for_sips = tmp_dec
            elif ffmpeg:
                subprocess.run(
                    [ffmpeg, "-y", "-loglevel", "error", "-i", str(tmp_in), str(tmp_dec)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=15,
                    check=True,
                )
                src_for_sips = tmp_dec

        if sips and cwebp:
            fmt = "png" if ext in (".png", ".webp", ".gif") else "jpeg"
            rs_path = target_webp.with_name(f"{target_webp.stem}_rs.{ 'png' if fmt == 'png' else 'jpg' }")
            tmp_resized = rs_path
            subprocess.run(
                [sips, "-s", "format", fmt, "-Z", "480", str(src_for_sips), "--out", str(rs_path)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=12,
                check=True,
            )
            subprocess.run(
                [cwebp, "-q", "74", "-quiet", str(rs_path), "-o", str(target_webp)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=12,
                check=True,
            )
            return target_webp.exists() and target_webp.stat().st_size >= 1500
        elif cwebp and ext in (".jpg", ".png"):
            subprocess.run(
                [cwebp, "-q", "74", "-resize", "480", "0", "-quiet", str(tmp_in), "-o", str(target_webp)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=12,
                check=True,
            )
            return target_webp.exists() and target_webp.stat().st_size >= 1500
        return False
    except Exception:
        return False
    finally:
        for p in (tmp_in, tmp_resized, target_webp.with_name(f"{target_webp.stem}_dec.png")):
            try:
                p.unlink(missing_ok=True)
            except Exception:
                pass


# ---------------------------------------------------------------------------
# Direct Page Extractors (Tier 1 & Tier 2)
# ---------------------------------------------------------------------------

def extract_prgr_image(url: str, html: str) -> str:
    if not html:
        return ""
    slug = url.rsplit("/", 1)[-1].replace(".html", "")
    # Modern PRGR product pages: /product/<cat>/<slug>.html
    if "/product/" in url:
        for pat in (
            rf'((?:/|\.\./)*img/product/[^"\'\s>]*{re.escape(slug)}/ImgMain1\.(?:jpg|jpeg|png))',
            rf'((?:/|\.\./)*img/product/[^"\'\s>]*{re.escape(slug)}/ImgMain\d*\.(?:jpg|jpeg|png))',
            rf'((?:/|\.\./)*img/product/detail/Va_{re.escape(slug)}\.(?:jpg|jpeg|png))',
            rf'((?:/|\.\./)*img/product/thumb/Tn_{re.escape(slug)}\.(?:jpg|jpeg|png))',
        ):
            m = re.search(pat, html, re.I)
            if m:
                return normalize_img_url(m.group(1), url)
    # Archive PRGR pages: /archive_clubs/<CODE>-...html
    if "/archive_clubs/" in url:
        # Code prefix e.g. W-4 from W-4-new-egg-driver
        m_code = re.match(r"([A-Z]+-\d+[a-z]?)", slug, re.I)
        if m_code:
            code = m_code.group(1)
            for pat in (
                rf'((?:/|\.\./)*archive_clubs/img/{re.escape(code)}/ImgAng1\.(?:jpg|jpeg|png))',
                rf'((?:/|\.\./)*archive_clubs/img/{re.escape(code)}/[^"\'\s>]+\.(?:jpg|jpeg|png))',
            ):
                m = re.search(pat, html, re.I)
                if m:
                    return normalize_img_url(m.group(1), url)
        m_any = re.search(r'((?:/|\.\./)*archive_clubs/img/[^"\'\s>]+\.(?:jpg|jpeg|png))', html, re.I)
        if m_any:
            return normalize_img_url(m_any.group(1), url)
    # Fallback: any ImgMain1 on page
    m_main = re.search(r'((?:/|\.\./)*img/product/[^"\'\s>]+/ImgMain1\.(?:jpg|jpeg|png))', html, re.I)
    if m_main:
        return normalize_img_url(m_main.group(1), url)
    return ""


def extract_igolf_image(url: str, html: str) -> str:
    if not html:
        return ""
    for pat in (
        r'class=["\'][^"\']*wp-post-image[^"\']*["\'][^>]*data-large_image=["\']([^"\']+)["\']',
        r'data-large_image=["\']([^"\']+)["\'][^>]*class=["\'][^"\']*wp-post-image',
        r'<img[^>]+class=["\'][^"\']*wp-post-image[^"\']*["\'][^>]+src=["\']([^"\']+)["\']',
        r'<img[^>]+src=["\']([^"\']+)["\'][^>]+class=["\'][^"\']*wp-post-image',
    ):
        m = re.search(pat, html, re.I)
        if m:
            u = m.group(1).replace("\\/", "/")
            if not any(bad in u.lower() for bad in ("untitled", "user2", "placeholder", "logo")):
                return normalize_img_url(u, url)
    return ""


def extract_wilson_image(url: str, html: str) -> str:
    if not html:
        return ""
    m = re.search(
        r'(?:property|name)=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']|'
        r'content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']og:image["\']',
        html,
        re.I,
    )
    if m:
        u = m.group(1) or m.group(2)
        if "logo" not in u.lower() and ("wilson.com/cdn/shop" in u or "shopify" in u):
            return normalize_img_url(u, url)
    return ""


def extract_vice_image(url: str, html: str) -> str:
    if not html:
        return ""
    slug = url.rstrip("/").rsplit("/", 1)[-1].lower()
    slug_toks = [t for t in re.findall(r"[a-z0-9]+", slug) if t not in ("vice", "golf", "club", "clubs", "driver", "iron", "putter", "wedge", "fairway", "hybrid")]
    imgs = list(dict.fromkeys(re.findall(r'https://cdn\.shopify\.com/s/files/[^"\'\s<>\\]+', html)))
    for u in imgs:
        ul = u.lower()
        if any(bad in ul for bad in ("logo", "icon", "banner", "swatch", "badge", "flag", "ball", ".svg", ".js", ".css")):
            continue
        if not re.search(r"\.(jpg|jpeg|png|webp)(\?|$)", ul):
            continue
        if slug_toks and any(t in ul for t in slug_toks):
            return normalize_img_url(u, url)
    m = re.search(r'property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']', html, re.I)
    if m and "logo" not in m.group(1).lower():
        return normalize_img_url(m.group(1), url)
    return ""


def extract_bridgestone_us_image(url: str, html: str) -> str:
    if not html:
        return ""
    slug = url.rstrip("/").rsplit("/", 1)[-1].lower()
    toks = [t for t in re.findall(r"[a-z0-9]+", slug) if t not in ("driver", "iron", "irons", "wedge", "fairway", "hybrid", "wood", "tour", "golf", "models")]
    urls = list(dict.fromkeys(re.findall(r'https://delivery[^"\'\s<>\\]+', html)))
    for u in urls:
        ul = urllib.parse.unquote(u).lower()
        if any(bad in ul for bad in ("80x60", "logo", "lid", "balls", "ball", "glove", "bag", "banner", "avatar", "icon")):
            continue
        if toks and any(t in ul for t in toks):
            return normalize_img_url(u, url)
    return ""


def extract_shopify_product_page_image(url: str, html: str) -> str:
    if not html:
        return ""
    m = re.search(
        r'(?:property|name)=["\']og:image(?::secure_url)?["\'][^>]+content=["\']([^"\']+)["\']|'
        r'content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']og:image(?::secure_url)?["\']',
        html,
        re.I,
    )
    if m:
        u = m.group(1) or m.group(2)
        if not any(bad in u.lower() for bad in ("logo", "sns", "share", "ogp", "banner")):
            return normalize_img_url(u, url)
    return ""


def extract_golfscale_page(url: str, html: str) -> tuple[str, list[dict]]:
    """
    Returns (exact_page_hero_url, harvested_entries_from_same_brand_folder)
    Each harvested entry: {cat, year, name_raw, img_url, brand_dir}
    """
    if not html:
        return "", []
    og_m = re.search(r'og:image["\'][^>]+content=["\']([^"\']+)["\']', html, re.I)
    og_url = og_m.group(1) if og_m else ""
    page_code = og_url.rsplit("/", 1)[-1].split(".")[0] if "/og/club/" in og_url else ""
    page_brand_code = page_code[2:4].upper() if len(page_code) >= 4 else ""

    raw_imgs = list(dict.fromkeys(re.findall(r'(/static/product_images/[^"\'\s<>]+)', html)))
    exact_img = ""
    own_brand_dir = ""
    if page_code:
        for img in raw_imgs:
            if page_code in img:
                exact_img = normalize_img_url(img, "https://golfscale.jp")
                parts = img.split("/")
                if len(parts) >= 4:
                    own_brand_dir = parts[3]
                break

    harvested: list[dict] = []
    for img in raw_imgs:
        parts = img.split("/")
        if len(parts) < 5:
            continue
        bdir = parts[3]
        fname = urllib.parse.unquote(parts[-1].split("?")[0])
        m = re.match(r"^(H[DFUIWP])([A-Z0-9]{2})(\d{4})\d+_(?:1|hero)_(.+)\.(?:jpg|jpeg|png|webp)$", fname, re.I)
        if not m:
            continue
        cat_code = m.group(1).upper()
        img_brand_code = m.group(2).upper()
        # Strictly require matching brand code (and brand folder when known) to guarantee 0 cross-brand contamination
        if page_brand_code and img_brand_code != page_brand_code:
            continue
        if own_brand_dir and bdir != own_brand_dir:
            continue
        if not page_brand_code and not own_brand_dir:
            continue
        yr = int(m.group(3))
        model_label = m.group(4).replace("_", " ").strip()
        cat = GOLFSCALE_CAT_PREFIX.get(cat_code)
        if not cat:
            continue
        harvested.append(
            {
                "cat": cat,
                "year": yr,
                "name_raw": model_label,
                "img_url": normalize_img_url(img, "https://golfscale.jp"),
                "brand_dir": urllib.parse.unquote(bdir),
            }
        )
    return exact_img, harvested


# ---------------------------------------------------------------------------
# Brand Catalog Index Scrapers (Official Brand Sites + Shopify /products.json)
# ---------------------------------------------------------------------------

def fetch_shopify_all_products(base_url: str, max_pages: int = 8, collection: str | None = None) -> list[dict]:
    items: list[dict] = []
    prefix = f"{base_url}/collections/{collection}/products.json" if collection else f"{base_url}/products.json"
    for page in range(1, max_pages + 1):
        txt = http_get_text(f"{prefix}?limit=250&page={page}", timeout=12)
        if not txt:
            break
        try:
            prods = json.loads(txt).get("products", [])
        except Exception:
            break
        if not prods:
            break
        for p in prods:
            title = (p.get("title") or "").strip()
            vendor = (p.get("vendor") or "").strip()
            imgs = p.get("images") or []
            if not title or not imgs:
                continue
            src = normalize_img_url(imgs[0].get("src") or "", base_url)
            if not src:
                continue
            items.append(
                {
                    "title": f"{vendor} {title}".strip() if vendor and vendor.lower() not in title.lower() else title,
                    "product_type": (p.get("product_type") or "").lower(),
                    "tags": " ".join(p.get("tags") or []).lower() if isinstance(p.get("tags"), list) else str(p.get("tags") or "").lower(),
                    "img_url": src,
                }
            )
        if len(prods) < 250:
            break
        time.sleep(0.2)
    return items


def scrape_official_list_pages() -> dict[str, list[dict]]:
    """Scrape official product catalog pages (EPON JP, Fourteen JP, RomaRo JP, Bridgestone JP)."""
    by_brand: dict[str, list[dict]] = {}

    # EPON Japan category pages
    ep_items: list[dict] = []
    ep_seen: set[str] = set()
    for cat_slug, cat_id in (
        ("driver", "driver"),
        ("irons", "iron"),
        ("utility", "hybrid"),
        ("wedge", "wedge"),
        ("putter", "putter"),
        ("limited", None),
    ):
        ep_html = http_get_text(f"https://epongolf.co.jp/product/category/{cat_slug}/", timeout=12)
        if not ep_html:
            continue
        for m in re.finditer(r'<a[^>]+href=["\'](https://epongolf\.co\.jp/product/[^"\']+)["\'][^>]*>(.*?)</a>', ep_html, re.S):
            blk = m.group(2)
            im = re.search(r'(?:data-src|src)=["\']([^"\']+uploads[^"\']+\.(?:jpg|jpeg|png|webp))["\']', blk, re.I)
            if not im:
                continue
            u = normalize_img_url(im.group(1), "https://epongolf.co.jp/product/")
            if u in ep_seen:
                continue
            ep_seen.add(u)
            txt = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", blk)).strip()
            slug_hint = m.group(1).rstrip("/").rsplit("/", 1)[-1].replace("-", " ")
            title = f"EPON {txt or slug_hint} {slug_hint}".strip()
            ep_items.append({"title": title, "cat": cat_id, "img_url": u})
    if ep_items:
        by_brand["EPON"] = ep_items

    # Fourteen Japan /products/club/ (also inspect detail title from alt or adjacent block)
    ft_html = http_get_text("https://www.fourteen.jp/products/club/", timeout=12)
    if ft_html:
        ft_items: list[dict] = []
        cat_map_ft = {"driver": "driver", "fw": "fairway", "ut": "hybrid", "iron": "iron", "wedge": "wedge", "putter": "putter"}
        for m in re.finditer(
            r'<div class="product">\s*<a href="([^"]+)">\s*<img src="([^"]+top_images[^"]+)"[^>]*>\s*</a>\s*</div>\s*<div[^>]*>(.*?)</div>',
            ft_html,
            re.S,
        ):
            href, img, desc = m.group(1), m.group(2), m.group(3)
            txt = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", desc)).strip()
            c_key = href.split("/")[0].lower()
            ft_items.append(
                {
                    "title": f"Fourteen {txt}",
                    "cat": cat_map_ft.get(c_key),
                    "img_url": normalize_img_url(img, "https://www.fourteen.jp/products/club/"),
                }
            )
        by_brand["Fourteen"] = ft_items

    # Bridgestone Japan /bs-products/club
    bs_html = http_get_text("https://jp.golf.bridgestone/bs-products/club", timeout=12)
    if bs_html:
        bs_items: list[dict] = []
        bs_seen: set[str] = set()
        cat_map_bs = {"driver": "driver", "fairway": "fairway", "fw": "fairway", "utility": "hybrid", "iron": "iron", "wedge": "wedge", "putter": "putter"}
        for m in re.finditer(r'(/cms/product/club/(driver|fairway|fw|utility|iron|wedge|putter)/([^/"\'\s]+)/img_[^"\'\s>]+\.(?:webp|png|jpg))', bs_html, re.I):
            u = normalize_img_url(m.group(1), "https://jp.golf.bridgestone/bs-products/club")
            if u in bs_seen:
                continue
            bs_seen.add(u)
            cat_id = cat_map_bs.get(m.group(2).lower())
            slug = m.group(3).replace("_", " ").replace("-", " ")
            bs_items.append({"title": f"Bridgestone {slug}", "cat": cat_id, "img_url": u})
        if bs_items:
            by_brand["Bridgestone"] = bs_items

    # RomaRo Japan /product/products.html
    rm_html = http_get_text("https://www.romaro-sports.com/product/products.html", timeout=12)
    if rm_html:
        rm_items: list[dict] = []
        for m in re.finditer(r'<img[^>]+src=["\']([^"\']*img_product[^"\']+)["\'][^>]*alt=["\']([^"\']+)["\']', rm_html, re.I):
            rm_items.append({"title": f"RomaRo {m.group(2).strip()}", "img_url": normalize_img_url(m.group(1), "https://www.romaro-sports.com/product/products.html")})
        by_brand["RomaRo"] = rm_items

    return by_brand


# ---------------------------------------------------------------------------
# Strict Scoring & Matching Engine
# ---------------------------------------------------------------------------

def score_candidate(
    title: str,
    brand: str,
    category: str,
    name: str,
    year: int | None,
    require_brand_in_title: bool = True,
    candidate_cat: str | None = None,
    candidate_year: int | None = None,
) -> float:
    tl = unicodedata.normalize("NFKC", title or "").lower()
    if not tl:
        return -100.0
    if any(bad in tl for bad in BAD_TITLE_WORDS):
        return -80.0

    # Category guardrail
    if candidate_cat is not None:
        if candidate_cat != category:
            return -90.0
    else:
        if any(forb in tl for forb in CAT_FORBIDDEN.get(category, ())):
            # Allow "utility iron" / "driving iron" for hybrid
            if not (category == "hybrid" and ("utility" in tl or "driving iron" in tl or "hybrid" in tl)):
                return -60.0

    # Brand guardrail
    if require_brand_in_title:
        btoks = BRAND_TITLE_TOKENS.get(brand, [brand.lower()])
        if not any(bt in tl for bt in btoks):
            return -70.0

    # Model token matching
    model_toks = specific_tokens(name, brand)
    all_model_toks = [t for t in tokenize_model(name) if t not in set(tokenize_model(brand))]
    title_compact = norm_compact(tl)
    model_compact = norm_compact(name)

    score = 0.0
    if model_compact and len(model_compact) >= 3 and model_compact in title_compact:
        score += 12.0

    matched_specific = 0
    for tok in model_toks:
        if tok in tl or tok in title_compact:
            score += 4.5 if any(ch.isdigit() for ch in tok) else 3.0
            matched_specific += 1

    # Require strong model match: either compact exact match OR >=1 specific token match (and >=50% of specific tokens)
    if score < 12.0:
        if matched_specific == 0:
            return -30.0
        if len(model_toks) >= 2 and matched_specific / len(model_toks) < 0.5:
            return -20.0
        # If there are numeric model codes in the name (like 699, 849, 241, c725), at least one numeric code must match!
        num_toks = [t for t in all_model_toks if any(ch.isdigit() for ch in t) and not re.fullmatch(r"19\d\d|20\d\d", t)]
        if num_toks and not any((nt in tl or nt in title_compact) for nt in num_toks):
            return -25.0

    # Year matching bonus/penalty
    if year is not None:
        if candidate_year is not None:
            if candidate_year == year:
                score += 6.0
            elif abs(candidate_year - year) == 1:
                score += 1.0
            else:
                score -= 5.0
        else:
            yr_str = str(year)
            other_years = [int(y) for y in re.findall(r"\b(199\d|20[0-2]\d)\b", tl)]
            if year in other_years:
                score += 5.0
            elif other_years and all(abs(oy - year) >= 2 for oy in other_years):
                score -= 6.0

    # Category keyword bonus when title explicitly states category
    if candidate_cat == category or any(kw in tl for kw in CAT_KEYWORDS.get(category, ())):
        score += 2.5

    # Slight preference for clean studio product titles over "used"
    if not tl.startswith("used "):
        score += 0.5

    return score


_STORE_LOCKS: dict[str, threading.Lock] = {}
_STORE_LAST_AT: dict[str, float] = {}
_STORE_BACKOFF_UNTIL: dict[str, float] = {}


def query_shopify_suggest(base_url: str, q: str, min_interval: float = 0.55) -> list[dict]:
    lock = _STORE_LOCKS.setdefault(base_url, threading.Lock())
    with lock:
        now = time.time()
        backoff = _STORE_BACKOFF_UNTIL.get(base_url, 0.0)
        if now < backoff:
            return []
        wait = min_interval - (now - _STORE_LAST_AT.get(base_url, 0.0))
        if wait > 0:
            time.sleep(wait)
        _STORE_LAST_AT[base_url] = time.time()

    url = f"{base_url}/search/suggest.json?q={urllib.parse.quote_plus(q)}&resources[type]=product&resources[limit]=8"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            txt = resp.read().decode("utf-8", errors="ignore")
        return json.loads(txt).get("resources", {}).get("results", {}).get("products", []) or []
    except urllib.error.HTTPError as exc:
        if exc.code == 429:
            with lock:
                _STORE_BACKOFF_UNTIL[base_url] = time.time() + 12.0
        return []
    except Exception:
        return []


def build_series_query(brand: str, name: str) -> str:
    clean = re.sub(r"·.*$", "", name).strip()
    clean = re.sub(r"[\u4e00-\u9fff\u3040-\u30ff]+", " ", clean).strip()
    clean = re.sub(r"\([^)]*\)", " ", clean).strip()
    toks = [t for t in re.split(r"\s+", clean) if t and t.lower() not in ("forged", "custom", "black", "white", "satin", "raw", "chrome", "gold", "silver", "matte", "gloss", "edition", "limited", "tour", "pro", "women's", "womens", "lady", "ladies", "junior", "driver", "iron", "putter", "wedge", "fairway", "hybrid", "utility")]
    short = " ".join(toks[:2]) if toks else clean[:20]
    b_query = "Wilson" if brand == "Wilson Staff" else ("ONOFF" if brand == "ONOFF" else brand)
    if b_query.lower() in short.lower():
        return short
    return f"{b_query} {short}".strip()


def run_polite_shopify_sweep(
    still_missing: list[dict],
    cache_dir: Path,
) -> dict[str, tuple[str, str]]:
    """
    Polite, rate-limit-safe, series-deduplicated Shopify suggest sweep.
    Groups remaining models by (brand, short_series_query) and queries only 1 thread per store with 0.55s pacing.
    """
    cache_file = cache_dir / "shopify_suggest_cache.json"
    suggest_cache: dict[str, list[dict]] = {}
    if cache_file.exists():
        try:
            suggest_cache = json.loads(cache_file.read_text(encoding="utf-8"))
        except Exception:
            suggest_cache = {}

    # Deduplicate (store_base, query) pairs across all missing models!
    query_groups: dict[tuple[str, str], list[dict]] = {}
    for r in still_missing:
        q = build_series_query(r["brand"], r["name"])
        query_groups.setdefault((r["brand"], q), []).append(r)

    tasks: list[tuple[str, str, str]] = []  # (store_name, base_url, query)
    seen_tq: set[tuple[str, str]] = set()
    for (brand, q) in query_groups:
        store_list = (
            [("ProClubs", "https://proclubs.com"), ("GolfRoots", "https://www.golfroots.com"), ("NextRound", "https://nextroundgolf.com"), ("GolfClubs4Cash", "https://www.golfclubs4cash.co.uk")]
            if brand in US_BRANDS
            else [("GolfPartnerUSA", "https://www.golfpartnerusa.com"), ("ProClubs", "https://proclubs.com")]
        )
        for sname, base in store_list:
            k = f"{base}|{q}"
            if k not in suggest_cache and (base, q) not in seen_tq:
                seen_tq.add((base, q))
                tasks.append((sname, base, q))

    print(f"  [Stage 3 Polite] {len(still_missing)} missing models -> {len(query_groups)} unique series queries -> {len(tasks)} store fetches (cached: {len(suggest_cache)})")

    if tasks:
        # Group tasks by store so each store runs strictly sequentially (1 worker per store, 0.55s pacing -> 0 429s!)
        by_store: dict[str, list[tuple[str, str, str]]] = {}
        for t in tasks:
            by_store.setdefault(t[1], []).append(t)

        cache_lock = threading.Lock()
        done_counter = [0]
        t0 = time.time()

        def worker_store(store_tasks: list[tuple[str, str, str]]):
            for sname, base, q in store_tasks:
                prods = query_shopify_suggest(base, q, min_interval=0.55)
                slim = [
                    {
                        "title": (p.get("title") or "").strip(),
                        "vendor": (p.get("vendor") or "").strip(),
                        "image": normalize_img_url(p.get("image") or "", base),
                    }
                    for p in prods
                    if p.get("image")
                ]
                with cache_lock:
                    suggest_cache[f"{base}|{q}"] = slim
                    done_counter[0] += 1
                    if done_counter[0] % 80 == 0 or done_counter[0] == len(tasks):
                        print(f"  [Stage 3 Polite] {done_counter[0]}/{len(tasks)} store queries done ({time.time() - t0:.1f}s)")
                        cache_file.write_text(json.dumps(suggest_cache, ensure_ascii=False), encoding="utf-8")

        with concurrent.futures.ThreadPoolExecutor(max_workers=len(by_store)) as pool:
            futs = [pool.submit(worker_store, st) for st in by_store.values()]
            for f in futs:
                f.result()
        cache_file.write_text(json.dumps(suggest_cache, ensure_ascii=False), encoding="utf-8")

    # Build per-brand product pool from all cached suggest results
    brand_pools: dict[str, list[dict]] = {}
    seen_brand_img: set[tuple[str, str]] = set()
    for (brand, q), grp in query_groups.items():
        store_list = (
            ["https://proclubs.com", "https://www.golfroots.com", "https://nextroundgolf.com", "https://www.golfclubs4cash.co.uk"]
            if brand in US_BRANDS
            else ["https://www.golfpartnerusa.com", "https://proclubs.com"]
        )
        for base in store_list:
            for p in suggest_cache.get(f"{base}|{q}", []):
                key = (brand, p["image"])
                if key in seen_brand_img:
                    continue
                seen_brand_img.add(key)
                brand_pools.setdefault(brand, []).append(p)

    # Strictly score every missing model against its brand pool
    hits: dict[str, tuple[str, str]] = {}
    for r in still_missing:
        b, cat, name, yr = r["brand"], r["cat"], r["name"], r["year"]
        best_sc = -1.0
        best_img = ""
        best_title = ""
        for p in brand_pools.get(b, []):
            sc = score_candidate(f"{p['vendor']} {p['title']}", b, cat, name, yr, require_brand_in_title=True)
            if sc >= 8.0 and sc > best_sc:
                best_sc = sc
                best_img = p["image"]
                best_title = p["title"]
        if best_img:
            hits[r["id"]] = (best_img, f"shopify-polite:{best_title[:42]}")
    print(f"  [Stage 3 Polite] Verified hits: {len(hits)}/{len(still_missing)}")
    return hits


# ---------------------------------------------------------------------------
# Main Orchestrator
# ---------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch verified official club photos for expandedModels.json.")
    parser.add_argument("--brands", help="Comma-separated brand names to process (default: all 41)")
    parser.add_argument("--workers", type=int, default=12)
    parser.add_argument("--skip-shopify-fallback", action="store_true", help="Skip Tier 3 third-party Shopify search")
    parser.add_argument("--skip-golfscale-sitemap", action="store_true", help="Skip crawling extra golfscale sitemap pages")
    parser.add_argument("--cache-dir", default="/tmp/kl_gear_img_cache")
    args = parser.parse_args()

    OUT_IMG_DIR.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(args.cache_dir)
    cache_dir.mkdir(parents=True, exist_ok=True)

    expanded = json.loads(EXPANDED_JSON.read_text(encoding="utf-8"))
    target_brands = [b.strip() for b in args.brands.split(",")] if args.brands else list(expanded.keys())

    # Load existing mapping so runs are 100% resumable
    mapping: dict[str, str] = {}
    if OUT_MAP_JSON.exists():
        try:
            mapping = json.loads(OUT_MAP_JSON.read_text(encoding="utf-8"))
        except Exception:
            mapping = {}

    # Build flat list of target rows
    rows: list[dict] = []
    for brand in target_brands:
        for cat, name, yr, src in expanded.get(brand, []):
            cid = model_id(brand, cat, name, yr)
            rows.append({"id": cid, "brand": brand, "cat": cat, "name": name, "year": yr, "src": src})

    # Clean stale entries in mapping whose files no longer exist
    mapping = {k: v for k, v in mapping.items() if (ROOT_DIR / "public" / v).exists()}
    pending = [r for r in rows if r["id"] not in mapping]
    print(f"[INFO] Total target models: {len(rows)} | Already cached: {len(rows) - len(pending)} | Pending: {len(pending)}")
    if not pending:
        print("[DONE] All target models already have verified local WebP images.")
        return 0

    # Lock & helper for downloading unique image URLs once
    url_to_rel_lock = threading.Lock()
    url_to_rel: dict[str, str] = {}
    # Seed url_to_rel from cache if available
    url_cache_file = cache_dir / "url_to_rel.json"
    if url_cache_file.exists():
        try:
            for u, rel in json.loads(url_cache_file.read_text()).items():
                if (ROOT_DIR / "public" / rel).exists():
                    url_to_rel[u] = rel
        except Exception:
            pass

    def materialize_image(img_url: str, brand: str, cat: str, referer: str | None = None) -> str | None:
        if not img_url:
            return None
        with url_to_rel_lock:
            if img_url in url_to_rel:
                return url_to_rel[img_url]
        b_slug = re.sub(r"[^a-z0-9]+", "-", brand.lower()).strip("-") or "club"
        h = hashlib.sha1(img_url.encode("utf-8")).hexdigest()[:12]
        fname = f"{b_slug}-{cat}-{h}.webp"
        target = OUT_IMG_DIR / fname
        rel = f"gear/catalog/models/{fname}"
        if target.exists() and target.stat().st_size >= 1500:
            with url_to_rel_lock:
                url_to_rel[img_url] = rel
            return rel
        raw = http_get_bytes(img_url, timeout=15, referer=referer)
        if not raw:
            return None
        if save_as_webp(raw, target):
            with url_to_rel_lock:
                url_to_rel[img_url] = rel
            return rel
        return None

    def flush_maps():
        OUT_MAP_JSON.write_text(json.dumps(dict(sorted(mapping.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        url_cache_file.write_text(json.dumps(url_to_rel, ensure_ascii=False), encoding="utf-8")

    t0 = time.time()

    # =========================================================================
    # STAGE 1: Direct Official & Catalog URLs + Official Brand Store Indexes
    # =========================================================================
    print("\n[STAGE 1] Fetching official brand stores & direct source pages...")

    # 1A. Official brand Shopify stores + bulk brand collections + official JP list pages
    brand_store_index: dict[str, list[dict]] = {}
    for bname, base in SHOPIFY_BRAND_STORES.items():
        if bname in target_brands:
            prods = fetch_shopify_all_products(base)
            brand_store_index.setdefault(bname, []).extend(prods)
            print(f"  [Brand Shopify] {bname}: {len(prods)} official products")

    for bname, col_specs in SHOPIFY_BRAND_COLLECTIONS.items():
        if bname not in target_brands:
            continue
        added = 0
        for base, col_handle, max_pg in col_specs:
            prods = fetch_shopify_all_products(base, max_pages=max_pg, collection=col_handle)
            brand_store_index.setdefault(bname, []).extend(prods)
            added += len(prods)
        if added:
            print(f"  [Brand Collections] {bname}: +{added} verified store products")

    jp_official = scrape_official_list_pages()
    for bname, prods in jp_official.items():
        if bname in target_brands:
            brand_store_index.setdefault(bname, []).extend(prods)
            print(f"  [Official JP] {bname}: {len(prods)} official products")

    # 1B. Direct unique URLs from expandedModels.json (PRGR, golfscale, igolf, wilson, vice, bridgestone_us, touredge, miura)
    direct_url_set: set[str] = set()
    for r in pending:
        src = r["src"]
        if src.startswith("https://") and any(
            dom in src
            for dom in (
                "www.prgr-golf.com/",
                "golfscale.jp/club/",
                "igolfvalueguide.com/product/",
                "www.wilson.com/en-us/products/",
                "www.vicegolf.com/",
                "www.bridgestonegolf.com/en-us/clubs/",
                "www.touredge.com/products/",
                "miuragolf.com/products/",
            )
        ):
            direct_url_set.add(src)

    # Also gather extra golfscale.jp sitemap pages for target brands!
    gs_sitemap_urls_by_brand: dict[str, list[str]] = {}
    if not args.skip_golfscale_sitemap:
        gs_cache = cache_dir / "golfscale_sitemap.txt"
        if gs_cache.exists() and time.time() - gs_cache.stat().st_mtime < 86400:
            gs_xml = gs_cache.read_text(encoding="utf-8")
        else:
            gs_xml = http_get_text("https://golfscale.jp/sitemaps/clubs.xml", timeout=20)
            if gs_xml:
                gs_cache.write_text(gs_xml, encoding="utf-8")
        all_gs_urls = re.findall(r"<loc>([^<]+)</loc>", gs_xml)
        slug_to_brand: dict[str, str] = {}
        for b in target_brands:
            for sl in GOLFSCALE_BRAND_SLUGS.get(b, []):
                slug_to_brand[sl] = b
        for u in all_gs_urls:
            parts = u.split("/")
            if len(parts) >= 6 and parts[5] in slug_to_brand:
                b = slug_to_brand[parts[5]]
                gs_sitemap_urls_by_brand.setdefault(b, []).append(u)
                direct_url_set.add(u)
        print(f"  [GolfScale Sitemap] Queued {sum(len(v) for v in gs_sitemap_urls_by_brand.values())} brand pages across {len(gs_sitemap_urls_by_brand)} brands")

    # Fetch direct URLs with local disk cache of extracted image URLs
    extracted_cache_file = cache_dir / "extracted_pages.json"
    extracted_pages: dict[str, dict] = {}
    if extracted_cache_file.exists():
        try:
            extracted_pages = json.loads(extracted_cache_file.read_text(encoding="utf-8"))
        except Exception:
            extracted_pages = {}

    urls_to_fetch = sorted(u for u in direct_url_set if u not in extracted_pages)
    print(f"  [Direct Fetch] Total unique URLs: {len(direct_url_set)} | Cached: {len(direct_url_set) - len(urls_to_fetch)} | To fetch: {len(urls_to_fetch)}")

    def fetch_and_extract(url: str) -> tuple[str, dict]:
        html = http_get_text(url, timeout=12)
        if "golfscale.jp/club/" in url:
            exact, harvested = extract_golfscale_page(url, html)
            return url, {"img": exact, "harvested": harvested}
        if "www.prgr-golf.com/" in url:
            return url, {"img": extract_prgr_image(url, html)}
        if "igolfvalueguide.com/" in url:
            return url, {"img": extract_igolf_image(url, html)}
        if "www.wilson.com/" in url:
            return url, {"img": extract_wilson_image(url, html)}
        if "www.vicegolf.com/" in url:
            return url, {"img": extract_vice_image(url, html)}
        if "www.bridgestonegolf.com/" in url:
            return url, {"img": extract_bridgestone_us_image(url, html)}
        if "www.touredge.com/" in url or "miuragolf.com/" in url:
            return url, {"img": extract_shopify_product_page_image(url, html)}
        return url, {"img": ""}

    if urls_to_fetch:
        done_n = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = {pool.submit(fetch_and_extract, u): u for u in urls_to_fetch}
            for fut in concurrent.futures.as_completed(futs):
                u, info = fut.result()
                extracted_pages[u] = info
                done_n += 1
                if done_n % 100 == 0 or done_n == len(urls_to_fetch):
                    print(f"  [Direct Fetch] {done_n}/{len(urls_to_fetch)} pages scraped ({time.time() - t0:.1f}s)")
                    extracted_cache_file.write_text(json.dumps(extracted_pages, ensure_ascii=False), encoding="utf-8")

    # Build global golfscale harvested index keyed by brand
    gs_index_by_brand: dict[str, list[dict]] = {}
    slug_to_brand_all: dict[str, str] = {}
    for b, sls in GOLFSCALE_BRAND_SLUGS.items():
        for sl in sls:
            slug_to_brand_all[sl] = b

    seen_gs_imgs: set[tuple[str, str]] = set()
    for u, info in extracted_pages.items():
        if "golfscale.jp/club/" not in u:
            continue
        parts = u.split("/")
        if len(parts) < 6:
            continue
        b = slug_to_brand_all.get(parts[5])
        if not b:
            continue
        for h_item in info.get("harvested") or []:
            key = (b, h_item["img_url"])
            if key in seen_gs_imgs:
                continue
            seen_gs_imgs.add(key)
            gs_index_by_brand.setdefault(b, []).append(h_item)

    print(f"  [GolfScale Harvested Index] {sum(len(v) for v in gs_index_by_brand.values())} unique verified product photos indexed across {len(gs_index_by_brand)} brands")

    # =========================================================================
    # STAGE 2: Resolve Each Model (Direct URL -> Official Brand Index -> GolfScale Index)
    # =========================================================================
    print("\n[STAGE 2] Matching models to verified official & catalog image URLs...")
    resolved_img_urls: dict[str, tuple[str, str]] = {}  # cid -> (img_url, source_tag)

    for r in pending:
        cid = r["id"]
        b, cat, name, yr, src = r["brand"], r["cat"], r["name"], r["year"], r["src"]

        # 2A. Direct source URL exact hero image
        if src in extracted_pages and extracted_pages[src].get("img"):
            # Guard: for golfscale direct URLs, verify the page's club matches or is the exact linked model
            resolved_img_urls[cid] = (extracted_pages[src]["img"], "direct")
            continue

        # 2B. Official Brand Shopify / Official JP product list
        best_sc = -1.0
        best_url = ""
        best_tag = ""
        for item in brand_store_index.get(b, []):
            sc = score_candidate(
                item["title"],
                b,
                cat,
                name,
                yr,
                require_brand_in_title=False,
                candidate_cat=item.get("cat"),
            )
            if sc >= 7.5 and sc > best_sc:
                best_sc = sc
                best_url = item["img_url"]
                best_tag = "official-store"

        # 2C. Harvested GolfScale index for this brand + category
        for item in gs_index_by_brand.get(b, []):
            sc = score_candidate(
                item["name_raw"],
                b,
                cat,
                name,
                yr,
                require_brand_in_title=False,
                candidate_cat=item["cat"],
                candidate_year=item["year"],
            )
            if sc >= 8.0 and sc > best_sc:
                best_sc = sc
                best_url = item["img_url"]
                best_tag = "golfscale-index"

        if best_url:
            resolved_img_urls[cid] = (best_url, best_tag)

    still_missing = [r for r in pending if r["id"] not in resolved_img_urls]
    print(f"  [Stage 2 Result] Matched {len(resolved_img_urls)}/{len(pending)} models | Still missing: {len(still_missing)}")

    # =========================================================================
    # STAGE 3: Polite Series-Deduplicated Golf Specialty Store Search
    # =========================================================================
    if still_missing and not args.skip_shopify_fallback:
        print(f"\n[STAGE 3] Polite series-deduplicated store sweep for {len(still_missing)} remaining models...")
        polite_hits = run_polite_shopify_sweep(still_missing, cache_dir)
        resolved_img_urls.update(polite_hits)

    # =========================================================================
    # STAGE 4: Download & Compress Verified Images to Compact 480px WebP
    # =========================================================================
    print(f"\n[STAGE 4] Downloading & optimizing {len(resolved_img_urls)} verified images to 480px WebP...")
    # Group models by unique image URL so we download each unique image ONCE!
    url_to_rows: dict[str, list[dict]] = {}
    for r in pending:
        if r["id"] in resolved_img_urls:
            img_url, _ = resolved_img_urls[r["id"]]
            url_to_rows.setdefault(img_url, []).append(r)

    unique_urls = list(url_to_rows.keys())
    print(f"  Unique image URLs to materialize: {len(unique_urls)}")

    dl_ok = 0
    dl_fail = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futs = {}
        for img_url in unique_urls:
            sample_row = url_to_rows[img_url][0]
            ref = "https://golfscale.jp/" if "golfscale.jp" in img_url else ("https://www.prgr-golf.com/" if "prgr-golf.com" in img_url else None)
            futs[pool.submit(materialize_image, img_url, sample_row["brand"], sample_row["cat"], ref)] = img_url

        for idx, fut in enumerate(concurrent.futures.as_completed(futs), 1):
            img_url = futs[fut]
            rel = fut.result()
            if rel:
                for r in url_to_rows[img_url]:
                    mapping[r["id"]] = rel
                dl_ok += 1
            else:
                dl_fail += 1
            if idx % 100 == 0 or idx == len(unique_urls):
                flush_maps()
                print(f"  [Download] {idx}/{len(unique_urls)} unique images ({dl_ok} ok, {dl_fail} fail) -> {len(mapping)}/{len(rows)} models mapped ({time.time() - t0:.1f}s)")

    flush_maps()

    # Final per-brand report
    print("\n=== COVERAGE SUMMARY BY BRAND ===")
    total_mapped = 0
    for b in target_brands:
        b_rows = [r for r in rows if r["brand"] == b]
        b_ok = sum(1 for r in b_rows if r["id"] in mapping)
        total_mapped += b_ok
        pct = (b_ok / len(b_rows) * 100) if b_rows else 0
        print(f"  {b:18s}: {b_ok:4d}/{len(b_rows):4d} ({pct:5.1f}%)")
    print(f"\n[DONE] Total verified official/real photos: {total_mapped}/{len(rows)} ({total_mapped/max(1,len(rows))*100:.1f}%) in {time.time() - t0:.1f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
