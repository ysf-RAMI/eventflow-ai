param(
    [switch]$AI
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command infisical -ErrorAction SilentlyContinue)) {
    throw "Infisical CLI was not found. Install it, sign in with 'infisical login', then run this script again."
}

$command = if ($AI) {
    "infisical secrets-manager run --env dev -- docker compose --profile ai up -d --build"
} else {
    "infisical secrets-manager run --env dev -- docker compose up -d --build"
}

Push-Location $PSScriptRoot
try {
    & cmd.exe /d /s /c $command
    if ($LASTEXITCODE -ne 0) {
        throw "EventFlow startup failed with exit code $LASTEXITCODE."
    }

    docker compose ps
} finally {
    Pop-Location
}
