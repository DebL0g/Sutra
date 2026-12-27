//! Safe Rust engine facade for mobile (`Flutter` via `dart:ffi`) clients.
//!
//! Shares the exact same `sutra-core` SQLite storage, Argon2id + XChaCha20-Poly1305 vault,
//! HLC Last-Write-Wins sync engine, and Photo-to-ASCII renderer as Windows Desktop.

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chrono::{Duration, NaiveDate, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::Path;
use std::sync::Mutex;
use sutra_core::{
    ascii_photo::{render_encoded_image, AsciiPhotoOptions},
    ascii_scene::render_burn_frame,
    core_status,
    crypto::{KdfParams, VaultHeader, VaultSession},
    model::{
        analyze_emotion_blend, Attachment, AttachmentKind, Book, BookTheme, CoverFabric,
        EmotionBlendSummary, EmotionKind, EmotionWeight, HankoStamp, SpreadEntry, SpreadSide,
    },
    storage::JournalStore,
    sync::{
        apply_pulled_envelopes, get_or_create_device_id, get_sync_cursor, prepare_sync_push,
        save_device_id,
    },
};
use sutra_protocol::{
    ApiErrorBody, AuthLoginRequest, AuthRegisterRequest, AuthSessionResponse, BookId, DeviceId,
    EntryId, SyncPullResponse, SyncPushRequest, SyncPushResponse, VaultHeaderPayload,
    VaultHeaderResponse,
};
use uuid::Uuid;

const META_SERVER_URL: &str = "sync_server_url";
const META_ACCOUNT_HANDLE: &str = "sync_account_handle";
const META_ACCESS_TOKEN: &str = "sync_access_token";
const META_LAST_SYNC_AT: &str = "sync_last_sync_at";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpreadBundle {
    pub entry: SpreadEntry,
    pub emotion_summary: EmotionBlendSummary,
    pub attachments: Vec<Attachment>,
}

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
    pub mode: String,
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

#[derive(Debug, Deserialize)]
struct CreateBookReq {
    title: String,
    subtitle: String,
    theme: BookTheme,
    cover_fabric: CoverFabric,
    seal_inscription: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ListEntriesReq {
    book_id: String,
}

#[derive(Debug, Deserialize)]
struct CreateEntryReq {
    book_id: String,
    entry_date: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AddAttachmentReq {
    entry_id: String,
    kind: AttachmentKind,
    side: SpreadSide,
    title: String,
    ascii_payload: Option<String>,
    blob_ref: Option<String>,
    duration_ms: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct DeleteAttachmentReq {
    attachment_id: String,
}

#[derive(Debug, Deserialize)]
struct SearchEntriesReq {
    query: String,
    book_id: Option<String>,
    limit: Option<usize>,
}

#[derive(Debug, Deserialize)]
struct RenderPhotoReq {
    image_base64: String,
    width: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct BurnEntryReq {
    entry_id: String,
    hard_wipe: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct ToggleBookmarkReq {
    entry_id: String,
    bookmarked: bool,
}

#[derive(Debug, Deserialize)]
struct RenderBurnReq {
    width: Option<usize>,
    height: Option<usize>,
    progress: f32,
    seed: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct PassphraseReq {
    passphrase: String,
    #[serde(default)]
    use_recovery_key: bool,
}

const MAX_RESPONSE_BYTES: usize = 16 * 1024 * 1024;
const MAX_PUSH_ROUNDS: usize = 50;

/// Long-lived mobile engine instance held behind an opaque pointer across FFI.
pub struct SutraEngine {
    store: Mutex<JournalStore>,
    vault: Mutex<Option<VaultSession>>,
    sync_gate: tokio::sync::Mutex<()>,
    http: Client,
    runtime: Option<tokio::runtime::Runtime>,
}

impl Drop for SutraEngine {
    fn drop(&mut self) {
        if let Some(rt) = self.runtime.take() {
            rt.shutdown_timeout(std::time::Duration::from_secs(2));
        }
    }
}

impl SutraEngine {
    /// Opens or creates a SQLite journal database at `db_path` (or `:memory:` for tests).
    pub fn open(db_path: &str) -> Result<Self, String> {
        let mut store = if db_path == ":memory:" {
            JournalStore::open_in_memory().map_err(|e| e.to_string())?
        } else {
            let path = Path::new(db_path);
            if let Some(parent) = path.parent() {
                if !parent.as_os_str().is_empty() {
                    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                }
            }
            JournalStore::open(path).map_err(|e| e.to_string())?
        };

        seed_initial_shelf_if_empty(&mut store)?;

        let runtime = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(2)
            .enable_all()
            .build()
            .map_err(|e| format!("failed to build tokio runtime: {e}"))?;

        let http = Client::builder()
            .timeout(std::time::Duration::from_secs(20))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|e| format!("failed to create HTTP client: {e}"))?;

        Ok(Self {
            store: Mutex::new(store),
            vault: Mutex::new(None),
            sync_gate: tokio::sync::Mutex::new(()),
            http,
            runtime: Some(runtime),
        })
    }

    fn rt(&self) -> Result<&tokio::runtime::Runtime, String> {
        self.runtime
            .as_ref()
            .ok_or_else(|| "engine runtime shut down".to_string())
    }

    fn require_vault_unlocked(&self, store: &JournalStore) -> Result<(), String> {
        let vault_initialized = store
            .load_vault_header()
            .map_err(|e| e.to_string())?
            .is_some();
        if !vault_initialized {
            return Ok(());
        }
        if self.lock_vault()?.is_some() {
            Ok(())
        } else {
            Err("vault is locked — unlock with your passphrase first".to_string())
        }
    }

    /// Dispatches a JSON RPC call to `sutra-core` and returns a JSON response envelope.
    #[must_use]
    pub fn call_json(&self, method: &str, payload_json: &str) -> String {
        let result = self.dispatch(method, payload_json);
        match result {
            Ok(data) => json!({ "ok": true, "data": data }).to_string(),
            Err(error) => json!({ "ok": false, "error": error }).to_string(),
        }
    }

    fn dispatch(&self, method: &str, payload_json: &str) -> Result<Value, String> {
        match method {
            "core_status" => serde_json::to_value(core_status()).map_err(|e| e.to_string()),
            "list_books" | "create_book" => self.dispatch_books(method, payload_json),
            "list_entries" | "create_entry" | "save_entry" | "search_entries" | "burn_entry"
            | "toggle_bookmark" => self.dispatch_entries(method, payload_json),
            "add_attachment" | "delete_attachment" | "render_photo_ascii"
            | "render_burn_ritual" => self.dispatch_media(method, payload_json),
            "get_vault_and_sync_status"
            | "get_sync_ws_url"
            | "setup_vault_passphrase"
            | "unlock_vault"
            | "lock_vault"
            | "connect_sync_account"
            | "sync_now"
            | "disconnect_sync" => self.dispatch_vault_sync(method, payload_json),
            _ => Err(format!("unknown sutra-ffi method: {method}")),
        }
    }

    fn dispatch_books(&self, method: &str, payload_json: &str) -> Result<Value, String> {
        match method {
            "list_books" => {
                let store = self.lock_store()?;
                let books = store.list_books(false).map_err(|e| e.to_string())?;
                serde_json::to_value(books).map_err(|e| e.to_string())
            }
            "create_book" => {
                let req: CreateBookReq = parse_payload(payload_json)?;
                let mut book = Book::new(req.title, req.subtitle, req.theme, req.cover_fabric)
                    .map_err(|e| e.to_string())?;
                if let Some(seal) = req.seal_inscription {
                    let trimmed = seal.trim();
                    if !trimmed.is_empty() {
                        book.seal_inscription = trimmed.to_string();
                    }
                }
                let mut store = self.lock_store()?;
                self.require_vault_unlocked(&store)?;
                let existing = store.list_books(true).map_err(|e| e.to_string())?;
                book.sort_order = i32::try_from(existing.len()).unwrap_or(0);
                store.upsert_book(&book).map_err(|e| e.to_string())?;
                serde_json::to_value(book).map_err(|e| e.to_string())
            }
            _ => Err(format!("unknown book method: {method}")),
        }
    }

    fn dispatch_entries(&self, method: &str, payload_json: &str) -> Result<Value, String> {
        match method {
            "list_entries" => self.handle_list_entries(payload_json),
            "create_entry" => {
                let req: CreateEntryReq = parse_payload(payload_json)?;
                let book_id = parse_book_id(&req.book_id)?;
                let date = match req.entry_date {
                    Some(ref d) => NaiveDate::parse_from_str(d, "%Y-%m-%d")
                        .map_err(|e| format!("invalid date: {e}"))?,
                    None => Utc::now().date_naive(),
                };
                let entry = SpreadEntry::new(book_id, date);
                let mut store = self.lock_store()?;
                self.require_vault_unlocked(&store)?;
                store
                    .upsert_entry(&entry, Utc::now())
                    .map_err(|e| e.to_string())?;
                let bundle = SpreadBundle {
                    emotion_summary: analyze_emotion_blend(&entry.emotions),
                    entry,
                    attachments: Vec::new(),
                };
                serde_json::to_value(bundle).map_err(|e| e.to_string())
            }
            "save_entry" => self.handle_save_entry(payload_json),
            "search_entries" => {
                let req: SearchEntriesReq = parse_payload(payload_json)?;
                let book_id = match req.book_id {
                    Some(ref raw) if !raw.is_empty() => Some(parse_book_id(raw)?),
                    _ => None,
                };
                let store = self.lock_store()?;
                self.require_vault_unlocked(&store)?;
                let hits = store
                    .search_entries(&req.query, book_id, req.limit.unwrap_or(20), Utc::now())
                    .map_err(|e| e.to_string())?;
                serde_json::to_value(hits).map_err(|e| e.to_string())
            }
            "burn_entry" => {
                let req: BurnEntryReq = parse_payload(payload_json)?;
                let entry_id = parse_entry_id(&req.entry_id)?;
                let mut store = self.lock_store()?;
                self.require_vault_unlocked(&store)?;
                let burned = store
                    .burn_entry(entry_id, req.hard_wipe.unwrap_or(false))
                    .map_err(|e| e.to_string())?;
                Ok(json!({ "burned": burned }))
            }
            "toggle_bookmark" => {
                let req: ToggleBookmarkReq = parse_payload(payload_json)?;
                let entry_id = parse_entry_id(&req.entry_id)?;
                let mut store = self.lock_store()?;
                self.require_vault_unlocked(&store)?;
                let updated = store
                    .set_bookmark(entry_id, req.bookmarked)
                    .map_err(|e| e.to_string())?;
                Ok(json!({ "updated": updated }))
            }
            _ => Err(format!("unknown entry method: {method}")),
        }
    }

    fn handle_list_entries(&self, payload_json: &str) -> Result<Value, String> {
        let req: ListEntriesReq = parse_payload(payload_json)?;
        let book_id = parse_book_id(&req.book_id)?;
        let store = self.lock_store()?;
        self.require_vault_unlocked(&store)?;
        let now = Utc::now();
        let entries = store
            .list_entries_for_book(book_id, now)
            .map_err(|e| e.to_string())?;
        let mut bundles = Vec::with_capacity(entries.len());
        for entry in entries {
            let emotion_summary = analyze_emotion_blend(&entry.emotions);
            let attachments = if entry.is_time_capsule_locked(now) {
                Vec::new()
            } else {
                store
                    .list_attachments(entry.id)
                    .map_err(|e| e.to_string())?
            };
            bundles.push(SpreadBundle {
                entry,
                emotion_summary,
                attachments,
            });
        }
        serde_json::to_value(bundles).map_err(|e| e.to_string())
    }

    fn handle_save_entry(&self, payload_json: &str) -> Result<Value, String> {
        let mut entry: SpreadEntry = parse_payload(payload_json)?;
        let now = Utc::now();
        entry.updated_at = now;
        entry.version = entry.version.saturating_add(1);
        let mut store = self.lock_store()?;
        self.require_vault_unlocked(&store)?;
        store.upsert_entry(&entry, now).map_err(|e| e.to_string())?;
        let viewed = entry.view_at(now);
        let attachments = if viewed.is_time_capsule_locked(now) {
            Vec::new()
        } else {
            store
                .list_attachments(viewed.id)
                .map_err(|e| e.to_string())?
        };
        let bundle = SpreadBundle {
            emotion_summary: analyze_emotion_blend(&viewed.emotions),
            entry: viewed,
            attachments,
        };
        serde_json::to_value(bundle).map_err(|e| e.to_string())
    }

    fn dispatch_media(&self, method: &str, payload_json: &str) -> Result<Value, String> {
        match method {
            "add_attachment" => {
                let req: AddAttachmentReq = parse_payload(payload_json)?;
                let entry_id = parse_entry_id(&req.entry_id)?;
                let now = Utc::now();
                let att = Attachment {
                    id: Uuid::now_v7(),
                    entry_id,
                    kind: req.kind,
                    side: req.side,
                    title: req.title,
                    ascii_payload: req.ascii_payload,
                    blob_ref: req.blob_ref,
                    duration_ms: req.duration_ms,
                    created_at: now,
                };
                let mut store = self.lock_store()?;
                self.require_vault_unlocked(&store)?;
                store.add_attachment(&att).map_err(|e| e.to_string())?;
                serde_json::to_value(att).map_err(|e| e.to_string())
            }
            "delete_attachment" => {
                let req: DeleteAttachmentReq = parse_payload(payload_json)?;
                let id = Uuid::parse_str(&req.attachment_id)
                    .map_err(|e| format!("invalid attachment_id: {e}"))?;
                let mut store = self.lock_store()?;
                self.require_vault_unlocked(&store)?;
                let deleted = store.delete_attachment(id).map_err(|e| e.to_string())?;
                Ok(json!({ "deleted": deleted }))
            }
            "render_photo_ascii" => {
                let req: RenderPhotoReq = parse_payload(payload_json)?;
                let cleaned = req
                    .image_base64
                    .split(',')
                    .next_back()
                    .unwrap_or(&req.image_base64);
                let bytes = B64
                    .decode(cleaned)
                    .map_err(|e| format!("invalid base64 image: {e}"))?;
                let opts = AsciiPhotoOptions {
                    width: req.width.unwrap_or(84),
                    ..AsciiPhotoOptions::default()
                };
                let rendered = render_encoded_image(&bytes, opts).map_err(|e| e.to_string())?;
                serde_json::to_value(rendered).map_err(|e| e.to_string())
            }
            "render_burn_ritual" => {
                let req: RenderBurnReq = parse_payload(payload_json)?;
                let frame = render_burn_frame(
                    req.width.unwrap_or(44),
                    req.height.unwrap_or(18),
                    req.progress,
                    req.seed.unwrap_or(42),
                );
                serde_json::to_value(frame).map_err(|e| e.to_string())
            }
            _ => Err(format!("unknown media method: {method}")),
        }
    }

    fn dispatch_vault_sync(&self, method: &str, payload_json: &str) -> Result<Value, String> {
        match method {
            "get_vault_and_sync_status" => {
                let store = self.lock_store()?;
                let unlocked = self.lock_vault()?.is_some();
                let status = build_status(&store, unlocked)?;
                serde_json::to_value(status).map_err(|e| e.to_string())
            }
            "get_sync_ws_url" => {
                let store = self.lock_store()?;
                let server_url = store.get_meta(META_SERVER_URL).map_err(|e| e.to_string())?;
                let token = store
                    .get_meta(META_ACCESS_TOKEN)
                    .map_err(|e| e.to_string())?;
                let ws_url = match (server_url, token) {
                    (Some(base), Some(tok)) => {
                        let ws_base = if let Some(rest) = base.strip_prefix("https://") {
                            format!("wss://{rest}")
                        } else if let Some(rest) = base.strip_prefix("http://") {
                            format!("ws://{rest}")
                        } else {
                            base
                        };
                        Some(format!("{ws_base}/v1/sync/ws?token={tok}"))
                    }
                    _ => None,
                };
                serde_json::to_value(ws_url).map_err(|e| e.to_string())
            }
            "setup_vault_passphrase" => {
                let req: PassphraseReq = parse_payload(payload_json)?;
                let mut store = self.lock_store()?;
                if store
                    .load_vault_header()
                    .map_err(|e| e.to_string())?
                    .is_some()
                {
                    return Err("vault passphrase is already set — unlock it instead".to_string());
                }
                let (_header, recovery_key, session) =
                    init_local_vault(&mut store, &req.passphrase)?;
                *self.lock_vault()? = Some(session);
                let status = build_status(&store, true)?;
                serde_json::to_value(VaultSetupResponse {
                    recovery_key,
                    status,
                })
                .map_err(|e| e.to_string())
            }
            "unlock_vault" => self.handle_unlock_vault(payload_json),
            "lock_vault" => {
                *self.lock_vault()? = None;
                let store = self.lock_store()?;
                let status = build_status(&store, false)?;
                serde_json::to_value(status).map_err(|e| e.to_string())
            }
            "connect_sync_account" => {
                let req: SyncConnectRequest = parse_payload(payload_json)?;
                let res = self.rt()?.block_on(self.connect_sync_account_async(req))?;
                serde_json::to_value(res).map_err(|e| e.to_string())
            }
            "sync_now" => {
                let res = self.rt()?.block_on(self.execute_sync_round_gated_async())?;
                serde_json::to_value(res).map_err(|e| e.to_string())
            }
            "disconnect_sync" => self.handle_disconnect_sync(),
            _ => Err(format!("unknown vault/sync method: {method}")),
        }
    }

    fn handle_unlock_vault(&self, payload_json: &str) -> Result<Value, String> {
        let req: PassphraseReq = parse_payload(payload_json)?;
        let store = self.lock_store()?;
        let Some(header) = store.load_vault_header().map_err(|e| e.to_string())? else {
            return Err("no vault passphrase configured yet".to_string());
        };
        let session = if req.use_recovery_key {
            header
                .unlock_with_recovery_key(&req.passphrase)
                .map_err(|e| e.to_string())?
        } else {
            header
                .unlock_with_passphrase(&req.passphrase)
                .map_err(|_| "incorrect vault passphrase".to_string())?
        };
        *self.lock_vault()? = Some(session);
        let status = build_status(&store, true)?;
        serde_json::to_value(status).map_err(|e| e.to_string())
    }

    fn handle_disconnect_sync(&self) -> Result<Value, String> {
        let status = self.rt()?.block_on(async {
            let _guard = self.sync_gate.lock().await;
            let mut store = self.lock_store()?;
            for key in [
                META_SERVER_URL,
                META_ACCOUNT_HANDLE,
                META_ACCESS_TOKEN,
                META_LAST_SYNC_AT,
            ] {
                store.delete_meta(key).map_err(|e| e.to_string())?;
            }
            let _ = store.delete_meta("sync_cursor_seq");
            let unlocked = self.lock_vault()?.is_some();
            build_status(&store, unlocked)
        })?;
        serde_json::to_value(status).map_err(|e| e.to_string())
    }

    async fn reconcile_connect_vault_async(
        &self,
        base_url: &str,
        access_token: &str,
        vault_passphrase: &str,
        remote_header: Option<VaultHeader>,
    ) -> Result<Option<String>, String> {
        if let Some(header) = remote_header {
            let session = header
                .unlock_with_passphrase(vault_passphrase)
                .map_err(|_| {
                    "vault passphrase does not match this sync account's encrypted vault"
                        .to_string()
                })?;
            let mut store = self.lock_store()?;
            let had_local_vault = store
                .load_vault_header()
                .map_err(|e| e.to_string())?
                .is_some();
            if !had_local_vault {
                let _ = store.clear_pending_outbox();
            }
            store
                .save_vault_header(&header)
                .map_err(|e| e.to_string())?;
            *self.lock_vault()? = Some(session);
            return Ok(None);
        }

        let mut new_recovery_key = None;
        let (header, session, needs_local_save) = {
            let store = self.lock_store()?;
            if let Some(local_header) = store.load_vault_header().map_err(|e| e.to_string())? {
                let session = local_header
                    .unlock_with_passphrase(vault_passphrase)
                    .map_err(|_| "incorrect local vault passphrase".to_string())?;
                (local_header, session, false)
            } else {
                let (h, rec, s) = VaultHeader::create(vault_passphrase, KdfParams::PRODUCTION)
                    .map_err(|e| e.to_string())?;
                new_recovery_key = Some(rec.as_str().to_string());
                (h, s, true)
            }
        };

        upload_remote_vault_header(&self.http, base_url, access_token, &header).await?;

        if needs_local_save {
            let mut store = self.lock_store()?;
            store
                .save_vault_header(&header)
                .map_err(|e| e.to_string())?;
        }
        *self.lock_vault()? = Some(session);
        Ok(new_recovery_key)
    }

    async fn connect_sync_account_async(
        &self,
        req: SyncConnectRequest,
    ) -> Result<SyncConnectResponse, String> {
        let _guard = self.sync_gate.lock().await;
        let base_url = normalize_server_url(&req.server_url)?;
        let device_name = req
            .device_name
            .clone()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "SUTRA Android".to_string());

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

        let res = self
            .http
            .post(&endpoint)
            .json(&body_json)
            .send()
            .await
            .map_err(|e| format!("could not reach sync server at {base_url}: {e}"))?;
        let auth: AuthSessionResponse = parse_response_or_error(res).await?;

        let remote_header =
            fetch_remote_vault_header(&self.http, &base_url, &auth.access_token).await?;
        let is_new_remote_vault = remote_header.is_none();
        let new_recovery_key = self
            .reconcile_connect_vault_async(
                &base_url,
                &auth.access_token,
                &req.vault_passphrase,
                remote_header,
            )
            .await?;

        {
            let mut store = self.lock_store()?;
            store
                .set_meta(META_SERVER_URL, &base_url)
                .map_err(|e| e.to_string())?;
            store
                .set_meta(META_ACCOUNT_HANDLE, &auth.account_handle)
                .map_err(|e| e.to_string())?;
            store
                .set_meta(META_ACCESS_TOKEN, &auth.access_token)
                .map_err(|e| e.to_string())?;
            store
                .set_meta("sync_cursor_seq", "0")
                .map_err(|e| e.to_string())?;
            save_device_id(&mut store, auth.device_id).map_err(|e| e.to_string())?;
            if is_new_remote_vault {
                let _ = store
                    .enqueue_full_snapshot_for_sync()
                    .map_err(|e| e.to_string())?;
            }
        }

        let sync_res = self.execute_sync_round_async().await?;
        Ok(SyncConnectResponse {
            status: sync_res.status,
            recovery_key: new_recovery_key,
            pushed: sync_res.pushed,
            applied: sync_res.applied,
        })
    }

    async fn execute_sync_round_gated_async(&self) -> Result<SyncRunResult, String> {
        let _guard = self.sync_gate.lock().await;
        self.execute_sync_round_async().await
    }

    async fn execute_sync_round_async(&self) -> Result<SyncRunResult, String> {
        let (base_url, token, device_id) = {
            let mut store = self.lock_store()?;
            let vault_guard = self.lock_vault()?;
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
            let device_id: DeviceId =
                get_or_create_device_id(&mut store).map_err(|e| e.to_string())?;
            (base_url, token, device_id)
        };

        let mut pushed = 0usize;
        let mut latest_seq = 0i64;
        for _ in 0..MAX_PUSH_ROUNDS {
            let envelopes_to_push = {
                let store = self.lock_store()?;
                let vault_guard = self.lock_vault()?;
                let Some(vault) = vault_guard.as_ref() else {
                    return Err("vault locked during sync".to_string());
                };
                prepare_sync_push(&store, vault, device_id, 200).map_err(|e| e.to_string())?
            };
            if envelopes_to_push.is_empty() {
                break;
            }
            let batch_len = envelopes_to_push.len();
            let res = self
                .http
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

            let mut store = self.lock_store()?;
            store
                .mark_outbox_synced(&ack.accepted_op_ids)
                .map_err(|e| e.to_string())?;
            if batch_len < 200 || ack.accepted_op_ids.is_empty() {
                break;
            }
        }

        let (pulled, applied, pull_seq) = self
            .pull_and_apply_deltas(&base_url, &token, device_id)
            .await?;
        latest_seq = latest_seq.max(pull_seq);

        let status = {
            let mut store = self.lock_store()?;
            let current_token = store
                .get_meta(META_ACCESS_TOKEN)
                .map_err(|e| e.to_string())?;
            if current_token.as_deref() == Some(token.as_str()) {
                store
                    .set_meta(META_LAST_SYNC_AT, &Utc::now().to_rfc3339())
                    .map_err(|e| e.to_string())?;
            }
            let unlocked = self.lock_vault()?.is_some();
            build_status(&store, unlocked)?
        };

        Ok(SyncRunResult {
            pushed,
            pulled,
            applied,
            latest_seq,
            status,
        })
    }

    async fn pull_and_apply_deltas(
        &self,
        base_url: &str,
        token: &str,
        device_id: DeviceId,
    ) -> Result<(usize, usize, i64), String> {
        let mut total_pulled = 0usize;
        let mut total_applied = 0usize;
        let mut latest_seq = 0i64;

        loop {
            let cursor = {
                let store = self.lock_store()?;
                get_sync_cursor(&store).map_err(|e| e.to_string())?
            };

            let res = self
                .http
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
                let mut store = self.lock_store()?;
                let vault_guard = self.lock_vault()?;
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

    fn lock_store(&self) -> Result<std::sync::MutexGuard<'_, JournalStore>, String> {
        self.store
            .lock()
            .map_err(|_| "store lock poisoned".to_string())
    }

    fn lock_vault(&self) -> Result<std::sync::MutexGuard<'_, Option<VaultSession>>, String> {
        self.vault
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())
    }
}

fn parse_payload<T: serde::de::DeserializeOwned>(payload_json: &str) -> Result<T, String> {
    let input = if payload_json.trim().is_empty() {
        "{}"
    } else {
        payload_json
    };
    serde_json::from_str(input).map_err(|e| format!("invalid payload JSON: {e}"))
}

fn parse_book_id(raw: &str) -> Result<BookId, String> {
    Uuid::parse_str(raw)
        .map(BookId)
        .map_err(|e| format!("invalid book_id: {e}"))
}

fn parse_entry_id(raw: &str) -> Result<EntryId, String> {
    Uuid::parse_str(raw)
        .map(EntryId)
        .map_err(|e| format!("invalid entry_id: {e}"))
}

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

async fn fetch_remote_vault_header(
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

async fn upload_remote_vault_header(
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

fn init_local_vault(
    store: &mut JournalStore,
    passphrase: &str,
) -> Result<(VaultHeader, String, VaultSession), String> {
    let (header, recovery, session) =
        VaultHeader::create(passphrase, KdfParams::PRODUCTION).map_err(|e| e.to_string())?;
    store
        .save_vault_header(&header)
        .map_err(|e| e.to_string())?;
    Ok((header, recovery.as_str().to_string(), session))
}

fn build_status(store: &JournalStore, vault_unlocked: bool) -> Result<VaultSyncStatus, String> {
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

fn seed_initial_shelf_if_empty(store: &mut JournalStore) -> Result<(), String> {
    let existing = store.list_books(true).map_err(|e| e.to_string())?;
    if !existing.is_empty() {
        return Ok(());
    }

    let now = Utc::now();
    let today = now.date_naive();

    let mut daily = Book::new(
        "Daily Chronicle",
        "Ink & Quiet Reflection",
        BookTheme::WashiInk,
        CoverFabric::IndigoCloth,
    )
    .map_err(|e| e.to_string())?;
    daily.seal_inscription = "経".to_string();
    daily.sort_order = 0;
    store.upsert_book(&daily).map_err(|e| e.to_string())?;

    let mut dreams = Book::new(
        "Andon Evening Scroll",
        "Candlelit Nocturnes & Dreams",
        BookTheme::MidnightObsidian,
        CoverFabric::RawHemp,
    )
    .map_err(|e| e.to_string())?;
    dreams.seal_inscription = "夢".to_string();
    dreams.sort_order = 1;
    store.upsert_book(&dreams).map_err(|e| e.to_string())?;

    let mut unsent = Book::new(
        "Unsent Letters",
        "Things Spoken Only to Paper",
        BookTheme::BambooScroll,
        CoverFabric::VermilionBrocade,
    )
    .map_err(|e| e.to_string())?;
    unsent.seal_inscription = "心".to_string();
    unsent.sort_order = 2;
    store.upsert_book(&unsent).map_err(|e| e.to_string())?;

    let yesterday = today - Duration::days(1);
    let mut entry1 = SpreadEntry::new(daily.id, yesterday);
    entry1.title = "First Rain Against the Paper Screen".to_string();
    entry1.day_narrative = "Brewed roasted hojicha early in the morning and listened to rain gather along the eaves. Sketched quiet plans for a calmer pocket journal.".to_string();
    entry1.truth_narrative = "Beneath the surface calm, I noticed how much lighter my chest felt once I stopped rushing the afternoon.".to_string();
    entry1.emotions = vec![
        EmotionWeight::new(EmotionKind::Serenity, 76, None).map_err(|e| e.to_string())?,
        EmotionWeight::new(EmotionKind::Melancholy, 42, None).map_err(|e| e.to_string())?,
    ];
    entry1.hanko_stamp = Some(HankoStamp {
        glyph: "静".to_string(),
        caption: Some("Calm".to_string()),
        stamped_at: now - Duration::days(1),
    });
    entry1.tags = vec!["rain".into(), "tea".into(), "cozy".into()];
    store
        .upsert_entry(&entry1, now)
        .map_err(|e| e.to_string())?;

    let mut entry2 = SpreadEntry::new(daily.id, today);
    entry2.title = "Plum Blossoms at Dusk".to_string();
    entry2.day_narrative = "Opened a fresh thread-bound volume on my phone. Walked past the courtyard wall as dusk settled into deep indigo and winter plum buds caught the last warm light.".to_string();
    entry2.truth_narrative = "A mix of quiet hope and tired determination. Writing both what happened and how it actually felt makes the day feel whole.".to_string();
    entry2.emotions = vec![
        EmotionWeight::new(EmotionKind::QuietHope, 80, None).map_err(|e| e.to_string())?,
        EmotionWeight::new(EmotionKind::Gratitude, 64, None).map_err(|e| e.to_string())?,
    ];
    entry2.hanko_stamp = Some(HankoStamp {
        glyph: "和".to_string(),
        caption: Some("Good".to_string()),
        stamped_at: now,
    });
    entry2.tags = vec!["grateful".into(), "cozy".into()];
    store
        .upsert_entry(&entry2, now)
        .map_err(|e| e.to_string())?;

    Ok(())
}
