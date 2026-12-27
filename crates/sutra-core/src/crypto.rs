//! Zero-knowledge end-to-end encryption vault for SUTRA.
//!
//! Cryptographic primitives:
//! - Key derivation: `Argon2id` (memory-hard password KDF)
//! - Authenticated encryption: `XChaCha20-Poly1305` (256-bit keys, 192-bit random nonces)
//! - Key hygiene: `zeroize` wipes sensitive key bytes from RAM on drop
//! - Recovery key: 256-bit random key formatted in checksummed `SUTRA-XXXX-...` groups

use crate::{SutraError, SutraResult};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chacha20poly1305::{
    aead::{Aead, KeyInit, Payload},
    XChaCha20Poly1305, XNonce,
};
use rand::{rngs::OsRng, RngCore};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;
use zeroize::{Zeroize, ZeroizeOnDrop, Zeroizing};

/// Vault cryptographic envelope format version.
pub const VAULT_FORMAT_VERSION: u32 = 1;

const MASTER_KEY_LEN: usize = 32;
const NONCE_LEN: usize = 24;
const SALT_LEN: usize = 16;
const RECOVERY_PREFIX: &str = "SUTRA";

/// Configurable `Argon2id` parameters stored alongside the vault header.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct KdfParams {
    /// Memory cost in KiB (production default: 65,536 KiB = 64 MiB).
    pub memory_kib: u32,
    /// Time cost / iterations (production default: 3).
    pub iterations: u32,
    /// Degree of parallelism (production default: 1).
    pub parallelism: u32,
}

impl KdfParams {
    /// OWASP-aligned strong defaults for real user vaults (64 MiB, 3 iterations, 1 lane).
    pub const PRODUCTION: Self = Self {
        memory_kib: 65_536,
        iterations: 3,
        parallelism: 1,
    };

    /// Fast parameters for high-volume unit/integration tests only.
    #[cfg(test)]
    pub const FAST_TEST: Self = Self {
        memory_kib: 1_024,
        iterations: 1,
        parallelism: 1,
    };

    fn into_argon2(self) -> SutraResult<Argon2<'static>> {
        #[cfg(test)]
        const MIN_MEMORY_KIB: u32 = 1_024;
        #[cfg(not(test))]
        const MIN_MEMORY_KIB: u32 = 16_384;
        const MAX_MEMORY_KIB: u32 = 262_144;
        const MAX_ITERATIONS: u32 = 16;
        const MAX_PARALLELISM: u32 = 8;

        if !(MIN_MEMORY_KIB..=MAX_MEMORY_KIB).contains(&self.memory_kib)
            || !(1..=MAX_ITERATIONS).contains(&self.iterations)
            || !(1..=MAX_PARALLELISM).contains(&self.parallelism)
        {
            return Err(SutraError::Crypto(format!(
                "Argon2id params out of safe bounds (memory_kib={}, iterations={}, parallelism={})",
                self.memory_kib, self.iterations, self.parallelism
            )));
        }
        let params = Params::new(
            self.memory_kib,
            self.iterations,
            self.parallelism,
            Some(MASTER_KEY_LEN),
        )
        .map_err(|err| SutraError::Crypto(format!("invalid Argon2id params: {err}")))?;
        Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
    }
}

/// Authenticated `XChaCha20-Poly1305` ciphertext paired with its 24-byte nonce.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CiphertextBlob {
    pub nonce: [u8; NONCE_LEN],
    pub ciphertext: Vec<u8>,
}

impl CiphertextBlob {
    /// Encodes ciphertext bytes to Base64 for compact JSON or transport inspection.
    #[must_use]
    pub fn ciphertext_base64(&self) -> String {
        BASE64.encode(&self.ciphertext)
    }
}

/// 256-bit secret key that automatically wipes its memory on drop.
#[derive(Zeroize, ZeroizeOnDrop)]
struct SecretKey([u8; MASTER_KEY_LEN]);

impl SecretKey {
    fn random() -> Self {
        let mut bytes = [0u8; MASTER_KEY_LEN];
        OsRng.fill_bytes(&mut bytes);
        Self(bytes)
    }

    fn from_bytes(bytes: [u8; MASTER_KEY_LEN]) -> Self {
        Self(bytes)
    }

    fn as_bytes(&self) -> &[u8; MASTER_KEY_LEN] {
        &self.0
    }
}

/// Printable, checksummed recovery key shown once at vault creation.
///
/// Format: `SUTRA-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-CCCC`
/// (16 uppercase hex groups = 32 raw bytes + 4 hex checksum chars).
#[derive(Clone, Zeroize, ZeroizeOnDrop)]
pub struct RecoveryKey {
    formatted: String,
}

