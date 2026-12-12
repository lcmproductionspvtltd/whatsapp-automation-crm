#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
#  iBill WhatsApp CRM — one-click UPDATE for Mac
#  Double-click this file (first time: right-click > Open).
#
#  1. Downloads the latest version of the app from GitHub.
#  2. Stops the CRM if it is running (your data is saved first).
#  3. Moves the old program files to the Trash and puts the new ones in place.
#     Your data (~/iBill-WhatsApp-CRM-Data) is never touched.
#  4. Updates Node.js to the newest LTS and refreshes the tunnel helper.
#  5. Starts the CRM again if it was running.
#
#  The app has no third-party npm packages, so there is nothing else to update.
#  Private repository? The first run asks for a read-only GitHub access key and
#  keeps it in this folder (.github-token, only readable by you).
# ─────────────────────────────────────────────────────────────────────────────
set -u

# Run from a temporary copy, so this file itself can be replaced by the new version
if [ -z "${IBILL_UPDATER_COPY:-}" ]; then
  APP="$(cd "$(dirname "$0")" && pwd)"
  TMP_SELF="$(mktemp "${TMPDIR:-/tmp}/ibill-update.XXXXXX")"
  cp "$0" "$TMP_SELF" && chmod +x "$TMP_SELF"
  IBILL_UPDATER_COPY=1 IBILL_APP_DIR="$APP" exec /bin/bash "$TMP_SELF" "$@"
fi
APP_DIR="$IBILL_APP_DIR"
cd "$APP_DIR" || exit 1
PORT="${PORT:-3000}"
pause() { read -r -p "  Press Enter to close…" _; }
die() {
  echo ""
  echo "  ✖ $*"
  echo ""
  pause
  exit 1
}

echo ""
echo "  ╭──────────────────────────────────────────╮"
echo "  │      iBill WhatsApp CRM  ·  Update        │"
echo "  ╰──────────────────────────────────────────╯"
echo ""

[ -f "$APP_DIR/server.js" ] || die "Put Update.command inside the iBill WhatsApp CRM folder (next to server.js)."

# Where updates come from: owner/repo[@branch] (update-source.txt can change it)
SOURCE="lcmproductionspvtltd/whatsapp-automation-crm@main"
[ -s update-source.txt ] && SOURCE="$(head -1 update-source.txt | tr -d '[:space:]')"
REPO="${SOURCE%@*}"
BRANCH="main"
[ "$SOURCE" != "$REPO" ] && BRANCH="${SOURCE#*@}"

TOKEN="${GITHUB_TOKEN:-}"
[ -z "$TOKEN" ] && [ -s .github-token ] && TOKEN="$(tr -d '[:space:]' < .github-token)"

gh_get() { # url outfile -> prints HTTP status
  local auth=()
  [ -n "$TOKEN" ] && auth=(-H "Authorization: Bearer $TOKEN")
  curl -sL ${auth[@]+"${auth[@]}"} -H "Accept: application/vnd.github+json" -H "User-Agent: iBill-Updater" \
    -o "$2" -w "%{http_code}" "$1"
}

WORK="$(mktemp -d "${TMPDIR:-/tmp}/ibill-dl.XXXXXX")"
cleanup() { rm -rf "$WORK" "$0"; }
trap cleanup EXIT

echo "  ▸ Checking for the latest version ($REPO, $BRANCH)…"
CODE="$(gh_get "https://api.github.com/repos/$REPO/commits/$BRANCH" "$WORK/commit.json")"
if [ "$CODE" = "404" ] || [ "$CODE" = "401" ] || [ "$CODE" = "403" ]; then
  echo ""
  echo "  This app's code is in a private GitHub repository, so updating needs a"
  echo "  read-only access key (once — it is saved on this computer only):"
  echo ""
  echo "   1. Open  https://github.com/settings/personal-access-tokens/new"
  echo "   2. Repository access: Only select repositories → $REPO"
  echo "   3. Permissions → Repository → Contents: Read-only"
  echo "   4. Generate token, copy it, and paste it below (it stays hidden)."
  echo ""
  read -r -s -p "  Paste the access key and press Enter: " TOKEN
  echo ""
  TOKEN="$(printf %s "$TOKEN" | tr -d '[:space:]')"
  [ -n "$TOKEN" ] || die "No key entered. Nothing was changed."
  CODE="$(gh_get "https://api.github.com/repos/$REPO/commits/$BRANCH" "$WORK/commit.json")"
  [ "$CODE" = "200" ] || die "GitHub did not accept that key (error $CODE). Nothing was changed."
  (umask 077 && printf %s "$TOKEN" > .github-token)
  echo "  ✔ Key saved in this folder (.github-token) for next time."
