@echo off
setlocal
set HOST_NAME=com.gambitlens.stockfish
set EXT_ID=%~1
if "%EXT_ID%"=="" set EXT_ID=nidhipagdiggibmkhcadgfhjgmccklci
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
echo Registered %HOST_NAME% for extension %EXT_ID% in Windows Registry!
pause