impl RecoveryKey {
    /// Formats a 256-bit raw recovery key with a SHA-256 16-bit checksum.
    fn from_raw(raw: &[u8; MASTER_KEY_LEN]) -> Self {
        let checksum = recovery_checksum(raw);
        let mut combined = Zeroizing::new([0u8; MASTER_KEY_LEN + 2]);
        combined[..MASTER_KEY_LEN].copy_from_slice(raw);
        combined[MASTER_KEY_LEN..].copy_from_slice(&checksum);

        let hex = Zeroizing::new(encode_upper_hex(&combined[..]));
        let mut formatted = String::with_capacity(RECOVERY_PREFIX.len() + hex.len() + 17);
        formatted.push_str(RECOVERY_PREFIX);
        for chunk in hex.as_bytes().chunks(4) {
            formatted.push('-');
            formatted.push_str(std::str::from_utf8(chunk).expect("hex is valid ASCII"));
        }
        Self { formatted }
    }

    /// Returns the printable recovery code for backup by the user.
    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.formatted
    }

    /// Parses and validates a user-entered recovery key (case-insensitive, ignores spaces/hyphens).
    fn parse_raw(input: &str) -> SutraResult<SecretKey> {
        let trimmed = Zeroizing::new(input.trim().to_ascii_uppercase());
        let without_prefix = trimmed
            .strip_prefix("SUTRA")
            .ok_or_else(|| SutraError::Crypto("recovery key must start with SUTRA-".to_string()))?;

        let hex_only = Zeroizing::new(
            without_prefix
                .chars()
                .filter(|ch| *ch != '-' && !ch.is_whitespace())
                .collect::<String>(),
        );

        if hex_only.len() != (MASTER_KEY_LEN + 2) * 2 {
            return Err(SutraError::Crypto(
                "recovery key length is invalid".to_string(),
            ));
        }

        let bytes = Zeroizing::new(decode_hex(&hex_only)?);
        let mut raw = Zeroizing::new([0u8; MASTER_KEY_LEN]);
        raw.copy_from_slice(&bytes[..MASTER_KEY_LEN]);
        let expected_checksum = recovery_checksum(&raw);
        if bytes[MASTER_KEY_LEN..] != expected_checksum {
            return Err(SutraError::Crypto(
                "recovery key checksum mismatch (check for a typo)".to_string(),
            ));
        }

        Ok(SecretKey::from_bytes(*raw))
    }
}

/// Publicly storable vault metadata; contains zero plaintext secrets.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VaultHeader {
    pub version: u32,
    pub vault_id: Uuid,
    pub passphrase_salt: [u8; SALT_LEN],
    pub kdf_params: KdfParams,
    pub wrapped_master_by_passphrase: CiphertextBlob,
    pub wrapped_master_by_recovery: CiphertextBlob,
}

/// Unlocked in-memory E2EE session holding the active 256-bit Master Vault Key.
///
/// Dropping `VaultSession` automatically zeroizes the key material in RAM.
pub struct VaultSession {
    vault_id: Uuid,
    master_key: SecretKey,
}

impl VaultHeader {
    /// Creates a brand-new E2EE vault protected by both `passphrase` and a generated `RecoveryKey`.
    pub fn create(
        passphrase: &str,
        kdf_params: KdfParams,
    ) -> SutraResult<(Self, RecoveryKey, VaultSession)> {
        validate_passphrase(passphrase)?;

        let vault_id = Uuid::now_v7();
        let master_key = SecretKey::random();
        let recovery_raw = SecretKey::random();
        let recovery_key = RecoveryKey::from_raw(recovery_raw.as_bytes());

        let mut passphrase_salt = [0u8; SALT_LEN];
        OsRng.fill_bytes(&mut passphrase_salt);

        let passphrase_kek = derive_passphrase_key(passphrase, &passphrase_salt, kdf_params)?;
        let wrap_aad_pass = wrap_aad(vault_id, "passphrase");
        let wrap_aad_rec = wrap_aad(vault_id, "recovery");

        let wrapped_master_by_passphrase =
            encrypt_raw(&passphrase_kek, &wrap_aad_pass, master_key.as_bytes())?;
        let wrapped_master_by_recovery =
            encrypt_raw(&recovery_raw, &wrap_aad_rec, master_key.as_bytes())?;

        let header = Self {
            version: VAULT_FORMAT_VERSION,
            vault_id,
            passphrase_salt,
            kdf_params,
            wrapped_master_by_passphrase,
            wrapped_master_by_recovery,
        };

        let session = VaultSession {
            vault_id,
            master_key,
        };

        Ok((header, recovery_key, session))
    }

