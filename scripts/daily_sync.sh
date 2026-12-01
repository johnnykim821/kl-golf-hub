#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_DIR"

echo "=== [KL Fairway] Daily Local Ollama Sync ($(date '+%Y-%m-%d %H:%M:%S')) ==="

# 1. Pull latest changes if remote is configured
if git remote get-url origin >/dev/null 2>&1; then
  git pull --rebase origin main || true
fi

# 2. Fetch RSS & summarize in Chinese with local Ollama qwen3.5:9b + refresh tour schedules
python3 scripts/update_news.py --use-ollama --model qwen3.5:9b --max-items 12
python3 scripts/update_rankings.py || true

# 3. Commit & push if news.json or rankings.json changed
if ! git diff --quiet src/data/news.json src/data/rankings.json; then
  git add src/data/news.json src/data/rankings.json
  git commit -m "chore(data): daily Ollama golf news & rankings update $(date '+%Y-%m-%d')"
  if git remote get-url origin >/dev/null 2>&1; then
    git push origin main
    echo "[OK] Pushed updated news & rankings to GitHub!"
  else
    echo "[INFO] Local commit created. Add a GitHub remote 'origin' to auto-publish."
  fi
else
  echo "[INFO] No news or rankings changes today."
fi
