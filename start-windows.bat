@echo off
echo ============================================
echo   IRP5 PDF Protector - Starting Up
echo ============================================
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
IF %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js is not installed.
    echo Please install Node.js from https://nodejs.org
    echo.
    pause
    exit /b 1
)

echo Node.js found. Installing dependencies...
echo.

REM Install root dependencies
call npm install

REM Install server dependencies
cd server
call npm install
cd ..

REM Install client dependencies
cd client
call npm install
cd ..

echo.
echo Starting backend server on port 3001...
start "PDF Protector - Server" cmd /k "cd server && node index.js"

echo Waiting for server to start...
timeout /t 3 /nobreak >nul

echo Starting frontend on port 3000...
start "PDF Protector - Client" cmd /k "cd client && npm start"

echo.
echo ============================================
echo   App will open at http://localhost:3000
echo ============================================
echo.
pause
