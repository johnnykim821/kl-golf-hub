#!/usr/bin/env python3
"""
Fetch real OpenStreetMap golf course geometry (holes, fairways, greens, bunkers, water, tees)
for all 13 Greater KL golf courses and save a compact normalized JSON for authentic scorecard hole maps!
"""
import json
import math
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COURSES_PATH = ROOT / "src" / "data" / "courses.json"
OUT_PATH = ROOT / "src" / "data" / "realCourseMaps.json"

def query_overpass(lat: float, lng: float, radius_deg: float = 0.009) -> dict | None:
    s, w, n, e = lat - radius_deg, lng - radius_deg, lat + radius_deg, lng + radius_deg
    url = f"https://api.openstreetmap.org/api/0.6/map.json?bbox={w:.5f},{s:.5f},{e:.5f},{n:.5f}"
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "KLFairwayMapBuilder/1.0 (https://github.com/johnnykim821/kl-golf-hub)",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"  [warn] OSM map.json failed: {exc}")
        return None


# Fine-tuned geographic centers for full 18-hole coverage (some clubhouse pins sit on one edge)
COURSE_CENTER_OVERRIDES = {
    "bukit-jalil": (3.0532, 101.6865, 0.0105),
    "klgcc": (3.1375, 101.6355, 0.011),
    "saujana": (3.1025, 101.5735, 0.011),
    "rsgc": (3.1455, 101.7205, 0.010),
    "tropicana": (3.1395, 101.5890, 0.0105),
    "glenmarie": (3.0925, 101.5735, 0.011),
    "the-mines": (3.0310, 101.7165, 0.0105),
    "kota-permai": (3.0015, 101.5425, 0.0105),
}


def main():
    courses = json.loads(COURSES_PATH.read_text(encoding="utf-8"))["courses"]
    result = {}

    for c in courses:
        cid = c["id"]
        lat, lng, rad = COURSE_CENTER_OVERRIDES.get(cid, (c["lat"], c["lng"], 0.0095))
        print(f"Fetching OSM geometry for {cid} ({lat}, {lng}, r={rad})...")
        raw = query_overpass(lat, lng, radius_deg=rad)
        if not raw:
            print(f"  -> FAILED")
            continue

        nodes = {}
        for el in raw.get("elements", []):
            if el.get("type") == "node":
                nodes[el["id"]] = (el["lat"], el["lon"])

        holes = []
        features = {"fairway": [], "green": [], "bunker": [], "tee": [], "water": []}

        for el in raw.get("elements", []):
            if el.get("type") != "way":
                continue
            tags = el.get("tags", {})
            pts = [nodes[nid] for nid in el.get("nodes", []) if nid in nodes]
            if len(pts) < 2:
                continue

            golf_tag = tags.get("golf", "")
            if golf_tag == "hole":
                ref = str(tags.get("ref") or "").strip()
                par = int(tags["par"]) if str(tags.get("par", "")).isdigit() else None
                holes.append({
                    "ref": ref,
                    "par": par,
                    "name": tags.get("name", ""),
                    "pts": [[round(p[0], 6), round(p[1], 6)] for p in pts],
                })
            elif golf_tag in ("fairway", "green", "bunker", "tee"):
                features[golf_tag].append([[round(p[0], 6), round(p[1], 6)] for p in pts])
            elif golf_tag in ("water_hazard", "lateral_water_hazard") or tags.get("natural") == "water":
                features["water"].append([[round(p[0], 6), round(p[1], 6)] for p in pts])

        print(
            f"  -> holes={len(holes)}, fairways={len(features['fairway'])}, "
            f"greens={len(features['green'])}, bunkers={len(features['bunker'])}, water={len(features['water'])}"
        )

        # Process numbered holes into rotated scorecard-local coordinates (Tee bottom -> Green top!)
        # For courses with multiple 9s (e.g. KLGCC 36 holes), pick the best 1..18 set closest to course center
        by_num = {}
        for h in holes:
            digits = "".join(ch for ch in h["ref"] if ch.isdigit())
            if not digits:
                continue
            num = int(digits)
            if 1 <= num <= 18:
                # Prefer hole closest to course lat/lng if duplicates exist (e.g. East vs West)
                mid = h["pts"][len(h["pts"]) // 2]
                dist = math.hypot(mid[0] - lat, mid[1] - lng)
                if num not in by_num or dist < by_num[num]["_dist"]:
                    h["_dist"] = dist
                    h["hole"] = num
                    by_num[num] = h

        # Build compact per-hole scorecard geometry in local meters (x=lateral, y=0 at tee -> y=length at green)
        cos_lat = math.cos(math.radians(lat))
        M_PER_DEG_LAT = 111320.0
        M_PER_DEG_LON = 111320.0 * cos_lat

        def to_m(p, origin):
            return ((p[1] - origin[1]) * M_PER_DEG_LON, (p[0] - origin[0]) * M_PER_DEG_LAT)

        hole_maps = {}
        for num in sorted(by_num.keys()):
            h = by_num[num]
            tee_pt = h["pts"][0]
            green_pt = h["pts"][-1]
            dx_g, dy_g = to_m(green_pt, tee_pt)
            length_m = math.hypot(dx_g, dy_g)
            if length_m < 40:
                continue
            # Rotation angle so vector (tee -> green) points straight UP (+y)
            # Standard rotation: x' = x*cos(a) - y*sin(a), y' = x*sin(a) + y*cos(a)
            ux, uy = dx_g / length_m, dy_g / length_m
            # Perpendicular right vector: (uy, -ux)
            def proj(p):
                mx, my = to_m(p, tee_pt)
                along = mx * ux + my * uy
                across = mx * uy - my * ux
                return [round(across, 1), round(along, 1)]

            line_local = [proj(p) for p in h["pts"]]
            # Bearing in degrees clockwise from North for compass arrow
            bearing_deg = round((math.degrees(math.atan2(dx_g, dy_g)) + 360) % 360, 1)

            # Collect all nearby polygons (fairways, greens, bunkers, tees, water) within corridor
            pad_x = 95.0
            pad_y_lo = -45.0
            pad_y_hi = length_m + 55.0

            def filter_polys(poly_list, max_pts=28):
                kept = []
                for poly in poly_list:
                    lp = [proj(p) for p in poly]
                    # Check if any point is inside corridor
                    if any(-pad_x <= pt[0] <= pad_x and pad_y_lo <= pt[1] <= pad_y_hi for pt in lp):
                        # Downsample gently if very dense
                        if len(lp) > max_pts:
                            step = max(1, len(lp) // max_pts)
                            lp = lp[::step] + [lp[-1]]
                        kept.append(lp)
                return kept

            hole_maps[str(num)] = {
                "hole": num,
                "par": h["par"],
                "lengthM": round(length_m),
                "bearingDeg": bearing_deg,
                "teeLatLng": tee_pt,
                "greenLatLng": green_pt,
                "line": line_local,
                "fairways": filter_polys(features["fairway"]),
                "greens": filter_polys(features["green"]),
                "bunkers": filter_polys(features["bunker"]),
                "tees": filter_polys(features["tee"]),
                "waters": filter_polys(features["water"]),
            }

        result[cid] = {
            "holeCount": len(hole_maps),
            "holes": hole_maps,
        }
        time.sleep(1.2)

    OUT_PATH.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"\n[DONE] Saved real OSM hole maps to {OUT_PATH} ({OUT_PATH.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
