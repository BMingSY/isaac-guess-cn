@echo off
cd /d "%~dp0"
echo Local network mode. Share the printed LAN URL only with trusted players.
where node >nul 2>&1
if errorlevel 1 (
  wsl.exe --exec sh -lc "node server.cjs --lan"
) else (
  node server.cjs --lan
)
pause
