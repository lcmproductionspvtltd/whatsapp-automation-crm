#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
#  iBill WhatsApp CRM — one-click setup & start for Mac
#  Double-click this file. The first time, macOS may ask: right-click > Open.
#
#  • Uses Node.js if it is installed (v18 or newer); otherwise downloads the
#    official Node.js LTS from nodejs.org into ./.runtime (no admin password).
#  • Starts the CRM and opens it in your default browser (Chrome, Safari…),
#    plus a secure internet tunnel so WhatsApp can reach this computer.
#  • Your data is kept in a folder in your home folder:
#        ~/iBill-WhatsApp-CRM-Data
#    so updating or moving the app never touches it.
#  To update to the latest version later: double-click Update.command
# ─────────────────────────────────────────────────────────────────────────────
cd "$(dirname "$0")" || exit 1
APP_DIR="$(pwd)"
RUNTIME="$APP_DIR/.runtime"
DATA="${DATA_DIR:-$HOME/iBill-WhatsApp-CRM-Data}"
PORT="${PORT:-3000}"
pause() { read -r -p "  Press Enter to close…" _; }

echo ""
echo "  ╭──────────────────────────────────────────╮"
echo "  │    iBill WhatsApp CRM  ·  Setup & Start   │"
echo "  ╰──────────────────────────────────────────╯"
echo ""

# Already running? Just open it.
if curl -fs "http://localhost:$PORT/health" >/dev/null 2>&1; then
  echo "  ✔ The CRM is already running — opening it in your browser."
  open "http://localhost:$PORT"
  exit 0
fi

node_ok() {
  command -v "$1" >/dev/null 2>&1 || return 1
  major="$("$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null)"
  [ -n "$major" ] && [ "$major" -ge 18 ]
}

# Download the newest Node.js LTS (checksum verified) into ./.runtime/node
install_node() {
  case "$(uname -m)" in
    arm64) ARCH="arm64" ;;
    *) ARCH="x64" ;;
  esac
  VER="$(curl -fsSL https://nodejs.org/dist/index.tab | awk -F'\t' 'NR>1 && $10!="-" {print $1; exit}')"
  [ -n "$VER" ] || { echo "  ✖ Could not reach nodejs.org. Check your internet and try again."; return 1; }
  BASE="https://nodejs.org/dist/$VER"
  FILE="node-$VER-darwin-$ARCH.tar.gz"
  SHA="$(curl -fsSL "$BASE/SHASUMS256.txt" | awk -v f="$FILE" '$2==f {print $1}')"
  [ -n "$SHA" ] || { echo "  ✖ Could not find Node.js $VER for this Mac."; return 1; }
  echo "  ▸ Downloading Node.js $VER (LTS) from nodejs.org…"
  mkdir -p "$RUNTIME"
  curl -fL --progress-bar "$BASE/$FILE" -o "$RUNTIME/node.tar.gz" || { echo "  ✖ Download failed."; return 1; }
  if [ "$(shasum -a 256 "$RUNTIME/node.tar.gz" | awk '{print $1}')" != "$SHA" ]; then
    rm -f "$RUNTIME/node.tar.gz"
    echo "  ✖ Download check failed (checksum mismatch). Deleted it — please try again."
    return 1
  fi
  rm -rf "$RUNTIME/node.new" && mkdir -p "$RUNTIME/node.new"
  tar -xzf "$RUNTIME/node.tar.gz" -C "$RUNTIME/node.new" --strip-components=1 && rm -f "$RUNTIME/node.tar.gz"
  rm -rf "$RUNTIME/node" && mv "$RUNTIME/node.new" "$RUNTIME/node"
  echo "  ✔ Node.js $("$RUNTIME/node/bin/node" -v) ready"
}

NODE=""
if [ -x "$RUNTIME/node/bin/node" ] && node_ok "$RUNTIME/node/bin/node"; then
  NODE="$RUNTIME/node/bin/node"
elif node_ok node; then
  NODE="$(command -v node)"
fi
if [ -z "$NODE" ]; then
  echo "  ▸ Node.js not found — getting it once (~45 MB)."
  install_node || { pause; exit 1; }
  NODE="$RUNTIME/node/bin/node"
fi
echo "  ✔ Using Node.js $("$NODE" -v)"

# Make npx (used for the Cloudflare tunnel) come from the same Node
export PATH="$(dirname "$NODE"):$PATH"

# Data folder outside the app. Older versions kept it in ./data — move it over once.
mkdir -p "$DATA"
if [ -d "$APP_DIR/data" ] && [ -n "$(ls -A "$APP_DIR/data" 2>/dev/null)" ] && [ -z "$(ls -A "$DATA" 2>/dev/null)" ]; then
  echo "  ▸ Moving your data to $DATA …"
  cp -R "$APP_DIR/data/." "$DATA/" && rm -rf "$APP_DIR/data"
fi
export DATA_DIR="$DATA"
echo "  ✔ Data folder: $DATA"
echo ""
echo "  First login:  admin  /  Admin@1234   (you will be asked to set a new password)"
echo "  Keep this window open while the CRM is running. Close it to stop."
echo ""

exec "$NODE" server.js --open --tunnel
