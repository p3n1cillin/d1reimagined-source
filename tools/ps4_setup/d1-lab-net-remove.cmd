@echo off
rem Right-click > Run as administrator. Undoes d1-lab-net.cmd (back to 127.0.0.1 redirects, full block).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0d1-lab-net.ps1" -Mode remove
set "D1RC=%errorlevel%"
if "%D1RC%"=="1" (
    echo.
    echo The network undo could not start, or it was not run as administrator. Any error text is above.
    pause
)
exit /b %D1RC%
