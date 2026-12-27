//! End-to-end encrypted sync engine bridging `JournalStore` and `sutra-protocol`.
//!
//! Every local mutation in `sync_outbox` is sealed inside an `XChaCha20-Poly1305`
//! `EncryptedEnvelope` whose authenticated associated data (AAD) binds the envelope's
//! `op_id`, `record_id`, `device_id`, and HLC coordinates. Remote envelopes from peer
//! devices are decrypted, verified, and merged via Last-Write-Wins HLC ordering.

use crate::{
    crypto::{CiphertextBlob, VaultSession},
    storage::{JournalStore, OutboxMutation},
    SutraError, SutraResult,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sutra_protocol::{DeviceId, EncryptedEnvelope, SequencedEnvelope};
use uuid::Uuid;

const META_DEVICE_ID: &str = "sync_device_id";
const META_CURSOR_SEQ: &str = "sync_cursor_seq";

/// Plaintext payload sealed inside an `EncryptedEnvelope.ciphertext`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SyncPayload {
    pub record_kind: String,
    pub record_id: Uuid,
    pub payload_json: String,
}

/// Summary returned after applying a batch of pulled remote envelopes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct SyncApplyStats {
    pub received: usize,
    pub applied: usize,
    pub skipped_self: usize,
    pub skipped_stale: usize,
    pub new_cursor_seq: i64,
}

fn envelope_aad(
    op_id: Uuid,
    record_id: Uuid,
    device_id: DeviceId,
    hlc_ms: i64,
    hlc_counter: u32,
) -> Vec<u8> {
    format!(
        "sutra:v1:env:{op_id}:{record_id}:{}:{hlc_ms}:{hlc_counter}",
        device_id.0
    )
    .into_bytes()
}

/// Loads or initializes this device's persistent `DeviceId` in `vault_meta`.
pub fn get_or_create_device_id(store: &mut JournalStore) -> SutraResult<DeviceId> {
    if let Some(raw) = store.get_meta(META_DEVICE_ID)? {
        if let Ok(uuid) = Uuid::parse_str(&raw) {
            return Ok(DeviceId(uuid));
        }
    }
    let id = DeviceId::new();
    store.set_meta(META_DEVICE_ID, &id.0.to_string())?;
    Ok(id)
}

/// Persists an explicit `DeviceId` (e.g., returned by `sutra-server` on register/login).
pub fn save_device_id(store: &mut JournalStore, device_id: DeviceId) -> SutraResult<()> {
    store.set_meta(META_DEVICE_ID, &device_id.0.to_string())
}

/// Reads the last applied remote server sequence cursor (defaults to 0).
pub fn get_sync_cursor(store: &JournalStore) -> SutraResult<i64> {
    match store.get_meta(META_CURSOR_SEQ)? {
        None => Ok(0),
        Some(raw) => raw
            .parse::<i64>()
            .map_err(|e| SutraError::Sync(format!("corrupt sync cursor: {e}"))),
    }
}

/// Persists the latest applied remote server sequence cursor.
pub fn save_sync_cursor(store: &mut JournalStore, seq: i64) -> SutraResult<()> {
    store.set_meta(META_CURSOR_SEQ, &seq.to_string())
}

/// Seals a single local `OutboxMutation` into an authenticated zero-knowledge `EncryptedEnvelope`.
pub fn seal_outbox_mutation(
    vault: &VaultSession,
    device_id: DeviceId,
    mutation: &OutboxMutation,
) -> SutraResult<EncryptedEnvelope> {
    let payload = SyncPayload {
        record_kind: mutation.record_kind.clone(),
        record_id: mutation.record_id,
        payload_json: mutation.payload_json.clone(),
    };
    let aad = envelope_aad(
        mutation.op_id,
        mutation.record_id,
        device_id,
        mutation.hlc_ms,
        mutation.hlc_counter,
    );
    let blob = vault.encrypt_json(&aad, &payload)?;
    Ok(EncryptedEnvelope {
        op_id: mutation.op_id,
        record_id: mutation.record_id,
        device_id,
        hlc_ms: mutation.hlc_ms,
        hlc_counter: mutation.hlc_counter,
        nonce: blob.nonce,
        ciphertext: blob.ciphertext,
    })
}

