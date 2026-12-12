@echo off
setlocal
title iBill WhatsApp CRM - Setup and Start
cd /d "%~dp0"
REM ---------------------------------------------------------------------------
REM  iBill WhatsApp CRM - one-click setup and start for Windows. Double-click it.
REM  - Uses installed Node.js (v18+) or downloads the official newest LTS from
REM    nodejs.org into .runtime (no admin rights needed).
REM  - Opens the CRM in your default browser (Chrome, Edge, Firefox...).
REM  - Your data is kept in %USERPROFILE%\iBill-WhatsApp-CRM-Data, so updating
REM    or moving the app never touches it.
REM  To update later: double-click Update-Windows.bat
REM ---------------------------------------------------------------------------
if not defined PORT set "PORT=3000"
if not defined DATA_DIR set "DATA_DIR=%USERPROFILE%\iBill-WhatsApp-CRM-Data"
echo.
echo   iBill WhatsApp CRM  -  Setup and Start
echo.

REM Already running? Just open it.
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://localhost:%PORT%/health).Content -eq 'ok' } catch { $false }" | find "True" >nul
if not errorlevel 1 (
  echo   The CRM is already running - opening it in your browser.
  start "" "http://localhost:%PORT%"
  exit /b 0
)

set "NODE="
if exist ".runtime\node\node.exe" set "NODE=%CD%\.runtime\node\node.exe"
if not defined NODE (
  where node >nul 2>nul && for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]>=18"') do if "%%v"=="true" set "NODE=node"
)

if not defined NODE (
  echo   Node.js not found - downloading the newest LTS from nodejs.org ^(one time^)...
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol='Tls12';" ^
    "$v=(Invoke-RestMethod https://nodejs.org/dist/index.json | Where-Object { $_.lts } | Select-Object -First 1).version;" ^
    "$a=if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {'arm64'} else {'x64'}; $f=\"node-$v-win-$a.zip\"; $b=\"https://nodejs.org/dist/$v\";" ^
    "$sha=((Invoke-WebRequest -UseBasicParsing \"$b/SHASUMS256.txt\").Content -split \"`n\" | Where-Object { $_ -match [regex]::Escape($f) + '$' } | Select-Object -First 1) -split '\s+' | Select-Object -First 1;" ^
    "New-Item -ItemType Directory -Force .runtime | Out-Null; Invoke-WebRequest -UseBasicParsing \"$b/$f\" -OutFile .runtime\node.zip;" ^
    "if ((Get-FileHash .runtime\node.zip -Algorithm SHA256).Hash.ToLower() -ne $sha) { Remove-Item .runtime\node.zip; throw 'checksum mismatch' };" ^
    "Expand-Archive .runtime\node.zip .runtime\node.new -Force; Remove-Item .runtime\node.zip;" ^
    "if (Test-Path .runtime\node) { Remove-Item .runtime\node -Recurse -Force };" ^
    "Move-Item (Get-ChildItem .runtime\node.new -Directory | Select-Object -First 1).FullName .runtime\node; Remove-Item .runtime\node.new -Recurse -Force"
  if errorlevel 1 ( echo   Download failed. Check your internet and try again. & pause & exit /b 1 )
  set "NODE=%CD%\.runtime\node\node.exe"
)

if exist ".runtime\node\node.exe" set "PATH=%CD%\.runtime\node;%PATH%"

REM Data folder outside the app. Older versions kept it in .\data - move it over once.
if not exist "%DATA_DIR%" mkdir "%DATA_DIR%"
if exist "data\" (
  dir /b "%DATA_DIR%" 2>nul | findstr "." >nul || (
    echo   Moving your data to %DATA_DIR% ...
    robocopy "data" "%DATA_DIR%" /E /MOVE /NFL /NDL /NJH /NJS >nul
  )
)
echo   Data folder: %DATA_DIR%
echo   First login:  admin  /  Admin@1234   (you will be asked to set a new password)
echo   Keep this window open while the CRM is running. Close it to stop.
echo.
"%NODE%" server.js --open --tunnel
pause