    /// Unlocks the vault using the user's passphrase.
    pub fn unlock_with_passphrase(&self, passphrase: &str) -> SutraResult<VaultSession> {
        if self.version != VAULT_FORMAT_VERSION {
            return Err(SutraError::Crypto(format!(
                "unsupported vault format version: {}",
                self.version
            )));
        }
        let kek = derive_passphrase_key(passphrase, &self.passphrase_salt, self.kdf_params)?;
        let aad = wrap_aad(self.vault_id, "passphrase");
        let unwrapped = Zeroizing::new(
            decrypt_raw(&kek, &aad, &self.wrapped_master_by_passphrase)
                .map_err(|_| SutraError::Crypto("invalid vault passphrase".to_string()))?,
        );

        let master_key = bytes_to_secret_key(&unwrapped)?;
        Ok(VaultSession {
            vault_id: self.vault_id,
            master_key,
        })
    }

    /// Unlocks the vault using the printable `RecoveryKey` (e.g. if passphrase was forgotten).
    pub fn unlock_with_recovery_key(&self, recovery_key_input: &str) -> SutraResult<VaultSession> {
        if self.version != VAULT_FORMAT_VERSION {
            return Err(SutraError::Crypto(format!(
                "unsupported vault format version: {}",
                self.version
            )));
        }
        let recovery_kek = RecoveryKey::parse_raw(recovery_key_input)?;
        let aad = wrap_aad(self.vault_id, "recovery");
        let unwrapped = Zeroizing::new(
            decrypt_raw(&recovery_kek, &aad, &self.wrapped_master_by_recovery).map_err(|_| {
                SutraError::Crypto("recovery key does not match this vault".to_string())
            })?,
        );

        let master_key = bytes_to_secret_key(&unwrapped)?;
        Ok(VaultSession {
            vault_id: self.vault_id,
            master_key,
        })
    }
}

impl VaultSession {
    /// Returns the vault's unique identifier.
    #[must_use]
    pub const fn vault_id(&self) -> Uuid {
        self.vault_id
    }

    /// Encrypts arbitrary bytes with `XChaCha20-Poly1305` and authenticated associated data (`aad`).
    pub fn encrypt_bytes(&self, aad: &[u8], plaintext: &[u8]) -> SutraResult<CiphertextBlob> {
        encrypt_raw(&self.master_key, aad, plaintext)
    }

    /// Decrypts and authenticates ciphertext using the exact matching `aad`.
    pub fn decrypt_bytes(&self, aad: &[u8], blob: &CiphertextBlob) -> SutraResult<Vec<u8>> {
        decrypt_raw(&self.master_key, aad, blob)
    }

    /// Serializes a value to JSON and encrypts it under the vault's master key.
    pub fn encrypt_json<T: Serialize>(&self, aad: &[u8], value: &T) -> SutraResult<CiphertextBlob> {
        let mut plaintext = serde_json::to_vec(value)
            .map_err(|err| SutraError::Crypto(format!("json encode failed: {err}")))?;
        let encrypted = self.encrypt_bytes(aad, &plaintext);
        plaintext.zeroize();
        encrypted
    }

    /// Decrypts a JSON ciphertext blob and deserializes it into `T`.
    pub fn decrypt_json<T: DeserializeOwned>(
        &self,
        aad: &[u8],
        blob: &CiphertextBlob,
    ) -> SutraResult<T> {
        let mut plaintext = self.decrypt_bytes(aad, blob)?;
        let parsed = serde_json::from_slice(&plaintext)
            .map_err(|err| SutraError::Crypto(format!("json decode failed: {err}")));
        plaintext.zeroize();
        parsed
    }

    /// Re-wraps the existing master key under a new passphrase without re-encrypting entries.
    pub fn rotate_passphrase(
        &self,
        header: &VaultHeader,
        new_passphrase: &str,
        new_kdf_params: KdfParams,
    ) -> SutraResult<VaultHeader> {
        if header.vault_id != self.vault_id {
            return Err(SutraError::Crypto(
                "cannot rotate passphrase for a different vault".to_string(),
            ));
        }
        validate_passphrase(new_passphrase)?;

        let mut new_salt = [0u8; SALT_LEN];
        OsRng.fill_bytes(&mut new_salt);

        let new_kek = derive_passphrase_key(new_passphrase, &new_salt, new_kdf_params)?;
        let aad = wrap_aad(self.vault_id, "passphrase");
        let wrapped = encrypt_raw(&new_kek, &aad, self.master_key.as_bytes())?;

        Ok(VaultHeader {
            version: header.version,
            vault_id: header.vault_id,
            passphrase_salt: new_salt,
            kdf_params: new_kdf_params,
            wrapped_master_by_passphrase: wrapped,
            wrapped_master_by_recovery: header.wrapped_master_by_recovery.clone(),
        })
    }
}

