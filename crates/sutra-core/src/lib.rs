//! `sutra-core` — Shared local-first journal engine for SUTRA (Windows & Android).
//!
//! Responsibilities:
//! - Domain models & multi-emotion blending (`model`)
//! - End-to-end encrypted vault (`crypto`: `Argon2id` + `XChaCha20-Poly1305`)
//! - Local SQLite storage + `FTS5` full-text search & sync outbox (`storage`)
//! - Photo-to-high-render Sumi-ink ASCII engine (`ascii_photo`)
//! - Procedural animated Sumi-e ASCII scene & burn ritual engine (`ascii_scene`)

pub mod ascii_photo;
pub mod ascii_scene;
pub mod crypto;
pub mod model;
pub mod storage;
pub mod sync;

pub use model::BookTheme;

use serde::{Deserialize, Serialize};
use sutra_protocol::PROTOCOL_VERSION;
use thiserror::Error;

/// Core error type surfaced across desktop (Tauri) and mobile (Flutter) bridges.
#[derive(Debug, Error)]
pub enum SutraError {
    #[error("validation error: {0}")]
    Validation(String),

    #[error("storage error: {0}")]
    Storage(String),

    #[error("cryptography error: {0}")]
    Crypto(String),

    #[error("sync error: {0}")]
    Sync(String),
}

pub type SutraResult<T> = Result<T, SutraError>;

/// Diagnostic snapshot returned by `sutra-core` to verify client-to-Rust connectivity.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CoreStatus {
    pub app_name: String,
    pub core_version: String,
    pub protocol_version: u32,
    pub default_theme: BookTheme,
    pub available_themes: Vec<BookTheme>,
}

/// Returns the current engine status and supported book themes.
#[must_use]
pub fn core_status() -> CoreStatus {
    CoreStatus {
        app_name: "SUTRA".to_string(),
        core_version: env!("CARGO_PKG_VERSION").to_string(),
        protocol_version: PROTOCOL_VERSION,
        default_theme: BookTheme::WashiInk,
        available_themes: vec![
            BookTheme::WashiInk,
            BookTheme::MidnightObsidian,
            BookTheme::IndigoSilk,
            BookTheme::BambooScroll,
        ],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn core_status_reports_sutra_and_all_themes() {
        let status = core_status();
        assert_eq!(status.app_name, "SUTRA");
        assert_eq!(status.protocol_version, PROTOCOL_VERSION);
        assert_eq!(status.default_theme, BookTheme::WashiInk);
        assert_eq!(status.available_themes.len(), 4);
    }

    #[test]
    fn book_theme_serializes_as_snake_case() {
        let json = serde_json::to_string(&BookTheme::WashiInk).expect("serialize theme");
        assert_eq!(json, "\"washi_ink\"");
    }
}
