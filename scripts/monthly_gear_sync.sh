#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_DIR"

# Fast month-end gate: exit in <0.05s on days 28/29/30 when not the last day of the month
# Pass --force to override for manual runs.
FORCE_FLAG=""
if [ "${1:-}" = "--force" ]; then
  FORCE_FLAG="--force"
else
  IS_LAST_DAY=$(python3 -c "import datetime, zoneinfo; t=datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Kuala_Lumpur')).date(); print('1' if (t+datetime.timedelta(days=1)).day==1 else '0')")
  if [ "$IS_LAST_DAY" != "1" ]; then
    echo "[SKIP] $(TZ=Asia/Kuala_Lumpur date '+%Y-%m-%d %H:%M MYT') is not the last day of the month."
    exit 0
  fi
fi

echo "=== [KL Fairway] Monthly Gear Encyclopedia Auto-Audit ($(TZ=Asia/Kuala_Lumpur date '+%Y-%m-%d %H:%M:%S MYT')) ==="

# 1. Sync cleanly with origin/main first
if git remote get-url origin >/dev/null 2>&1; then
  if ! git pull --rebase --autostash -X ours origin main; then
    git rebase --abort >/dev/null 2>&1 || true
    echo "[WARN] Pre-sync rebase aborted; continuing on current branch."
  fi
fi

# 2. Run local Ollama monthly gear audit
python3 scripts/monthly_gear_audit.py --model qwen3.5:9b $FORCE_FLAG

# 3. Only build, commit & push if actual new gear entries were added
if [ -n "$(git status --porcelain src/data/gearCatalogImages.json public/gear/catalog)" ]; then
  echo "[INFO] New gear entries detected — verifying frontend production build before pushing..."
  npm run build
  git add src/data/gearAutoAdded.json src/data/gearCatalogImages.json public/gear/catalog
  git commit -m "feat(gear): monthly auto-audit gear encyclopedia update $(TZ=Asia/Kuala_Lumpur date '+%Y-%m')"
  if git remote get-url origin >/dev/null 2>&1; then
    if ! git push origin main; then
      git pull --rebase --autostash -X theirs origin main || { git rebase --abort >/dev/null 2>&1 || true; exit 1; }
      git push origin main
    fi
    echo "[OK] Pushed monthly gear encyclopedia updates to GitHub!"
  fi
else
  # Reset timestamp-only lastCheckedAt diff so repo stays clean when no new items were added
  git checkout -- src/data/gearAutoAdded.json >/dev/null 2>&1 || true
  echo "[INFO] Monthly audit finished — no new products needed to be added."
fi
