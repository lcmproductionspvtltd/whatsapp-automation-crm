@echo off
title iBill WhatsApp CRM - Update
set "IBILL_APP=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText('%~f0'); $i=$s.IndexOf('#'+'PS1-START'); Invoke-Expression $s.Substring($i)" & exit /b
REM ---------------------------------------------------------------------------
REM  iBill WhatsApp CRM - one-click UPDATE for Windows. Double-click it.
REM  1. Downloads the latest version of the app from GitHub.
REM  2. Stops the CRM if it is running (your data is saved first).
REM  3. Moves the old program files to the Recycle Bin and puts the new ones in
REM     place. Your data (%USERPROFILE%\iBill-WhatsApp-CRM-Data) is never touched.
REM  4. Updates Node.js to the newest LTS and refreshes the tunnel helper.
REM  5. Starts the CRM again.
REM  (The PowerShell part below runs as one piece, so this file can replace itself.)
REM ---------------------------------------------------------------------------
#PS1-START
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$App = $env:IBILL_APP.TrimEnd('\')
Set-Location -LiteralPath $App
$Port = if ($env:PORT) { $env:PORT } else { '3000' }
$DataDir = if ($env:DATA_DIR) { $env:DATA_DIR } else { Join-Path $env:USERPROFILE 'iBill-WhatsApp-CRM-Data' }
function Done-Pause { Read-Host '  Press Enter to close' | Out-Null }
function Die($m) { Write-Host ''; Write-Host "  X $m" -ForegroundColor Red; Write-Host ''; Done-Pause; exit 1 }
function Ok($m) { Write-Host "  + $m" -ForegroundColor Green }
function Step($m) { Write-Host "  > $m" }

Write-Host ''
Write-Host '   iBill WhatsApp CRM  -  Update' -ForegroundColor Cyan
Write-Host ''
if (-not (Test-Path (Join-Path $App 'server.js'))) { Die 'Put Update-Windows.bat inside the iBill WhatsApp CRM folder (next to server.js).' }

# Where updates come from: owner/repo[@branch] (update-source.txt can change it)
$Source = 'lcmproductionspvtltd/whatsapp-automation-crm@main'
if ((Test-Path update-source.txt) -and (Get-Content update-source.txt -TotalCount 1)) { $Source = (Get-Content update-source.txt -TotalCount 1).Trim() }
$Repo, $Branch = $Source -split '@', 2
if (-not $Branch) { $Branch = 'main' }
$Token = $env:GITHUB_TOKEN
if (-not $Token -and (Test-Path .github-token)) { $Token = "$(Get-Content .github-token -Raw)".Trim() }

function Gh($url, $out) {
  $h = @{ 'User-Agent' = 'iBill-Updater'; 'Accept' = 'application/vnd.github+json' }
  if ($Token) { $h.Authorization = "Bearer $Token" }
  try { Invoke-WebRequest -UseBasicParsing -Uri $url -Headers $h -OutFile $out; return 200 }
  catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode } return 0 }
}

