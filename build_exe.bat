@echo off
rem ============================================================
rem  IGNITION - Windows release builder
rem  Produces dist\IGNITION-<version>-win.zip containing the app,
rem  README.md / guide.md / promo.md / CREDITS.txt, and the promo\
rem  screenshots folder (bundling configured in package.json).
rem
rem  Requirements: Node.js (npm) on PATH. First run downloads
rem  Electron and build tools; later runs are much faster.
rem ============================================================

cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
    echo ERROR: Node.js / npm not found on PATH.
    echo Install Node.js from https://nodejs.org and run this again.
    pause
    exit /b 1
)

if not exist node_modules (
    echo --- Installing dependencies, first run only...
    call npm install
    if errorlevel 1 (
        echo ERROR: npm install failed.
        pause
        exit /b 1
    )
)

for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set CURRENT_VERSION=%%v
echo Current version: %CURRENT_VERSION%
set /p NEW_VERSION="New version (Enter to keep %CURRENT_VERSION%): "
if not "%NEW_VERSION%"=="" (
    call npm version %NEW_VERSION% --no-git-tag-version --allow-same-version >nul
    if errorlevel 1 (
        echo ERROR: could not set version to "%NEW_VERSION%" ^(expected x.y.z^).
        pause
        exit /b 1
    )
    echo Version set to %NEW_VERSION%.
)

echo --- Building Windows release...
set ELECTRON_RUN_AS_NODE=
call npm run dist
if errorlevel 1 (
    echo ERROR: build failed. See output above.
    pause
    exit /b 1
)

echo.
echo --- Done. Release zip:
dir /b dist\*.zip
echo.
echo (dist\win-unpacked\ holds the same content unzipped for testing.
echo  The zip is flat - electron-builder's default output. If you want
echo  it to extract into an IGNITION\ subfolder instead of spilling loose
echo  files into Downloads, re-zip it yourself, e.g. in WinRAR/7-Zip.)
pause
