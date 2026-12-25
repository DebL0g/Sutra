<#
.SYNOPSIS
    Runs all SUTRA quality gates: Rust fmt, clippy, tests + Desktop type-check, unit tests, and production build.
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

if (Test-Path "$env:USERPROFILE\.cargo\bin") {
    $env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
}
if (Test-Path "D:\sdk\flutter\bin") {
    $env:PATH = "D:\sdk\flutter\bin;$env:PATH"
}

Write-Host "`n=== [1/6] Desktop TypeScript & Svelte Check ===" -ForegroundColor Cyan
Push-Location (Join-Path $root 'apps\desktop')
npm run check
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "`n=== [2/6] Desktop Unit & Component Tests (Vitest) ===" -ForegroundColor Cyan
npm run test
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "`n=== [3/6] Desktop Production Bundle (Vite) ===" -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "`n=== [4/6] Rust Formatting & Clippy ===" -ForegroundColor Cyan
Push-Location $root
cargo fmt --all -- --check
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

cargo clippy --workspace --all-targets -- -D warnings
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }

Write-Host "`n=== [5/6] Rust Workspace Tests ===" -ForegroundColor Cyan
cargo test --workspace
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "`n=== [6/6] Flutter Mobile Analyze & Widget Tests ===" -ForegroundColor Cyan
if (Get-Command flutter -ErrorAction SilentlyContinue) {
    Push-Location (Join-Path $root 'apps\mobile')
    flutter analyze
    if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
    flutter test
    if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
    Pop-Location
} else {
    Write-Host "Flutter SDK not found in PATH — skipping mobile check." -ForegroundColor Yellow
}

Write-Host "`nALL SUTRA QUALITY GATES PASSED." -ForegroundColor Green
