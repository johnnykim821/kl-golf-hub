#!/usr/bin/env python3
"""
Download & optimize official club 18-hole scorecard diagrams / aerial guides
for Kuala Lumpur golf courses into public/hole-maps/<courseId>/h<N>.jpg
so they load instantaneously from GitHub Pages in China with zero hotlink failures.
"""
import json
import re
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public" / "hole-maps"
MANIFEST_PATH = ROOT / "src" / "data" / "officialHoleMaps.json"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
}


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.read().decode("utf-8", "ignore")


def download_and_optimize(url: str, dest_jpg: Path, max_dim: int = 720) -> bool:
    dest_jpg.parent.mkdir(parents=True, exist_ok=True)
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        raw = urllib.request.urlopen(req, timeout=18).read()
        if len(raw) < 2000:
            return False
        ext = ".png" if url.lower().split("?")[0].endswith(".png") else ".jpg"
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tf:
            tf.write(raw)
            tmp_path = Path(tf.name)
        try:
            # Convert & resize cleanly via macOS built-in sips (white matte for transparent PNGs!)
            subprocess.run(
                [
                    "sips",
                    "-Z",
                    str(max_dim),
                    "-s",
                    "format",
                    "jpeg",
                    "-s",
                    "formatOptions",
                    "82",
                    str(tmp_path),
                    "--out",
                    str(dest_jpg),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            return dest_jpg.exists() and dest_jpg.stat().st_size > 1500
        finally:
            tmp_path.unlink(missing_ok=True)
    except Exception as exc:
        print(f"  [warn] failed {url}: {exc}")
        return False


def collect_glenmarie() -> dict[int, str]:
    # Official Garden Course 18 hole scorecard PNGs
    return {
        i: f"https://www.glenmarie.com.my/wp-content/uploads/2021/09/garden-course-map-{i}.png"
        for i in range(1, 19)
    }


def collect_palm_garden() -> dict[int, str]:
    raw = fetch_text("https://www.palmgardengolf.com/golf-courses/eugenia/_payload.json")
    found = sorted(set(re.findall(r"hole_(\d+)_([a-z0-9]+)\.jpg", raw, re.I)))
    out = {}
    for num_str, h in found:
        n = int(num_str)
        if 1 <= n <= 18:
            out[n] = f"https://palmgardengolf.assetz.my/hole_{num_str}_{h}.jpg"
    return out


def collect_kgns() -> dict[int, str]:
    html = fetch_text("https://www.subanggolf.com/putra-course")
    urls = sorted(
        set(
            re.findall(
                r"https://cdn\.prod\.website-files\.com/[^\"'\s<>]+?putra[^\"'\s<>]+?-p-500\.jpg",
                html,
                re.I,
            )
        )
    )
    out = {}
    for u in urls:
        m = re.search(r"Hole(?:%20|\s)+(\d+)", u, re.I)
        if m:
            n = int(m.group(1))
            if 1 <= n <= 18:
                out[n] = u
    return out


def collect_klgcc() -> dict[int, str]:
    html = fetch_text("https://www.klgcc.com/golf/courses/west-course")
    # Prefer the clean listing_type_c aerial hole images (~medium res) or full images
    urls = sorted(
        set(
            re.findall(
                r"https://klgccwebsecurestoreprd01\.blob\.core\.windows\.net/klgccweb-prod/node/golf-course/images/2021-08/w(\d+)[^\"'\s<>]*\.jpg",
                html,
                re.I,
            )
        )
    )
    full_urls = sorted(
        set(
            re.findall(
                r"https://klgccwebsecurestoreprd01\.blob\.core\.windows\.net/klgccweb-prod/node/golf-course/images/2021-08/w\d+[^\"'\s<>]*\.jpg",
                html,
                re.I,
            )
        )
    )
    out = {}
    for u in full_urls:
        m = re.search(r"/w(\d+)(?:_|\.)", u, re.I)
        if m:
            n = int(m.group(1))
            if 1 <= n <= 18 and n not in out:
                out[n] = u
    return out


def collect_kota_permai() -> dict[int, str]:
    out = {}
    # Hole 1 page already links golfmap1..18 or we check /hole-{i}/ quickly
    for i in range(1, 19):
        # Try common 2022/01 and 2022/03 paths directly, else scrape /hole-{i}/
        for ym in ("2022/01", "2022/03"):
            cand = f"https://www.kotapermai.com.my/wp-content/uploads/{ym}/golfmap{i}.png"
            try:
                req = urllib.request.Request(cand, headers=HEADERS, method="HEAD")
                with urllib.request.urlopen(req, timeout=8) as r:
                    if r.status == 200:
                        out[i] = cand
                        break
            except Exception:
                pass
        if i not in out:
            try:
                h = fetch_text(f"https://www.kotapermai.com.my/hole-{i}/")
                m = re.search(
                    rf"https://www\.kotapermai\.com\.my/wp-content/uploads/[^\"'\s<>]+?golfmap{i}\.png",
                    h,
                    re.I,
                )
                if m:
                    out[i] = m.group(0)
            except Exception:
                pass
    return out


def main():
    sources = [
        ("kgns", "official-diagram", "KGNS 官网官方码数本图", collect_kgns),
        ("glenmarie", "official-diagram", "Glenmarie 官网官方球洞图", collect_glenmarie),
        ("palm-garden", "official-diagram", "Palm Garden 官网官方球洞图", collect_palm_garden),
        ("kota-permai", "official-diagram", "Kota Permai 官网官方球洞图", collect_kota_permai),
        ("klgcc", "official-aerial", "KLGCC 西场官方航拍球洞图", collect_klgcc),
    ]

    manifest = {}
    total_kb = 0

    for cid, kind, label, fn in sources:
        print(f"\n=== Collecting {cid} ({label}) ===")
        try:
            url_map = fn()
        except Exception as exc:
            print(f"  [ERR] collect failed: {exc}")
            continue
        print(f"  Found {len(url_map)}/18 URLs")
        holes_saved = {}
        for hole_num in sorted(url_map.keys()):
            dest = PUBLIC_DIR / cid / f"h{hole_num}.jpg"
            max_d = 760 if kind == "official-aerial" else 680
            if download_and_optimize(url_map[hole_num], dest, max_dim=max_d):
                kb = dest.stat().st_size // 1024
                total_kb += kb
                holes_saved[str(hole_num)] = f"hole-maps/{cid}/h{hole_num}.jpg"
                print(f"    Hole {hole_num:2d}: OK ({kb} KB)")
        if holes_saved:
            manifest[cid] = {
                "kind": kind,
                "label": label,
                "count": len(holes_saved),
                "holes": holes_saved,
            }

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\n[DONE] Saved manifest to {MANIFEST_PATH}. Total assets: {total_kb} KB ({total_kb/1024:.2f} MB)")


if __name__ == "__main__":
    main()
