//! Desktop Vault Lock & Zero-Knowledge E2EE Sync client for Tauri.

use chrono::Utc;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sutra_core::{
    crypto::{KdfParams, VaultHeader, VaultSession},
    storage::JournalStore,
    sync::{
        apply_pulled_envelopes, get_or_create_device_id, get_sync_cursor, prepare_sync_push,
        save_device_id,
    },
};
use sutra_protocol::{
    ApiErrorBody, AuthLoginRequest, AuthRegisterRequest, AuthSessionResponse, DeviceId,
    SyncPullResponse, SyncPushRequest, SyncPushResponse, VaultHeaderPayload, VaultHeaderResponse,
};

pub const META_SERVER_URL: &str = "sync_server_url";
pub const META_ACCOUNT_HANDLE: &str = "sync_account_handle";
pub const META_ACCESS_TOKEN: &str = "sync_access_token";
pub const META_LAST_SYNC_AT: &str = "sync_last_sync_at";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultSyncStatus {
    pub vault_initialized: bool,
    pub vault_unlocked: bool,
    pub sync_connected: bool,
    pub server_url: Option<String>,
    pub account_handle: Option<String>,
    pub device_id: Option<String>,
    pub pending_ops: usize,
    pub cursor_seq: i64,
    pub last_sync_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultSetupResponse {
    pub recovery_key: String,
    pub status: VaultSyncStatus,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SyncConnectRequest {
    pub server_url: String,
    pub account_handle: String,
    pub account_password: String,
    pub vault_passphrase: String,
    pub mode: String, // "register" | "login"
    pub device_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncConnectResponse {
    pub status: VaultSyncStatus,
    pub recovery_key: Option<String>,
    pub pushed: usize,
    pub applied: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncRunResult {
    pub pushed: usize,
    pub pulled: usize,
    pub applied: usize,
    pub latest_seq: i64,
    pub status: VaultSyncStatus,
}

pub fn build_status(store: &JournalStore, vault_unlocked: bool) -> Result<VaultSyncStatus, String> {
    let vault_initialized = store
        .load_vault_header()
        .map_err(|e| e.to_string())?
        .is_some();
    let server_url = store.get_meta(META_SERVER_URL).map_err(|e| e.to_string())?;
    let account_handle = store
        .get_meta(META_ACCOUNT_HANDLE)
        .map_err(|e| e.to_string())?;
    let access_token = store
        .get_meta(META_ACCESS_TOKEN)
        .map_err(|e| e.to_string())?;
    let device_id = store
        .get_meta("sync_device_id")
        .map_err(|e| e.to_string())?;
    let last_sync_at = store
        .get_meta(META_LAST_SYNC_AT)
        .map_err(|e| e.to_string())?;
    let pending_ops = store.pending_outbox_count().map_err(|e| e.to_string())?;
    let cursor_seq = get_sync_cursor(store).map_err(|e| e.to_string())?;

    Ok(VaultSyncStatus {
        vault_initialized,
        vault_unlocked,
        sync_connected: server_url.is_some() && access_token.is_some(),
        server_url,
        account_handle,
        device_id,
        pending_ops,
        cursor_seq,
        last_sync_at,
    })
}

const MAX_RESPONSE_BYTES: usize = 16 * 1024 * 1024;
const MAX_PUSH_ROUNDS: usize = 50;

fn is_loopback_host(host: &str) -> bool {
    matches!(
        host,
        "localhost" | "127.0.0.1" | "::1" | "[::1]" | "10.0.2.2"
    )
}

fn normalize_server_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let parsed = reqwest::Url::parse(trimmed)
        .map_err(|_| "server URL must be a valid http:// or https:// URL".to_string())?;
    match parsed.scheme() {
        "https" => Ok(trimmed.to_string()),
        "http" => {
            let host = parsed.host_str().unwrap_or("");
            if is_loopback_host(host) {
                Ok(trimmed.to_string())
            } else {
                Err(
                    "remote sync servers must use https:// (http:// is allowed only for localhost)"
                        .to_string(),
                )
            }
        }
        _ => Err("server URL must start with https:// (or http://localhost)".to_string()),
    }
}

async fn parse_response_or_error<T: serde::de::DeserializeOwned>(
    mut res: reqwest::Response,
) -> Result<T, String> {
    let status = res.status();
    let mut buf = Vec::new();
    while let Some(chunk) = res
        .chunk()
        .await
        .map_err(|e| format!("network read error: {e}"))?
    {
        if buf.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
            return Err("sync server response exceeded maximum allowed size".to_string());
        }
        buf.extend_from_slice(&chunk);
    }
    let text = String::from_utf8(buf).map_err(|e| format!("invalid UTF-8 response: {e}"))?;
    if !status.is_success() {
        if let Ok(err_body) = serde_json::from_str::<ApiErrorBody>(&text) {
            return Err(err_body.error);
        }
        return Err(format!("sync server returned HTTP {status}: {text}"));
    }
    serde_json::from_str::<T>(&text).map_err(|e| format!("invalid server JSON: {e}"))
}

pub async fn authenticate_with_server(
    http: &Client,
    req: &SyncConnectRequest,
) -> Result<(String, AuthSessionResponse), String> {
    let base_url = normalize_server_url(&req.server_url)?;
    let default_device = if cfg!(target_os = "linux") {
        "SUTRA Linux Desktop"
    } else if cfg!(target_os = "macos") {
        "SUTRA macOS Desktop"
    } else {
        "SUTRA Windows Desktop"
    };
    let device_name = req
        .device_name
        .clone()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| default_device.to_string());

    let (endpoint, body_json) = if req.mode == "register" {
        (
            format!("{base_url}/v1/auth/register"),
            serde_json::to_value(AuthRegisterRequest {
                account_handle: req.account_handle.clone(),
                password: req.account_password.clone(),
                device_name,
            })
            .map_err(|e| e.to_string())?,
        )
    } else {
        (
            format!("{base_url}/v1/auth/login"),
            serde_json::to_value(AuthLoginRequest {
                account_handle: req.account_handle.clone(),
                password: req.account_password.clone(),
                device_name,
            })
            .map_err(|e| e.to_string())?,
        )
    };

    let res = http
        .post(&endpoint)
        .json(&body_json)
        .send()
        .await
        .map_err(|e| format!("could not reach sync server at {base_url}: {e}"))?;
    let session: AuthSessionResponse = parse_response_or_error(res).await?;
    Ok((base_url, session))
}

pub async fn fetch_remote_vault_header(
    http: &Client,
    base_url: &str,
    token: &str,
) -> Result<Option<VaultHeader>, String> {
    let res = http
        .get(format!("{base_url}/v1/vault/header"))
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("fetch vault header failed: {e}"))?;
    let body: VaultHeaderResponse = parse_response_or_error(res).await?;
    match body.vault_header_json {
        None => Ok(None),
        Some(json) => {
            let header: VaultHeader = serde_json::from_str(&json)
                .map_err(|e| format!("invalid remote vault header: {e}"))?;
            Ok(Some(header))
        }
    }
}

