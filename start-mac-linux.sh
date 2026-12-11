#!/bin/sh
# Double-click (Mac: right-click > Open) or run: ./start-mac-linux.sh
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get the LTS version from https://nodejs.org"; exit 1; }
exec node server.js --open --tunnel
