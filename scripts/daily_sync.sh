#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_DIR"

echo "=== [KL Fairway] Daily Local Ollama Sync ($(date '+%Y-%m-%d %H:%M:%S')) ==="

# 1. Sync cleanly with origin/main before running Ollama
#    (uses -X ours so any stale local data commit yields to origin/main; Step 2 will re-translate any English fallback items)
if git remote get-url origin >/dev/null 2>&1; then
  if ! git pull --rebase --autostash -X ours origin main; then
    git rebase --abort >/dev/null 2>&1 || true
    echo "[WARN] Pre-sync rebase aborted; continuing on current branch."
  fi
fi

# 2. Fetch RSS & summarize in Chinese with local Ollama qwen3.5:9b + refresh tour schedules, player profiles & gear releases
python3 scripts/update_news.py --use-ollama --model qwen3.5:9b --max-items 12
python3 scripts/update_rankings.py || true
python3 scripts/update_player_profiles.py --use-ollama --model qwen3.5:9b || true
python3 scripts/update_gear_releases.py --use-ollama --model qwen3.5:9b --max-items 15 || true

# 3. Commit & push if news.json, rankings.json, player profiles, or gear releases changed
if [ -n "$(git status --porcelain src/data/news.json src/data/rankings.json src/data/playerProfilesDynamic.json src/data/gearReleasesDynamic.json public/players public/gear)" ]; then
  git add src/data/news.json src/data/rankings.json src/data/playerProfilesDynamic.json src/data/gearReleasesDynamic.json public/players public/gear
  git commit -m "chore(data): daily Ollama golf news, rankings, profiles & gear update $(date '+%Y-%m-%d')"
  if git remote get-url origin >/dev/null 2>&1; then
    if ! git push origin main; then
      echo "[INFO] Remote advanced during Ollama run; rebasing while keeping local Ollama Chinese version..."
      git pull --rebase --autostash -X theirs origin main || { git rebase --abort >/dev/null 2>&1 || true; exit 1; }
      git push origin main
    fi
    echo "[OK] Pushed updated news & rankings to GitHub!"
  else
    echo "[INFO] Local commit created. Add a GitHub remote 'origin' to auto-publish."
  fi
else
  echo "[INFO] No news or rankings changes today."
fi
