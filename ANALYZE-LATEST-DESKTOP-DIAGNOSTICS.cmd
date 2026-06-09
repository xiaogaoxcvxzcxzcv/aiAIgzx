@echo off
setlocal
cd /d "%~dp0"
echo Analyzing latest returned AI Code Hub desktop diagnostics...
if not "%~1"=="" echo Explicit search path: %~1
echo.
node scripts\analyze-latest-desktop-diagnostics.js %*
if errorlevel 1 goto failed
echo.
echo Done. Check runtime\latest-desktop-diagnostics-analysis for the latest summary.
pause
exit /b 0

:failed
echo.
echo FAILED to analyze desktop diagnostics.
echo Put the returned desktop-diagnostics-* folder under qqqqqqqqqq, run OPEN-LATEST-DESKTOP-DIAGNOSTICS-INBOX.cmd, or pass a parent folder path to this command.
pause
exit /b 1
