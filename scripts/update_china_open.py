#!/usr/bin/env python3
"""
KL Fairway · 2026 GOLFZON CHINA OPEN 공식 리더보드 & 조편성 자동 동기화 스크립트
- 데이터 출처: https://www.golfzon-chinaopen.com/data/site.json, group-r{n}.json, score-r{n}.json
- 출력 파일: public/data/golfzon-china-open.json (정적 JSON으로 호스팅하여 CORS/중국 접속 문제 해결)
"""

from __future__ import annotations

import datetime as dt
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT_DIR / "public" / "data" / "golfzon-china-open.json"
BASE_URL = "https://www.golfzon-chinaopen.com"
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)

STAR_NAMES = {
    "임성재", "장유빈", "김홍택", "황유민", "이동은", "최나연",
    "정찬민", "배용준", "이미향", "최운정", "이태희", "지한솔", "김한별", "홍현지",
}


def fetch_json(path: str, timeout: int = 15) -> Any | None:
    url = f"{BASE_URL}{path}"
    req = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,*/*"}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8", errors="ignore"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        print(f"[WARN] HTTP {e.code} for {path}", file=sys.stderr)
        return None
    except Exception as e:
        print(f"[WARN] Failed to fetch {path}: {e}", file=sys.stderr)
        return None


def fmt_score(val: Any) -> str:
    if val is None or val == "":
        return "-"
    try:
        n = int(val)
    except Exception:
        return str(val)
    if n > 0:
        return f"+{n}"
    if n == 0:
        return "E"
    return str(n)


def parse_score_rows(raw: Any, active_round: int, cut_score: int) -> list[dict[str, Any]]:
    rows = raw if isinstance(raw, list) else (raw.get("data") if isinstance(raw, dict) else [])
    if not isinstance(rows, list):
        return []

    parsed: list[dict[str, Any]] = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        give_up = str(r.get("giveUp") or "").strip()
        accu_rank = int(r.get("accuRank") or 999)
        accu_hit = int(r.get("accuHit") or 0)
        tie_cnt = int(r.get("rankTieCnt") or 1)
        # Cut only applies after Round 2 (in Round 3 & Final Round), never during 1R/2R
        is_cut = bool(
            active_round >= 3 and cut_score > 0 and accu_rank != 999 and accu_rank > cut_score
        )

        if give_up:
            pos = give_up
        elif is_cut:
            pos = "CUT"
        elif not accu_hit or accu_rank == 999:
            pos = "-"
        else:
            pos = f"{'T' if tie_cnt > 1 else ''}{accu_rank}"

        if give_up or accu_rank == 999 or not accu_hit:
            total = "-"
        else:
            total = fmt_score(r.get("accuScore"))

        end_hole = int(r.get("endHole") or 0)
        start_time = str(r.get("startTime") or "").strip()
        if give_up:
            thru = "-"
        elif end_hole <= 0:
            thru = start_time or "-"
        elif end_hole >= 18:
            thru = "F"
        else:
            thru = str(end_hole)

        rounds: list[str] = []
        for idx in (1, 2, 3, 4):
            if active_round and idx > active_round:
                rounds.append("-")
            else:
                v = r.get(f"hitR{idx}")
                rounds.append(str(v) if v else "-")

        name_kr = str(r.get("playerName") or "").strip()
        name_en = str(r.get("playerEname") or "").strip()
        name_cn = str(r.get("playerCname") or "").strip()
        country = str(r.get("country") or "").strip().upper()
        start_hole = int(r.get("startHole") or 1)

        parsed.append(
            {
                "playerCode": str(r.get("playerCode") or ""),
                "pos": pos,
                "rankNum": accu_rank,
                "nameKr": name_kr or name_en or name_cn,
                "nameEn": name_en,
                "nameCn": name_cn,
                "country": country,
                "total": total,
                "thru": thru,
                "rounds": rounds,
                "startHole": start_hole,
                "isCut": is_cut,
                "isStar": name_kr in STAR_NAMES,
            }
        )

    # Sort cleanly: active/finished players by rankNum, then unstarted players, then CUT
    parsed.sort(key=lambda x: (x["isCut"], x["pos"] == "-", x["rankNum"], x["nameKr"]))
    return parsed


def parse_group_pairings(raw: Any) -> list[dict[str, Any]]:
    rows = raw if isinstance(raw, list) else (raw.get("data") if isinstance(raw, dict) else [])
    if not isinstance(rows, list):
        return []
    groups: list[dict[str, Any]] = []
    for g in rows:
        if not isinstance(g, dict):
            continue
        players: list[dict[str, str]] = []
        has_star = False
        for i in (1, 2, 3, 4):
            nm = str(g.get(f"playerNm{i}") or "").strip()
            enm = str(g.get(f"playerEnm{i}") or "").strip()
            cnm = str(g.get(f"playerCnm{i}") or "").strip()
            ctry = str(g.get(f"playerCountry{i}") or "").strip().upper()
            if not (nm or enm or cnm):
                continue
            if nm in STAR_NAMES:
                has_star = True
            players.append(
                {
                    "nameKr": nm or enm or cnm,
                    "nameEn": enm,
                    "nameCn": cnm,
                    "country": ctry,
                    "isStar": "1" if nm in STAR_NAMES else "",
                }
            )
        if not players:
            continue
        groups.append(
            {
                "groupNo": int(g.get("groupNo") or 0),
                "roomNumber": str(g.get("roomNumber") or ""),
                "startTime": str(g.get("startTimeRaw") or g.get("startTime") or "").strip(),
                "startHole": int(g.get("startHole") or 1),
                "hasStar": has_star,
                "players": players,
            }
        )
    groups.sort(key=lambda x: (x["startTime"], x["groupNo"]))
    return groups


def main() -> int:
    site = fetch_json("/data/site.json")
    if not isinstance(site, dict):
        print("[ERROR] Could not fetch golfzon-chinaopen.com/data/site.json", file=sys.stderr)
        return 1

    score_rounds = [int(r) for r in (site.get("scoreRounds") or [])]
    group_rounds = [int(r) for r in (site.get("groupRounds") or [])]
    current_round = int(site.get("currentRound") or (score_rounds[-1] if score_rounds else 1))
    cut_score = int(site.get("cutScore") or 0)
    status = str(site.get("status") or "before")

    # Determine latest round with actual score data
    active_score_round = 0
    leaderboard: list[dict[str, Any]] = []
    candidate_rounds = sorted(set(score_rounds + [current_round, 1]), reverse=True)
    for rnd in candidate_rounds:
        raw_scores = fetch_json(f"/data/score-r{rnd}.json")
        if raw_scores:
            parsed = parse_score_rows(raw_scores, rnd, cut_score)
            if parsed:
                active_score_round = rnd
                leaderboard = parsed
                break

    # Fetch round pairings (for star tee times before & during tournament)
    pairings_by_round: dict[str, list[dict[str, Any]]] = {}
    for rnd in sorted(set(group_rounds)):
        raw_grp = fetch_json(f"/data/group-r{rnd}.json")
        if raw_grp:
            pairings_by_round[str(rnd)] = parse_group_pairings(raw_grp)

    now_myt = dt.datetime.now(dt.timezone(dt.timedelta(hours=8)))
    payload = {
        "updatedAt": now_myt.strftime("%Y-%m-%d %H:%M MYT"),
        "sourceUpdatedAt": str(site.get("updatedAt") or ""),
        "gameName": str(site.get("gameName") or "2026 골프존 차이나 오픈"),
        "status": status,
        "currentRound": current_round,
        "activeScoreRound": active_score_round,
        "scoreRounds": score_rounds,
        "groupRounds": group_rounds,
        "roundDates": site.get("roundDates") or ["2026.12.17", "2026.12.18", "2026.12.19", "2026.12.20"],
        "roundsMeta": site.get("rounds") or [],
        "cutScore": cut_score,
        "totalPlayers": len(leaderboard) or sum(len(g["players"]) for g in pairings_by_round.get("1", [])),
        "leaderboard": leaderboard,
        "pairingsByRound": pairings_by_round,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    # Skip rewriting if only updatedAt changed (prevents empty git commits during live polling)
    if OUT_PATH.exists():
        try:
            prev = json.loads(OUT_PATH.read_text(encoding="utf-8"))
            prev_cmp = {k: v for k, v in prev.items() if k != "updatedAt"}
            curr_cmp = {k: v for k, v in payload.items() if k != "updatedAt"}
            if prev_cmp == curr_cmp:
                print(
                    f"[NOOP] No score/pairing change since {prev.get('updatedAt')} "
                    f"(status={status}, scoreRound={active_score_round}, rows={len(leaderboard)})"
                )
                return 0
        except Exception:
            pass

    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"[OK] Saved {OUT_PATH.relative_to(ROOT_DIR)} | status={status} | "
        f"scoreRound={active_score_round} ({len(leaderboard)} rows) | "
        f"groupRounds={list(pairings_by_round.keys())} | totalPlayers={payload['totalPlayers']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
