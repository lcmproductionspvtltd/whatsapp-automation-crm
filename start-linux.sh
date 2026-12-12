#!/bin/sh
# iBill WhatsApp CRM for Linux. Run: ./start-linux.sh   (needs Node.js 18+ from https://nodejs.org)
# Your data is kept in ~/iBill-WhatsApp-CRM-Data, so updating the app never touches it.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get the LTS version from https://nodejs.org"; exit 1; }
export DATA_DIR="${DATA_DIR:-$HOME/iBill-WhatsApp-CRM-Data}"
if [ -d data ] && [ -n "$(ls -A data 2>/dev/null)" ] && [ -z "$(ls -A "$DATA_DIR" 2>/dev/null)" ]; then
  mkdir -p "$DATA_DIR" && cp -R data/. "$DATA_DIR/" && rm -rf data && echo "Moved your data to $DATA_DIR"
fi
exec node server.js --open --tunnel
