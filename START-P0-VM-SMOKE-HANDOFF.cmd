@echo off
setlocal
cd /d "%~dp0"
echo AI Code Hub P0 VM smoke handoff starter
echo This refreshes and verifies the VM smoke transfer folder, then prints the next VM steps.
echo It does not launch AI-Toolbox.exe and does not run installation.
echo.
node scripts\next-p0-vm-smoke-action.js
set EXITCODE=%ERRORLEVEL%
echo.
if not "%EXITCODE%"=="0" echo START-P0-VM-SMOKE-HANDOFF failed with exit code %EXITCODE%.
pause
exit /b %EXITCODE%
