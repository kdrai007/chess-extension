#!/usr/bin/env bash
set -euo pipefail

HOST_NAME="com.gambitlens.stockfish"
EXT_ID="${1:-nidhipagdiggibmkhcadgfhjgmccklci}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
EXT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
if [[ -f "$EXT_ROOT/extension/manifest.json" && ! -f "$EXT_ROOT/manifest.json" ]]; then
  EXT_ROOT="$EXT_ROOT/extension"
fi
BRIDGE_PATH="$SCRIPT_DIR/stockfish_host.py"

if [[ "$EXT_ID" == "abcdefghijklmnopqrstuvwxyzabcdef" || "$EXT_ID" == "REPLACE_WITH_YOUR_EXTENSION_ID" ]]; then
  echo "Warning: Using placeholder Extension ID ($EXT_ID)."
  echo "Pass your real 32-char ID from chrome://extensions as an argument:"
  echo "  bash native-host/install_macos_linux.sh <YOUR_EXTENSION_ID>"
fi

# Ensure readable permissions for Linux Chrome sandboxed renderer & executable host script
chmod 755 "$EXT_ROOT" "$SCRIPT_DIR" "$BRIDGE_PATH"
if [[ -d "$EXT_ROOT/icons" ]]; then
  chmod 755 "$EXT_ROOT/icons"
  chmod 644 "$EXT_ROOT/icons/"*.png 2>/dev/null || true
fi
chmod 644 "$EXT_ROOT/manifest.json" "$EXT_ROOT/sidepanel.html" "$EXT_ROOT/sidepanel.css" "$EXT_ROOT/sidepanel.js" "$EXT_ROOT/background.js" "$EXT_ROOT/content.js" 2>/dev/null || true

if [[ "$(uname -s)" == "Darwin" ]]; then
  TARGET_DIRS=(
    "$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
    "$HOME/Library/Application Support/Chromium/NativeMessagingHosts"
    "$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"
  )
else
  TARGET_DIRS=(
    "$HOME/.config/google-chrome/NativeMessagingHosts"
    "$HOME/.config/google-chrome-beta/NativeMessagingHosts"
    "$HOME/.config/chromium/NativeMessagingHosts"
    "$HOME/.config/BraveSoftware/Brave-Browser/NativeMessagingHosts"
    "$HOME/.config/vivaldi/NativeMessagingHosts"
    "$HOME/.config/microsoft-edge/NativeMessagingHosts"
    "$HOME/snap/chromium/common/chromium/NativeMessagingHosts"
  )
fi

for DIR in "${TARGET_DIRS[@]}"; do
  mkdir -p "$DIR"
  cat > "$DIR/$HOST_NAME.json" <<EOF
{
  "name": "$HOST_NAME",
  "description": "GambitLens Native Stockfish UCI Bridge",
  "path": "$BRIDGE_PATH",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$EXT_ID/"
  ]
}
EOF
  chmod 644 "$DIR/$HOST_NAME.json"
  echo "Registered native host: $DIR/$HOST_NAME.json"
done

STOCKFISH_BIN="$(command -v stockfish || true)"
if [[ -z "$STOCKFISH_BIN" ]]; then
  for CAND in /usr/games/stockfish /usr/bin/stockfish /usr/local/bin/stockfish /opt/homebrew/bin/stockfish "$HOME/.local/bin/stockfish" "$HOME/.local/bin/stockfish/"stockfish*; do
    if [[ -f "$CAND" && -x "$CAND" && "$CAND" != *.py && "$CAND" != *.sh && "$CAND" != *.json ]]; then
      STOCKFISH_BIN="$CAND"
      break
    fi
  done
fi

if [[ -n "$STOCKFISH_BIN" ]]; then
  echo "Found Stockfish binary: $STOCKFISH_BIN"
else
  echo "Note: Stockfish binary not found yet. Install with: sudo apt install stockfish (Ubuntu/Debian) or sudo pacman -S stockfish (Arch)."
fi

echo "Done! Reload GambitLens in chrome://extensions and open the Side Panel."
