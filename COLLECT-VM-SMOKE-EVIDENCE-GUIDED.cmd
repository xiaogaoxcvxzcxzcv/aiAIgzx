@echo off
setlocal
cd /d "%~dp0"
echo AI Code Hub guided VM smoke evidence collector
echo Use this after the clean VM smoke run has produced vm-real-install-smoke.json.
echo You can provide either the returned transfer folder or the evidence JSON path.
echo.
node scripts\collect-vm-real-install-smoke-evidence-guided.js
set EXITCODE=%ERRORLEVEL%
echo.
if not "%EXITCODE%"=="0" echo COLLECT-VM-SMOKE-EVIDENCE-GUIDED failed with exit code %EXITCODE%.
pause
exit /b %EXITCODE%
