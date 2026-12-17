@echo off
chcp 65001 >nul
setlocal

title RouteMap Studio v2.1
set "APP_DIR=%~dp0route-map-studio"
set "PORT=5174"
set "URL=http://localhost:%PORT%/"

echo ==============================================
echo   RouteMap Studio v2.1 - Travel Map Studio
echo ==============================================
echo.

where npm >nul 2>nul
if errorlevel 1 (
  echo [Error] Node.js / npm not found.
  echo Please install Node.js LTS from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "%APP_DIR%" (
  echo [Error] App directory not found: %APP_DIR%
  pause
  exit /b 1
)

cd /d "%APP_DIR%"

if not exist "node_modules" (
  echo First run detected, installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [Error] npm install failed.
    pause
    exit /b 1
  )
  echo.
)

echo Starting local server on %URL% ...
echo Close this window or press Ctrl+C to stop.
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul && start %URL%"
call npm run dev -- --port %PORT% --strictPort
endlocal
