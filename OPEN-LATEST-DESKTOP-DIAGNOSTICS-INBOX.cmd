@echo off
setlocal
cd /d "%~dp0"
set "INBOX=%~dp0runtime\latest-desktop-diagnostics-inbox"
if not exist "%INBOX%" mkdir "%INBOX%"
echo AI Code Hub latest desktop diagnostics inbox
echo.
echo Put returned desktop-diagnostics-* folders here:
echo   %INBOX%
echo.
echo After copying the returned folder here, run:
echo   ANALYZE-LATEST-DESKTOP-DIAGNOSTICS.cmd
echo.
echo This helper only opens the inbox. It does not launch AI Code Hub and does not run installation.
start "" "%INBOX%"
pause
exit /b 0