fi
[ "$CODE" = "200" ] || die "Could not reach GitHub (error $CODE). Check your internet. Nothing was changed."

SHA="$(grep -o '"sha": *"[0-9a-f]\{40\}"' "$WORK/commit.json" | head -1 | grep -o '[0-9a-f]\{40\}')"
[ -n "$SHA" ] || die "GitHub sent an unexpected answer. Nothing was changed."
CURRENT="$(cat .version 2>/dev/null)"
OLD_VER="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)"

UPDATE_CODE=1
if [ "$SHA" = "$CURRENT" ] && [ "${1:-}" != "--force" ]; then
  echo "  ✔ The app is already the latest version (${SHA:0:7})."
  UPDATE_CODE=0
fi

WAS_RUNNING=0
stop_crm() {
  local pids
  pids="$(lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null)"
  for p in $pids; do
    if ps -o command= -p "$p" | grep -q "server.js"; then
      WAS_RUNNING=1
      echo "  ▸ Stopping the running CRM (saving your data first)…"
      kill -TERM "$p" 2>/dev/null
      for _ in 1 2 3 4 5 6 7 8 9 10; do
        kill -0 "$p" 2>/dev/null || break
        sleep 1
      done
      kill -0 "$p" 2>/dev/null && kill -KILL "$p" 2>/dev/null
    fi
  done
}

