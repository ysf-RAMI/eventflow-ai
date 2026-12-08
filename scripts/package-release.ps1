# Portable release packaging for EventFlow AI.
# Produces two deliverables next to the repository:
#   EventFlow-White-Clean-Source.zip  — full-stack source snapshot
#   EventFlow-White-QA-Evidence.zip   — accepted QA evidence
#
# Usage: powershell -File scripts/package-release.ps1 [-DestDir <dir>]
# Paths are derived from the script location; no machine-specific values.
param([string]$DestDir = "")
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $DestDir) { $DestDir = Join-Path (Split-Path -Parent $root) 'DO-deliverables' }
if (-not (Test-Path $DestDir)) { New-Item -ItemType Directory -Path $DestDir | Out-Null }

function New-Stage {
  $s = Join-Path ([System.IO.Path]::GetTempPath()) ("efrel-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Path $s | Out-Null
  return $s
}

function Copy-Tree([string]$src, [string]$dst) {
  if (Test-Path $src) { Copy-Item -Recurse -Force $src $dst }
}

function Copy-File([string]$src, [string]$dstDir) {
  if (Test-Path $src) {
    New-Item -ItemType Directory -Force $dstDir | Out-Null
    Copy-Item -Force $src $dstDir
  }
}

function Remove-Junk([string]$dir) {
  Get-ChildItem $dir -Recurse -Force -Include `
    '.env','*.pem','*.key','node_modules','dist','out','.angular','target',`
    '.playwright-mcp','.perch','.state','qa-credentials.json','infisical-dev-import.env','*.zip',`
    '.idea','.vscode','*.log','.DS_Store' |
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}

function New-Zip([string]$stage, [string]$name) {
  $zip = Join-Path $DestDir ($name + '.zip')
  if (Test-Path $zip) { throw "Refusing to overwrite: $zip" }
  Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
  $size = [math]::Round((Get-Item $zip).Length / 1MB, 2)
  Write-Output "PACKAGED $zip ($size MB)"
}

# ---------------- A. Clean full-stack source ----------------
$src = New-Stage

# backend services (source + build config + migrations)
$services = @('catalog-service','inventory-service','booking-service','payment-service','api-gateway','ai-agent-service','discovery-service','config-server')
foreach ($s in $services) { Copy-Tree (Join-Path $root $s) (Join-Path $src $s) }

# frontend (source, public assets, build config)
Copy-Tree (Join-Path $root 'frontend\angular-app\src') (Join-Path $src 'frontend\angular-app\src')
Copy-Tree (Join-Path $root 'frontend\angular-app\public') (Join-Path $src 'frontend\angular-app\public')
foreach ($f in @('angular.json','package.json','package-lock.json','tsconfig.json','tsconfig.app.json','tsconfig.spec.json','.editorconfig','.gitignore','.prettierrc','README.md')) {
  Copy-File (Join-Path $root ("frontend\angular-app\" + $f)) (Join-Path $src 'frontend\angular-app')
}

# configuration, identity, docs, tooling
foreach ($d in @('keycloak','docs','config-repo','scripts')) { Copy-Tree (Join-Path $root $d) (Join-Path $src $d) }

# root build/run files — including .gitignore for reproducibility
foreach ($f in @('Dockerfile','docker-compose.yml','README.md','.env.example','.gitignore','start.ps1','.dockerignore')) {
  Copy-File (Join-Path $root $f) $src
}

Remove-Junk $src
New-Zip $src 'EventFlow-White-Clean-Source'
Remove-Item -Recurse -Force $src

# ---------------- B. QA evidence ----------------
$shots = Join-Path $root 'frontend\screenshots'
$qa = New-Stage
Copy-Tree (Join-Path $shots 'v3') (Join-Path $qa 'screenshots\v3')
Copy-Tree (Join-Path $shots 'v3-responsiveness') (Join-Path $qa 'screenshots\v3-responsiveness')
Copy-File (Join-Path $shots 'INDEX.md') (Join-Path $qa 'screenshots')
Copy-Tree (Join-Path $DestDir 'QA\docs-archive') (Join-Path $qa 'reports')
Copy-Tree (Join-Path $DestDir 'QA\scripts') (Join-Path $qa 'scripts')
Copy-File (Join-Path $root 'frontend\angular-app\src\test-results*') (Join-Path $qa 'frontend-tests') 2>$null
Copy-File (Join-Path $DestDir 'QA\VERIFICATION_MATRIX.md') $qa
Remove-Junk $qa
New-Zip $qa 'EventFlow-White-QA-Evidence'
Remove-Item -Recurse -Force $qa
