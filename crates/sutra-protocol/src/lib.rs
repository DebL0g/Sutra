//! Shared wire protocol, identity types, and encrypted envelope definitions
//! used by both `sutra-core` (clients) and `sutra-server` (zero-knowledge sync server).

use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Protocol schema version negotiated between SUTRA clients and sync servers.
pub const PROTOCOL_VERSION: u32 = 1;

/// Strongly-typed identifier for a physical journal book.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct BookId(pub Uuid);

impl BookId {
    /// Generates a time-ordered `UUIDv7` for a new book.
    #[must_use]
    pub fn new() -> Self {
        Self(Uuid::now_v7())
    }
}

impl Default for BookId {
    fn default() -> Self {
        Self::new()
    }
}

/// Strongly-typed identifier for a journal entry / daily spread.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct EntryId(pub Uuid);

impl EntryId {
    /// Generates a time-ordered `UUIDv7` for a new entry.
    #[must_use]
    pub fn new() -> Self {
        Self(Uuid::now_v7())
    }
}

impl Default for EntryId {
    fn default() -> Self {
        Self::new()
    }
}

/// Strongly-typed identifier for a client device participating in sync.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct DeviceId(pub Uuid);

impl DeviceId {
    /// Generates a time-ordered `UUIDv7` for a new device.
    #[must_use]
    pub fn new() -> Self {
        Self(Uuid::now_v7())
    }
}

impl Default for DeviceId {
    fn default() -> Self {
        Self::new()
    }
}

/// Zero-knowledge encrypted operation envelope exchanged with `sutra-server`.
///
/// The sync server stores and routes this envelope without ever inspecting plaintext.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EncryptedEnvelope {
    /// Monotonically ordered operation identifier (`UUIDv7`).
    pub op_id: Uuid,
    /// Opaque record identifier this operation mutates.
    pub record_id: Uuid,
    /// Origin device identifier.
    pub device_id: DeviceId,
    /// Hybrid logical clock physical timestamp in Unix milliseconds.
    pub hlc_ms: i64,
    /// Hybrid logical clock logical counter for same-millisecond ordering.
    pub hlc_counter: u32,
    /// 24-byte `XChaCha20-Poly1305` nonce.
    pub nonce: [u8; 24],
    /// Authenticated ciphertext payload (includes Poly1305 tag).
    pub ciphertext: Vec<u8>,
}

/// Health response returned by `sutra-server`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ServerHealth {
    pub service: String,
    pub version: String,
    pub protocol_version: u32,
    pub status: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_unique_and_roundtrip_json() {
        let a = BookId::new();
        let b = BookId::new();
        assert_ne!(a, b);

        let json = serde_json::to_string(&a).expect("serialize BookId");
        let parsed: BookId = serde_json::from_str(&json).expect("deserialize BookId");
        assert_eq!(a, parsed);
    }

    #[test]
    fn encrypted_envelope_roundtrips_json() {
        let env = EncryptedEnvelope {
            op_id: Uuid::now_v7(),
            record_id: Uuid::now_v7(),
            device_id: DeviceId::new(),
            hlc_ms: 1_766_570_000_000,
            hlc_counter: 1,
            nonce: [7u8; 24],
            ciphertext: vec![1, 2, 3, 4, 5],
        };

        let json = serde_json::to_string(&env).expect("serialize envelope");
        let decoded: EncryptedEnvelope = serde_json::from_str(&json).expect("deserialize envelope");
        assert_eq!(env, decoded);
    }
}
