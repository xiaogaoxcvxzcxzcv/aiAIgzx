@echo off
setlocal
cd /d "%~dp0"
echo Import and analyze returned AI Code Hub desktop diagnostics
echo.
if "%~1"=="" (
  echo Drag a desktop-diagnostics-* folder or a parent folder onto this file.
  echo You can also run:
  echo   IMPORT-AND-ANALYZE-DESKTOP-DIAGNOSTICS.cmd ^<returned-folder-path^>
  echo.
  echo This helper does not launch AI Code Hub and does not run installation.
  pause
  exit /b 1
)
node scripts\import-and-analyze-desktop-diagnostics.js %*
if errorlevel 1 goto failed
echo.
echo Done. Check runtime\latest-desktop-diagnostics-analysis for the latest summary.
pause
exit /b 0

:failed
echo.
echo FAILED to import or analyze desktop diagnostics.
pause
exit /b 1
