@echo off
setlocal
cd /d "%~dp0"
echo AI Code Hub P0 VM smoke transfer copier
echo This refreshes, copies, and verifies the VM smoke transfer folder.
echo It does not launch AI-Toolbox.exe and does not run installation.
echo.
if "%~1"=="" (
  set /p DEST=Destination folder outside this project, for example D:\VM-SMOKE or a VM shared folder: 
) else (
  set "DEST=%~1"
)
echo.
node scripts\copy-vm-real-install-smoke-transfer.js "%DEST%"
set EXITCODE=%ERRORLEVEL%
echo.
if not "%EXITCODE%"=="0" echo COPY-P0-VM-SMOKE-TRANSFER failed with exit code %EXITCODE%.
pause
exit /b %EXITCODE%
