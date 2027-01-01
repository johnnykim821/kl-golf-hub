#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_DIR"

LOCKED=0
FORCE_FLAG=""
PASSTHROUGH_ARGS=()
for arg in "$@"; do
  case "$arg" in
    --locked)
      LOCKED=1
      ;;
    --force)
      FORCE_FLAG="--force"
      PASSTHROUGH_ARGS+=("$arg")
      ;;
    *)
      PASSTHROUGH_ARGS+=("$arg")
      ;;
  esac
done

# Fast month-end gate: exit in <0.05s on days 28/29/30 when not the last day of the month.
# Pass --force to override for manual runs.
if [ -z "$FORCE_FLAG" ]; then
  IS_LAST_DAY=$(python3 -c "import datetime, zoneinfo; t=datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Kuala_Lumpur')).date(); print('1' if (t+datetime.timedelta(days=1)).day==1 else '0')")
  if [ "$IS_LAST_DAY" != "1" ]; then
    echo "[SKIP] $(TZ=Asia/Kuala_Lumpur date '+%Y-%m-%d %H:%M MYT') is not the last day of the month."
    exit 0
  fi
fi

# Serialize local Ollama runs with daily_sync.sh and magazine.py via production.lock.
if [ "$LOCKED" -ne 1 ]; then
  exec python3 -c "import subprocess, sys; sys.path.insert(0, 'scripts'); import magazine_idle
with magazine_idle.lock(wait=True):
    raise SystemExit(subprocess.call(['/bin/bash', 'scripts/monthly_gear_sync.sh', '--locked', *sys.argv[1:]]))" "${PASSTHROUGH_ARGS[@]}"
fi

echo "=== [KL Fairway] Monthly Gear Encyclopedia Auto-Audit ($(TZ=Asia/Kuala_Lumpur date '+%Y-%m-%d %H:%M:%S MYT')) ==="

# Never stage, rebase, or stash the developer's active checkout.
workspace=""
finish_monthly_gear() {
  local result=$?
  cd "$REPO_DIR"
  if [ -n "$workspace" ]; then
    rm -f "$workspace/node_modules" || true
    git worktree remove --force "$workspace" || echo "[WARN] Temporary monthly gear directory retained: $workspace" >&2
  fi
  if [ "$result" -ne 0 ]; then
    echo "[ERROR] Monthly gear audit or publication failed." >&2
    /usr/bin/osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "吉隆坡高球志 · 月末装备巡检异常"' -e 'end run' \
      "请检查 /tmp/kl-golf-hub-monthly-gear.err.log" || true
  fi
}
trap finish_monthly_gear EXIT

git fetch origin main
base=$(git rev-parse FETCH_HEAD)
workspace=$(mktemp -d "${TMPDIR:-/tmp}/kl-monthly-gear.XXXXXXXX")
git worktree add --detach "$workspace" "$base"
cd "$workspace"

# Run local Ollama monthly gear audit inside the clean detached worktree.
python3 scripts/monthly_gear_audit.py --model qwen3.5:9b $FORCE_FLAG

# Only build, commit & push if actual new gear entries with verified images were added.
if [ -n "$(git status --porcelain src/data/gearCatalogImages.json public/gear/catalog)" ]; then
  echo "[INFO] New gear entries detected — verifying frontend production build before pushing..."
  if [ -d "$REPO_DIR/node_modules" ]; then
    ln -s "$REPO_DIR/node_modules" "$workspace/node_modules"
  fi
  npm run build
  rm -f "$workspace/node_modules"
  git add -- src/data/gearAutoAdded.json src/data/gearCatalogImages.json public/gear/catalog
  git commit -m "feat(gear): monthly auto-audit gear encyclopedia update $(TZ=Asia/Kuala_Lumpur date '+%Y-%m')"
  if ! git push origin HEAD:main; then
    git fetch origin main
    git rebase FETCH_HEAD || { git rebase --abort; exit 1; }
    if [ -d "$REPO_DIR/node_modules" ]; then
      ln -s "$REPO_DIR/node_modules" "$workspace/node_modules"
    fi
    npm run build
    rm -f "$workspace/node_modules"
    git push origin HEAD:main
  fi
  echo "[OK] Pushed monthly gear encyclopedia updates to GitHub!"
  cd "$REPO_DIR"
  # Only advance an untouched checkout. Never rebase or stash a user's changes.
  if [ "$(git branch --show-current)" = main ] && git diff --quiet && git diff --cached --quiet; then
    git merge --ff-only origin/main || echo "[INFO] Local checkout left unchanged."
  fi
else
  echo "[INFO] Monthly audit finished — no new products needed to be added."
fi
