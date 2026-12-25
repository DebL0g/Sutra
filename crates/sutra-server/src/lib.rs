//! `sutra-server` — Zero-knowledge end-to-end encrypted sync server for SUTRA.
//!
//! Stores and relays only opaque `XChaCha20-Poly1305` encrypted operation envelopes
//! and zero-knowledge `VaultHeader` blobs. Plaintext journal entries, moods, or
//! photos never reach this server.

use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Algorithm, Argon2, Params, Version,
};
use axum::{
    extract::{
        ws::{Message, WebSocket},
        Query, State, WebSocketUpgrade,
    },
    http::{header::AUTHORIZATION, HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use chrono::Utc;
use rand::{rngs::OsRng, RngCore};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    path::Path,
    sync::{Arc, Mutex},
};
use sutra_protocol::{
    ApiErrorBody, AuthLoginRequest, AuthRegisterRequest, AuthSessionResponse, DeviceId,
    EncryptedEnvelope, SequencedEnvelope, ServerHealth, SyncPullResponse, SyncPushRequest,
    SyncPushResponse, SyncRealtimeNotice, VaultHeaderPayload, VaultHeaderResponse,
    PROTOCOL_VERSION,
};
use tokio::sync::broadcast;
use uuid::Uuid;

/// Shared server state wrapping SQLite persistence and real-time push notifications.
#[derive(Clone)]
pub struct AppState {
    db: Arc<Mutex<Connection>>,
    notifier: broadcast::Sender<SyncRealtimeNotice>,
    fast_auth_kdf: bool,
}

impl AppState {
    /// Opens a file-backed `sutra-server` SQLite database and runs migrations.
    pub fn open(path: impl AsRef<Path>) -> Result<Self, String> {
        let conn = Connection::open(path).map_err(|e| format!("open server db: {e}"))?;
        Self::from_connection(conn, false)
    }

    /// Creates an in-memory `sutra-server` database (for tests and ephemeral relays).
    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory().map_err(|e| format!("open memory db: {e}"))?;
        Self::from_connection(conn, true)
    }

    fn from_connection(conn: Connection, fast_auth_kdf: bool) -> Result<Self, String> {
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;

             CREATE TABLE IF NOT EXISTS accounts (
                 id TEXT PRIMARY KEY NOT NULL,
                 handle TEXT NOT NULL UNIQUE,
                 password_hash TEXT NOT NULL,
                 vault_header_json TEXT,
                 created_at TEXT NOT NULL
             );

             CREATE TABLE IF NOT EXISTS devices (
                 id TEXT PRIMARY KEY NOT NULL,
                 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                 device_name TEXT NOT NULL,
                 token_hash TEXT NOT NULL UNIQUE,
                 created_at TEXT NOT NULL
             );

             CREATE TABLE IF NOT EXISTS envelopes (
                 seq INTEGER PRIMARY KEY AUTOINCREMENT,
                 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
                 op_id TEXT NOT NULL,
                 record_id TEXT NOT NULL,
                 device_id TEXT NOT NULL,
                 hlc_ms INTEGER NOT NULL,
                 hlc_counter INTEGER NOT NULL,
                 nonce_b64 TEXT NOT NULL,
                 ciphertext_b64 TEXT NOT NULL,
                 created_at TEXT NOT NULL,
                 UNIQUE(account_id, op_id)
             );

             CREATE INDEX IF NOT EXISTS idx_envelopes_account_seq
                 ON envelopes(account_id, seq);",
        )
        .map_err(|e| format!("migrate server db: {e}"))?;

        let (notifier, _) = broadcast::channel(256);
        Ok(Self {
            db: Arc::new(Mutex::new(conn)),
            notifier,
            fast_auth_kdf,
        })
    }

    fn argon2(&self) -> Argon2<'static> {
        if self.fast_auth_kdf {
            let params = Params::new(1024, 1, 1, None).expect("valid test argon2 params");
            Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        } else {
            let params = Params::new(19_456, 2, 1, None).expect("valid argon2 params");
            Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        }
    }
}

/// Builds the Axum router with all zero-knowledge auth, vault header, sync, and WebSocket routes.
pub fn build_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health_handler))
        .route("/v1/auth/register", post(register_handler))
        .route("/v1/auth/login", post(login_handler))
        .route(
            "/v1/vault/header",
            get(get_vault_header_handler).put(put_vault_header_handler),
        )
        .route("/v1/sync/push", post(sync_push_handler))
        .route("/v1/sync/pull", get(sync_pull_handler))
        .route("/v1/sync/ws", get(sync_ws_handler))
        .with_state(state)
}

