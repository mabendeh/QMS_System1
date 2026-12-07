@echo off
REM GPS Scorecard - start the website on this Windows server (needs Node.js 18+ from nodejs.org)
cd /d "%~dp0"
set PORT=8080
set DATA_DIR=%~dp0data
node server.js
pause
