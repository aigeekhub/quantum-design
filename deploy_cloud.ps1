# Quantum Design Automated Hostinger Cloud Deployment Protocol
# Compiles Vite React client, archives production bundle, uploads over SSH Port 65002,
# extracts on Hostinger, installs production dependencies, and touches Passenger restart.

$ErrorActionPreference = "Stop"

Write-Host "=========================================================" -ForegroundColor Cyan
Write-Host "   QUANTUM DESIGN: INITIATING DEPLOYMENT SEQUENCE...   " -ForegroundColor Cyan
Write-Host "=========================================================" -ForegroundColor Cyan

# 1. Load configuration from .env.local
$EnvFile = ".env.local"
if (-not (Test-Path $EnvFile)) {
    Write-Error "ERROR: .env.local file not found in the workspace root. Ensure your Hostinger configuration is set."
}

Write-Host "[SYSTEM] Reading environment parameters from $EnvFile..." -ForegroundColor Yellow
$EnvVars = @{}
Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^([^=]+)=(.*)$') {
        $Key = $Matches[1].Trim()
        # Strip single/double quotes
        $Val = $Matches[2].Trim() -replace "^['`"]", "" -replace "['`"]$", ""
        $EnvVars[$Key] = $Val
    }
}

$HostingerHost = $EnvVars["HOSTINGER_SSH_HOST"]
$HostingerUser = $EnvVars["HOSTINGER_SSH_USER"]
$HostingerPort = $EnvVars["HOSTINGER_SSH_PORT"]
$HostingerDest = $EnvVars["HOSTINGER_SSH_DEST"]

if (-not $HostingerHost -or -not $HostingerUser) {
    Write-Error "ERROR: HOSTINGER_SSH_HOST or HOSTINGER_SSH_USER is missing in your .env.local!"
}

if (-not $HostingerPort) {
    $HostingerPort = "65002" # Fallback to default Hostinger Port
}

if (-not $HostingerDest) {
    $HostingerDest = "public_html" # Fallback to public_html
}

Write-Host "[SYSTEM] Destination Host: $HostingerHost" -ForegroundColor Green
Write-Host "[SYSTEM] SSH User       : $HostingerUser" -ForegroundColor Green
Write-Host "[SYSTEM] Port           : $HostingerPort" -ForegroundColor Green
Write-Host "[SYSTEM] Destination Dir: $HostingerDest" -ForegroundColor Green

# 2. Compile Client
Write-Host "`n[STEP 1] Compiling Vite React Client..." -ForegroundColor Cyan
npm run build

if (-not (Test-Path "dist")) {
    Write-Error "ERROR: dist/ directory was not built. Aborting deployment."
}

# 3. Create Deploy Bundle
Write-Host "`n[STEP 2] Bundling production artifacts into deployment archive..." -ForegroundColor Cyan
$ZipFile = "deploy.zip"

if (Test-Path $ZipFile) {
    Remove-Item $ZipFile -Force
}

# Copy server-side configurations to a temporary staging area
$StagingDir = "deploy_staging"
if (Test-Path $StagingDir) {
    Remove-Item $StagingDir -Recurse -Force
}
New-Item -ItemType Directory -Path $StagingDir | Out-Null

# Copy required production assets
Copy-Item -Path "dist" -Destination "$StagingDir/dist" -Recurse
Copy-Item -Path "server.js" -Destination "$StagingDir/server.js"
Copy-Item -Path "package.json" -Destination "$StagingDir/package.json"
Copy-Item -Path "package-lock.json" -Destination "$StagingDir/package-lock.json"

# Create a clean production .env file with essential keys for hostinger
$ProdEnvContent = ""
if ($EnvVars["GEMINI_API_KEY"]) {
    $ProdEnvContent += "GEMINI_API_KEY=$($EnvVars['GEMINI_API_KEY'])`n"
}
if ($EnvVars["VERTEX_SERVICE_ACCOUNT_JSON"]) {
    # Escape quotes if necessary, preserve as raw
    $ProdEnvContent += "VERTEX_SERVICE_ACCOUNT_JSON='$($EnvVars['VERTEX_SERVICE_ACCOUNT_JSON'])'`n"
}
if ($EnvVars["ADMIN_PASSCODE"]) {
    $ProdEnvContent += "ADMIN_PASSCODE=$($EnvVars['ADMIN_PASSCODE'])`n"
} else {
    $ProdEnvContent += "ADMIN_PASSCODE=admin`n"
}

[System.IO.File]::WriteAllText("$StagingDir/.env", $ProdEnvContent)

# Compress the staging directory
Compress-Archive -Path "$StagingDir/*" -DestinationPath $ZipFile

# Clean up staging directory
Remove-Item $StagingDir -Recurse -Force

Write-Host "Success: Bundle size is $( (Get-Item $ZipFile).Length / 1KB -as [int] ) KB." -ForegroundColor Green

# 4. Upload over Secure SCP (Port 65002)
Write-Host "`n[STEP 3] Uploading deploy archive to Hostinger Cloud..." -ForegroundColor Cyan
$ScpCmd = "scp -P $HostingerPort $ZipFile ${HostingerUser}@${HostingerHost}:${HostingerDest}/"
Write-Host "Running: $ScpCmd" -ForegroundColor DarkGray
Invoke-Expression $ScpCmd

# 5. Extract, Install Production Deps, and Restart Node.js
Write-Host "`n[STEP 4] Executing remote compilation and Passenger process restart..." -ForegroundColor Cyan
$SshCmd = "ssh -p $HostingerPort ${HostingerUser}@${HostingerHost} `"cd $HostingerDest && unzip -o $ZipFile && npm install --omit=dev && mkdir -p tmp && touch tmp/restart.txt && rm $ZipFile`""
Write-Host "Running: $SshCmd" -ForegroundColor DarkGray
Invoke-Expression $SshCmd

# 6. Final Clean up
if (Test-Path $ZipFile) {
    Remove-Item $ZipFile -Force
}

Write-Host "`n=========================================================" -ForegroundColor Green
Write-Host "  QUANTUM PROTOCOL SUCCEEDED: DEPLOYMENT IS NOW LIVE!   " -ForegroundColor Green
Write-Host "=========================================================" -ForegroundColor Green