type ApiResult<T> = Result<Json<T>, (StatusCode, Json<ApiErrorBody>)>;

fn api_err(status: StatusCode, msg: impl Into<String>) -> (StatusCode, Json<ApiErrorBody>) {
    (status, Json(ApiErrorBody { error: msg.into() }))
}

fn normalize_handle(raw: &str) -> Result<String, (StatusCode, Json<ApiErrorBody>)> {
    let clean = raw.trim().to_ascii_lowercase();
    if clean.len() < 3 || clean.len() > 96 {
        return Err(api_err(
            StatusCode::BAD_REQUEST,
            "account handle must be between 3 and 96 characters",
        ));
    }
    Ok(clean)
}

fn hash_token(token: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(token.as_bytes());
    let digest = hasher.finalize();
    let mut out = String::with_capacity(64);
    for byte in digest {
        use std::fmt::Write as _;
        let _ = write!(&mut out, "{byte:02x}");
    }
    out
}

fn generate_access_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    format!("sutra_{}", BASE64.encode(bytes))
}

struct AuthedDevice {
    account_id: Uuid,
    device_id: DeviceId,
}

fn authenticate_token(
    state: &AppState,
    token: &str,
) -> Result<AuthedDevice, (StatusCode, Json<ApiErrorBody>)> {
    let token_hash = hash_token(token.trim());
    let conn = state
        .db
        .lock()
        .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
    let row: Option<(String, String)> = conn
        .query_row(
            "SELECT account_id, id FROM devices WHERE token_hash = ?1",
            params![token_hash],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let Some((account_id_str, device_id_str)) = row else {
        return Err(api_err(
            StatusCode::UNAUTHORIZED,
            "invalid or expired token",
        ));
    };
    let account_id = Uuid::parse_str(&account_id_str)
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let device_id = DeviceId(
        Uuid::parse_str(&device_id_str)
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?,
    );
    Ok(AuthedDevice {
        account_id,
        device_id,
    })
}

fn authenticate_headers(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<AuthedDevice, (StatusCode, Json<ApiErrorBody>)> {
    let auth = headers
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| api_err(StatusCode::UNAUTHORIZED, "missing Authorization header"))?;
    let token = auth
        .strip_prefix("Bearer ")
        .ok_or_else(|| api_err(StatusCode::UNAUTHORIZED, "expected Bearer token"))?;
    authenticate_token(state, token)
}

async fn health_handler() -> Json<ServerHealth> {
    Json(ServerHealth {
        service: "sutra-server".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        protocol_version: PROTOCOL_VERSION,
        status: "ok".to_string(),
    })
}

async fn register_handler(
    State(state): State<AppState>,
    Json(req): Json<AuthRegisterRequest>,
) -> ApiResult<AuthSessionResponse> {
    let handle = normalize_handle(&req.account_handle)?;
    if req.password.len() < 8 {
        return Err(api_err(
            StatusCode::BAD_REQUEST,
            "account password must be at least 8 characters",
        ));
    }

    let salt = SaltString::generate(&mut OsRng);
    let password_hash = state
        .argon2()
        .hash_password(req.password.as_bytes(), &salt)
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .to_string();

    let account_id = Uuid::now_v7();
    let device_id = DeviceId::new();
    let access_token = generate_access_token();
    let token_hash = hash_token(&access_token);
    let now = Utc::now().to_rfc3339();
    let device_name = if req.device_name.trim().is_empty() {
        "SUTRA Device".to_string()
    } else {
        req.device_name.trim().chars().take(64).collect()
    };

    let mut conn = state
        .db
        .lock()
        .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
    let tx = conn
        .transaction()
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let insert_acc = tx.execute(
        "INSERT INTO accounts (id, handle, password_hash, vault_header_json, created_at)
         VALUES (?1, ?2, ?3, NULL, ?4)",
        params![account_id.to_string(), handle, password_hash, now],
    );
    if let Err(err) = insert_acc {
        if err.to_string().contains("UNIQUE") {
            return Err(api_err(
                StatusCode::CONFLICT,
                "an account with that handle already exists",
            ));
        }
        return Err(api_err(StatusCode::INTERNAL_SERVER_ERROR, err.to_string()));
    }

    tx.execute(
        "INSERT INTO devices (id, account_id, device_name, token_hash, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            device_id.0.to_string(),
            account_id.to_string(),
            device_name,
            token_hash,
            now
        ],
    )
    .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    tx.commit()
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(Json(AuthSessionResponse {
        account_id,
        account_handle: handle,
        device_id,
        access_token,
        has_vault_header: false,
    }))
}

