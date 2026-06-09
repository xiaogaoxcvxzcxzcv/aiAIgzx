@echo off
setlocal
cd /d "%~dp0"
set "INBOX=%CD%\runtime\vm-real-install-smoke-return-inbox"
if not exist "%INBOX%" mkdir "%INBOX%"
echo AI Code Hub VM smoke return inbox
echo.
echo Put the returned VM transfer folder or vm-real-install-smoke.json here:
echo %INBOX%
echo.
echo Then run COLLECT-VM-SMOKE-EVIDENCE-GUIDED.cmd from the project root.
echo.
start "" "%INBOX%"
pause
