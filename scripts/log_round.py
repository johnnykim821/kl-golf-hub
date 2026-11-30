#!/usr/bin/env python3
"""
KL Fairway Round & Driving Range Logger
Designed to work from Terminal or via OpenClaw + Telegram!

Example:
  python3 scripts/log_round.py --course "Bukit Jalil" --front9 45 --back9 44 --pars 6 --birdies 1 --putts 31 --note "历史首次破90！" --push
  python3 scripts/log_round.py --range-balls 150 --focus "7号铁 + 56度切杆" --feeling "手感极佳" --push
"""

import argparse
import datetime
import json
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SQUAD_JSON_PATH = ROOT_DIR / "src" / "data" / "squad.json"


def git_push(message: str) -> None:
    subprocess.run(["git", "-C", str(ROOT_DIR), "add", "src/data/squad.json"], check=True)
    subprocess.run(["git", "-C", str(ROOT_DIR), "commit", "-m", message], check=True)
    subprocess.run(["git", "-C", str(ROOT_DIR), "push"], check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Log a golf round or driving range session to squad.json")
    parser.add_argument("--player", default="minhao", help="Player ID in squad.json (default: minhao)")
    parser.add_argument("--date", default=datetime.date.today().isoformat(), help="YYYY-MM-DD")
    parser.add_argument("--course", help="Golf course name, e.g. Bukit Jalil")
    parser.add_argument("--front9", type=int, help="Front 9 score")
    parser.add_argument("--back9", type=int, help="Back 9 score")
    parser.add_argument("--pars", type=int, default=0)
    parser.add_argument("--birdies", type=int, default=0)
    parser.add_argument("--putts", type=int, default=34)
    parser.add_argument("--note", default="周六 18 洞实战记录")
    parser.add_argument("--range-balls", type=int, help="Log driving range balls instead of 18-hole round")
    parser.add_argument("--focus", default="晚饭后固定 150 颗球训练")
    parser.add_argument("--feeling", default="扎实")
    parser.add_argument("--push", action="store_true", help="Auto git commit & push to GitHub")
    args = parser.parse_args()

    data = json.loads(SQUAD_JSON_PATH.read_text(encoding="utf-8"))
    commit_msg = ""

    if args.range_balls:
        entry = {
            "date": args.date,
            "balls": args.range_balls,
            "focus": args.focus,
            "feeling": args.feeling,
        }
        data.setdefault("rangeLogs", []).insert(0, entry)
        commit_msg = f"golf: log {args.range_balls} range balls ({args.date})"
        print(f"[OK] Logged driving range session: {entry}")
    elif args.course and args.front9 is not None and args.back9 is not None:
        total = args.front9 + args.back9
        round_entry = {
            "id": f"r-{args.date}-{total}",
            "date": args.date,
            "course": args.course,
            "playerId": args.player,
            "score": total,
            "front9": args.front9,
            "back9": args.back9,
            "pars": args.pars,
            "birdies": args.birdies,
            "putts": args.putts,
            "note": args.note,
        }
        data.setdefault("rounds", []).append(round_entry)

        # Update member PB if broken
        for m in data.get("members", []):
            if m["id"] == args.player and total < m["pb"]:
                m["pb"] = total
                print(f"[NEW PB!] Updated {m['name']} PB to {total}!")

        commit_msg = f"golf: log {total} at {args.course} ({args.date})"
        print(f"[OK] Logged 18-hole round: {round_entry}")
    else:
        parser.error("Provide either (--course, --front9, --back9) OR --range-balls.")

    SQUAD_JSON_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if args.push and commit_msg:
        git_push(commit_msg)
        print("[OK] Pushed to GitHub — site will auto-rebuild shortly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