async fn login_handler(
    State(state): State<AppState>,
    Json(req): Json<AuthLoginRequest>,
) -> ApiResult<AuthSessionResponse> {
    let handle = normalize_handle(&req.account_handle)?;
    let (account_id, password_hash, has_vault_header): (Uuid, String, bool) = {
        let conn = state
            .db
            .lock()
            .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
        let row: Option<(String, String, Option<String>)> = conn
            .query_row(
                "SELECT id, password_hash, vault_header_json FROM accounts WHERE handle = ?1",
                params![handle],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

        let Some((id_str, pw_hash, vh)) = row else {
            return Err(api_err(
                StatusCode::UNAUTHORIZED,
                "invalid handle or password",
            ));
        };
        let id = Uuid::parse_str(&id_str)
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        (id, pw_hash, vh.is_some())
    };

    let parsed_hash = PasswordHash::new(&password_hash)
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    state
        .argon2()
        .verify_password(req.password.as_bytes(), &parsed_hash)
        .map_err(|_| api_err(StatusCode::UNAUTHORIZED, "invalid handle or password"))?;

    let device_id = DeviceId::new();
    let access_token = generate_access_token();
    let token_hash = hash_token(&access_token);
    let now = Utc::now().to_rfc3339();
    let device_name = if req.device_name.trim().is_empty() {
        "SUTRA Device".to_string()
    } else {
        req.device_name.trim().chars().take(64).collect()
    };

    let conn = state
        .db
        .lock()
        .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
    conn.execute(
        "INSERT INTO devices (id, account_id, device_name, token_hash, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            device_id.0.to_string(),
            account_id.to_string(),
            device_name,
            token_hash,
            now
        ],
    )
    .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(Json(AuthSessionResponse {
        account_id,
        account_handle: handle,
        device_id,
        access_token,
        has_vault_header,
    }))
}

async fn get_vault_header_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> ApiResult<VaultHeaderResponse> {
    let authed = authenticate_headers(&state, &headers)?;
    let conn = state
        .db
        .lock()
        .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
    let vault_header_json: Option<String> = conn
        .query_row(
            "SELECT vault_header_json FROM accounts WHERE id = ?1",
            params![authed.account_id.to_string()],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .flatten();

    Ok(Json(VaultHeaderResponse { vault_header_json }))
}

async fn put_vault_header_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<VaultHeaderPayload>,
) -> ApiResult<VaultHeaderResponse> {
    let authed = authenticate_headers(&state, &headers)?;
    if req.vault_header_json.trim().is_empty() || req.vault_header_json.len() > 16_384 {
        return Err(api_err(
            StatusCode::BAD_REQUEST,
            "invalid vault header size",
        ));
    }
    let conn = state
        .db
        .lock()
        .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
    conn.execute(
        "UPDATE accounts SET vault_header_json = ?1 WHERE id = ?2",
        params![req.vault_header_json, authed.account_id.to_string()],
    )
    .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(Json(VaultHeaderResponse {
        vault_header_json: Some(req.vault_header_json),
    }))
}

async fn sync_push_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<SyncPushRequest>,
) -> ApiResult<SyncPushResponse> {
    let authed = authenticate_headers(&state, &headers)?;
    let now = Utc::now().to_rfc3339();
    let mut accepted_op_ids = Vec::with_capacity(req.envelopes.len());

    let latest_seq: i64 = {
        let mut conn = state
            .db
            .lock()
            .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
        let tx = conn
            .transaction()
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

        for env in &req.envelopes {
            let nonce_b64 = BASE64.encode(env.nonce);
            let ciphertext_b64 = BASE64.encode(&env.ciphertext);
            tx.execute(
                "INSERT OR IGNORE INTO envelopes (
                    account_id, op_id, record_id, device_id, hlc_ms, hlc_counter,
                    nonce_b64, ciphertext_b64, created_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    authed.account_id.to_string(),
                    env.op_id.to_string(),
                    env.record_id.to_string(),
                    env.device_id.0.to_string(),
                    env.hlc_ms,
                    i64::from(env.hlc_counter),
                    nonce_b64,
                    ciphertext_b64,
                    now,
                ],
            )
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            accepted_op_ids.push(env.op_id);
        }

        let latest: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(seq), 0) FROM envelopes WHERE account_id = ?1",
                params![authed.account_id.to_string()],
                |r| r.get(0),
            )
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

        tx.commit()
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        latest
    };

    if !accepted_op_ids.is_empty() {
        let _ = state.notifier.send(SyncRealtimeNotice {
            account_id: authed.account_id,
            latest_seq,
            origin_device_id: authed.device_id,
        });
    }

    Ok(Json(SyncPushResponse {
        accepted_op_ids,
        latest_seq,
    }))
}

