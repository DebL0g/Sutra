//! `sutra-core` — Shared local-first journal engine for SUTRA (Windows & Android).
//!
//! Responsibilities (built incrementally across Milestones 1–4):
//! - Local SQLite storage + FTS5 full-text search
//! - End-to-end encrypted vault (`Argon2id` + `XChaCha20-Poly1305`)
//! - Local-first delta sync & conflict merging
//! - Photo-to-ASCII & procedural Sumi-e ASCII scene generation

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

/// Paper & binding themes inspired by Edo Japanese and ancient Chinese ink books.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BookTheme {
    /// Warm handmade Washi / Xuan rice paper with charcoal Sumi ink and vermilion seals.
    WashiInk,
    /// Dark charcoal pages with bone-white & warm amber ink for late-night writing.
    MidnightObsidian,
    /// Deep indigo silk cover with cool moonlit paper and slate ink.
    IndigoSilk,
    /// Warm bamboo parchment with sepia-brown brushwork.
    BambooScroll,
}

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
