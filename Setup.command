#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
#  iBill WhatsApp CRM — one-click setup & start for Mac
#  Double-click this file. The first time, macOS may ask: right-click > Open.
#
#  • Uses Node.js if it is already installed (v18 or newer).
#  • Otherwise downloads the official Node.js LTS from nodejs.org into
#    ./.runtime (no admin password, nothing installed system-wide).
#  • Starts the CRM, opens it in your browser and opens a secure internet
#    tunnel so WhatsApp can reach this computer.
#  Data is kept in the ./data folder next to this file.
# ─────────────────────────────────────────────────────────────────────────────
cd "$(dirname "$0")" || exit 1
APP_DIR="$(pwd)"
RUNTIME="$APP_DIR/.runtime"

echo ""
echo "  ╭──────────────────────────────────────────╮"
echo "  │    iBill WhatsApp CRM  ·  Setup & Start   │"
echo "  ╰──────────────────────────────────────────╯"
echo ""

node_ok() {
  command -v "$1" >/dev/null 2>&1 || return 1
  major="$("$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null)"
  [ -n "$major" ] && [ "$major" -ge 18 ]
}

NODE=""
if [ -x "$RUNTIME/node/bin/node" ] && node_ok "$RUNTIME/node/bin/node"; then
  NODE="$RUNTIME/node/bin/node"
elif node_ok node; then
  NODE="$(command -v node)"
fi

if [ -z "$NODE" ]; then
  echo "  ▸ Node.js not found — downloading the official LTS from nodejs.org (one time, ~45 MB)…"
  case "$(uname -m)" in
    arm64) ARCH="arm64" ;;
    *)     ARCH="x64" ;;
  esac
  BASE="https://nodejs.org/dist/latest-v22.x"
  SUMS="$(curl -fsSL "$BASE/SHASUMS256.txt")" || { echo "  ✖ Could not reach nodejs.org. Check your internet and try again."; read -r -p "  Press Enter to close…"; exit 1; }
  FILE="$(echo "$SUMS" | awk '{print $2}' | grep -E "^node-v[0-9.]+-darwin-$ARCH\.tar\.gz$" | head -1)"
  SHA="$(echo "$SUMS" | awk -v f="$FILE" '$2==f {print $1}')"
  [ -n "$FILE" ] || { echo "  ✖ Could not find a Node.js download for this Mac."; read -r -p "  Press Enter to close…"; exit 1; }
  mkdir -p "$RUNTIME"
  curl -fL --progress-bar "$BASE/$FILE" -o "$RUNTIME/node.tar.gz" || { echo "  ✖ Download failed."; read -r -p "  Press Enter to close…"; exit 1; }
  GOT="$(shasum -a 256 "$RUNTIME/node.tar.gz" | awk '{print $1}')"
  if [ "$GOT" != "$SHA" ]; then
    echo "  ✖ Download check failed (checksum mismatch). Deleted it — please try again."
    rm -f "$RUNTIME/node.tar.gz"; read -r -p "  Press Enter to close…"; exit 1
  fi
  rm -rf "$RUNTIME/node" && mkdir -p "$RUNTIME/node"
  tar -xzf "$RUNTIME/node.tar.gz" -C "$RUNTIME/node" --strip-components=1 && rm -f "$RUNTIME/node.tar.gz"
  NODE="$RUNTIME/node/bin/node"
  echo "  ✔ Node.js $("$NODE" -v) ready"
else
  echo "  ✔ Using Node.js $("$NODE" -v)"
fi

# Make npx (used for the Cloudflare tunnel) come from the same Node
export PATH="$(dirname "$NODE"):$PATH"

mkdir -p "$APP_DIR/data"
echo "  ✔ Data folder: $APP_DIR/data"
echo ""
echo "  First login:  admin  /  Admin@1234   (you will be asked to set a new password)"
echo "  Keep this window open while the CRM is running. Close it to stop."
echo ""

exec "$NODE" server.js --open --tunnel
