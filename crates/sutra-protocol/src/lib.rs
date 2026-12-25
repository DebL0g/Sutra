//! Shared wire protocol, identity types, and encrypted envelope definitions
//! used by `sutra-core` (clients), `sutra-desktop`, `apps/mobile`, and `sutra-server`
//! (zero-knowledge E2EE sync server).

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

/// Server-assigned monotonic sequence wrapper around an `EncryptedEnvelope`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SequencedEnvelope {
    pub seq: i64,
    pub envelope: EncryptedEnvelope,
}

/// Account registration payload for `POST /v1/auth/register`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuthRegisterRequest {
    pub account_handle: String,
    pub password: String,
    pub device_name: String,
}

/// Account login payload for `POST /v1/auth/login`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuthLoginRequest {
    pub account_handle: String,
    pub password: String,
    pub device_name: String,
}

/// Authenticated session response returned after register or login.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuthSessionResponse {
    pub account_id: Uuid,
    pub account_handle: String,
    pub device_id: DeviceId,
    pub access_token: String,
    pub has_vault_header: bool,
}

/// Zero-knowledge `VaultHeader` upload payload (`PUT /v1/vault/header`).
///
/// Contains only KDF parameters, random salt, and wrapped master key bytes—never plaintext keys.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VaultHeaderPayload {
    pub vault_header_json: String,
}

/// Response returned by `GET /v1/vault/header`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VaultHeaderResponse {
    pub vault_header_json: Option<String>,
}

/// Batch encrypted push payload (`POST /v1/sync/push`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SyncPushRequest {
    pub envelopes: Vec<EncryptedEnvelope>,
}

/// Acknowledgment returned by `POST /v1/sync/push`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SyncPushResponse {
    pub accepted_op_ids: Vec<Uuid>,
    pub latest_seq: i64,
}

/// Delta pull response returned by `GET /v1/sync/pull?after_seq=...`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SyncPullResponse {
    pub envelopes: Vec<SequencedEnvelope>,
    pub latest_seq: i64,
    pub has_more: bool,
}

/// Real-time wake-up broadcast over `GET /v1/sync/ws` so peer devices pull immediately.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SyncRealtimeNotice {
    pub account_id: Uuid,
    pub latest_seq: i64,
    pub origin_device_id: DeviceId,
}

/// Structured API error body returned by `sutra-server`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ApiErrorBody {
    pub error: String,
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

    #[test]
    fn sync_push_pull_contracts_roundtrip_json() {
        let env = EncryptedEnvelope {
            op_id: Uuid::now_v7(),
            record_id: Uuid::now_v7(),
            device_id: DeviceId::new(),
            hlc_ms: 1_766_570_000_123,
            hlc_counter: 2,
            nonce: [9u8; 24],
            ciphertext: vec![42, 43, 44],
        };
        let push = SyncPushRequest {
            envelopes: vec![env.clone()],
        };
        let pull = SyncPullResponse {
            envelopes: vec![SequencedEnvelope {
                seq: 1,
                envelope: env,
            }],
            latest_seq: 1,
            has_more: false,
        };
        let p_json = serde_json::to_string(&push).expect("serialize push");
        let q_json = serde_json::to_string(&pull).expect("serialize pull");
        assert_eq!(
            serde_json::from_str::<SyncPushRequest>(&p_json).expect("deserialize push"),
            push
        );
        assert_eq!(
            serde_json::from_str::<SyncPullResponse>(&q_json).expect("deserialize pull"),
            pull
        );
    }
}
