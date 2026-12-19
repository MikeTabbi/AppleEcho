#!/usr/bin/env bash
# Runs the local API and the UI together. Ctrl-C stops both.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=env.sh
source "$ROOT/scripts/env.sh"

if [[ ! -f "$ROOT/data/synthetic/appleecho-synthetic.db" ]]; then
  echo "→ No synthetic dataset yet: generating one"
  (cd "$ROOT/backend" && uv run --locked python -m appleecho.synthetic)
fi

trap 'kill 0' EXIT
(cd "$ROOT/backend" && APPLEECHO_RELOAD=1 uv run --locked python -m appleecho.server) &
api=$!
(cd "$ROOT/frontend" && npm run dev -- --clearScreen false) &
ui=$!
echo "AppleEcho → UI http://127.0.0.1:5173 · API http://127.0.0.1:8787/api/health"

# Stop everything as soon as either server exits (macOS ships bash 3.2, which has no `wait -n`).
while kill -0 "$api" 2>/dev/null && kill -0 "$ui" 2>/dev/null; do sleep 1; done
