# SUTRA (सूत्र / 経) — Architecture & Milestone Blueprint

## Vision
A lightweight, local-first, end-to-end encrypted physical journal inspired by Edo-period Japanese (*Fukurotoji*) and ancient Chinese (*Xianzhuang*) thread-bound ink books, fused with GPU-accelerated, high-render animated Sumi-e ASCII art.

## System Topology
- **Shared Rust Core (`crates/sutra-core`)**: Local SQLite + FTS5 search, Argon2id + XChaCha20-Poly1305 E2EE vault, Hybrid Logical Clock delta sync engine, Photo-to-ASCII engine, and procedural Sumi-e ASCII scene generator.
- **Shared Protocol (`crates/sutra-protocol`)**: Wire types, UUIDv7 strongly-typed IDs, encrypted operation envelopes, and server health/sync schemas.
- **Rust Sync Server (`crates/sutra-server`)**: Axum zero-knowledge sync server with WebSocket live updates and cursor-based delta catch-up.
- **Windows Desktop (`apps/desktop`)**: Stage 1 — Tauri v2 + Svelte 5 + TypeScript + WebGL2/GLSL shaders. Frameless transparent floating book window.
- **Android Mobile (`apps/mobile`)**: Stage 2 — Flutter (Impeller 120fps) wired to `sutra-core` via `flutter_rust_bridge`.

## Milestones
0. **Milestone 0 — Environment & Monorepo Foundation**
1. **Milestone 1 — `sutra-core` Engine (SQLite, E2EE Crypto, ASCII Engines, Full Rust Tests)**
2. **Milestone 2 — Living Edo Book Shell (Frameless Floating Book, Cover Open, GPU Page Curl, Sumi-e ASCII Canvas, Wooden Shelf)**
3. **Milestone 3 — Full Expressive Toolkit (2-Page Spread, Multi-Emotion Blender, Photo→ASCII Polaroids, Voice Memos + ASCII Waveform, Doodle Pad, Vermilion Stamps, Burn Ritual, Time-Capsule Seal, Optional Soundscape)**
4. **Milestone 4 — `sutra-server` & Live E2EE Multi-Device Sync**
5. **Milestone 5 (Stage 2) — Android Flutter App & Windows ↔ Android Live Sync Verification**
