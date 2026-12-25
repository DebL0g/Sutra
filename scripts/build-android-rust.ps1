<#
.SYNOPSIS
    Cross-compiles `crates/sutra-ffi` into Android `.so` libraries and places them into
    `apps/mobile/android/app/src/main/jniLibs/` for Flutter Android builds.
.NOTES
    Requires Android NDK + `cargo-ndk` (`cargo install cargo-ndk`) and Rust Android targets:
      rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$jniOut = Join-Path $root 'apps\mobile\android\app\src\main\jniLibs'

if (-not (Get-Command cargo-ndk -ErrorAction SilentlyContinue)) {
    Write-Error "cargo-ndk is not installed. Run: cargo install cargo-ndk"
    exit 1
}

Push-Location $root
New-Item -ItemType Directory -Force -Path $jniOut | Out-Null

cargo ndk `
    -t arm64-v8a `
    -t armeabi-v7a `
    -t x86_64 `
    -o $jniOut `
    build --release -p sutra-ffi

if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host "Built Android native libsutra_ffi.so libraries into $jniOut" -ForegroundColor Green