$Work = Join-Path $env:TEMP ('ibill-update-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $Work | Out-Null
try {
  Step "Checking for the latest version ($Repo, $Branch)..."
  $code = Gh "https://api.github.com/repos/$Repo/commits/$Branch" "$Work\commit.json"
  if ($code -in 401, 403, 404) {
    Write-Host ''
    Write-Host "  This app's code is in a private GitHub repository, so updating needs a"
    Write-Host '  read-only access key (once - it is saved on this computer only):'
    Write-Host ''
    Write-Host '   1. Open  https://github.com/settings/personal-access-tokens/new'
    Write-Host "   2. Repository access: Only select repositories -> $Repo"
    Write-Host '   3. Permissions -> Repository -> Contents: Read-only'
    Write-Host '   4. Generate token, copy it, and paste it below (it stays hidden).'
    Write-Host ''
    $ss = Read-Host '  Paste the access key and press Enter' -AsSecureString
    $Token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($ss)).Trim()
    if (-not $Token) { Die 'No key entered. Nothing was changed.' }
    $code = Gh "https://api.github.com/repos/$Repo/commits/$Branch" "$Work\commit.json"
    if ($code -ne 200) { Die "GitHub did not accept that key (error $code). Nothing was changed." }
    Set-Content -LiteralPath .github-token -Value $Token -NoNewline
    & icacls .github-token /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
    Ok 'Key saved in this folder (.github-token) for next time.'
  }
  if ($code -ne 200) { Die "Could not reach GitHub (error $code). Check your internet. Nothing was changed." }
  $Sha = (Get-Content "$Work\commit.json" -Raw | ConvertFrom-Json).sha
  if ($Sha -notmatch '^[0-9a-f]{40}$') { Die 'GitHub sent an unexpected answer. Nothing was changed.' }
  $Current = if (Test-Path .version) { "$(Get-Content .version -Raw)".Trim() } else { '' }
  $OldVer = (Get-Content package.json -Raw | ConvertFrom-Json).version
  $Short = $Sha.Substring(0, 7)
  $UpdateCode = -not ($Sha -eq $Current -and $args -notcontains '--force')
  if (-not $UpdateCode) { Ok "The app is already the latest version ($Short)." }

  $script:WasRunning = $false
  function Stop-Crm {
    $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
      $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)" -ErrorAction SilentlyContinue
      if (-not $p -or $p.CommandLine -notmatch 'server\.js') { continue }
      $script:WasRunning = $true
      Step 'Stopping the running CRM (saving your data first)...'
      $keyFile = @((Join-Path $DataDir '.local-key'), (Join-Path $App 'data\.local-key')) | Where-Object { Test-Path $_ } | Select-Object -First 1
      if ($keyFile) {
        try { Invoke-WebRequest -UseBasicParsing -Method Post -TimeoutSec 5 -Uri "http://127.0.0.1:$Port/__local/shutdown" -Headers @{ 'X-Local-Key' = (Get-Content $keyFile -Raw).Trim() } | Out-Null } catch {}
      }
      for ($i = 0; $i -lt 10 -and (Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
      Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    }
  }

  if ($UpdateCode) {
    Step "Downloading the new version ($Short)..."
    $code = Gh "https://api.github.com/repos/$Repo/zipball/$Sha" "$Work\app.zip"
    if ($code -ne 200) { Die "Download failed (error $code). Nothing was changed." }
    try { Expand-Archive "$Work\app.zip" "$Work\new" -Force } catch { Die 'The download was damaged. Nothing was changed.' }
    $New = (Get-ChildItem "$Work\new" -Directory | Select-Object -First 1).FullName
    if (-not ((Test-Path "$New\server.js") -and (Test-Path "$New\package.json") -and (Test-Path "$New\src"))) { Die 'The download is not the CRM. Nothing was changed.' }
    $NewVer = (Get-Content "$New\package.json" -Raw | ConvertFrom-Json).version
    foreach ($dev in 'demo', 'tools', '.prettierrc.json', '.prettierignore', '.github') { Remove-Item -LiteralPath "$New\$dev" -Recurse -Force -ErrorAction SilentlyContinue }

    Stop-Crm

    # Move the old program files aside (same disk = instant, and easy to undo if anything fails)
    $Stamp = Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'
    $Old = Join-Path $App ".old-version-$Stamp"
    New-Item -ItemType Directory -Force $Old | Out-Null
    $Keep = @('data', '.runtime', '.github-token', '.version', 'update-source.txt', 'desktop.ini')
    foreach ($f in Get-ChildItem -LiteralPath $App -Force) {
      if ($Keep -contains $f.Name -or $f.Name -like '.old-version-*') { continue }
      try { Move-Item -LiteralPath $f.FullName -Destination $Old } catch { Die "Could not move $($f.Name). Close any program using the folder and try again." }
    }
    try {
      foreach ($f in Get-ChildItem -LiteralPath $New -Force) { Copy-Item -LiteralPath $f.FullName -Destination $App -Recurse -Force }
    } catch {
      Write-Host '  X Copying the new version failed - putting the old version back...' -ForegroundColor Red
      foreach ($f in Get-ChildItem -LiteralPath $Old -Force) { Copy-Item -LiteralPath $f.FullName -Destination $App -Recurse -Force }
      Remove-Item -LiteralPath $Old -Recurse -Force
      Die 'Update failed. Your previous version is back in place.'
    }
    Set-Content -LiteralPath .version -Value $Sha -NoNewline

    # Old files go to the Recycle Bin (you can still restore them from there)
    try {
      Add-Type -AssemblyName Microsoft.VisualBasic
      [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($Old, 'OnlyErrorDialogs', 'SendToRecycleBin')
      Ok 'Old version moved to the Recycle Bin.'
    } catch {
      Rename-Item -LiteralPath $Old -NewName "_old-version-$Stamp"
      Ok "Old version kept in the folder _old-version-$Stamp - delete it when you like."
    }
    Ok "Updated the app from $OldVer to $NewVer ($Short)."
  }

  # ---- Node.js: keep the private runtime on the newest LTS ----
  $Latest = $null
  try { $Latest = (Invoke-RestMethod https://nodejs.org/dist/index.json | Where-Object { $_.lts } | Select-Object -First 1).version } catch {}
  $RtNode = Join-Path $App '.runtime\node\node.exe'
  if (Test-Path $RtNode) {
    $cur = (& $RtNode -v).Trim()
    if ($Latest -and $Latest -ne $cur) {
      if (-not $script:WasRunning) { Stop-Crm }
      Step "Updating Node.js $cur -> $Latest..."
      try {
        $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
        $file = "node-$Latest-win-$arch.zip"
        $sums = (Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$Latest/SHASUMS256.txt").Content -split "`n"
        $sha = (($sums | Where-Object { $_ -match ([regex]::Escape($file) + '$') } | Select-Object -First 1) -split '\s+')[0]
        Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$Latest/$file" -OutFile "$Work\node.zip"
        if ((Get-FileHash "$Work\node.zip" -Algorithm SHA256).Hash.ToLower() -ne $sha) { throw 'checksum mismatch' }
        Expand-Archive "$Work\node.zip" "$Work\node" -Force
        Remove-Item -LiteralPath (Join-Path $App '.runtime\node') -Recurse -Force
        Move-Item -LiteralPath (Get-ChildItem "$Work\node" -Directory | Select-Object -First 1).FullName -Destination (Join-Path $App '.runtime\node')
        Ok "Node.js $((& $RtNode -v).Trim())"
      } catch { Write-Host "  ! Could not update Node.js right now - keeping $cur (it still works)." -ForegroundColor Yellow }
    } else { Ok "Node.js $cur is the newest LTS." }
  } elseif (Get-Command node -ErrorAction SilentlyContinue) {
    Ok "Using your installed Node.js $((node -v).Trim())$(if ($Latest) { " (newest LTS: $Latest - update it from nodejs.org when you like)" })."
  } else { Ok 'Node.js will be downloaded the next time you start the CRM.' }

  # ---- Tunnel helper (Cloudflare's cloudflared via npx): fetch the newest one next start ----
  $npx = Join-Path $env:LOCALAPPDATA 'npm-cache\_npx'
  if (Test-Path $npx) {
    Get-ChildItem $npx -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'node_modules\cloudflared') } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    Ok 'Tunnel helper will refresh to its newest version on next start.'
  }
  Ok 'No other packages to update (the app has no third-party packages).'
  Write-Host ''
} finally {
  Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction SilentlyContinue
}

$start = $script:WasRunning
if (-not $start) { $start = (Read-Host '  Start the CRM now? (Y/n)') -notmatch '^[nN]' }
if ($start) {
  Step 'Starting the CRM...'
  Start-Process -FilePath (Join-Path $App 'Setup-Windows.bat') -WorkingDirectory $App
} else {
  Write-Host '  Done. Double-click Setup-Windows.bat whenever you want to start it.'
}
