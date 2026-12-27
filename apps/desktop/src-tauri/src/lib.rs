//! Tauri v2 desktop bridge for SUTRA.
//! Exposes `sutra-core` local SQLite storage, procedural Sumi-e ASCII rendering,
//! and frameless floating book window controls to the Svelte 5 / `WebGL2` renderer.
#![allow(clippy::needless_pass_by_value)]

mod sync_client;

use chrono::{Duration, NaiveDate, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use sutra_core::{
    ascii_photo::{render_encoded_image, AsciiPhotoOptions, AsciiPhotoRender},
    ascii_scene::{render_burn_frame, render_scene_frame, AsciiSceneFrame},
    core_status,
    crypto::VaultSession,
    model::{
        analyze_emotion_blend, Attachment, AttachmentKind, Book, BookTheme, CoverFabric,
        EmotionBlendSummary, EmotionKind, EmotionWeight, HankoStamp, SpreadEntry, SpreadSide,
        SumiSceneKind,
    },
    storage::{JournalStore, SearchHit},
    CoreStatus,
};
use sutra_protocol::{BookId, EntryId};
use sync_client::{
    authenticate_with_server, build_status, create_local_vault_in_memory, execute_sync_round,
    fetch_remote_vault_header, init_local_vault, save_sync_credentials, upload_remote_vault_header,
    SyncConnectRequest, SyncConnectResponse, SyncRunResult, VaultSetupResponse, VaultSyncStatus,
    META_ACCESS_TOKEN, META_ACCOUNT_HANDLE, META_LAST_SYNC_AT, META_SERVER_URL,
};
use tauri::{Manager, State};
use uuid::Uuid;

struct AppState {
    store: Mutex<JournalStore>,
    vault: Mutex<Option<VaultSession>>,
    sync_gate: tauri::async_runtime::Mutex<()>,
    http: Client,
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
enum WindowMode {
    Closed,
    Open,
    Shelf,
}

#[derive(Debug, Clone, Deserialize)]
struct CreateBookRequest {
    title: String,
    subtitle: String,
    theme: BookTheme,
    cover_fabric: CoverFabric,
    seal_inscription: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct AddAttachmentRequest {
    entry_id: String,
    kind: AttachmentKind,
    side: SpreadSide,
    title: String,
    ascii_payload: Option<String>,
    blob_ref: Option<String>,
    duration_ms: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
struct SpreadBundle {
    entry: SpreadEntry,
    emotion_summary: EmotionBlendSummary,
    attachments: Vec<Attachment>,
}

fn lock_store<'a>(
    state: &'a State<'_, AppState>,
) -> Result<std::sync::MutexGuard<'a, JournalStore>, String> {
    state
        .store
        .lock()
        .map_err(|_| "internal state lock poisoned".to_string())
}

fn require_vault_unlocked(state: &State<'_, AppState>, store: &JournalStore) -> Result<(), String> {
    let vault_initialized = store
        .load_vault_header()
        .map_err(|e| e.to_string())?
        .is_some();
    if !vault_initialized {
        return Ok(());
    }
    let unlocked = state
        .vault
        .lock()
        .map_err(|_| "vault lock poisoned".to_string())?
        .is_some();
    if unlocked {
        Ok(())
    } else {
        Err("vault is locked — unlock with your passphrase first".to_string())
    }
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

    // Seed two starter spreads in Daily Chronicle so page flipping works immediately on first open.
    let yesterday = today - Duration::days(1);
    let mut entry1 = SpreadEntry::new(daily.id, yesterday);
    entry1.title = "First Rain Against the Paper Screen".to_string();
    entry1.day_narrative = "Brewed roasted hojicha early in the morning and listened to rain gather along the eaves. Spent the afternoon sketching ideas for a quieter way to keep track of time.".to_string();
    entry1.truth_narrative = "Beneath the surface calm, I noticed how much lighter my chest felt once I stopped rushing the afternoon. Some days don't need an achievement to matter.".to_string();
    entry1.emotions = vec![
        EmotionWeight::new(EmotionKind::Melancholy, 55, None).map_err(|e| e.to_string())?,
        EmotionWeight::new(EmotionKind::Serenity, 72, None).map_err(|e| e.to_string())?,
    ];
    entry1.energy_level = Some(58);
    entry1.calm_level = Some(82);
    entry1.body_feel = "Warm tea in cold hands, shoulders finally dropping.".to_string();
    entry1.hanko_stamp = Some(HankoStamp {
        glyph: "静".to_string(),
        caption: Some("Stillness".to_string()),
        stamped_at: now - Duration::days(1),
    });
    entry1.tags = vec!["rain".into(), "tea".into(), "quiet".into()];
    entry1.is_bookmarked = true;
    store
        .upsert_entry(&entry1, now)
        .map_err(|e| e.to_string())?;

    let mut entry2 = SpreadEntry::new(daily.id, today);
    entry2.title = "Lantern Glow at Dusk".to_string();
    entry2.day_narrative = "Opened a fresh thread-bound volume today. Walked outside just as dusk settled into deep indigo and the street lamps flickered awake.".to_string();
    entry2.truth_narrative = "Honestly? A mix of quiet hope and tired determination. Writing both sides down—what happened and how it actually felt—makes the day feel whole.".to_string();
    entry2.emotions = vec![
        EmotionWeight::new(EmotionKind::QuietHope, 80, None).map_err(|e| e.to_string())?,
        EmotionWeight::new(EmotionKind::Gratitude, 64, None).map_err(|e| e.to_string())?,
        EmotionWeight::new(EmotionKind::Exhaustion, 38, None).map_err(|e| e.to_string())?,
    ];
    entry2.energy_level = Some(66);
    entry2.calm_level = Some(76);
    entry2.body_feel = "Steady breath, eyes slightly heavy, mind clear.".to_string();
    entry2.hanko_stamp = Some(HankoStamp {
        glyph: "灯".to_string(),
        caption: Some("Lantern".to_string()),
        stamped_at: now,
    });
    entry2.tags = vec!["dusk".into(), "beginning".into()];
    store
        .upsert_entry(&entry2, now)
        .map_err(|e| e.to_string())?;

    // Seed one nocturnal spread in Midnight Dream Scroll.
    let mut dream_entry = SpreadEntry::new(dreams.id, today);
    dream_entry.title = "Koi Beneath Thin Ice".to_string();
    dream_entry.day_narrative = "Dreamed of a silent courtyard pond lit only by red paper lanterns drifting above dark water.".to_string();
    dream_entry.truth_narrative = "Woke up carrying a strange wonder that lingered for an hour—like remembering a place I have never visited.".to_string();
    dream_entry.emotions = vec![
        EmotionWeight::new(EmotionKind::Wonder, 84, None).map_err(|e| e.to_string())?,
        EmotionWeight::new(EmotionKind::Longing, 45, None).map_err(|e| e.to_string())?,
    ];
    dream_entry.energy_level = Some(48);
    dream_entry.calm_level = Some(88);
    dream_entry.body_feel = "Weightless, half-awake.".to_string();
    dream_entry.tags = vec!["dream".into(), "koi".into()];
    store
        .upsert_entry(&dream_entry, now)
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[tauri::command]
fn get_core_status() -> CoreStatus {
    core_status()
}

#[tauri::command]
fn list_books(state: State<'_, AppState>) -> Result<Vec<Book>, String> {
    let store = lock_store(&state)?;
    store.list_books(false).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_book(state: State<'_, AppState>, req: CreateBookRequest) -> Result<Book, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let existing = store.list_books(true).map_err(|e| e.to_string())?;
    let mut book = Book::new(req.title, req.subtitle, req.theme, req.cover_fabric)
        .map_err(|e| e.to_string())?;
    if let Some(seal) = req.seal_inscription {
        let trimmed = seal.trim();
        if !trimmed.is_empty() {
            book.seal_inscription = trimmed.chars().take(2).collect();
        }
    }
    book.sort_order = i32::try_from(existing.len()).unwrap_or(0);
    store.upsert_book(&book).map_err(|e| e.to_string())?;

    // Give every newly bound book a welcoming blank spread for today.
    let today = Utc::now().date_naive();
    let starter = SpreadEntry::new(book.id, today);
    store
        .upsert_entry(&starter, Utc::now())
        .map_err(|e| e.to_string())?;
    Ok(book)
}

#[tauri::command]
fn update_book_theme(
    state: State<'_, AppState>,
    book_id: String,
    theme: BookTheme,
) -> Result<Book, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let uuid = Uuid::parse_str(&book_id).map_err(|e| e.to_string())?;
    let mut book = store
        .get_book(BookId(uuid))
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "book not found".to_string())?;
    book.theme = theme;
    book.updated_at = Utc::now();
    store.upsert_book(&book).map_err(|e| e.to_string())?;
    Ok(book)
}

#[tauri::command]
fn list_entries_for_book(
    state: State<'_, AppState>,
    book_id: String,
) -> Result<Vec<SpreadBundle>, String> {
    let store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let uuid = Uuid::parse_str(&book_id).map_err(|e| e.to_string())?;
    let now = Utc::now();
    let entries = store
        .list_entries_for_book(BookId(uuid), now)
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
    Ok(bundles)
}

#[tauri::command]
fn create_spread_entry(
    state: State<'_, AppState>,
    book_id: String,
    entry_date: Option<String>,
) -> Result<SpreadBundle, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let uuid = Uuid::parse_str(&book_id).map_err(|e| e.to_string())?;
    let date = match entry_date {
        Some(raw) => NaiveDate::parse_from_str(&raw, "%Y-%m-%d").map_err(|e| e.to_string())?,
        None => Utc::now().date_naive(),
    };
    let entry = SpreadEntry::new(BookId(uuid), date);
    store
        .upsert_entry(&entry, Utc::now())
        .map_err(|e| e.to_string())?;
    let emotion_summary = analyze_emotion_blend(&entry.emotions);
    Ok(SpreadBundle {
        entry,
        emotion_summary,
        attachments: Vec::new(),
    })
}

#[tauri::command]
fn save_spread_entry(
    state: State<'_, AppState>,
    mut entry: SpreadEntry,
) -> Result<SpreadBundle, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let now = Utc::now();
    entry.updated_at = now;
    entry.version = entry.version.saturating_add(1);
    store.upsert_entry(&entry, now).map_err(|e| e.to_string())?;
    let viewed = entry.view_at(now);
    let emotion_summary = analyze_emotion_blend(&viewed.emotions);
    let attachments = if viewed.is_time_capsule_locked(now) {
        Vec::new()
    } else {
        store
            .list_attachments(viewed.id)
            .map_err(|e| e.to_string())?
    };
    Ok(SpreadBundle {
        entry: viewed,
        emotion_summary,
        attachments,
    })
}

