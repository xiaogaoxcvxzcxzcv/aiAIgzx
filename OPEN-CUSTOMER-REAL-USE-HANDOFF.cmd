@echo off
setlocal
cd /d "%~dp0"
echo Preparing latest customer real-use handoff...
node scripts\prepare-customer-real-use-handoff.js
if errorlevel 1 goto failed
node scripts\verify-customer-real-use-handoff.js
if errorlevel 1 goto failed
echo.
echo Opening runtime\customer-real-use-handoff-latest
start "" "%~dp0runtime\customer-real-use-handoff-latest"
echo.
echo This helper does not launch AI Code Hub and does not run installation.
pause
exit /b 0

:failed
echo.
echo FAILED to prepare or verify latest customer handoff.
pause
exit /b 1
