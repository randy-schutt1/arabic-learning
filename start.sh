#!/bin/bash
# Start Arabic Learning locally.
#
#   ./start.sh            development server on http://localhost:3037 (Forge Portal uses this)
#   ./start.sh preview    production build, served the way Vercel serves it, on port 3037
#   ./start.sh test       typecheck, lint, unit tests, build, browser tests (WebKit + Chromium)
set -euo pipefail
cd "$(dirname "$0")"

PORT=3037
[ -d node_modules ] || npm install --no-audit --no-fund

case "${1:-run}" in
  run)
    exec npm run dev
    ;;
  preview)
    npm run build
    exec node scripts/serve.mjs --port "$PORT"
    ;;
  test)
    exec npm run check
    ;;
  *)
    echo "usage: ./start.sh [run|preview|test]"
    exit 2
    ;;
esac
