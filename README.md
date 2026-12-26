# SUTRA (सूत्र / 経)

> A silk-bound Edo × HD-2D physical ink journal for **Windows Desktop** and **Android**, with Shiori-grade Sobel Colored ASCII art, offline Japanese brush typography, local-first SQLite + FTS5 storage, and **zero-knowledge end-to-end encrypted multi-device sync**.

---

## Architecture

| Component | Stack | Role |
|---|---|---|
| [`crates/sutra-protocol`](crates/sutra-protocol) | Rust | Shared wire contracts, UUIDv7 IDs, Hybrid Logical Clocks (HLC), and E2EE envelope schemas |
| [`crates/sutra-core`](crates/sutra-core) | Rust | Local-first SQLite + FTS5 engine, `Argon2id` + `XChaCha20-Poly1305` vault crypto, HLC Last-Write-Wins sync state machine, and Photo-to-ASCII engine |
| [`crates/sutra-server`](crates/sutra-server) | Rust (`axum`, SQLite, WebSockets) | Lightweight zero-knowledge sync relay (never sees plaintext entries, moods, photos, or vault passphrases) |
| [`crates/sutra-ffi`](crates/sutra-ffi) | Rust (`cdylib` C-ABI) | Panic-safe FFI bridge (`libsutra_ffi.so` / `sutra_ffi.dll`) giving Flutter Android native access to `sutra-core` |
| [`apps/desktop`](apps/desktop) | Tauri v2 + Svelte 5 + TypeScript | Stage 1: Windows frameless floating HD-2D physical book, double spread, two-tier *Chigaidana* shelf, and Vault Sync UI |
| [`apps/mobile`](apps/mobile) | Flutter + `dart:ffi` -> `sutra-ffi` | Stage 2B: Android 120fps touch pocket book (3D tilt cover, swipeable page-turn spread, *Chigaidana* shelf, and E2EE Sync) |

---

## Running SUTRA Locally

### 1. Start the Zero-Knowledge Sync Server (Optional, for Multi-Device Sync)
```powershell
cd "D:\Vs code\projects\Journal"
cargo run -p sutra-server
# Listens on http://127.0.0.1:8787 (override with SUTRA_BIND=0.0.0.0:8787 for LAN/Android)
```

### 2. Run the Windows Desktop App (Tauri v2)
```powershell
cd "D:\Vs code\projects\Journal\apps\desktop"
npm install
npm run tauri dev
```

### 3. Run the Flutter Android Companion
```powershell
# (Optional) Cross-compile native Rust libsutra_ffi.so for Android ABIs (requires Android NDK + cargo-ndk)
.\scripts\build-android-rust.ps1

# Run Flutter on Android emulator/device or Chrome preview
cd "D:\Vs code\projects\Journal\apps\mobile"
flutter pub get
flutter run
```
> **Syncing Android Emulator to your PC's local `sutra-server`:** use `http://10.0.2.2:8787` as the Sync Server URL on the Android emulator, or your PC's LAN IP (e.g. `http://192.168.1.x:8787` with `SUTRA_BIND=0.0.0.0:8787`) on a physical Android phone.

---

## Deploying `sutra-server` for Anywhere Sync (HTTPS / WSS)

- **Docker Compose (Self-Host on PC / NAS / VPS):**
  ```powershell
  docker compose up -d
  ```
- **Fly.io (Automatic HTTPS + WebSockets + Persistent SQLite Volume):**
  ```powershell
  fly launch --no-deploy --copy-config
  fly volumes create sutra_data --size 1 --region ams
  fly deploy
  ```
- **Render Blueprint:** Connect your GitHub repo to Render — it automatically detects [`render.yaml`](render.yaml) and [`Dockerfile`](Dockerfile).

## Building Release Installers (Windows `.msi`/`.exe` & Android `.apk`)

- **Windows Release Installer locally:**
  ```powershell
  cd "D:\Vs code\projects\Journal\apps\desktop"
  npm run tauri build
  # Output: target/release/bundle/msi/*.msi & target/release/bundle/nsis/*.exe
  ```
- **Android Release `.apk` + Windows Installer via GitHub Actions:**
  Push a tag (e.g. `git tag v0.1.0 && git push origin v0.1.0`) or click **Actions → SUTRA Release Builds → Run workflow** on GitHub to build and download both the signed Android `.apk` (with native `libsutra_ffi.so` compiled via `cargo-ndk`) and Windows installer automatically.

---

## Full Verification Suite

Run every Desktop typecheck, Vitest unit test, Vite build, Rust `fmt`/`clippy`/workspace test (including live cross-device E2EE FFI sync tests), and Flutter `analyze`/widget test from the repo root:

```powershell
.\scripts\check-all.ps1
```

---

## Artwork & Typography Credits

All 15 book cover & spread header illustrations are rendered offline into Shiori-grade Sobel Colored ASCII prints.

### Public Domain Ukiyo-e Masterpieces (The Metropolitan Museum of Art — Open Access CC0)
- **The Great Wave** (`波`) — *Under the Wave off Kanagawa*, Katsushika Hokusai (ca. 1830)
- **Red Fuji at Dawn** (`赤富士`) — *Fine Wind, Clear Morning*, Katsushika Hokusai (ca. 1830)
- **Storm Below Fuji** (`白雨`) — *Rainstorm Beneath the Summit*, Katsushika Hokusai (ca. 1830)
- **Window Cat at Asakusa** (`窓猫`) — *Asakusa Ricefields and Torinomachi Festival*, Utagawa Hiroshige (1857)
- **Sudden Shower on Bridge** (`夕立`) — *Sudden Shower over Shin-Ōhashi Bridge and Atake*, Utagawa Hiroshige (1857)
- **Kiso Mountains in Snow** (`木曽雪`) — *Snowy Gorge on the Kiso Road*, Utagawa Hiroshige (1857)
- **Cherry & Bullfinches** (`桜鳥`) — *Weeping Cherry and Bullfinches*, Kubo Shunman (19th century)

### Curated Modern Edo & Ink Artworks
- **Rainy Day & Shiba** (`紫陽花`) — © Kensuke Okazoe (2021)
- **Road to Edo** (`剣道`) — *Vagabond* illustration by Takehiko Inoue
- **Crimson Spider Lily** (`彼岸花`) — Poster design by `@Wwtemx_design`
- **Shrine of Masks** (`仮面`) — *Onmyōji* fan artwork by `@末药`
- **Cyan Foxfire Spirit** (`狐火`) — *Onmyōji* fan artwork by `@白川柏川`
- **Cat in Crimson Silk** (`黒猫`), **Warm Tea in Rain** (`雨茶`), **Blossom Veil** (`花影`) — Curated Edo/ink Pinterest collection (attributed to their respective original artists)

### Bundled Offline Open Font License (OFL) Fonts
- **Yuji Boku** (`筆` Brush Ink display)
- **Kaisei Decol** (`版` Woodblock display)
- **Klee One** (`墨` Soft Pen handwriting)
- **DotGothic16** & **Silkscreen** (`点` Edo Pixel UI & captions)
