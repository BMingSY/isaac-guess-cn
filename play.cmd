@echo off
cd /d "%~dp0"
where node >nul 2>&1 && goto native
wsl.exe --exec sh -lc "command -v node" >nul 2>&1 && goto linux
echo Opening offline solo mode.
start "" "%~dp0index.html"
exit /b
:native
start "Cellar - close this window to stop" node server.cjs
goto launch
:linux
start "Cellar - close this window to stop" wsl.exe --exec sh -lc "node server.cjs"
:launch
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:4178/