/// Verifies AAD and decrypts a remote `EncryptedEnvelope` back into a `SyncPayload`.
pub fn open_remote_envelope(
    vault: &VaultSession,
    envelope: &EncryptedEnvelope,
) -> SutraResult<SyncPayload> {
    let aad = envelope_aad(
        envelope.op_id,
        envelope.record_id,
        envelope.device_id,
        envelope.hlc_ms,
        envelope.hlc_counter,
    );
    let blob = CiphertextBlob {
        nonce: envelope.nonce,
        ciphertext: envelope.ciphertext.clone(),
    };
    vault.decrypt_json(&aad, &blob)
}

/// Encrypts up to `limit` pending local outbox mutations ready to push to `sutra-server`.
pub fn prepare_sync_push(
    store: &JournalStore,
    vault: &VaultSession,
    device_id: DeviceId,
    limit: usize,
) -> SutraResult<Vec<EncryptedEnvelope>> {
    let pending = store.list_pending_outbox(limit)?;
    let mut envelopes = Vec::with_capacity(pending.len());
    for mutation in &pending {
        envelopes.push(seal_outbox_mutation(vault, device_id, mutation)?);
    }
    Ok(envelopes)
}

/// Decrypts and applies a batch of remote `SequencedEnvelope`s from `sutra-server`.
pub fn apply_pulled_envelopes(
    store: &mut JournalStore,
    vault: &VaultSession,
    local_device_id: DeviceId,
    pulled: &[SequencedEnvelope],
    now: DateTime<Utc>,
) -> SutraResult<SyncApplyStats> {
    let mut cursor = get_sync_cursor(store)?;
    let mut stats = SyncApplyStats {
        received: pulled.len(),
        new_cursor_seq: cursor,
        ..SyncApplyStats::default()
    };

    for item in pulled {
        if item.envelope.device_id == local_device_id {
            stats.skipped_self += 1;
            if item.seq > cursor {
                cursor = item.seq;
                save_sync_cursor(store, cursor)?;
            }
            continue;
        }
        let payload = open_remote_envelope(vault, &item.envelope)?;
        if payload.record_id != item.envelope.record_id {
            return Err(SutraError::Sync(
                "decrypted sync payload record_id does not match authenticated envelope record_id"
                    .to_string(),
            ));
        }
        let origin_device = item.envelope.device_id.0.to_string();
        let applied = store.apply_remote_mutation(
            &payload.record_kind,
            payload.record_id,
            &origin_device,
            item.envelope.hlc_ms,
            item.envelope.hlc_counter,
            &payload.payload_json,
            now,
        )?;
        if applied {
            stats.applied += 1;
        } else {
            stats.skipped_stale += 1;
        }
        if item.seq > cursor {
            cursor = item.seq;
            save_sync_cursor(store, cursor)?;
        }
    }

    stats.new_cursor_seq = cursor;
    Ok(stats)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        crypto::{KdfParams, VaultHeader},
        model::{
            Attachment, AttachmentKind, Book, BookTheme, CoverFabric, SpreadEntry, SpreadSide,
        },
    };
    use chrono::NaiveDate;

    #[test]
    fn two_devices_sync_encrypted_books_spreads_edits_and_attachments_end_to_end() {
        let now = Utc::now();

        // Device A initializes a vault with a passphrase
        let (header, _recovery, vault_a) =
            VaultHeader::create("edo-autumn-lantern-pass", KdfParams::FAST_TEST)
                .expect("create vault");
        let mut store_a = JournalStore::open_in_memory().expect("store A");
        store_a.save_vault_header(&header).expect("save header A");
        let dev_a = get_or_create_device_id(&mut store_a).expect("dev A");

        // Device A writes a book, spread, and photo attachment
        let book = Book::new(
            "Traveler Chronicle",
            "Notes Between Devices",
            BookTheme::WashiInk,
            CoverFabric::IndigoCloth,
        )
        .expect("book");
        store_a.upsert_book(&book).expect("upsert book");

        let mut entry = SpreadEntry::new(book.id, NaiveDate::from_ymd_opt(2026, 12, 25).unwrap());
        entry.title = "Tea Under the Moonlit Shoji".to_string();
        entry.day_narrative =
            "Written on Windows Desktop, synced encrypted to Android.".to_string();
        entry.truth_narrative = "Zero-knowledge ciphertext all the way.".to_string();
        store_a.upsert_entry(&entry, now).expect("upsert entry");

        let att = Attachment {
            id: Uuid::now_v7(),
            entry_id: entry.id,
            kind: AttachmentKind::MarginNote,
            side: SpreadSide::LeftDay,
            title: "ochre".to_string(),
            ascii_payload: Some("Remember to pick up roasted hojicha.".to_string()),
            blob_ref: None,
            duration_ms: None,
            created_at: now,
        };
        store_a.add_attachment(&att).expect("add attachment");

        // Device A seals outbox into encrypted envelopes
        let envelopes_a = prepare_sync_push(&store_a, &vault_a, dev_a, 100).expect("prepare push");
        assert_eq!(envelopes_a.len(), 3);

        // Zero-knowledge check: no plaintext appears inside any ciphertext!
        for env in &envelopes_a {
            let ct_str = String::from_utf8_lossy(&env.ciphertext);
            assert!(!ct_str.contains("Traveler Chronicle"));
            assert!(!ct_str.contains("Moonlit Shoji"));
            assert!(!ct_str.contains("hojicha"));
        }

        let op_ids: Vec<Uuid> = envelopes_a.iter().map(|e| e.op_id).collect();
        store_a.mark_outbox_synced(&op_ids).expect("mark synced");
        assert_eq!(store_a.pending_outbox_count().expect("pending"), 0);

        // Server sequences Device A's envelopes
        let sequenced_from_a: Vec<SequencedEnvelope> = envelopes_a
            .into_iter()
            .enumerate()
            .map(|(i, envelope)| SequencedEnvelope {
                seq: i64::try_from(i + 1).unwrap(),
                envelope,
            })
            .collect();

        // Device B (Android) unlocks the SAME VaultHeader with the SAME passphrase
        let vault_b = header
            .unlock_with_passphrase("edo-autumn-lantern-pass")
            .expect("unlock B");
        let mut store_b = JournalStore::open_in_memory().expect("store B");
        let dev_b = get_or_create_device_id(&mut store_b).expect("dev B");
        assert_ne!(dev_a, dev_b);

        let stats_b = apply_pulled_envelopes(&mut store_b, &vault_b, dev_b, &sequenced_from_a, now)
            .expect("apply on B");
        assert_eq!(stats_b.applied, 3);
        assert_eq!(stats_b.new_cursor_seq, 3);

        // Device B now has the exact book, entry, FTS5 search hit, and attachment!
        let books_b = store_b.list_books(false).expect("list books B");
        assert_eq!(books_b.len(), 1);
        assert_eq!(books_b[0].title, "Traveler Chronicle");

        let hits_b = store_b
            .search_entries("Windows Desktop", Some(book.id), 10, now)
            .expect("search B");
        assert_eq!(hits_b.len(), 1);
        assert_eq!(hits_b[0].title, "Tea Under the Moonlit Shoji");

        let atts_b = store_b.list_attachments(entry.id).expect("atts B");
        assert_eq!(atts_b.len(), 1);
        assert_eq!(
            atts_b[0].ascii_payload.as_deref(),
            Some("Remember to pick up roasted hojicha.")
        );

        // Device B edits the spread -> pushes back -> Device A pulls and sees Device B's edit!
        let mut edited = store_b
            .get_entry(entry.id, now)
            .expect("get entry B")
            .expect("entry exists");
        edited.truth_narrative = "Edited on Android phone and synced right back!".to_string();
        edited.version += 1;
        store_b.upsert_entry(&edited, now).expect("save edit B");

        let envelopes_b = prepare_sync_push(&store_b, &vault_b, dev_b, 50).expect("push B");
        assert_eq!(envelopes_b.len(), 1);
        let sequenced_from_b = vec![SequencedEnvelope {
            seq: 4,
            envelope: envelopes_b[0].clone(),
        }];

        let stats_a = apply_pulled_envelopes(&mut store_a, &vault_a, dev_a, &sequenced_from_b, now)
            .expect("apply on A");
        assert_eq!(stats_a.applied, 1);

        let final_a = store_a
            .get_entry(entry.id, now)
            .expect("get entry A")
            .expect("entry exists on A");
        assert_eq!(
            final_a.truth_narrative,
            "Edited on Android phone and synced right back!"
        );
    }
}
