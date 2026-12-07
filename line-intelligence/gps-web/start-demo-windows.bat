@echo off
REM GPS Scorecard DEMO (48 plants, demo logins, password demo123) on port 8081
cd /d "%~dp0"
set PORT=8081
set GPS_DEMO=1
set DATA_DIR=%~dp0data
node server.js
pause
