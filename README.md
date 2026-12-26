<p align="center">
  <img src="apps/desktop/src-tauri/icons/icon.png" alt="SUTRA Vermilion Hanko Seal" width="96" height="96" />
</p>

<h1 align="center">SUTRA · 経</h1>

<p align="center">
  <strong>A quiet, physical Edo-style ink journal for Windows, Linux, and Android.</strong><br/>
  Handmade washi pages, high-render colored ASCII woodblock covers, mood stamps, voice &amp; photo memories, and private end-to-end encrypted sync.
</p>

<p align="center">
  <a href="https://github.com/DebL0g/Sutra/releases/latest"><strong>⬇ Download Latest Release</strong></a>
  &nbsp;·&nbsp;
  <a href="#install">How to Install</a>
  &nbsp;·&nbsp;
  <a href="#preview">Screenshots</a>
  &nbsp;·&nbsp;
  <a href="#sync">Multi-Device Sync</a>
</p>

---

## Download & Install <a id="install"></a>

Head to the [**Latest Release**](https://github.com/DebL0g/Sutra/releases/latest) page and download the file for your device — no coding or terminal needed.

| Platform | File to Download | How to Install |
|---|---|---|
| **Windows** (10 / 11) | `SUTRA_*_x64-setup.exe` *(or `.msi`)* | Double-click the installer and launch **SUTRA** from your Start Menu. |
| **Linux** (Universal) | `SUTRA_*_amd64.AppImage` | Right-click → **Properties → Allow executing as program**, then double-click *(or run `chmod +x SUTRA*.AppImage && ./SUTRA*.AppImage`)*. |
| **Linux** (Ubuntu / Debian / Mint) | `SUTRA_*_amd64.deb` | Double-click to install with Software Center *(or `sudo apt install ./SUTRA*.deb`)*. |
| **Linux** (Fedora / openSUSE) | `SUTRA-*.x86_64.rpm` | Double-click to install *(or `sudo dnf install ./SUTRA*.rpm`)*. |
| **Android** (6.0+) | `SUTRA-android.apk` | Open the `.apk` on your phone, allow **"Install unknown apps"** if prompted, and tap **Install**. |

> **100% offline by default.** Everything you write stays on your own device unless you choose to turn on Encrypted Sync.

---

## Preview <a id="preview"></a>

### Desktop (Windows & Linux)
<table>
  <tr>
    <td><img src="docs/screenshots/desktop-cover.png" alt="Desktop 3D Book Cover" /></td>
    <td><img src="docs/screenshots/desktop-spread.png" alt="Desktop Open Washi Spread" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Floating thread-bound book cover with 15 colored ASCII Edo art plates</sub></td>
    <td align="center"><sub>Two-page spread: <em>The Day</em> on the left, <em>How Today Felt</em> on the right</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/desktop-shelf.png" alt="Chigaidana Study Shelf" /></td>
    <td><img src="docs/screenshots/desktop-koyomi.png" alt="Koyomi Mood Almanac" /></td>
  </tr>
  <tr>
    <td align="center"><sub><em>Chigaidana</em> study shelf with Golden Dusk &amp; Moonlit Shoji lighting</sub></td>
    <td align="center"><sub><em>Koyomi</em> mood calendar, sealed Time Capsules, and 1-click export</sub></td>
  </tr>
</table>

### Mobile (Android)
<table>
  <tr>
    <td><img src="docs/screenshots/mobile-cover.png" alt="Android Book Cover" /></td>
    <td><img src="docs/screenshots/mobile-leaf.png" alt="Android Open Leaf" /></td>
    <td><img src="docs/screenshots/mobile-koyomi.png" alt="Android Koyomi Calendar" /></td>
    <td><img src="docs/screenshots/mobile-shelf.png" alt="Android Study Shelf" /></td>
  </tr>
  <tr>
    <td align="center"><sub>3D tilt &amp; hinge cover</sub></td>
    <td align="center"><sub>Photos, voice &amp; note slips</sub></td>
    <td align="center"><sub>Koyomi calendar &amp; capsules</sub></td>
    <td align="center"><sub>Living shelf with wind chime</sub></td>
  </tr>
</table>

---

## Features

- **Physical Book Feel:** Unfold a thread-bound Edo volume, flip leaves, pin margin note slips, and organize multiple volumes on a living *Chigaidana* wooden shelf.
- **15 High-Render Colored ASCII Covers & 5 Offline Fonts:** Switch cover art and Japanese ink fonts (`Yuji Boku`, `Klee One`, `Kaisei Decol`, `DotGothic16`, `Silkscreen`) anytime — works completely offline.
- **Two-Sided Daily Pages:** Write what happened (**昼 The Day**) beside how it actually felt (**心 How Today Felt**) with 7 hand-inked Kanji mood stamps (`晴` `和` `静` `平` `眠` `雨` `嵐`).
- **Photos, Voice Memos & Rituals:** Turn photos into ASCII art or Polaroids, record encrypted voice memo slips, seal future **Time Capsules (`封`)**, or let go of heavy thoughts with the **Burn-to-Ash Ritual (`火`)**.
- **Koyomi (`暦`) Almanac & 1-Click Export:** View your month stamped with Kanji mood chops, search every entry offline, and export your journal anytime as clean **Markdown (`.md`)** or **JSON**.

---

## Multi-Device Sync (Zero-Knowledge Encrypted) <a id="sync"></a>

Your words, moods, photos, and voice notes are encrypted on your device using **Argon2id + XChaCha20-Poly1305** before anything leaves your PC or phone. The sync server never sees your plaintext or your vault passphrase.

1. Tap **`雲 Sync`** on your first device and create an account + **Vault Passphrase** *(save your one-time Recovery Key offline)*.
2. On your second device (Windows, Linux, or Android), tap **`雲 Sync` → Sign In**, enter the same account and Vault Passphrase.
3. Edits sync automatically in real time over WebSockets. On Android, you can also enable **Fingerprint / Face Quick Unlock** inside the Vault tab.

---

<details>
<summary><strong>For Developers: Architecture &amp; Building from Source</strong></summary>

### Project Layout
- [`crates/sutra-protocol`](crates/sutra-protocol) — Shared wire types, UUIDv7 IDs, Hybrid Logical Clocks (HLC), and encrypted envelope schemas
- [`crates/sutra-core`](crates/sutra-core) — Shared Rust engine (SQLite + FTS5 search, Argon2id + XChaCha20-Poly1305 crypto, HLC LWW sync, Photo-to-ASCII & burn renderer)
- [`crates/sutra-server`](crates/sutra-server) — Lightweight Rust (`axum` + SQLite + WebSocket) zero-knowledge sync relay
- [`crates/sutra-ffi`](crates/sutra-ffi) — Panic-safe C-ABI Rust bridge (`libsutra_ffi.so` / `sutra_ffi.dll`) for Flutter
- [`apps/desktop`](apps/desktop) — Windows & Linux desktop app (Tauri v2 + Svelte 5 + TypeScript)
- [`apps/mobile`](apps/mobile) — Android companion app (Flutter + `dart:ffi` → `sutra-ffi`)

### Run Locally
```bash
# 1. Optional: start local sync server (listens on http://127.0.0.1:8787)
cargo run -p sutra-server

# 2. Desktop dev mode (Windows or Linux)
cd apps/desktop && npm install && npm run tauri dev

# 3. Mobile dev mode (Android device/emulator or Chrome preview)
cd apps/mobile && flutter pub get && flutter run
```

### Run All Tests & Linters
```powershell
.\scripts\check-all.ps1
```

</details>

<details>
<summary><strong>Self-Hosting the Sync Server (Docker / Fly.io / Render)</strong></summary>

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
- **Render:** Connect this repository to Render — it automatically detects [`render.yaml`](render.yaml) and [`Dockerfile`](Dockerfile).

</details>

<details>
<summary><strong>Artwork &amp; Font Credits</strong></summary>

### Public Domain Ukiyo-e Prints (The Metropolitan Museum of Art — Open Access CC0)
- **The Great Wave** (`波`) — Katsushika Hokusai (ca. 1830)
- **Red Fuji at Dawn** (`赤富士`) — Katsushika Hokusai (ca. 1830)
- **Storm Below Fuji** (`白雨`) — Katsushika Hokusai (ca. 1830)
- **Window Cat at Asakusa** (`窓猫`) — Utagawa Hiroshige (1857)
- **Sudden Shower on Bridge** (`夕立`) — Utagawa Hiroshige (1857)
- **Kiso Mountains in Snow** (`木曽雪`) — Utagawa Hiroshige (1857)
- **Cherry & Bullfinches** (`桜鳥`) — Kubo Shunman (19th century)

### Curated Modern Edo & Ink Illustrations
- **Rainy Day & Shiba** (`紫陽花`) — © Kensuke Okazoe (2021)
- **Road to Edo** (`剣道`) — *Vagabond* illustration by Takehiko Inoue
- **Crimson Spider Lily** (`彼岸花`) — `@Wwtemx_design`
- **Shrine of Masks** (`仮面`) — *Onmyōji* fan art by `@末药`
- **Cyan Foxfire Spirit** (`狐火`) — *Onmyōji* fan art by `@白川柏川`
- **Cat in Crimson Silk** (`黒猫`), **Warm Tea in Rain** (`雨茶`), **Blossom Veil** (`花影`) — Curated Edo/ink Pinterest collection (attributed to their respective original artists)

### Bundled Offline Open Font License (OFL) Fonts
`Yuji Boku`, `Kaisei Decol`, `Klee One`, `DotGothic16`, and `Silkscreen`.

</details>
