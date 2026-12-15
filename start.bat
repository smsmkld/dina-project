@echo off
cd /d "%~dp0"
node --check server.js
if errorlevel 1 (
  echo.
  echo ERROR: server.js has a mistake - see the message above.
  pause
  exit /b
)
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
node --env-file=.env server.js
pause