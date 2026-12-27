<div align="center">

<img src="apps/desktop/src-tauri/icons/icon.png" alt="Sutra hanko seal" width="76" height="76" />

# 経 Sutra

An offline-first Edo-style ink journal for Windows, Linux, and Android. Sutra includes 15 colored ASCII book covers, 5 bundled Japanese fonts, mood stamps, photo and voice memories, and optional end-to-end encrypted sync.

[![Release](https://img.shields.io/badge/Release-v0.1.0-c84b31?style=flat-square)](https://github.com/DebL0g/Sutra/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20Android-5b7a8c?style=flat-square)](#download)
[![Privacy](https://img.shields.io/badge/Free-Offline--First%20%26%20E2EE-c9a96e?style=flat-square)](#credits-and-disclaimer)

[Download](#download) | [What's inside](#whats-inside) | [Chigaidana shelf](#chigaidana-shelf) | [Koyomi calendar](#koyomi-calendar-time-capsules-and-export) | [Android app](#android-app) | [Multi-device sync](#multi-device-sync)

<br>

![Sutra open spread](docs/screenshots/desktop-spread.png)

</div>

---

## What's inside

| Section | What it does |
| --- | --- |
| **一 Book cover** | Opens a frameless thread-bound book with 15 colored ASCII woodblock covers and 5 bundled offline Japanese fonts. |
| **二 Daily spread** | Splits each day into two pages, "The Day" (`昼`) and "How Today Felt" (`心`), with 7 Kanji mood stamps and pinned margin notes. |
| **三 Memories and rituals** | Converts photos into colored ASCII plates or Polaroid cards, records voice memos, and lets you burn temporary notes to ash (`火`). |
| **四 Chigaidana shelf** | Organizes multiple journal books on a wooden shelf with Golden Dusk and Moonlit Shoji lighting modes. |
| **五 Koyomi calendar** | Displays a monthly Kanji mood calendar (`暦`), seals dated time capsules (`封`), searches entries offline with SQLite FTS5, and exports Markdown or JSON. |
| **六 Encrypted sync** | Encrypts entries on-device with Argon2id and XChaCha20-Poly1305 and syncs across Windows, Linux, and Android. |

---

## Book covers and daily spreads

- Switch between 15 colored ASCII cover plates at any time. The library includes 7 public-domain ukiyo-e prints from The Metropolitan Museum of Art and 8 modern Edo ink illustrations.
- Write in 5 bundled Open Font License Japanese fonts: Yuji Boku, Klee One, Kaisei Decol, DotGothic16, and Silkscreen. All fonts work offline.
- Record events on the left page (`昼`) and reflections on the right page (`心`). Stamp each day with one of 7 Kanji moods (`晴`, `和`, `静`, `平`, `眠`, `雨`, `嵐`) and pin margin note slips anywhere on the leaf.

| The Great Wave (`波`) | Crimson Spider Lily (`彼岸花`) |
| :---: | :---: |
| ![The Great Wave cover](docs/screenshots/desktop-cover.png) | ![Crimson Spider Lily cover](docs/screenshots/desktop-cover-spider-lily.png) |

---

## Photos, voice memos, and burn to ash

- Drop any image into a daily entry to render it as colored ASCII art or as a Polaroid slip under Andon lamp lighting.
- Record and play voice memos beside written entries on desktop and Android.
- Open the Burn-to-Ash modal (`火`) to write a temporary note and destroy it in an ember animation. Sutra never saves or syncs burned text.

| Colored ASCII photo | Andon Polaroid |
| :---: | :---: |
| ![Photo rendered as colored ASCII](docs/screenshots/desktop-photo-ascii.png) | ![Photo rendered as a Polaroid](docs/screenshots/desktop-photo-polaroid.png) |

---

## Chigaidana shelf

Create separate books on the Chigaidana shelf for daily entries, travel notes, or topic logs. Switch between Golden Dusk and Moonlit Shoji lighting from the shelf bar.

| Golden Dusk | Moonlit Shoji |
| :---: | :---: |
| ![Chigaidana shelf in Golden Dusk lighting](docs/screenshots/desktop-shelf.png) | ![Chigaidana shelf in Moonlit Shoji lighting](docs/screenshots/desktop-shelf-moonlit.png) |

---

## Koyomi calendar, time capsules, and export

Open Koyomi (`暦`) to browse each month stamped with your daily mood Kanji. Search all entries offline, seal time capsules (`封`) that stay locked until a chosen unlock date, and export any book to Markdown or JSON.

<p align="center"><img src="docs/screenshots/desktop-koyomi.png" alt="Koyomi mood calendar" width="760"></p>

---

## Android app

The Android app runs in Flutter over the same Rust engine (`libsutra_ffi.so`) used on desktop. It supports 3D hinged covers, camera and gallery photo conversion, microphone voice memos, Koyomi calendar, Burn-to-Ash, the Chigaidana shelf, and Android fingerprint or face unlock for the encrypted vault.

| Cover | Daily leaf | Burn ritual | Koyomi | Shelf |
| :---: | :---: | :---: | :---: | :---: |
| ![Android cover](docs/screenshots/mobile-cover.png) | ![Android daily leaf](docs/screenshots/mobile-leaf.png) | ![Android burn ritual](docs/screenshots/mobile-burn.png) | ![Android Koyomi](docs/screenshots/mobile-koyomi.png) | ![Android shelf](docs/screenshots/mobile-shelf.png) |

---

## Multi-device sync

Sutra stores all data locally and never sends data over the network until you enable Sync (`雲`).

When you enable Sync, Sutra derives your vault key with Argon2id and encrypts every entry, mood stamp, photo, and voice memo with XChaCha20-Poly1305 before upload. The sync server stores ciphertext only and never receives your vault passphrase.

1. Open Sync (`雲`) on your first device, create an account, and set a vault passphrase. Save the one-time recovery key offline.
2. Open Sync (`雲`) on a second device running Windows, Linux, or Android, select Sign In, and enter the same account credentials and vault passphrase.
3. Edits sync over WebSockets on a self-hosted Rust server or over 15-second HTTP polling on the Cloudflare Workers backend. On Android, you can enable biometric unlock in the Vault tab.

<p align="center"><img src="docs/screenshots/desktop-sync-vault.png" alt="Encrypted sync and vault modal" width="720"></p>

<details>
<summary><strong>Self-host the sync server with Cloudflare Workers, Docker, or Fly.io</strong></summary>

- Cloudflare Workers and D1 run for $0 per month with no credit card required, 5 GB of SQLite storage, and 100,000 requests per day:
  ```bash
  cd workers/sutra-sync && npm install && npx wrangler login
  npx wrangler d1 create sutra-sync-db   # paste database_id into wrangler.toml
  npm run db:migrate:remote
  npm run deploy
  ```
- Docker Compose runs the Rust sync server on a home PC, NAS, or VPS:
  ```bash
  docker compose up -d
  ```
- Fly.io deploys the Rust sync server with automatic HTTPS, WebSockets, and a persistent volume:
  ```bash
  fly launch --no-deploy --copy-config
  fly volumes create sutra_data --size 1 --region ams
  fly deploy
  ```

</details>

---

## Download

Download the latest installer from [GitHub Releases](https://github.com/DebL0g/Sutra/releases/latest).

| Platform | File | Install steps |
| --- | --- | --- |
| Windows 10 or 11 | `SUTRA_0.1.0_x64-setup.exe` or `.msi` | Run the installer. If Windows SmartScreen warns you, select More info, then select Run anyway. |
| Linux (AppImage) | `SUTRA_0.1.0_amd64.AppImage` | Run `chmod +x SUTRA_*.AppImage && ./SUTRA_*.AppImage`, or enable Allow executing as program in file Properties. |
| Linux (Ubuntu or Debian) | `SUTRA_0.1.0_amd64.deb` | Open the file in Software Center, or run `sudo apt install ./SUTRA_*.deb`. |
| Linux (Fedora or openSUSE) | `SUTRA-0.1.0-1.x86_64.rpm` | Open the file in your package manager, or run `sudo dnf install ./SUTRA-*.rpm`. |
| Android 6.0 or newer | `SUTRA-android.apk` | Open the `.apk` on your phone, allow Install unknown apps if prompted, and tap Install. |

---

## Your data

- Sutra saves all journal entries in a local SQLite database with FTS5 full-text search. No account is required.
- Export any book to Markdown (`.md`) or JSON from Koyomi (`暦`).
- When Sync is enabled, your vault passphrase stays on your device and only authenticated ciphertext envelopes leave your machine.

---

## Run from source

Install [Rust](https://rustup.rs/), [Node.js](https://nodejs.org/) 22 or newer, and [Flutter](https://flutter.dev/) for Android builds.

```bash
git clone https://github.com/DebL0g/Sutra.git
cd Sutra

# Desktop (Windows or Linux)
cd apps/desktop
npm install
npm run tauri dev

# Optional local Rust sync server on http://127.0.0.1:8787
cargo run -p sutra-server

# Android app
cd apps/mobile
flutter pub get
flutter run
```

<details>
<summary><strong>Project structure</strong></summary>

```text
├── crates/
│   ├── sutra-protocol/    Shared wire types, UUIDv7 IDs, Hybrid Logical Clocks, and encrypted envelopes
│   ├── sutra-core/        Shared Rust engine (SQLite + FTS5, Argon2id + XChaCha20-Poly1305, ASCII renderer)
│   ├── sutra-server/      Axum, SQLite, and WebSocket sync server
│   └── sutra-ffi/         C-ABI Rust bridge (libsutra_ffi.so and sutra_ffi.dll) for Flutter
├── apps/
│   ├── desktop/           Windows and Linux desktop app (Tauri v2, Svelte 5, TypeScript)
│   └── mobile/            Android app (Flutter and dart:ffi)
├── workers/
│   └── sutra-sync/        Cloudflare Workers and D1 sync server
├── docs/screenshots/      Desktop and Android screenshots
├── scripts/               Workspace verification scripts (check-all.ps1)
├── Dockerfile             Container build for sutra-server
├── docker-compose.yml     Docker Compose setup for sutra-server
├── fly.toml               Fly.io configuration for sutra-server
└── render.yaml            Render configuration for sutra-server
```

</details>

---

## Credits and disclaimer

- Sutra is a free, non-commercial personal project. Nothing in this app or repository is sold, monetized, or ad-supported.
- Public-domain ukiyo-e prints come from The Metropolitan Museum of Art Open Access CC0 collection:
  - Katsushika Hokusai, ca. 1830: *The Great Wave* (`波`), *Red Fuji at Dawn* (`赤富士`), and *Storm Below Fuji* (`白雨`).
  - Utagawa Hiroshige, 1857: *Window Cat at Asakusa* (`窓猫`), *Sudden Shower on Bridge* (`夕立`), and *Kiso Mountains in Snow* (`木曽雪`).
  - Kubo Shunman, 19th century: *Cherry and Bullfinches* (`桜鳥`).
- I do not own or claim copyright over any modern Edo or ink cover illustrations included for personal, non-commercial use. All rights belong to the original artists:
  - *Rainy Day and Shiba* (`紫陽花`), copyright Kensuke Okazoe, 2021.
  - *Road to Edo* (`剣道`), *Vagabond* illustration by Takehiko Inoue.
  - *Crimson Spider Lily* (`彼岸花`), `@Wwtemx_design`.
  - *Shrine of Masks* (`仮面`), *Onmyoji* fan art by `@末药`.
  - *Cyan Foxfire Spirit* (`狐火`), *Onmyoji* fan art by `@白川柏川`.
  - *Cat in Crimson Silk* (`黒猫`), *Warm Tea in Rain* (`雨茶`), and *Blossom Veil* (`花影`), curated from Pinterest and attributed to their respective original artists.
- Sutra bundles five fonts under the SIL Open Font License: Yuji Boku, Kaisei Decol, Klee One, DotGothic16, and Silkscreen.
- If you are the artist or rights holder for any image in this repository and want attribution changed or work removed, open a GitHub issue and I will update or remove it right away.