#[derive(Debug, Deserialize)]
struct PullQuery {
    #[serde(default)]
    after_seq: i64,
    #[serde(default = "default_pull_limit")]
    limit: usize,
}

const fn default_pull_limit() -> usize {
    200
}

async fn sync_pull_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<PullQuery>,
) -> ApiResult<SyncPullResponse> {
    let authed = authenticate_headers(&state, &headers)?;
    let limit = query.limit.clamp(1, 500);
    let fetch_limit = i64::try_from(limit + 1).unwrap_or(501);

    let conn = state
        .db
        .lock()
        .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "server db lock poisoned"))?;
    let mut stmt = conn
        .prepare(
            "SELECT seq, op_id, record_id, device_id, hlc_ms, hlc_counter, nonce_b64, ciphertext_b64
             FROM envelopes
             WHERE account_id = ?1 AND seq > ?2
             ORDER BY seq ASC
             LIMIT ?3",
        )
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let rows = stmt
        .query_map(
            params![authed.account_id.to_string(), query.after_seq, fetch_limit],
            |r| {
                let seq: i64 = r.get(0)?;
                let op_id: String = r.get(1)?;
                let record_id: String = r.get(2)?;
                let device_id: String = r.get(3)?;
                let hlc_ms: i64 = r.get(4)?;
                let hlc_counter: i64 = r.get(5)?;
                let nonce_b64: String = r.get(6)?;
                let ciphertext_b64: String = r.get(7)?;
                Ok((
                    seq,
                    op_id,
                    record_id,
                    device_id,
                    hlc_ms,
                    hlc_counter,
                    nonce_b64,
                    ciphertext_b64,
                ))
            },
        )
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let mut envelopes = Vec::new();
    for row in rows {
        let (seq, op_id, record_id, device_id, hlc_ms, hlc_counter, nonce_b64, ciphertext_b64) =
            row.map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let nonce_vec = BASE64
            .decode(nonce_b64)
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let nonce: [u8; 24] = nonce_vec
            .try_into()
            .map_err(|_| api_err(StatusCode::INTERNAL_SERVER_ERROR, "corrupt nonce length"))?;
        let ciphertext = BASE64
            .decode(ciphertext_b64)
            .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        envelopes.push(SequencedEnvelope {
            seq,
            envelope: EncryptedEnvelope {
                op_id: Uuid::parse_str(&op_id)
                    .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?,
                record_id: Uuid::parse_str(&record_id)
                    .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?,
                device_id: DeviceId(
                    Uuid::parse_str(&device_id)
                        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?,
                ),
                hlc_ms,
                hlc_counter: u32::try_from(hlc_counter).unwrap_or(0),
                nonce,
                ciphertext,
            },
        });
    }

    let has_more = envelopes.len() > limit;
    if has_more {
        envelopes.truncate(limit);
    }

    let latest_seq: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(seq), 0) FROM envelopes WHERE account_id = ?1",
            params![authed.account_id.to_string()],
            |r| r.get(0),
        )
        .map_err(|e| api_err(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(Json(SyncPullResponse {
        envelopes,
        latest_seq,
        has_more,
    }))
}

#[derive(Debug, Deserialize)]
struct WsQuery {
    token: String,
}

async fn sync_ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
    Query(query): Query<WsQuery>,
) -> impl IntoResponse {
    match authenticate_token(&state, &query.token) {
        Ok(authed) => ws.on_upgrade(move |socket| handle_ws_socket(socket, state, authed)),
        Err(err) => err.into_response(),
    }
}