if [ "$UPDATE_CODE" = "1" ]; then
  echo "  ▸ Downloading the new version (${SHA:0:7})…"
  CODE="$(gh_get "https://api.github.com/repos/$REPO/zipball/$SHA" "$WORK/app.zip")"
  [ "$CODE" = "200" ] || die "Download failed (error $CODE). Nothing was changed."
  mkdir -p "$WORK/new"
  unzip -q "$WORK/app.zip" -d "$WORK/new" || die "The download was damaged. Nothing was changed."
  NEW="$(find "$WORK/new" -mindepth 1 -maxdepth 1 -type d | head -1)"
  [ -f "$NEW/server.js" ] && [ -f "$NEW/package.json" ] && [ -d "$NEW/src" ] || die "The download is not the CRM. Nothing was changed."
  NEW_VER="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$NEW/package.json" | head -1)"
  # files only needed by developers
  rm -rf "$NEW/demo" "$NEW/tools" "$NEW/.prettierrc.json" "$NEW/.prettierignore" "$NEW/.github"

  stop_crm

  # Move the old program files aside (same disk = instant, and easy to undo if anything fails)
  STAMP="$(date +%Y-%m-%d_%H-%M-%S)"
  OLD="$APP_DIR/.old-version-$STAMP"
  mkdir -p "$OLD"
  KEEP=" data .runtime .github-token .version update-source.txt .DS_Store $(basename "$OLD") "
  for f in "$APP_DIR"/* "$APP_DIR"/.[!.]* "$APP_DIR"/..?*; do
    [ -e "$f" ] || continue
    name="$(basename "$f")"
    case "$KEEP" in *" $name "*) continue ;; esac
    case "$name" in .old-version-*) continue ;; esac
    mv "$f" "$OLD/" || die "Could not move $name. Close any program using the folder and try again."
  done

  if ! cp -R "$NEW/." "$APP_DIR/"; then
    echo "  ✖ Copying the new version failed — putting the old version back…"
    cp -R "$OLD/." "$APP_DIR/" && rm -rf "$OLD"
    die "Update failed. Your previous version is back in place."
  fi
  chmod +x "$APP_DIR"/*.command "$APP_DIR"/*.sh 2>/dev/null
  xattr -dr com.apple.quarantine "$APP_DIR" 2>/dev/null
  echo "$SHA" > .version

  # Old files go to the Trash (you can still restore them from there)
  TRASHED=0
  if mv "$OLD" "$HOME/.Trash/iBill-WhatsApp-CRM-old-$STAMP" 2>/dev/null; then
    TRASHED=1
  elif osascript -e "tell application \"Finder\" to delete (POSIX file \"$OLD\" as alias)" >/dev/null 2>&1; then
    TRASHED=1
  fi
  if [ "$TRASHED" = "1" ]; then
    echo "  ✔ Old version moved to the Trash."
  else
    mv "$OLD" "$APP_DIR/_old-version-$STAMP"
    echo "  ✔ Old version kept in the folder _old-version-$STAMP — delete it when you like."
  fi
  echo "  ✔ Updated the app ${OLD_VER:+from $OLD_VER }to ${NEW_VER:-the latest} (${SHA:0:7})."
fi

# ---- Node.js: keep the private runtime on the newest LTS ----
RUNTIME="$APP_DIR/.runtime"
LATEST="$(curl -fsSL https://nodejs.org/dist/index.tab 2>/dev/null | awk -F'\t' 'NR>1 && $10!="-" {print $1; exit}')"
if [ -x "$RUNTIME/node/bin/node" ]; then
  CUR_NODE="$("$RUNTIME/node/bin/node" -v)"
  if [ -n "$LATEST" ] && [ "$LATEST" != "$CUR_NODE" ]; then
    [ "$WAS_RUNNING" = "0" ] && stop_crm
    echo "  ▸ Updating Node.js $CUR_NODE → $LATEST…"
    case "$(uname -m)" in arm64) ARCH="arm64" ;; *) ARCH="x64" ;; esac
    FILE="node-$LATEST-darwin-$ARCH.tar.gz"
    SHA_N="$(curl -fsSL "https://nodejs.org/dist/$LATEST/SHASUMS256.txt" | awk -v f="$FILE" '$2==f {print $1}')"
    if [ -n "$SHA_N" ] && curl -fsSL "https://nodejs.org/dist/$LATEST/$FILE" -o "$WORK/node.tar.gz" &&
      [ "$(shasum -a 256 "$WORK/node.tar.gz" | awk '{print $1}')" = "$SHA_N" ]; then
      rm -rf "$RUNTIME/node.new" && mkdir -p "$RUNTIME/node.new" &&
        tar -xzf "$WORK/node.tar.gz" -C "$RUNTIME/node.new" --strip-components=1 &&
        rm -rf "$RUNTIME/node" && mv "$RUNTIME/node.new" "$RUNTIME/node" &&
        echo "  ✔ Node.js $("$RUNTIME/node/bin/node" -v)"
    else
      echo "  ! Could not update Node.js right now — keeping $CUR_NODE (it still works)."
    fi
  else
    echo "  ✔ Node.js $CUR_NODE is the newest LTS."
  fi
elif command -v node >/dev/null 2>&1; then
  echo "  ✔ Using your installed Node.js $(node -v)${LATEST:+ (newest LTS: $LATEST — update it from nodejs.org when you like)}."
else
  echo "  ✔ Node.js will be downloaded the next time you start the CRM."
fi

# ---- Tunnel helper (Cloudflare's cloudflared via npx): fetch the newest one next start ----
if [ -d "$HOME/.npm/_npx" ]; then
  for d in "$HOME"/.npm/_npx/*/; do
    [ -d "$d/node_modules/cloudflared" ] && rm -rf "$d"
  done
  echo "  ✔ Tunnel helper will refresh to its newest version on next start."
fi
echo "  ✔ No other packages to update (the app has no third-party packages)."
echo ""

if [ "$WAS_RUNNING" = "1" ]; then
  echo "  ▸ Starting the CRM again…"
  cleanup
  exec /bin/bash "$APP_DIR/Setup.command"
fi
read -r -p "  Start the CRM now? (Y/n) " ans
case "$ans" in
  n | N) echo "  Done. Double-click Setup.command whenever you want to start it." ;;
  *)
    cleanup
    exec /bin/bash "$APP_DIR/Setup.command"
    ;;
esac
