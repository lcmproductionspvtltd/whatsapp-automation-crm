@echo off
setlocal
title WhatsApp CRM - Setup and Start
cd /d "%~dp0"
REM ---------------------------------------------------------------------------
REM  WhatsApp CRM - one-click setup and start for Windows. Double-click it.
REM  Uses installed Node.js (v18+) or downloads the official portable LTS
REM  from nodejs.org into .runtime (no admin rights needed).
REM ---------------------------------------------------------------------------
echo.
echo   WhatsApp CRM  -  Setup and Start
echo.

set "NODE="
if exist ".runtime\node\node.exe" set "NODE=%CD%\.runtime\node\node.exe"
if not defined NODE (
  where node >nul 2>nul && for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]>=18"') do if "%%v"=="true" set "NODE=node"
)

if not defined NODE (
  echo   Node.js not found - downloading the official LTS from nodejs.org ^(one time^)...
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ErrorActionPreference='Stop'; $b='https://nodejs.org/dist/latest-v22.x';" ^
    "$s=(Invoke-WebRequest -UseBasicParsing \"$b/SHASUMS256.txt\").Content -split \"`n\";" ^
    "$l=$s | Where-Object { $_ -match 'node-v[0-9.]+-win-x64\.zip$' } | Select-Object -First 1;" ^
    "$sha,$f=($l -split '\s+'); New-Item -ItemType Directory -Force .runtime | Out-Null;" ^
    "Invoke-WebRequest -UseBasicParsing \"$b/$f\" -OutFile .runtime\node.zip;" ^
    "if ((Get-FileHash .runtime\node.zip -Algorithm SHA256).Hash.ToLower() -ne $sha) { Remove-Item .runtime\node.zip; throw 'checksum mismatch' };" ^
    "Expand-Archive .runtime\node.zip .runtime -Force; Remove-Item .runtime\node.zip;" ^
    "Move-Item (Get-ChildItem .runtime -Directory | Where-Object Name -like 'node-v*' | Select-Object -First 1).FullName .runtime\node"
  if errorlevel 1 ( echo   Download failed. Check your internet and try again. & pause & exit /b 1 )
  set "NODE=%CD%\.runtime\node\node.exe"
)

if exist ".runtime\node\node.exe" set "PATH=%CD%\.runtime\node;%PATH%"
if not exist data mkdir data
echo   First login:  admin  /  Admin@1234   (you will be asked to set a new password)
echo   Keep this window open while the CRM is running. Close it to stop.
echo.
"%NODE%" server.js --open --tunnel
pause
