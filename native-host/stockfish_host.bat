@echo off
if exist "%~dp0.venv\Scripts\python.exe" (
  "%~dp0.venv\Scripts\python.exe" "%~dp0stockfish_host.py" %*
) else (
  python "%~dp0stockfish_host.py" %*
)
