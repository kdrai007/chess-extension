@echo off
setlocal
set HOST_NAME=com.gambitlens.stockfish
set EXT_ID=%~1
if "%EXT_ID%"=="" (
  echo Usage: install_windows.bat ^<YOUR_32_CHAR_EXTENSION_ID^>
  echo Copy your Extension ID from chrome://extensions ^(Developer Mode^) and pass it as an argument.
  exit /b 1
)
set SCRIPT_DIR=%~dp0
set JSON_PATH=%SCRIPT_DIR%%HOST_NAME%.json
set BRIDGE_PATH=%SCRIPT_DIR%stockfish_host.bat
set ESCAPED_BRIDGE=%BRIDGE_PATH:\=\\%

(
echo {
echo   "name": "%HOST_NAME%",
echo   "description": "GambitLens Native Stockfish UCI Bridge",
echo   "path": "%ESCAPED_BRIDGE%",
echo   "type": "stdio",
echo   "allowed_origins": [
echo     "chrome-extension://%EXT_ID%/"
echo   ]
echo }
) > "%JSON_PATH%"

REG ADD "HKCU\Software\Google\Chrome\NativeMessagingHosts\%HOST_NAME%" /ve /t REG_SZ /d "%JSON_PATH%" /f
REG ADD "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\%HOST_NAME%" /ve /t REG_SZ /d "%JSON_PATH%" /f >nul 2>&1

if exist "%SCRIPT_DIR%requirements.txt" (
  if not exist "%SCRIPT_DIR%.venv\Scripts\python.exe" (
    python -m venv "%SCRIPT_DIR%.venv"
  )
  if exist "%SCRIPT_DIR%.venv\Scripts\python.exe" (
    "%SCRIPT_DIR%.venv\Scripts\python.exe" -c "import chessimg2pos" >nul 2>&1
    if errorlevel 1 (
      echo Installing Python dependencies for ONNX board scanning...
      "%SCRIPT_DIR%.venv\Scripts\pip.exe" install -r "%SCRIPT_DIR%requirements.txt"
      if errorlevel 1 (
        echo Warning: Failed to install ONNX dependencies. Book OCR will fall back to local JS OCR.
      )
    )
  )
)

echo Registered %HOST_NAME% for extension %EXT_ID% in Windows Registry!
pause