fn validate_passphrase(passphrase: &str) -> SutraResult<()> {
    if passphrase.chars().count() < 8 {
        return Err(SutraError::Validation(
            "vault passphrase must be at least 8 characters long".to_string(),
        ));
    }
    Ok(())
}

fn derive_passphrase_key(
    passphrase: &str,
    salt: &[u8; SALT_LEN],
    params: KdfParams,
) -> SutraResult<SecretKey> {
    let argon2 = params.into_argon2()?;
    let mut output = [0u8; MASTER_KEY_LEN];
    argon2
        .hash_password_into(passphrase.as_bytes(), salt, &mut output)
        .map_err(|err| SutraError::Crypto(format!("Argon2id derivation failed: {err}")))?;
    Ok(SecretKey::from_bytes(output))
}

fn encrypt_raw(key: &SecretKey, aad: &[u8], plaintext: &[u8]) -> SutraResult<CiphertextBlob> {
    let cipher = XChaCha20Poly1305::new(key.as_bytes().into());
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = XNonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(
            nonce,
            Payload {
                msg: plaintext,
                aad,
            },
        )
        .map_err(|_| SutraError::Crypto("encryption failed".to_string()))?;

    Ok(CiphertextBlob {
        nonce: nonce_bytes,
        ciphertext,
    })
}

fn decrypt_raw(key: &SecretKey, aad: &[u8], blob: &CiphertextBlob) -> SutraResult<Vec<u8>> {
    let cipher = XChaCha20Poly1305::new(key.as_bytes().into());
    let nonce = XNonce::from_slice(&blob.nonce);
    cipher
        .decrypt(
            nonce,
            Payload {
                msg: blob.ciphertext.as_slice(),
                aad,
            },
        )
        .map_err(|_| {
            SutraError::Crypto("decryption or authentication tag check failed".to_string())
        })
}

fn bytes_to_secret_key(bytes: &[u8]) -> SutraResult<SecretKey> {
    let array: [u8; MASTER_KEY_LEN] = bytes
        .try_into()
        .map_err(|_| SutraError::Crypto("unwrapped master key has invalid length".to_string()))?;
    Ok(SecretKey::from_bytes(array))
}

fn wrap_aad(vault_id: Uuid, purpose: &str) -> Vec<u8> {
    format!("sutra:vault:v{VAULT_FORMAT_VERSION}:{vault_id}:{purpose}").into_bytes()
}

fn recovery_checksum(raw: &[u8; MASTER_KEY_LEN]) -> [u8; 2] {
    let mut hasher = Sha256::new();
    hasher.update(b"sutra-recovery-checksum-v1");
    hasher.update(raw);
    let digest = hasher.finalize();
    [digest[0], digest[1]]
}

fn encode_upper_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0F) as usize] as char);
    }
    out
}

fn decode_hex(input: &str) -> SutraResult<Vec<u8>> {
    if input.len() % 2 != 0 {
        return Err(SutraError::Crypto("hex length must be even".to_string()));
    }
    let mut bytes = Vec::with_capacity(input.len() / 2);
    for pair in input.as_bytes().chunks_exact(2) {
        let hi = hex_nibble(pair[0])?;
        let lo = hex_nibble(pair[1])?;
        bytes.push((hi << 4) | lo);
    }
    Ok(bytes)
}

