#!/usr/bin/env bash
set -euo pipefail

HOST_NAME="com.gambitlens.stockfish"
EXT_ID="${1:-}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
EXT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
if [[ -f "$EXT_ROOT/extension/manifest.json" && ! -f "$EXT_ROOT/manifest.json" ]]; then
  EXT_ROOT="$EXT_ROOT/extension"
fi
BRIDGE_PATH="$SCRIPT_DIR/stockfish_host.py"

if [[ -z "$EXT_ID" || "$EXT_ID" == "abcdefghijklmnopqrstuvwxyzabcdef" || "$EXT_ID" == "REPLACE_WITH_YOUR_EXTENSION_ID" ]]; then
  echo "Usage: bash native-host/install_macos_linux.sh <YOUR_32_CHAR_EXTENSION_ID>"
  echo "Copy your Extension ID from chrome://extensions (Developer Mode) and pass it as the first argument."
  exit 1
fi

# Ensure readable permissions for Linux Chrome sandboxed renderer & executable host script
chmod 755 "$EXT_ROOT" "$SCRIPT_DIR" "$BRIDGE_PATH"
if [[ -d "$EXT_ROOT/icons" ]]; then
  chmod 755 "$EXT_ROOT/icons"
  chmod 644 "$EXT_ROOT/icons/"*.png 2>/dev/null || true
fi
chmod 644 "$EXT_ROOT/"*.json "$EXT_ROOT/"*.html "$EXT_ROOT/"*.css "$EXT_ROOT/"*.js 2>/dev/null || true

if [[ "$(uname -s)" == "Darwin" ]]; then
  BROWSER_PARENTS=(
    "$HOME/Library/Application Support/Google/Chrome"
    "$HOME/Library/Application Support/Chromium"
    "$HOME/Library/Application Support/BraveSoftware/Brave-Browser"
  )
  DEFAULT_PARENT="$HOME/Library/Application Support/Google/Chrome"
else
  BROWSER_PARENTS=(
    "$HOME/.config/google-chrome"
    "$HOME/.config/google-chrome-beta"
    "$HOME/.config/chromium"
    "$HOME/.config/BraveSoftware/Brave-Browser"
    "$HOME/.config/vivaldi"
    "$HOME/.config/microsoft-edge"
    "$HOME/snap/chromium/common/chromium"
  )
  DEFAULT_PARENT="$HOME/.config/google-chrome"
fi

TARGET_DIRS=()
for PARENT in "${BROWSER_PARENTS[@]}"; do
  if [[ -d "$PARENT" ]]; then
    TARGET_DIRS+=("$PARENT/NativeMessagingHosts")
  fi
done

if [[ ${#TARGET_DIRS[@]} -eq 0 ]]; then
  TARGET_DIRS=("$DEFAULT_PARENT/NativeMessagingHosts")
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

if [[ -f "$SCRIPT_DIR/requirements.txt" ]]; then
  if [[ ! -x "$SCRIPT_DIR/.venv/bin/python3" ]] || ! "$SCRIPT_DIR/.venv/bin/python3" -c "import chessimg2pos" 2>/dev/null; then
    echo "Installing Python dependencies for ONNX board scanning..."
    if command -v uv >/dev/null 2>&1; then
      [[ -x "$SCRIPT_DIR/.venv/bin/python3" ]] || uv venv "$SCRIPT_DIR/.venv"
      uv pip install --python "$SCRIPT_DIR/.venv/bin/python3" -r "$SCRIPT_DIR/requirements.txt" || \
        echo "Warning: Failed to install ONNX dependencies via uv. Book OCR will fall back to local JS OCR."
    elif command -v python3 >/dev/null 2>&1; then
      [[ -x "$SCRIPT_DIR/.venv/bin/python3" ]] || python3 -m venv "$SCRIPT_DIR/.venv"
      "$SCRIPT_DIR/.venv/bin/pip" install -r "$SCRIPT_DIR/requirements.txt" || \
        echo "Warning: Failed to install ONNX dependencies via pip. Book OCR will fall back to local JS OCR."
    fi
  fi
fi

if [[ -n "$STOCKFISH_BIN" ]]; then
  echo "Found Stockfish binary: $STOCKFISH_BIN"
else
  echo "Note: Stockfish binary not found yet. Install with: sudo apt install stockfish (Ubuntu/Debian) or sudo pacman -S stockfish (Arch)."
fi

echo "Done! Reload GambitLens in chrome://extensions and open the Side Panel."
