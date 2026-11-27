@echo off
setlocal

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found. Install Node.js LTS from https://nodejs.org/ and reopen the terminal.
  pause
  exit /b 1
)

cd /d "%~dp0frontend"
if not exist "package.json" (
  echo ERROR: frontend\package.json was not found. Make sure you extracted the full ZIP.
  pause
  exit /b 1
)

echo Installing MyBestResort frontend dependencies from package.json...
npm install
if errorlevel 1 (
  echo.
  echo Dependency installation failed. Review the npm error above.
  pause
  exit /b 1
)

echo.
echo Dependencies are installed.
echo Start the website with: cd frontend ^&^& npm run dev
pause
