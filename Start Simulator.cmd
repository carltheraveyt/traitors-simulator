@echo off
title The Quiet Table
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or later, then open this file again.
  pause
  exit /b 1
)
echo The Quiet Table
echo Open http://127.0.0.1:3000 in your browser.
echo Keep this window open while playing. Press Ctrl+C to stop.
echo.
node server/app.js
pause
