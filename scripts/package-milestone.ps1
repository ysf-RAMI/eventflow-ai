# Full-stack delivery packaging — reproducible complete project snapshot.
# Usage: powershell -File scripts/package-milestone.ps1 -Name <zip-basename> -Manifest <manifest.md>
param(
  [Parameter(Mandatory=$true)][string]$Name,
  [Parameter(Mandatory=$true)][string]$Manifest
)
$ErrorActionPreference = 'Stop'
$root = 'C:\Users\i\Desktop\eventflow-ai'
$dest = 'C:\Users\i\Desktop\DO-deliverables'
$stage = Join-Path $env:TEMP ("efpkg-" + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $stage | Out-Null

# ---- backend services (source + build config + migrations) ----
$services = @('catalog-service','inventory-service','booking-service','payment-service','api-gateway','ai-agent-service','discovery-service','config-server')
foreach ($s in $services) {
  $src = Join-Path $root $s
  if (Test-Path $src) { Copy-Item -Recurse -Force $src (Join-Path $stage $s) }
}

# ---- frontend ----
Copy-Item -Recurse -Force (Join-Path $root 'frontend\angular-app\src') (Join-Path $stage 'frontend\angular-app\src')
Copy-Item -Recurse -Force (Join-Path $root 'frontend\angular-app\public') (Join-Path $stage 'frontend\angular-app\public')
foreach ($f in @('angular.json','package.json','package-lock.json','tsconfig.json','tsconfig.app.json','tsconfig.spec.json','.editorconfig','.gitignore','.prettierrc','README.md')) {
  $src = Join-Path $root ("frontend\angular-app\" + $f)
  if (Test-Path $src) {
    $dst = Join-Path $stage ("frontend\angular-app\" + $f)
    New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
    Copy-Item -Force $src $dst
  }
}

# ---- configuration, theme, docs, tooling ----
foreach ($d in @('keycloak','docs\frontend','config-repo','scripts')) {
  Copy-Item -Recurse -Force (Join-Path $root $d) (Join-Path $stage $d)
}

# ---- screenshot evidence ----
foreach ($d in @('frontend\screenshots\v3','frontend\screenshots\v3-responsiveness')) {
  $src = Join-Path $root $d
  if (Test-Path $src) { Copy-Item -Recurse -Force $src (Join-Path $stage $d) }
}
$index = Join-Path $root 'frontend\screenshots\INDEX.md'
if (Test-Path $index) { New-Item -ItemType Directory -Force (Join-Path $stage 'frontend\screenshots') | Out-Null; Copy-Item -Force $index (Join-Path $stage 'frontend\screenshots\INDEX.md') }

# ---- root build/run files ----
foreach ($f in @('Dockerfile','docker-compose.yml','README.md','.env.example','start.ps1')) {
  $src = Join-Path $root $f
  if (Test-Path $src) { Copy-Item -Force $src (Join-Path $stage $f) }
}

# ---- never ship secrets, credentials or local artifacts ----
Get-ChildItem $stage -Recurse -Force -Include `
  '.env','*.pem','*.key','node_modules','dist','.angular','*.log','target',`
  '.playwright-mcp','.perch','.state','qa-credentials.json','infisical-dev-import.env','*.zip',`
  '.idea','.vscode','.prettierrc.orig' |
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

Copy-Item -Force $Manifest (Join-Path $stage 'DELIVERY_MANIFEST.md')

$zip = Join-Path $dest ($Name + '.zip')
if (Test-Path $zip) { throw "Refusing to overwrite existing milestone zip: $zip" }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage
$size = [math]::Round((Get-Item $zip).Length / 1MB, 2)
Write-Output "PACKAGED $zip ($size MB)"