pub async fn upload_remote_vault_header(
    http: &Client,
    base_url: &str,
    token: &str,
    header: &VaultHeader,
) -> Result<(), String> {
    let vault_header_json = serde_json::to_string(header).map_err(|e| e.to_string())?;
    let res = http
        .put(format!("{base_url}/v1/vault/header"))
        .bearer_auth(token)
        .json(&VaultHeaderPayload { vault_header_json })
        .send()
        .await
        .map_err(|e| format!("upload vault header failed: {e}"))?;
    let _ack: VaultHeaderResponse = parse_response_or_error(res).await?;
    Ok(())
}

pub fn create_local_vault_in_memory(
    passphrase: &str,
) -> Result<(VaultHeader, String, VaultSession), String> {
    let (header, recovery, session) =
        VaultHeader::create(passphrase, KdfParams::PRODUCTION).map_err(|e| e.to_string())?;
    Ok((header, recovery.as_str().to_string(), session))
}

pub fn init_local_vault(
    store: &mut JournalStore,
    passphrase: &str,
) -> Result<(VaultHeader, String, VaultSession), String> {
    let (header, recovery, session) = create_local_vault_in_memory(passphrase)?;
    store
        .save_vault_header(&header)
        .map_err(|e| e.to_string())?;
    Ok((header, recovery, session))
}

pub fn save_sync_credentials(
    store: &mut JournalStore,
    base_url: &str,
    session: &AuthSessionResponse,
) -> Result<(), String> {
    store
        .set_meta(META_SERVER_URL, base_url)
        .map_err(|e| e.to_string())?;
    store
        .set_meta(META_ACCOUNT_HANDLE, &session.account_handle)
        .map_err(|e| e.to_string())?;
    store
        .set_meta(META_ACCESS_TOKEN, &session.access_token)
        .map_err(|e| e.to_string())?;
    save_device_id(store, session.device_id).map_err(|e| e.to_string())?;
    Ok(())
}

