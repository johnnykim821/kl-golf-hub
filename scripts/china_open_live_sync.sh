#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

# Fast gate: only run during 2026 GOLFZON China Open (Dec 17-20, 07:20-21:30 MYT)
TODAY="$(TZ=Asia/Kuala_Lumpur date '+%Y-%m-%d')"
HHMM="$(TZ=Asia/Kuala_Lumpur date '+%H%M')"

if [ "${1:-}" != "--force" ]; then
  if [[ "$TODAY" < "2026-12-17" || "$TODAY" > "2026-12-20" ]]; then
    exit 0
  fi
  if (( 10#$HHMM < 720 || 10#$HHMM > 2130 )); then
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

python3 scripts/update_china_open.py

if [ -n "$(git status --porcelain public/data/golfzon-china-open.json)" ]; then
  git add public/data/golfzon-china-open.json
  git commit -m "chore(gtour): live update 2026 GOLFZON China Open leaderboard ($(TZ=Asia/Kuala_Lumpur date '+%H:%M MYT'))" -- public/data/golfzon-china-open.json
  if ! git push origin main; then
    git pull --rebase --autostash origin main || { git rebase --abort >/dev/null 2>&1 || true; exit 1; }
    git push origin main
  fi
  echo "[OK] Pushed live GOLFZON China Open leaderboard to GitHub!"
else
  echo "[NOOP] No score changes."
fi
