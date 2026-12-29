#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_DIR"
if [ "${1:-}" != "--locked" ]; then
  exec python3 scripts/magazine_idle.py
fi
echo "=== [KL Fairway] Daily Local Ollama Sync ($(date '+%Y-%m-%d %H:%M:%S')) ==="

# A scheduled refresh must never stage or push the developer's work.
failed=""
workspace=""
finish_daily_sync() {
  local result=$?
  cd "$REPO_DIR"
  if [ -n "$workspace" ]; then
    git worktree remove --force "$workspace" || echo "[WARN] Temporary sync directory retained." >&2
  fi
  if [ "$result" -ne 0 ]; then
    echo "[ERROR] Daily sync or publication failed (${failed:-git})." >&2
    /usr/bin/osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "吉隆坡高球志 · 日更异常"' -e 'end run' \
      "请检查 ${failed:-Git 同步或发布}。详见 /tmp/kl-golf-hub-daily.err.log" || true
  fi
}
trap finish_daily_sync EXIT
git fetch origin main
base=$(git rev-parse FETCH_HEAD)
workspace=$(mktemp -d "${TMPDIR:-/tmp}/kl-daily.XXXXXXXX")
git worktree add --detach "$workspace" "$base"
cd "$workspace"

# Failed translations leave the previous edition intact. Still try the other feeds.
python3 scripts/update_news.py --use-ollama --model qwen3.5:9b --max-items 12 || failed+=" 新闻"
python3 scripts/update_rankings.py || failed+=" 排名"
python3 scripts/update_player_profiles.py --use-ollama --model qwen3.5:9b || failed+=" 球包"
python3 scripts/update_gear_releases.py --use-ollama --model qwen3.5:9b --max-items 15 || failed+=" 装备"
# Keep independently verified feeds moving when another source missed this morning.
if ! python3 scripts/check_content.py; then
  failed+=" 内容巡检"
  python3 scripts/check_content.py --allow-yesterday
fi

# No magazine model calls in the morning. Never block news on an empty queue.
python3 scripts/magazine_snapshot.py publish || failed+=" 杂志库存"
git add -- src/data/news.json src/data/rankings.json src/data/playerProfilesDynamic.json src/data/gearReleasesDynamic.json public/players public/gear
if ! git diff --cached --quiet; then
  git commit -m "chore(data): daily golf update $(date '+%Y-%m-%d')"
  if ! git push origin HEAD:main; then
    git fetch origin main
    git rebase FETCH_HEAD || { git rebase --abort; exit 1; }
    python3 scripts/check_content.py
    git push origin HEAD:main
  fi
  echo "[OK] Published Chinese content to main."
  cd "$REPO_DIR"
  # Only advance an untouched checkout. Never rebase or stash a user's changes.
  if [ "$(git branch --show-current)" = main ] && git diff --quiet && git diff --cached --quiet; then
    git merge --ff-only origin/main || echo "[INFO] Local checkout left unchanged."
  fi
fi
test -z "$failed"
