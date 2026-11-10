#!/bin/bash
# Start Arabic Learning locally.
#
#   ./start.sh          run the app on http://localhost:3037
#   ./start.sh test     run the tests (from milestone M1 onward)
#
# Until the app is scaffolded (milestone M1), "run" serves a placeholder page
# so the Forge Portal card has something to open.
set -euo pipefail
cd "$(dirname "$0")"

PORT=3037

case "${1:-run}" in
  run)
    if [ -f package.json ]; then
      [ -d node_modules ] || npm install
      exec npm run dev -- --port "$PORT"
    fi
    echo "Arabic Learning: app not scaffolded yet; serving placeholder on http://localhost:$PORT"
    exec /usr/bin/python3 -m http.server "$PORT" --bind 127.0.0.1 --directory placeholder
    ;;
  test)
    if [ ! -f package.json ]; then
      echo "No tests yet: the app is scaffolded at milestone M1."
      exit 0
    fi
    [ -d node_modules ] || npm install
    exec npm test
    ;;
  *)
    echo "usage: ./start.sh [run|test]"
    exit 2
    ;;
esac
