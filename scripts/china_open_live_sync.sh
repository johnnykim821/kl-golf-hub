#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

# Fast gate: only run during 2026 GOLFZON China Open (Dec 17-20, 07:20-22:30 MYT)
TODAY="$(TZ=Asia/Kuala_Lumpur date '+%Y-%m-%d')"
HHMM="$(TZ=Asia/Kuala_Lumpur date '+%H%M')"
DONE_MARKER="/tmp/kl-golf-hub-china-open-done-${TODAY}"

if [ "${1:-}" != "--force" ]; then
  if [[ "$TODAY" < "2026-12-17" || "$TODAY" > "2026-12-20" ]]; then
    exit 0
  fi
  # Stop between end of day's play and next day's morning wave (07:20 MYT)
  if (( 10#$HHMM < 720 || 10#$HHMM > 2230 )); then
    exit 0
  fi
  # Already detected all players finished today's round — stay idle until tomorrow morning
  if [ -f "$DONE_MARKER" ]; then
    exit 0
  fi
fi

# Non-overlapping lock
LOCK_DIR="/tmp/kl-golf-hub-china-open.lock"
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  exit 0
fi
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_DIR"

echo "=== [KL Fairway] GOLFZON China Open Live Sync ($(TZ=Asia/Kuala_Lumpur date '+%Y-%m-%d %H:%M:%S MYT')) ==="

# 1. Pre-sync cleanly with origin/main BEFORE updating JSON so we never diverge from cloud bots
git fetch origin main >/dev/null 2>&1 || true
if [ "$(git rev-list --count HEAD..origin/main 2>/dev/null || echo 0)" -gt 0 ]; then
  git rebase --autostash -X theirs origin/main || { git rebase --abort >/dev/null 2>&1 || true; }
fi

# 2. Fetch latest live scores
python3 scripts/update_china_open.py

# 3. Commit & push ONLY if scores changed; conflict-proof with -X theirs and safe rollback if push fails
if [ -n "$(git status --porcelain public/data/golfzon-china-open.json)" ]; then
  git add public/data/golfzon-china-open.json
  git commit -m "chore(gtour): live update 2026 GOLFZON China Open leaderboard ($(TZ=Asia/Kuala_Lumpur date '+%H:%M MYT'))" -- public/data/golfzon-china-open.json
  if ! git push origin main; then
    git fetch origin main >/dev/null 2>&1 || true
    if ! git rebase --autostash -X theirs origin/main; then
      git rebase --abort >/dev/null 2>&1 || true
      # Undo the local commit so we never pile up diverged commits; next minute's run will cleanly re-sync
      git reset --soft HEAD~1
      exit 1
    fi
    if ! git push origin main; then
      git reset --soft HEAD~1
      exit 1
    fi
  fi
  echo "[OK] Pushed live GOLFZON China Open leaderboard to GitHub!"
else
  echo "[NOOP] No score changes."
fi

# 4. Auto-detect end of day's round (after 17:00 MYT, when 0 players are in progress & 0 are waiting to tee off)
if (( 10#$HHMM >= 1700 )); then
  ROUND_DONE=$(python3 -c "
import json
try:
    d = json.loads(open('public/data/golfzon-china-open.json', encoding='utf-8').read())
    lb = d.get('leaderboard') or []
    in_prog = sum(1 for r in lb if str(r.get('thru', '')).isdigit())
    not_started = sum(1 for r in lb if ':' in str(r.get('thru', '')))
    finished = sum(1 for r in lb if str(r.get('thru', '')) == 'F')
    print('1' if (finished > 0 and in_prog == 0 and not_started == 0) else '0')
except Exception:
    print('0')
")
  if [ "$ROUND_DONE" = "1" ]; then
    touch "$DONE_MARKER"
    echo "[DONE] All players finished today's round ($TODAY). Pausing sync until tomorrow 07:20 MYT."
  fi
fi