async fn handle_ws_socket(mut socket: WebSocket, state: AppState, authed: AuthedDevice) {
    let mut rx = state.notifier.subscribe();
    loop {
        tokio::select! {
            notice = rx.recv() => {
                match notice {
                    Ok(ev) if ev.account_id == authed.account_id && ev.origin_device_id != authed.device_id => {
                        if let Ok(text) = serde_json::to_string(&ev) {
                            if socket.send(Message::Text(text.into())).await.is_err() {
                                break;
                            }
                        }
                    }
                    Ok(_) | Err(broadcast::error::RecvError::Lagged(_)) => {}
                    Err(broadcast::error::RecvError::Closed) => break,
                }
            }
            incoming = socket.recv() => {
                match incoming {
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(Message::Ping(p))) => {
                        let _ = socket.send(Message::Pong(p)).await;
                    }
                    _ => {}
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::Body,
        http::{Method, Request},
    };
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    async fn json_request<T: serde::de::DeserializeOwned>(
        app: &Router,
        method: Method,
        uri: &str,
        token: Option<&str>,
        body: Option<serde_json::Value>,
    ) -> (StatusCode, T) {
        let mut builder = Request::builder().method(method).uri(uri);
        if let Some(tok) = token {
            builder = builder.header(AUTHORIZATION, format!("Bearer {tok}"));
        }
        let req = if let Some(val) = body {
            builder
                .header("content-type", "application/json")
                .body(Body::from(serde_json::to_vec(&val).expect("encode json")))
                .expect("build request")
        } else {
            builder.body(Body::empty()).expect("build request")
        };

        let response = app.clone().oneshot(req).await.expect("call router");
        let status = response.status();
        let bytes = response
            .into_body()
            .collect()
            .await
            .expect("collect body")
            .to_bytes();
        let parsed: T = serde_json::from_slice(&bytes).expect("parse response json");
        (status, parsed)
    }

    #[tokio::test]
    async fn health_endpoint_returns_ok_and_protocol_version() {
        let state = AppState::open_in_memory().expect("in-memory state");
        let app = build_router(state);
        let (status, health): (StatusCode, ServerHealth) =
            json_request(&app, Method::GET, "/health", None, None).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(health.service, "sutra-server");
        assert_eq!(health.status, "ok");
        assert_eq!(health.protocol_version, PROTOCOL_VERSION);
    }

    #[tokio::test]
    async fn two_devices_register_upload_vault_header_push_and_pull_envelopes() {
        let state = AppState::open_in_memory().expect("in-memory state");
        let app = build_router(state);

        // Device A registers
        let (st, dev_a): (StatusCode, AuthSessionResponse) = json_request(
            &app,
            Method::POST,
            "/v1/auth/register",
            None,
            Some(serde_json::json!({
                "account_handle": "deb@sutra.ink",
                "password": "my-strong-sync-password",
                "device_name": "Windows Desktop"
            })),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert!(!dev_a.has_vault_header);

        // Device A uploads opaque VaultHeader
        let (st, vh_res): (StatusCode, VaultHeaderResponse) = json_request(
            &app,
            Method::PUT,
            "/v1/vault/header",
            Some(&dev_a.access_token),
            Some(serde_json::json!({
                "vault_header_json": "{\"version\":1,\"opaque\":\"wrapped\"}"
            })),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert!(vh_res.vault_header_json.is_some());

        // Device A pushes an encrypted envelope
        let op_id = Uuid::now_v7();
        let env = EncryptedEnvelope {
            op_id,
            record_id: Uuid::now_v7(),
            device_id: dev_a.device_id,
            hlc_ms: 1_766_600_000_000,
            hlc_counter: 0,
            nonce: [11u8; 24],
            ciphertext: vec![9, 8, 7, 6, 5, 4],
        };
        let (st, push_res): (StatusCode, SyncPushResponse) = json_request(
            &app,
            Method::POST,
            "/v1/sync/push",
            Some(&dev_a.access_token),
            Some(
                serde_json::to_value(SyncPushRequest {
                    envelopes: vec![env.clone()],
                })
                .unwrap(),
            ),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(push_res.accepted_op_ids, vec![op_id]);
        assert_eq!(push_res.latest_seq, 1);

        // Device B (Android) logs in and sees the vault header + encrypted envelope
        let (st, dev_b): (StatusCode, AuthSessionResponse) = json_request(
            &app,
            Method::POST,
            "/v1/auth/login",
            None,
            Some(serde_json::json!({
                "account_handle": "deb@sutra.ink",
                "password": "my-strong-sync-password",
                "device_name": "Android Phone"
            })),
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert!(dev_b.has_vault_header);
        assert_ne!(dev_a.device_id, dev_b.device_id);

        let (st, pulled): (StatusCode, SyncPullResponse) = json_request(
            &app,
            Method::GET,
            "/v1/sync/pull?after_seq=0",
            Some(&dev_b.access_token),
            None,
        )
        .await;
        assert_eq!(st, StatusCode::OK);
        assert_eq!(pulled.envelopes.len(), 1);
        assert_eq!(pulled.envelopes[0].seq, 1);
        assert_eq!(pulled.envelopes[0].envelope, env);
        assert!(!pulled.has_more);
    }
}