#[tauri::command]
fn add_attachment(
    state: State<'_, AppState>,
    req: AddAttachmentRequest,
) -> Result<Attachment, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let entry_uuid = Uuid::parse_str(&req.entry_id).map_err(|e| e.to_string())?;
    let attachment = Attachment {
        id: Uuid::now_v7(),
        entry_id: EntryId(entry_uuid),
        kind: req.kind,
        side: req.side,
        title: req.title.trim().to_string(),
        ascii_payload: req.ascii_payload,
        blob_ref: req.blob_ref,
        duration_ms: req.duration_ms,
        created_at: Utc::now(),
    };
    store
        .add_attachment(&attachment)
        .map_err(|e| e.to_string())?;
    Ok(attachment)
}

#[tauri::command]
fn delete_attachment(state: State<'_, AppState>, attachment_id: String) -> Result<bool, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let uuid = Uuid::parse_str(&attachment_id).map_err(|e| e.to_string())?;
    store.delete_attachment(uuid).map_err(|e| e.to_string())
}

#[tauri::command]
fn convert_photo_to_ascii(
    bytes: Vec<u8>,
    options: AsciiPhotoOptions,
) -> Result<AsciiPhotoRender, String> {
    render_encoded_image(&bytes, options).map_err(|e| e.to_string())
}

