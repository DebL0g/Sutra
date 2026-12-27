<div align="center">

<img src="apps/desktop/src-tauri/icons/icon.png" alt="SUTRA Hanko Seal" width="76" height="76" />

# 経 Sutra

A quiet, physical Edo-style ink journal — thread-bound washi pages, colored ASCII woodblock covers, mood stamps, voice & photo memories, and zero-knowledge sync across desktop and mobile.

[![Release](https://img.shields.io/badge/Release-v0.1.0-c84b31?style=flat-square)](https://github.com/DebL0g/Sutra/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20Android-5b7a8c?style=flat-square)](#download)
[![Privacy](https://img.shields.io/badge/Free-Offline--First%20%26%20E2EE-c9a96e?style=flat-square)](#credits--disclaimer)

[Download](#download) · [What's Inside](#whats-inside) · [Chigaidana Shelf](#chigaidana-shelf) · [Koyomi Almanac](#koyomi-almanac) · [Android](#android-companion) · [Encrypted Sync](#multi-device-sync)

<br>

![SUTRA Open Washi Spread](docs/screenshots/desktop-spread.png)

</div>

---

## What's Inside

| Leaf | Highlights |
| --- | --- |
| **一 The Volume** | Frameless floating thread-bound book with 15 high-render colored ASCII woodblock covers and 5 bundled offline Japanese ink fonts |
| **二 The Spread** | Two-sided daily writing — **昼 The Day** beside **心 How Today Felt** — with 7 hand-inked Kanji mood stamps and pinned margin note slips |
| **三 Memories & Rituals** | Turn photos into colored ASCII plates or warm Polaroids, attach voice memo slips, or release heavy thoughts with the **Burn-to-Ash (`火`)** ritual |
| **四 Chigaidana Shelf** | A living multi-volume wooden study shelf with **Golden Dusk** and **Moonlit Shoji** lighting and interactive props |
| **五 Koyomi Almanac** | Monthly Kanji mood calendar (`暦`), sealed future **Time Capsules (`封`)**, instant offline full-text search, and 1-click Markdown/JSON export |
| **六 Encrypted Sync** | Optional real-time WebSocket sync across Windows, Linux, and Android encrypted on-device with **Argon2id + XChaCha20-Poly1305** |

---

## Floating Volume & 15 Edo Art Plates

- **15 Colored ASCII Covers:** Switch your journal's cover anytime between classic Met Museum ukiyo-e prints (*The Great Wave*, *Red Fuji*, *Storm Below Fuji*, *Window Cat at Asakusa*, *Kiso Mountains in Snow*) and curated Edo ink plates (*Crimson Spider Lily*, *Shrine of Masks*, *Cyan Foxfire*, *Rainy Day & Shiba*).
- **5 Offline Ink Fonts:** Write in *Yuji Boku*, *Klee One*, *Kaisei Decol*, *DotGothic16*, or *Silkscreen* — all bundled inside the app with zero internet required.
- **Two-Sided Daily Pages:** Separate what happened (**昼 The Day**) from how it felt (**心 How Today Felt**), stamp each day with a Kanji mood chop (`晴` `和` `静` `平` `眠` `雨` `嵐`), and pin quick margin note slips.

| The Great Wave (`波`) | Crimson Spider Lily (`彼岸花`) |
| :---: | :---: |
| ![The Great Wave Cover](docs/screenshots/desktop-cover.png) | ![Crimson Spider Lily Cover](docs/screenshots/desktop-cover-spider-lily.png) |

---

## Photos, Voice Memos & Burn-to-Ash

- **Photo Memories:** Drop in any photo and view it as a crisp **High-Render Colored ASCII** print or a warm **Polaroid** slip lit by Andon candlelight.
- **Voice Memo Slips:** Record and replay private audio reflections right beside your written page on Desktop and Android.
- **Burn-to-Ash Ritual (`火`):** Write down what you want to let go of and watch it smolder into rising ember particles — never saved, never synced.

| High-Render ASCII Photo | Warm Andon Polaroid |
| :---: | :---: |
| ![Photo rendered as Colored ASCII](docs/screenshots/desktop-photo-ascii.png) | ![Photo rendered as Polaroid](docs/screenshots/desktop-photo-polaroid.png) |

---

## Chigaidana Shelf

Keep separate volumes for daily reflections, travel notes, or private thoughts on your wooden *Chigaidana* study shelf. Toggle between **Golden Dusk** and **Moonlit Shoji** lighting to match the hour you write.

| Golden Dusk | Moonlit Shoji |
| :---: | :---: |
| ![Chigaidana Shelf Golden Dusk](docs/screenshots/desktop-shelf.png) | ![Chigaidana Shelf Moonlit Shoji](docs/screenshots/desktop-shelf-moonlit.png) |

---

## Koyomi Almanac, Time Capsules & Export

Open **Koyomi (`暦`)** to see your entire month stamped with Kanji mood chops, search every past entry offline, seal **Time Capsules (`封`)** that unlock on a future date, or export your journal anytime to clean **Markdown (`.md`)** or **JSON**.

<p align="center"><img src="docs/screenshots/desktop-koyomi.png" alt="Koyomi Mood Almanac" width="760"></p>

---

## Android Companion

Built in Flutter on top of the exact same Rust core (`libsutra_ffi.so`) as the desktop app — bringing the 3D hinge book cover, ASCII framing, camera/gallery photo memories, native microphone memos, Koyomi calendar, Burn-to-Ash ritual, living shelf, and **Fingerprint / Face Quick Unlock** to your pocket.

| 3D Cover | Daily Leaf | Burn Ritual | Koyomi | Study Shelf |
| :---: | :---: | :---: | :---: | :---: |
| ![Android Cover](docs/screenshots/mobile-cover.png) | ![Android Daily Leaf](docs/screenshots/mobile-leaf.png) | ![Android Burn Ritual](docs/screenshots/mobile-burn.png) | ![Android Koyomi](docs/screenshots/mobile-koyomi.png) | ![Android Shelf](docs/screenshots/mobile-shelf.png) |

---

## Multi-Device Sync

SUTRA works **100% offline by default** — nothing leaves your device unless you turn on **雲 Sync**.

When enabled, every entry, mood stamp, photo, and voice memo is encrypted locally with **Argon2id + XChaCha20-Poly1305** before uploading. The sync server only stores encrypted blobs and can never read your journal or passphrase.

1. Open **`雲 Sync`** on your first device and create an account + **Vault Passphrase** *(save your one-time Recovery Key offline)*.
2. On your second device (Windows, Linux, or Android), open **`雲 Sync` → Sign In** with the same account and Vault Passphrase.
3. Changes sync automatically in real time over WebSockets. On Android, enable **Biometric Quick Unlock** inside the Vault tab.

<p align="center"><img src="docs/screenshots/desktop-sync-vault.png" alt="Encrypted Sync and Vault Modal" width="720"></p>

<details>
<summary><strong>Self-hosting your own Sync Server (Free Cloudflare Workers / Docker / Fly.io)</strong></summary>

- **Cloudflare Workers + D1 ($0/month forever, no credit card required — 5 GB SQLite, always awake):**
  ```bash
  cd workers/sutra-sync && npm install && npx wrangler login
  npx wrangler d1 create sutra-sync-db   # paste database_id into wrangler.toml
  npm run db:migrate:remote
  npm run deploy
  ```
- **Docker Compose (Home PC / NAS / VPS):**
  ```bash
  docker compose up -d
  ```
- **Fly.io (Automatic HTTPS + WebSockets + Persistent Volume):**
  ```bash
  fly launch --no-deploy --copy-config
  fly volumes create sutra_data --size 1 --region ams
  fly deploy
  ```

</details>

---

## Download

Grab the latest release from **[GitHub Releases](https://github.com/DebL0g/Sutra/releases/latest)** — no terminal or developer tools required.

| Platform | File | How to Install |
| --- | --- | --- |
| **Windows 10 / 11** | `SUTRA_0.1.0_x64-setup.exe` *(or `.msi`)* | Double-click the installer. If SmartScreen warns you, click **More info → Run anyway**. |
| **Linux (Universal)** | `SUTRA_0.1.0_amd64.AppImage` | `chmod +x SUTRA_*.AppImage && ./SUTRA_*.AppImage` *(or allow executing in file Properties)* |
| **Linux (Ubuntu / Debian)** | `SUTRA_0.1.0_amd64.deb` | Double-click in Software Center *(or `sudo apt install ./SUTRA_*.deb`)* |
| **Linux (Fedora / openSUSE)** | `SUTRA-0.1.0-1.x86_64.rpm` | Double-click to install *(or `sudo dnf install ./SUTRA-*.rpm`)* |
| **Android 6.0+** | `SUTRA-android.apk` | Open the `.apk` on your phone, allow **Install unknown apps** if prompted, and tap **Install**. |

---

## Your Data

- **Offline SQLite Vault:** Everything is stored locally on your machine in an embedded SQLite + FTS5 database — no accounts, telemetry, or cloud lock-in required.
- **Portable Exports:** Export any volume as readable **Markdown (`.md`)** or **JSON** from **Koyomi (`暦`) → Export**.
- **Zero-Knowledge Sync:** If you turn on Sync, your Vault Passphrase never leaves your device; only authenticated ciphertext envelopes touch the sync relay.

---

## Running from Source

Requires [Rust](https://rustup.rs/), [Node.js](https://nodejs.org/) 22+, and (for Android) [Flutter](https://flutter.dev/).

```bash
git clone https://github.com/DebL0g/Sutra.git
cd Sutra

# Desktop (Windows or Linux)
cd apps/desktop
npm install
npm run tauri dev

# Optional: local E2EE sync server (http://127.0.0.1:8787)
cargo run -p sutra-server

# Android companion
cd apps/mobile
flutter pub get
flutter run
```

<details>
<summary><strong>Project Structure</strong></summary>

```text
├── crates/
│   ├── sutra-protocol/    Shared wire types, UUIDv7 IDs, Hybrid Logical Clocks & encrypted envelopes
│   ├── sutra-core/        Shared Rust engine (SQLite + FTS5, Argon2id + XChaCha20-Poly1305, ASCII & burn engine)
│   ├── sutra-server/      Lightweight Axum + SQLite + WebSocket zero-knowledge sync relay
│   └── sutra-ffi/         Panic-safe C-ABI bridge (libsutra_ffi.so / sutra_ffi.dll) for Flutter
├── apps/
│   ├── desktop/           Windows & Linux desktop app (Tauri v2 + Svelte 5 + TypeScript)
│   └── mobile/            Android companion app (Flutter + dart:ffi → sutra-ffi)
├── workers/
│   └── sutra-sync/        Zero-cost ($0/mo) Cloudflare Workers + D1 sync relay
├── docs/screenshots/      Desktop & Android preview captures
├── scripts/               Workspace verification scripts (check-all.ps1)
├── Dockerfile             Container build for sutra-server
├── docker-compose.yml     One-command self-hosted sync stack
├── fly.toml               Fly.io cloud deployment config
└── render.yaml            Render cloud deployment config
```

</details>

---

## Credits & Disclaimer

- **Strictly Non-Commercial:** SUTRA is a free, personal passion project built with zero commercial intent. Nothing in this app or repository is sold, monetized, ad-supported, or used for profit.
- **Public Domain Ukiyo-e Prints (The Metropolitan Museum of Art — Open Access CC0):**
  - *The Great Wave* (`波`), *Red Fuji at Dawn* (`赤富士`), *Storm Below Fuji* (`白雨`) — Katsushika Hokusai (ca. 1830)
  - *Window Cat at Asakusa* (`窓猫`), *Sudden Shower on Bridge* (`夕立`), *Kiso Mountains in Snow* (`木曽雪`) — Utagawa Hiroshige (1857)
  - *Cherry & Bullfinches* (`桜鳥`) — Kubo Shunman (19th century)
- **No Ownership Claimed Over Curated Illustrations:** I do **not** own, create, or claim copyright over any of the modern Edo/ink cover illustrations included strictly for personal, non-commercial use. All artwork belongs solely to its respective original artists and rights holders, including:
  - *Rainy Day & Shiba* (`紫陽花`) — © Kensuke Okazoe (2021)
  - *Road to Edo* (`剣道`) — *Vagabond* illustration by Takehiko Inoue
  - *Crimson Spider Lily* (`彼岸花`) — `@Wwtemx_design`
  - *Shrine of Masks* (`仮面`) — *Onmyōji* fan art by `@末药`
  - *Cyan Foxfire Spirit* (`狐火`) — *Onmyōji* fan art by `@白川柏川`
  - *Cat in Crimson Silk* (`黒猫`), *Warm Tea in Rain* (`雨茶`), *Blossom Veil* (`花影`) — Curated Edo/ink Pinterest collection (attributed to their respective original artists)
- **Fonts:** *Yuji Boku*, *Kaisei Decol*, *Klee One*, *DotGothic16*, and *Silkscreen* are bundled offline under the SIL Open Font License (OFL).
- **Credit Updates & Immediate Removal:** If you are the artist or rights holder of any image or asset in this repository and would like attribution updated or your work removed, please open a GitHub issue and it will be updated or removed immediately — no questions asked.
