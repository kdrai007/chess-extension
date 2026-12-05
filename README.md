# GambitLens — Chrome Side Panel Chess Scanner & Native Stockfish

## 1. Load the Extension in Chrome (Linux / macOS / Windows)
1. Keep this repository in a **permanent folder** (for example `~/gambitLens`). Do not delete or move the folder afterward.
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `extension/` folder inside this repository.
5. Copy the generated 32-character **Extension ID** shown on the extension card.

## 2. Install Local Stockfish
- **Ubuntu / Debian / Linux Mint**: `sudo apt update && sudo apt install stockfish` (installs to `/usr/games/stockfish`)
- **Arch / Manjaro**: `sudo pacman -S stockfish` (installs to `/usr/bin/stockfish`)
- **Fedora**: `sudo dnf install stockfish`
- **macOS (Homebrew)**: `brew install stockfish`
- **Windows**: Download the official binary from stockfishchess.org and note its path.

## 3. Register the Native Messaging Host
- **Linux / macOS**: Run from the repository root, passing your Chrome Extension ID:
  ```bash
  bash native-host/install_macos_linux.sh YOUR_32_CHAR_EXTENSION_ID
  ```
- **Windows**: Run:
  ```bat
  native-host\install_windows.bat YOUR_32_CHAR_EXTENSION_ID
  ```

## 4. Troubleshooting on Linux
- If Chrome ever shows `ERR_FILE_NOT_FOUND` in the Side Panel, make sure the folder was not moved/deleted and run `chmod -R a+rX extension native-host`, then click **Remove** and **Load unpacked** again in `chrome://extensions`.
- If you use Flatpak or Snap Chrome, keep the repository inside your home directory rather than `/tmp`.