#[tauri::command]
fn burn_spread_entry(
    state: State<'_, AppState>,
    entry_id: String,
    hard_wipe: bool,
) -> Result<bool, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let uuid = Uuid::parse_str(&entry_id).map_err(|e| e.to_string())?;
    store
        .burn_entry(EntryId(uuid), hard_wipe)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn toggle_entry_bookmark(
    state: State<'_, AppState>,
    entry_id: String,
    bookmarked: bool,
) -> Result<bool, String> {
    let mut store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let uuid = Uuid::parse_str(&entry_id).map_err(|e| e.to_string())?;
    store
        .set_bookmark(EntryId(uuid), bookmarked)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn search_entries(
    state: State<'_, AppState>,
    query: String,
    book_id: Option<String>,
) -> Result<Vec<SearchHit>, String> {
    let store = lock_store(&state)?;
    require_vault_unlocked(&state, &store)?;
    let book_filter = match book_id {
        Some(raw) => Some(BookId(Uuid::parse_str(&raw).map_err(|e| e.to_string())?)),
        None => None,
    };
    store
        .search_entries(&query, book_filter, 25, Utc::now())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn render_sumi_scene(
    scene: SumiSceneKind,
    width: usize,
    height: usize,
    frame: u64,
    intensity: f32,
) -> AsciiSceneFrame {
    render_scene_frame(scene, width, height, frame, intensity)
}

#[tauri::command]
fn render_burn_ritual(width: usize, height: usize, progress: f32, seed: u64) -> AsciiSceneFrame {
    render_burn_frame(width, height, progress, seed)
}

#[tauri::command]
#[allow(clippy::cast_possible_truncation, clippy::cast_possible_wrap)]
fn set_book_window_mode(window: tauri::WebviewWindow, mode: WindowMode) {
    // Pure Option A Floating Book Framing: tightly hug the floating 3D object around its center point!
    let (target_w, target_h) = match mode {
        WindowMode::Closed => (680.0_f64, 790.0_f64),
        WindowMode::Open => (1180.0_f64, 790.0_f64),
        WindowMode::Shelf => (1040.0_f64, 680.0_f64),
    };

    let scale = window.scale_factor().unwrap_or(1.0);
    let old_pos = window.outer_position().ok();
    let old_size = window.outer_size().ok();

    let _ = window.set_size(tauri::LogicalSize::new(target_w, target_h));

    if let (Some(pos), Some(size)) = (old_pos, old_size) {
        let new_phys_w = (target_w * scale).round() as i32;
        let new_phys_h = (target_h * scale).round() as i32;
        let center_x = pos.x + (size.width as i32) / 2;
        let center_y = pos.y + (size.height as i32) / 2;
        let mut next_x = center_x - new_phys_w / 2;
        let mut next_y = center_y - new_phys_h / 2;
        if let Ok(Some(monitor)) = window.current_monitor() {
            let area = monitor.work_area();
            let min_x = area.position.x + 16;
            let min_y = area.position.y + 16;
            let max_x = (area.position.x + area.size.width as i32 - new_phys_w - 16).max(min_x);
            let max_y = (area.position.y + area.size.height as i32 - new_phys_h - 16).max(min_y);
            next_x = next_x.clamp(min_x, max_x);
            next_y = next_y.clamp(min_y, max_y);
        }
        let _ = window.set_position(tauri::PhysicalPosition::new(next_x, next_y));
    } else {
        let _ = window.center();
    }
}

#[tauri::command]
fn start_drag_window(window: tauri::WebviewWindow) {
    let _ = window.start_dragging();
}

#[tauri::command]
fn get_vault_and_sync_status(state: State<'_, AppState>) -> Result<VaultSyncStatus, String> {
    let store = lock_store(&state)?;
    let unlocked = state
        .vault
        .lock()
        .map_err(|_| "vault lock poisoned".to_string())?
        .is_some();
    build_status(&store, unlocked)
}

#[tauri::command]
fn get_sync_ws_url(state: State<'_, AppState>) -> Result<Option<String>, String> {
    let store = lock_store(&state)?;
    let server_url = store.get_meta(META_SERVER_URL).map_err(|e| e.to_string())?;
    let token = store
        .get_meta(META_ACCESS_TOKEN)
        .map_err(|e| e.to_string())?;
    Ok(match (server_url, token) {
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
    })
}

#[tauri::command]
fn setup_vault_passphrase(
    state: State<'_, AppState>,
    passphrase: String,
) -> Result<VaultSetupResponse, String> {
    let mut store = lock_store(&state)?;
    if store
        .load_vault_header()
        .map_err(|e| e.to_string())?
        .is_some()
    {
        return Err("vault passphrase is already set — unlock it instead".to_string());
    }
    let (_header, recovery_key, session) = init_local_vault(&mut store, &passphrase)?;
    {
        let mut vault_guard = state
            .vault
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())?;
        *vault_guard = Some(session);
    }
    let status = build_status(&store, true)?;
    Ok(VaultSetupResponse {
        recovery_key,
        status,
    })
}

#[tauri::command]
fn unlock_vault(
    state: State<'_, AppState>,
    secret: String,
    use_recovery_key: bool,
) -> Result<VaultSyncStatus, String> {
    let store = lock_store(&state)?;
    let Some(header) = store.load_vault_header().map_err(|e| e.to_string())? else {
        return Err("no vault passphrase is configured on this device".to_string());
    };
    let session = if use_recovery_key {
        header
            .unlock_with_recovery_key(&secret)
            .map_err(|e| e.to_string())?
    } else {
        header
            .unlock_with_passphrase(&secret)
            .map_err(|e| e.to_string())?
    };
    {
        let mut vault_guard = state
            .vault
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())?;
        *vault_guard = Some(session);
    }
    build_status(&store, true)
}

