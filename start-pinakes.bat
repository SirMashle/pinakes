@echo off
set "PATH=%APPDATA%\fnm\aliases\default;%PATH%"
echo Starting PINAKES Archive on http://localhost:3000 ...
call npm.cmd run dev
