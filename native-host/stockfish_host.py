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
VENV_PY = (
    os.path.join(VENV_DIR, "Scripts", "python.exe")
    if os.name == "nt"
    else os.path.join(VENV_DIR, "bin", "python3")
)
if (
    __name__ == "__main__"
    and os.path.isfile(VENV_PY)
    and os.path.realpath(sys.prefix) != os.path.realpath(VENV_DIR)
    and os.environ.get("GAMBITLENS_IN_VENV") != "1"
):
    os.environ["GAMBITLENS_IN_VENV"] = "1"
    if os.name == "nt":
        sys.exit(subprocess.call([VENV_PY] + sys.argv))
    else:
        os.execv(VENV_PY, [VENV_PY] + sys.argv)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
HOST_CONFIG_PATH = os.path.join(SCRIPT_DIR, "host_config.json")
DISALLOWED_EXTS = (".py", ".sh", ".bat", ".cmd", ".ps1", ".js", ".vbs", ".json", ".txt", ".md")
ALLOWED_UCI_PREFIXES = (
    "uci",
    "isready",
    "ucinewgame",
    "stop",
    "quit",
    "setoption ",
    "position ",
    "go ",
)

write_lock = threading.Lock()
scan_lock = threading.Lock()


def load_local_stockfish_override():
    try:
        if os.path.isfile(HOST_CONFIG_PATH):
            with open(HOST_CONFIG_PATH, "r", encoding="utf-8") as fh:
                cfg = json.load(fh)
            if isinstance(cfg, dict) and isinstance(cfg.get("stockfishPath"), str):
                return cfg["stockfishPath"].strip()
    except Exception:
        pass
    return ""


def is_allowed_engine_binary(path):
    if not path or not os.path.isfile(path):
        return False
    if os.name != "nt" and not os.access(path, os.X_OK):
        return False
    real = os.path.realpath(path)
    if not os.path.isfile(real):
        return False
    base = os.path.basename(real).lower()
    if base.endswith(DISALLOWED_EXTS):
        return False
    if os.environ.get("GAMBITLENS_ALLOW_ANY_ENGINE") == "1":
        return True
    return "stockfish" in base


def is_valid_uci_command(cmd):
    if not cmd or "\n" in cmd or "\r" in cmd:
        return False
    return cmd in ("uci", "isready", "ucinewgame", "stop", "quit") or cmd.startswith(
        ("setoption ", "position ", "go ")
    )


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
    override = str(override_path).strip() if override_path else ""
    if override:
        expanded = os.path.expanduser(override)
        checked = [expanded]
        rejected = []
        if os.path.isfile(expanded):
            if is_allowed_engine_binary(expanded):
                return expanded, checked, rejected
            rejected.append(expanded)
        elif os.path.isdir(expanded):
            try:
                for entry in sorted(os.listdir(expanded)):
                    sub = os.path.join(expanded, entry)
                    if is_allowed_engine_binary(sub):
                        return sub, checked, rejected
            except OSError:
                pass
        return None, checked, rejected

    local_cfg_path = load_local_stockfish_override()
    candidates = [
        os.environ.get("STOCKFISH_PATH"),
        local_cfg_path,
        shutil.which("stockfish"),
        shutil.which("stockfish.exe") if os.name == "nt" else None,
        "/usr/games/stockfish",
        "/usr/bin/stockfish",
        "/usr/local/bin/stockfish",
        "/opt/homebrew/bin/stockfish",
        os.path.expanduser("~/.local/bin/stockfish"),
        "/snap/bin/stockfish",
    ]
    if os.name == "nt":
        candidates.extend(
            [
                os.path.expandvars(r"%LOCALAPPDATA%\stockfish\stockfish.exe"),
                os.path.expandvars(r"%ProgramFiles%\Stockfish\stockfish.exe"),
            ]
        )

    checked = []
    rejected = []
    for path in candidates:
        if not path:
            continue
        expanded = os.path.expanduser(str(path).strip())
        if not expanded or expanded in checked:
            continue
        checked.append(expanded)
        if os.path.isfile(expanded):
            if is_allowed_engine_binary(expanded):
                return expanded, checked, rejected
            rejected.append(expanded)
        elif os.path.isdir(expanded):
            try:
                for entry in sorted(os.listdir(expanded)):
                    sub = os.path.join(expanded, entry)
                    if is_allowed_engine_binary(sub):
                        return sub, checked, rejected
            except OSError:
                pass
    return None, checked, rejected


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
        with scan_lock:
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


def terminate_engine(engine_proc):
    if engine_proc and engine_proc.poll() is None:
        try:
            engine_proc.terminate()
            engine_proc.wait(timeout=2)
        except Exception:
            try:
                engine_proc.kill()
                engine_proc.wait(timeout=1)
            except Exception:
                pass


def main():
    proc = None
    active_bin = None
    reader_thread = None
    quit_sent = False

    def ensure_engine(override_path=None):
        nonlocal proc, active_bin, reader_thread, quit_sent
        target, checked, rejected = resolve_binary(override_path)
        if not target:
            detail = (
                "Rejected non-Stockfish executable: " + ", ".join(rejected[:2])
                if rejected
                else "Stockfish executable not found. Install via 'sudo apt install stockfish' or set path. Checked: "
                + ", ".join(checked[:4])
            )
            send_message({"error": detail})
            return None
        if proc and proc.poll() is None and active_bin == target:
            return proc
        terminate_engine(proc)
        if reader_thread and reader_thread.is_alive():
            reader_thread.join(timeout=0.5)
        active_bin = target
        quit_sent = False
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

        reader_thread = threading.Thread(target=reader, args=(proc,), daemon=True)
        reader_thread.start()
        return proc

    try:
        while True:
            msg = read_message()
            if msg is None:
                break
            if msg.get("ping"):
                found, checked, rejected = resolve_binary(msg.get("stockfishPath"))
                if found:
                    send_message({"pong": True, "binaryPath": found})
                else:
                    detail = (
                        "Rejected non-Stockfish executable: " + ", ".join(rejected[:2])
                        if rejected
                        else "Native host connected, but Stockfish binary not found. Checked: "
                        + ", ".join(checked[:4])
                    )
                    send_message({"error": detail})
                continue
            if msg.get("scanImage"):
                threading.Thread(
                    target=handle_scan_image,
                    args=(msg["scanImage"], msg.get("requestId")),
                    daemon=True,
                ).start()
                continue
            cmd = str(msg.get("command", "")).strip()
            if not cmd:
                continue
            if not is_valid_uci_command(cmd):
                send_message({"error": "Rejected invalid UCI command."})
                continue
            engine = ensure_engine(msg.get("stockfishPath"))
            if engine and engine.stdin:
                engine.stdin.write(cmd + "\n")
                engine.stdin.flush()
            if cmd == "quit":
                quit_sent = True
                break
    finally:
        if quit_sent and proc and proc.poll() is None:
            try:
                proc.wait(timeout=2)
            except Exception:
                pass
        terminate_engine(proc)
        if reader_thread and reader_thread.is_alive():
            reader_thread.join(timeout=1)


if __name__ == "__main__":
    main()