#[tauri::command]
fn lock_vault(state: State<'_, AppState>) -> Result<VaultSyncStatus, String> {
    {
        let mut vault_guard = state
            .vault
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())?;
        *vault_guard = None;
    }
    let store = lock_store(&state)?;
    build_status(&store, false)
}

#[tauri::command]
async fn connect_sync_account(
    state: State<'_, AppState>,
    req: SyncConnectRequest,
) -> Result<SyncConnectResponse, String> {
    let _sync_guard = state.sync_gate.lock().await;
    if req.vault_passphrase.chars().count() < 8 {
        return Err("vault passphrase must be at least 8 characters long".to_string());
    }

    let (base_url, auth_session) = authenticate_with_server(&state.http, &req).await?;
    let remote_header =
        fetch_remote_vault_header(&state.http, &base_url, &auth_session.access_token).await?;

    let mut newly_generated_recovery: Option<String> = None;

    if let Some(header) = remote_header {
        // Server already has a zero-knowledge VaultHeader — unlock it with the user's passphrase!
        let session = header
            .unlock_with_passphrase(&req.vault_passphrase)
            .map_err(|_| {
                "vault passphrase did not unlock the synced account's encrypted vault".to_string()
            })?;
        {
            let mut store = lock_store(&state)?;
            let had_local_vault = store
                .load_vault_header()
                .map_err(|e| e.to_string())?
                .is_some();
            if !had_local_vault {
                // Fresh device joining an existing remote vault: drop starter-seed outbox rows
                // so default starter books do not duplicate inside the user's existing account.
                let _ = store.clear_pending_outbox();
            }
            store
                .save_vault_header(&header)
                .map_err(|e| e.to_string())?;
            save_sync_credentials(&mut store, &base_url, &auth_session)?;
            let _ = store.set_meta("sync_cursor_seq", "0");
        }
        let mut vault_guard = state
            .vault
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())?;
        *vault_guard = Some(session);
    } else {
        // First device linking this account — create or reuse local VaultHeader & upload opaque blob
        // BEFORE saving a brand-new header locally so network failures never lose the recovery key.
        let (header, session, needs_local_save) = {
            let store = lock_store(&state)?;
            if let Some(existing_header) = store.load_vault_header().map_err(|e| e.to_string())? {
                let s = existing_header
                    .unlock_with_passphrase(&req.vault_passphrase)
                    .map_err(|e| e.to_string())?;
                (existing_header, s, false)
            } else {
                let (h, rec, s) = create_local_vault_in_memory(&req.vault_passphrase)?;
                newly_generated_recovery = Some(rec);
                (h, s, true)
            }
        };

        upload_remote_vault_header(&state.http, &base_url, &auth_session.access_token, &header)
            .await?;

        {
            let mut store = lock_store(&state)?;
            if needs_local_save {
                store
                    .save_vault_header(&header)
                    .map_err(|e| e.to_string())?;
            }
            save_sync_credentials(&mut store, &base_url, &auth_session)?;
            let _ = store.set_meta("sync_cursor_seq", "0");
            let _ = store.enqueue_full_snapshot_for_sync();
        }
        let mut vault_guard = state
            .vault
            .lock()
            .map_err(|_| "vault lock poisoned".to_string())?;
        *vault_guard = Some(session);
    }

    let sync_res = execute_sync_round(&state.http, &state.store, &state.vault).await?;
    Ok(SyncConnectResponse {
        status: sync_res.status,
        recovery_key: newly_generated_recovery,
        pushed: sync_res.pushed,
        applied: sync_res.applied,
    })
}

