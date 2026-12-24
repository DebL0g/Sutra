# SUTRA (सूत्र / 経)

> A silk-bound Edo / ancient Chinese ink journal with GPU-rendered Sumi-e ASCII art, local-first SQLite storage, and zero-knowledge end-to-end encrypted sync.

## Architecture

- [`crates/sutra-protocol`](crates/sutra-protocol) — Shared wire types, IDs, HLC clocks, and E2EE envelope schema
- [`crates/sutra-core`](crates/sutra-core) — Shared Rust engine (SQLite + FTS5, Argon2id + XChaCha20-Poly1305 vault, sync state machine, Photo-to-ASCII & Sumi-e ASCII engines)
- [`crates/sutra-server`](crates/sutra-server) — Lightweight Rust (`axum`) zero-knowledge sync server
- [`apps/desktop`](apps/desktop) — Stage 1: Windows floating physical book (Tauri v2 + Svelte 5 + TypeScript + WebGL2/GLSL)
- `apps/mobile` — Stage 2: Android 120fps touch book (Flutter + `flutter_rust_bridge` -> `sutra-core`)

## Verification Suite

Run every type-check, linter, unit test, and build gate from the repo root:

```powershell
.\scripts\check-all.ps1
```
