# Milestone packaging — reusable
param(
  [Parameter(Mandatory=$true)][string]$Name,        # zip name without extension
  [Parameter(Mandatory=$true)][string]$Manifest     # path to DELIVERY_MANIFEST.md content file
)
$ErrorActionPreference = 'Stop'
$root = 'C:\Users\i\Desktop\eventflow-ai'
$dest = 'C:\Users\i\Desktop\DO-deliverables'
$stage = Join-Path $env:TEMP ("efpkg-" + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $stage | Out-Null

# copy source trees with exclusions
$dirs = @('frontend\angular-app\src','frontend\angular-app\public','keycloak','docs\frontend','scripts','frontend\screenshots\v3')
$files = @('frontend\angular-app\angular.json','frontend\angular-app\package.json','frontend\angular-app\package-lock.json',
           'frontend\angular-app\tsconfig.json','frontend\angular-app\tsconfig.app.json','frontend\angular-app\tsconfig.spec.json',
           'docker-compose.yml','keycloak\realm-eventflow.json','.env.example','README.md')
foreach ($d in $dirs) {
  $src = Join-Path $root $d
  if (Test-Path $src) { Copy-Item -Recurse -Force $src (Join-Path $stage $d) }
}
foreach ($f in $files) {
  $src = Join-Path $root $f
  if (Test-Path $src) {
    $dst = Join-Path $stage $f
    New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
    Copy-Item -Force $src $dst
  }
}
# never ship secrets or local artifacts
Get-ChildItem $stage -Recurse -Force -Include '.env','*.pem','*.key','node_modules','dist','.angular','*.log','.playwright-mcp' |
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

Copy-Item -Force $Manifest (Join-Path $stage 'DELIVERY_MANIFEST.md')

$zip = Join-Path $dest ($Name + '.zip')
if (Test-Path $zip) { throw "Refusing to overwrite existing milestone zip: $zip" }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage
$size = [math]::Round((Get-Item $zip).Length / 1MB, 2)
Write-Output "PACKAGED $zip ($size MB)"