#[tauri::command]
async fn sync_now(state: State<'_, AppState>) -> Result<SyncRunResult, String> {
    let _sync_guard = state.sync_gate.lock().await;
    execute_sync_round(&state.http, &state.store, &state.vault).await
}

#[tauri::command]
async fn disconnect_sync(state: State<'_, AppState>) -> Result<VaultSyncStatus, String> {
    let _sync_guard = state.sync_gate.lock().await;
    let mut store = lock_store(&state)?;
    let _ = store.delete_meta(META_SERVER_URL);
    let _ = store.delete_meta(META_ACCOUNT_HANDLE);
    let _ = store.delete_meta(META_ACCESS_TOKEN);
    let _ = store.delete_meta(META_LAST_SYNC_AT);
    let _ = store.delete_meta("sync_cursor_seq");
    let unlocked = state
        .vault
        .lock()
        .map_err(|_| "vault lock poisoned".to_string())?
        .is_some();
    build_status(&store, unlocked)
}

#[tauri::command]
fn toggle_maximize_window(window: tauri::WebviewWindow) -> bool {
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
        false
    } else {
        let _ = window.maximize();
        true
    }
}

/// Launches the SUTRA Tauri v2 desktop runtime with a persistent local SQLite store.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|err| format!("failed to resolve SUTRA app data directory: {err}"))?;
            std::fs::create_dir_all(&data_dir)
                .map_err(|err| format!("failed to create SUTRA data directory: {err}"))?;
            let db_path = data_dir.join("sutra.db");

            let mut store = JournalStore::open(&db_path).map_err(|err| {
                format!(
                    "failed to open SUTRA database at {} (refusing ephemeral fallback to prevent data loss): {err}",
                    db_path.display()
                )
            })?;
            if let Err(err) = seed_initial_shelf_if_empty(&mut store) {
                eprintln!("[sutra] initial shelf seed error: {err}");
            }

            app.manage(AppState {
                store: Mutex::new(store),
                vault: Mutex::new(None),
                sync_gate: tauri::async_runtime::Mutex::new(()),
                http: Client::builder()
                    .timeout(std::time::Duration::from_secs(20))
                    .redirect(reqwest::redirect::Policy::none())
                    .build()
                    .expect("build reqwest client"),
            });

            if let Some(win) = app.get_webview_window("main") {
                let _ = win.unminimize();
                let _ = win.show();
                let _ = win.set_focus();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_core_status,
            list_books,
            create_book,
            update_book_theme,
            list_entries_for_book,
            create_spread_entry,
            save_spread_entry,
            add_attachment,
            delete_attachment,
            convert_photo_to_ascii,
            burn_spread_entry,
            toggle_entry_bookmark,
            search_entries,
            render_sumi_scene,
            render_burn_ritual,
            set_book_window_mode,
            start_drag_window,
            toggle_maximize_window,
            get_vault_and_sync_status,
            get_sync_ws_url,
            setup_vault_passphrase,
            unlock_vault,
            lock_vault,
            connect_sync_account,
            sync_now,
            disconnect_sync
        ])
        .run(tauri::generate_context!())
        .expect("error while running SUTRA desktop application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn command_returns_valid_core_status() {
        let status = get_core_status();
        assert_eq!(status.app_name, "SUTRA");
        assert_eq!(status.available_themes.len(), 4);
    }

    #[test]
    fn initial_shelf_seeding_creates_three_books_and_starter_spreads() {
        let mut store = JournalStore::open_in_memory().expect("in-memory store");
        seed_initial_shelf_if_empty(&mut store).expect("seed shelf");
        // Calling twice is idempotent
        seed_initial_shelf_if_empty(&mut store).expect("idempotent seed");

        let books = store.list_books(false).expect("list books");
        assert_eq!(books.len(), 3);
        assert_eq!(books[0].title, "Daily Chronicle");
        assert_eq!(books[1].title, "Andon Evening Scroll");
        assert_eq!(books[2].title, "Unsent Letters");

        let entries = store
            .list_entries_for_book(books[0].id, Utc::now())
            .expect("list spreads");
        assert_eq!(entries.len(), 2);
    }

    #[test]
    fn scene_command_returns_valid_sumi_frame() {
        let frame = render_sumi_scene(SumiSceneKind::TempleLantern, 44, 12, 4, 0.7);
        assert_eq!(frame.width, 44);
        assert_eq!(frame.height, 12);
        assert_eq!(frame.lines.len(), 12);
    }
}
