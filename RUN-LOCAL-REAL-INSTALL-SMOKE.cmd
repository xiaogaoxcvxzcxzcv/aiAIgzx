@echo off
setlocal
cd /d "%~dp0"
echo AI Code Hub local controlled real install smoke
echo.
echo This helper runs the project-controlled smoke script:
echo   node scripts\run-local-real-install-smoke.js --execute
echo.
echo It may modify this computer if the environment check finds missing or repair targets.
echo Possible mutations include Git, Node.js, npm, Claude Code, Codex, PATH, global npm packages, installer caches, and runtime logs.
echo.
echo It must keep complete runtime logs and diagnostics under:
echo   runtime\local-real-install-smoke-*
echo.
echo Press Ctrl+C to cancel, or press any key to continue.
pause >nul
node scripts\run-local-real-install-smoke.js --execute
set EXIT_CODE=%ERRORLEVEL%
echo.
echo Local real install smoke finished with exit code %EXIT_CODE%.
echo Check runtime\local-real-install-smoke-* for logs and diagnostics.
pause
exit /b %EXIT_CODE%
