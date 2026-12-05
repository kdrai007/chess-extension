#!/usr/bin/env python3
"""
GambitLens Native Messaging <-> Local Stockfish UCI Bridge (Python 3.6+ compatible)
Reads 4-byte little-endian length-prefixed JSON messages from Chrome stdin,
forwards UCI commands to the local Stockfish binary, and streams stdout lines back.
"""

import base64
import io
import json
import os
import shutil
import struct
import subprocess
import sys
import threading

VENV_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".venv")
VENV_PY = os.path.join(VENV_DIR, "bin", "python3")
if (
    os.path.isfile(VENV_PY)
    and os.path.realpath(sys.prefix) != os.path.realpath(VENV_DIR)
    and os.environ.get("GAMBITLENS_IN_VENV") != "1"
):
    os.environ["GAMBITLENS_IN_VENV"] = "1"
    os.execv(VENV_PY, [VENV_PY] + sys.argv)

DEFAULT_STOCKFISH_PATH = "/home/kdrai/.local/bin/stockfish/stockfish-linux-x86-64-universal"
write_lock = threading.Lock()


def send_message(payload):
    encoded = json.dumps(payload).encode("utf-8")
    header = struct.pack("<I", len(encoded))
    with write_lock:
        sys.stdout.buffer.write(header)
        sys.stdout.buffer.write(encoded)
        sys.stdout.buffer.flush()


def read_message():
    raw_len = sys.stdin.buffer.read(4)
    if len(raw_len) < 4:
        return None
    msg_len = struct.unpack("<I", raw_len)[0]
    raw_body = sys.stdin.buffer.read(msg_len)
    if not raw_body:
        return None
    return json.loads(raw_body.decode("utf-8"))


def resolve_binary(override_path=None):
    candidates = [
        override_path,
        os.environ.get("STOCKFISH_PATH"),
        DEFAULT_STOCKFISH_PATH,
        shutil.which("stockfish"),
        "/usr/games/stockfish",
        "/usr/bin/stockfish",
        "/usr/local/bin/stockfish",
        "/opt/homebrew/bin/stockfish",
        os.path.expanduser("~/.local/bin/stockfish"),
        "/snap/bin/stockfish",
    ]
    checked = []
    for path in candidates:
        if not path:
            continue
        expanded = os.path.expanduser(str(path))
        if expanded in checked:
            continue
        checked.append(expanded)
        if os.path.isfile(expanded) and os.access(expanded, os.X_OK):
            return expanded, checked
        if os.path.isdir(expanded):
            try:
                for entry in sorted(os.listdir(expanded)):
                    if entry.endswith((".py", ".sh", ".bat", ".json", ".txt", ".md")):
                        continue
                    sub = os.path.join(expanded, entry)
                    if "stockfish" in entry.lower() and os.path.isfile(sub) and os.access(sub, os.X_OK):
                        return sub, checked
            except OSError:
                pass
    return None, checked


def infer_castling_from_placement(placement):
    rows = placement.split("/")
    if len(rows) != 8:
        return "-"
    grid = []
    for row in rows:
        expanded = []
        for ch in row:
            if ch.isdigit():
                expanded.extend(["."] * int(ch))
            else:
                expanded.append(ch)
        if len(expanded) != 8:
            return "-"
        grid.append(expanded)
    rights = ""
    if grid[7][4] == "K" and grid[7][7] == "R":
        rights += "K"
    if grid[7][4] == "K" and grid[7][0] == "R":
        rights += "Q"
    if grid[0][4] == "k" and grid[0][7] == "r":
        rights += "k"
    if grid[0][4] == "k" and grid[0][0] == "r":
        rights += "q"
    return rights or "-"


def handle_scan_image(data_url, request_id=None):
    try:
        from PIL import Image
        from chessimg2pos import predict_fen
    except ImportError as exc:
        send_message(
            {
                "scanError": {
                    "requestId": request_id,
                    "error": "chessimg2pos not installed in native host: " + str(exc),
                }
            }
        )
        return

    try:
        b64 = data_url.split(",", 1)[-1]
        img = Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")
        res = predict_fen(img, output_type="full")
        placement = res["fen"]
        castling = infer_castling_from_placement(placement)
        full_fen = f"{placement} w {castling} - 0 1"
        send_message(
            {
                "scanResult": {
                    "requestId": request_id,
                    "fen": full_fen,
                    "orientation": "b" if res.get("orientation") == "black" else "w",
                    "confidence": float(res.get("confidence", 0.0)),
                    "detector": "chessimg2pos v2 ONNX",
                }
            }
        )
    except Exception as exc:
        send_message({"scanError": {"requestId": request_id, "error": str(exc)}})


def main():
    proc = None
    active_bin = None

    def ensure_engine(override_path=None):
        nonlocal proc, active_bin
        target, checked = resolve_binary(override_path)
        if not target:
            send_message(
                {
                    "error": "Stockfish executable not found. Install via 'sudo apt install stockfish' or set path. Checked: "
                    + ", ".join(checked[:4])
                }
            )
            return None
        if proc and proc.poll() is None and active_bin == target:
            return proc
        if proc and proc.poll() is None:
            proc.terminate()
        active_bin = target
        proc = subprocess.Popen(
            [target],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )

        def reader(engine_proc):
            if engine_proc.stdout is None:
                return
            for line in engine_proc.stdout:
                cleaned = line.strip()
                if cleaned:
                    send_message({"line": cleaned})

        threading.Thread(target=reader, args=(proc,), daemon=True).start()
        return proc

    try:
        while True:
            msg = read_message()
            if msg is None:
                break
            if msg.get("ping"):
                found, checked = resolve_binary(msg.get("stockfishPath"))
                if found:
                    send_message({"pong": True, "binaryPath": found})
                else:
                    send_message(
                        {
                            "error": "Native host connected, but Stockfish binary not found. Checked: "
                            + ", ".join(checked[:4])
                        }
                    )
                continue
            if msg.get("scanImage"):
                handle_scan_image(msg["scanImage"], msg.get("requestId"))
                continue
            cmd = str(msg.get("command", "")).strip()
            if not cmd:
                continue
            engine = ensure_engine(msg.get("stockfishPath"))
            if engine and engine.stdin:
                engine.stdin.write(cmd + "\n")
                engine.stdin.flush()
            if cmd == "quit":
                break
    finally:
        if proc and proc.poll() is None:
            proc.terminate()


if __name__ == "__main__":
    main()
