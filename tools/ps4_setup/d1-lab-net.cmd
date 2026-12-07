@echo off
rem Right-click > Run as administrator. Sets up the isolated D1 lab address (10.77.0.2) for shadPS4.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0d1-lab-net.ps1" -Mode apply
set "D1RC=%errorlevel%"
if "%D1RC%"=="1" (
    echo.
    echo The network setup could not start, or it was not run as administrator. Any error text is above.
    pause
)
exit /b %D1RC%
