# EventFlow AI - one-command local demo startup.
# Starts the full backend (Docker Compose, AI profile included), waits for
# every service to be healthy, launches the Angular frontend, and opens the browser.
#
# Usage:
#   .\start-demo.ps1          start everything + open http://localhost:4200
#   .\start-demo.ps1 -Stop    stop the frontend and the Docker stack
param(
    [switch]$Stop,
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$FrontendDir = Join-Path $Root "frontend\angular-app"
$NgPidFile = Join-Path $env:TEMP "eventflow-ng-serve.pid"
$NgLogFile = Join-Path $env:TEMP "eventflow-ng-serve.log"
$FrontendUrl = "http://localhost:4200"
$GatewayHealth = "http://localhost:8080/actuator/health"

function Test-Url($Url) {
    try {
        $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
        return ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500)
    } catch { return $false }
}

# Run docker through cmd.exe: under $ErrorActionPreference = "Stop", PowerShell 5.1
# turns docker's stderr progress output into terminating errors.
function Invoke-Docker([string]$DockerArgs) {
    cmd.exe /d /s /c "docker $DockerArgs"
    return $LASTEXITCODE
}

if ($Stop) {
    if (Test-Path $NgPidFile) {
        $ngPid = Get-Content $NgPidFile -ErrorAction SilentlyContinue
        if ($ngPid) {
            Write-Host "Stopping frontend (pid $ngPid)..." -ForegroundColor Cyan
            cmd.exe /d /c "taskkill /PID $ngPid /T /F" 2>$null | Out-Null
        }
        Remove-Item $NgPidFile -ErrorAction SilentlyContinue
    }
    Write-Host "Stopping Docker stack..." -ForegroundColor Cyan
    Push-Location $Root
    try { $null = Invoke-Docker "compose --profile ai down" } finally { Pop-Location }
    Write-Host "EventFlow demo stopped." -ForegroundColor Green
    return
}

# ---------------------------------------------------------------------------
# 1. Backend: bring up the full stack (prebuilt images, no rebuild).
#    Retry: cold JVM starts can outlive compose health waits, and a stale
#    container occasionally needs to be removed before a retry succeeds.
# ---------------------------------------------------------------------------
Push-Location $Root
try {
    $maxAttempts = 3
    for ($i = 1; $i -le $maxAttempts; $i++) {
        Write-Host "Starting backend (attempt $i of $maxAttempts)..." -ForegroundColor Cyan
        $null = Invoke-Docker "compose --profile ai up -d"
        if ($LASTEXITCODE -eq 0) { break }
        if ($i -lt $maxAttempts) {
            Write-Host "  Startup incomplete - restarting the stack clean and retrying..." -ForegroundColor Yellow
            $null = Invoke-Docker "compose --profile ai down --remove-orphans --timeout 10"
        } else {
            throw "Docker Compose failed after $maxAttempts attempts (exit code $LASTEXITCODE)."
        }
    }

    # 2. Wait until every container reports healthy/running.
    Write-Host "Waiting for all containers to become healthy..." -ForegroundColor Cyan
    $deadline = (Get-Date).AddMinutes(8)
    while ((Get-Date) -lt $deadline) {
        $bad = Invoke-Docker "compose --profile ai ps --format `"{{.Name}} {{.Health}}`"" |
            Where-Object { $_ -match "(starting|unhealthy)" }
        if (-not $bad) { break }
        Start-Sleep -Seconds 10
    }
    Invoke-Docker "compose --profile ai ps --format `"{{.Name}}`t{{.Status}}`"" | Sort-Object

    # 3. Wait for the API gateway.
    Write-Host "Waiting for the API gateway..." -ForegroundColor Cyan
    $deadline = (Get-Date).AddMinutes(3)
    while ((Get-Date) -lt $deadline) {
        if (Test-Url $GatewayHealth) { break }
        Start-Sleep -Seconds 5
    }
    if (-not (Test-Url $GatewayHealth)) { throw "API gateway did not become ready at $GatewayHealth." }
    Write-Host "API gateway is UP." -ForegroundColor Green
} finally {
    Pop-Location
}

# ---------------------------------------------------------------------------
# 4. Frontend: ng serve on port 4200 (dev config already targets localhost).
# ---------------------------------------------------------------------------
if (-not (Test-Url $FrontendUrl)) {
    Write-Host "Starting Angular frontend (first compile takes ~30 s)..." -ForegroundColor Cyan
    $proc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c npm start -- --port 4200 > `"$NgLogFile`" 2>&1" `
        -WorkingDirectory $FrontendDir -WindowStyle Hidden -PassThru
    Set-Content -Path $NgPidFile -Value $proc.Id

    $deadline = (Get-Date).AddMinutes(4)
    while ((Get-Date) -lt $deadline) {
        if (Test-Url $FrontendUrl) { break }
        if ($proc.HasExited) { throw "Angular dev server exited early. See log: $NgLogFile" }
        Start-Sleep -Seconds 5
    }
    if (-not (Test-Url $FrontendUrl)) { throw "Frontend did not become ready at $FrontendUrl. See log: $NgLogFile" }
} else {
    Write-Host "Frontend already running on $FrontendUrl." -ForegroundColor DarkGray
}
Write-Host "Frontend is UP." -ForegroundColor Green

# 5. Open the browser.
if (-not $NoBrowser) {
    Start-Process $FrontendUrl
}

Write-Host ""
Write-Host "EventFlow AI demo is ready:" -ForegroundColor Green
Write-Host "  App:      $FrontendUrl"
Write-Host "  Gateway:  http://localhost:8080"
Write-Host "  Keycloak: http://localhost:8180"
Write-Host "  Stop:     .\start-demo.ps1 -Stop"