fn hex_nibble(byte: u8) -> SutraResult<u8> {
    match byte {
        b'0'..=b'9' => Ok(byte - b'0'),
        b'A'..=b'F' => Ok(byte - b'A' + 10),
        b'a'..=b'f' => Ok(byte - b'a' + 10),
        _ => Err(SutraError::Crypto(
            "invalid hex character in recovery key".to_string(),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::SpreadEntry;
    use chrono::NaiveDate;
    use sutra_protocol::BookId;

    #[test]
    fn rejects_short_passphrase() {
        assert!(VaultHeader::create("short", KdfParams::FAST_TEST).is_err());
    }

    #[test]
    fn encrypt_decrypt_roundtrip_and_unique_nonces() {
        let (_header, _recovery, session) =
            VaultHeader::create("quiet-washi-ink-2026", KdfParams::FAST_TEST)
                .expect("create vault");

        let mut entry = SpreadEntry::new(
            BookId::new(),
            NaiveDate::from_ymd_opt(2026, 12, 24).unwrap(),
        );
        entry.day_narrative = "Walked by the river under gray winter clouds.".into();
        entry.truth_narrative = "Felt strangely peaceful despite everything.".into();

        let aad = format!("entry:{}:v1", entry.id.0);
        let blob1 = session
            .encrypt_json(aad.as_bytes(), &entry)
            .expect("encrypt 1");
        let blob2 = session
            .encrypt_json(aad.as_bytes(), &entry)
            .expect("encrypt 2");

        // Fresh 192-bit random nonces ensure identical plaintexts produce distinct ciphertexts.
        assert_ne!(blob1.nonce, blob2.nonce);
        assert_ne!(blob1.ciphertext, blob2.ciphertext);

        // Ensure plaintext does not leak into ciphertext bytes.
        let needle = b"Walked by the river";
        assert!(
            !blob1.ciphertext.windows(needle.len()).any(|w| w == needle),
            "plaintext leaked in ciphertext"
        );

        let restored: SpreadEntry = session
            .decrypt_json(aad.as_bytes(), &blob1)
            .expect("decrypt entry");
        assert_eq!(restored, entry);
    }

    #[test]
    fn detects_tampered_ciphertext_and_mismatched_aad() {
        let (_header, _recovery, session) =
            VaultHeader::create("midnight-bamboo-99", KdfParams::FAST_TEST).expect("create vault");

        let mut blob = session
            .encrypt_bytes(b"record:1", b"deep honest thought")
            .expect("encrypt");

        // Swapping AAD (e.g. malicious server moving ciphertext to another record) must fail.
        assert!(session.decrypt_bytes(b"record:2", &blob).is_err());

        // Flipping a single bit in the ciphertext must fail Poly1305 verification.
        blob.ciphertext[0] ^= 0x01;
        assert!(session.decrypt_bytes(b"record:1", &blob).is_err());
    }

    #[test]
    fn unlock_with_passphrase_recovery_key_and_rotate_passphrase() {
        let (header, recovery_key, session) =
            VaultHeader::create("original-passphrase!", KdfParams::FAST_TEST)
                .expect("create vault");
        let blob = session
            .encrypt_bytes(b"note:1", b"preserved across rotation")
            .expect("encrypt");

        // Wrong passphrase must fail.
        assert!(header.unlock_with_passphrase("wrong-passphrase!").is_err());

        // Correct passphrase unlocks and decrypts.
        let unlocked = header
            .unlock_with_passphrase("original-passphrase!")
            .expect("unlock with passphrase");
        assert_eq!(
            unlocked.decrypt_bytes(b"note:1", &blob).expect("decrypt"),
            b"preserved across rotation"
        );

        // Recovery key unlocks even with lowercase/whitespace formatting.
        let messy_recovery = format!("  {}  ", recovery_key.as_str().to_lowercase());
        let recovered = header
            .unlock_with_recovery_key(&messy_recovery)
            .expect("unlock with recovery key");
        assert_eq!(
            recovered.decrypt_bytes(b"note:1", &blob).expect("decrypt"),
            b"preserved across rotation"
        );

        // Single typo in recovery key is caught by checksum.
        let mut corrupted = recovery_key.as_str().to_string();
        let last = corrupted.pop().unwrap();
        corrupted.push(if last == 'A' { 'B' } else { 'A' });
        assert!(header.unlock_with_recovery_key(&corrupted).is_err());

        // Rotating passphrase invalidates old passphrase while keeping all encrypted entries intact.
        let rotated_header = recovered
            .rotate_passphrase(&header, "brand-new-secret-key!", KdfParams::FAST_TEST)
            .expect("rotate passphrase");
        assert!(rotated_header
            .unlock_with_passphrase("original-passphrase!")
            .is_err());
        let reopened = rotated_header
            .unlock_with_passphrase("brand-new-secret-key!")
            .expect("unlock with new passphrase");
        assert_eq!(
            reopened.decrypt_bytes(b"note:1", &blob).expect("decrypt"),
            b"preserved across rotation"
        );
    }

    #[test]
    fn production_argon2id_params_work_end_to_end() {
        let (header, _recovery, session) =
            VaultHeader::create("real-production-passphrase", KdfParams::PRODUCTION)
                .expect("create production vault");
        let blob = session
            .encrypt_bytes(b"prod:aad", b"sutra production crypto test")
            .expect("encrypt");
        let unlocked = header
            .unlock_with_passphrase("real-production-passphrase")
            .expect("unlock production vault");
        assert_eq!(
            unlocked.decrypt_bytes(b"prod:aad", &blob).expect("decrypt"),
            b"sutra production crypto test"
        );
    }
}