async fn pull_and_apply_deltas(
    http: &Client,
    store_mutex: &std::sync::Mutex<JournalStore>,
    vault_mutex: &std::sync::Mutex<Option<VaultSession>>,
    base_url: &str,
    token: &str,
    device_id: DeviceId,
) -> Result<(usize, usize, i64), String> {
    let mut total_pulled = 0usize;
    let mut total_applied = 0usize;
    let mut latest_seq = 0i64;

    loop {
        let cursor = {
            let store = store_mutex
                .lock()
                .map_err(|_| "store lock poisoned".to_string())?;
            get_sync_cursor(&store).map_err(|e| e.to_string())?
        };

        let res = http
            .get(format!(
                "{base_url}/v1/sync/pull?after_seq={cursor}&limit=200"
            ))
            .bearer_auth(token)
            .send()
            .await
            .map_err(|e| format!("sync pull failed: {e}"))?;
        let pull_res: SyncPullResponse = parse_response_or_error(res).await?;
        latest_seq = latest_seq.max(pull_res.latest_seq);

        if pull_res.envelopes.is_empty() {
            break;
        }

        let stats = {
            let mut store = store_mutex
                .lock()
                .map_err(|_| "store lock poisoned".to_string())?;
            let vault_guard = vault_mutex
                .lock()
                .map_err(|_| "vault lock poisoned".to_string())?;
            let Some(vault) = vault_guard.as_ref() else {
                return Err("vault locked during sync".to_string());
            };
            apply_pulled_envelopes(
                &mut store,
                vault,
                device_id,
                &pull_res.envelopes,
                Utc::now(),
            )
            .map_err(|e| e.to_string())?
        };

        total_pulled += stats.received;
        total_applied += stats.applied;

        if !pull_res.has_more {
            break;
        }
    }

    Ok((total_pulled, total_applied, latest_seq))
}

pub async fn execute_sync_round(
    http: &Client,
    store_mutex: &std::sync::Mutex<JournalStore>,
    vault_mutex: &std::sync::Mutex<Option<VaultSession>>,
) -> Result<SyncRunResult, String> {
    let (base_url, token, device_id) = {
        let mut store = store_mutex
            .lock()
            .map_err(|_| "store lock poisoned".to_string())?;
        let vault_guard = vault_mutex
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())?;
        if vault_guard.is_none() {
            return Err("unlock your vault passphrase before syncing".to_string());
        }
        let Some(base_url) = store.get_meta(META_SERVER_URL).map_err(|e| e.to_string())? else {
            return Err("sync server is not connected".to_string());
        };
        let Some(token) = store
            .get_meta(META_ACCESS_TOKEN)
            .map_err(|e| e.to_string())?
        else {
            return Err("sync access token missing — sign in again".to_string());
        };
        let device_id: DeviceId = get_or_create_device_id(&mut store).map_err(|e| e.to_string())?;
        (base_url, token, device_id)
    };

    let mut pushed = 0usize;
    let mut latest_seq = 0i64;
    for _ in 0..MAX_PUSH_ROUNDS {
        let envelopes_to_push = {
            let store = store_mutex
                .lock()
                .map_err(|_| "store lock poisoned".to_string())?;
            let vault_guard = vault_mutex
                .lock()
                .map_err(|_| "vault lock poisoned".to_string())?;
            let Some(vault) = vault_guard.as_ref() else {
                return Err("vault locked during sync".to_string());
            };
            prepare_sync_push(&store, vault, device_id, 200).map_err(|e| e.to_string())?
        };
        if envelopes_to_push.is_empty() {
            break;
        }
        let batch_len = envelopes_to_push.len();
        let res = http
            .post(format!("{base_url}/v1/sync/push"))
            .bearer_auth(&token)
            .json(&SyncPushRequest {
                envelopes: envelopes_to_push,
            })
            .send()
            .await
            .map_err(|e| format!("sync push failed: {e}"))?;
        let ack: SyncPushResponse = parse_response_or_error(res).await?;
        pushed += ack.accepted_op_ids.len();
        latest_seq = latest_seq.max(ack.latest_seq);

        let mut store = store_mutex
            .lock()
            .map_err(|_| "store lock poisoned".to_string())?;
        store
            .mark_outbox_synced(&ack.accepted_op_ids)
            .map_err(|e| e.to_string())?;
        if batch_len < 200 || ack.accepted_op_ids.is_empty() {
            break;
        }
    }

    let (total_pulled, total_applied, pull_seq) =
        pull_and_apply_deltas(http, store_mutex, vault_mutex, &base_url, &token, device_id).await?;
    latest_seq = latest_seq.max(pull_seq);

    let status = {
        let mut store = store_mutex
            .lock()
            .map_err(|_| "store lock poisoned".to_string())?;
        // Ensure sync was not disconnected while this round was in flight.
        let current_token = store
            .get_meta(META_ACCESS_TOKEN)
            .map_err(|e| e.to_string())?;
        if current_token.as_deref() == Some(token.as_str()) {
            store
                .set_meta(META_LAST_SYNC_AT, &Utc::now().to_rfc3339())
                .map_err(|e| e.to_string())?;
        }
        let unlocked = vault_mutex
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())?
            .is_some();
        build_status(&store, unlocked)?
    };

    Ok(SyncRunResult {
        pushed,
        pulled: total_pulled,
        applied: total_applied,
        latest_seq,
        status,
    })
}
