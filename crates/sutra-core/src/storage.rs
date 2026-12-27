//! Local-first SQLite persistence layer with `FTS5` full-text search and sync outbox.
//!
//! Uses bundled SQLite (`rusqlite`) so Windows and Android require zero external
//! native database libraries.

use crate::crypto::VaultHeader;
use crate::model::{
    Attachment, AttachmentKind, Book, BookTheme, ContinuationPage, CoverFabric, EmotionWeight,
    HankoStamp, SpreadEntry, SpreadSide,
};
use crate::{SutraError, SutraResult};
use chrono::{DateTime, NaiveDate, SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use std::path::Path;
use sutra_protocol::{BookId, EntryId};
use uuid::Uuid;

const CURRENT_SCHEMA_VERSION: i32 = 3;

fn format_utc_ms(dt: DateTime<Utc>) -> String {
    dt.to_rfc3339_opts(SecondsFormat::Nanos, true)
}

/// Full-text search hit returned by `JournalStore::search_entries`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SearchHit {
    pub entry_id: EntryId,
    pub book_id: BookId,
    pub entry_date: NaiveDate,
    pub title: String,
    pub snippet: String,
    pub rank: f64,
}

/// Pending local mutation queued for E2EE sync with `sutra-server`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OutboxMutation {
    pub op_id: Uuid,
    pub record_kind: String,
    pub record_id: Uuid,
    pub hlc_ms: i64,
    pub hlc_counter: u32,
    pub payload_json: String,
}

/// Local-first SQLite journal store managing books, spreads, attachments, search, and sync queue.
pub struct JournalStore {
    conn: Connection,
    last_hlc_ms: i64,
    last_hlc_counter: u32,
}

impl JournalStore {
    /// Opens or creates a file-backed SUTRA SQLite database with WAL mode and migrations applied.
    pub fn open(path: impl AsRef<Path>) -> SutraResult<Self> {
        let conn = Connection::open(path).map_err(db_err)?;
        Self::initialize(conn)
    }

    /// Creates an isolated in-memory SQLite database (ideal for tests and previews).
    pub fn open_in_memory() -> SutraResult<Self> {
        let conn = Connection::open_in_memory().map_err(db_err)?;
        Self::initialize(conn)
    }

    fn initialize(conn: Connection) -> SutraResult<Self> {
        conn.execute_batch(
            "PRAGMA busy_timeout = 5000;
             PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;",
        )
        .map_err(db_err)?;

        run_migrations(&conn)?;

        // Seed HLC state from persisted outbox + LWW table so restarts never regress HLCs.
        let (last_hlc_ms, last_hlc_counter): (i64, u32) = conn
            .query_row(
                "SELECT hlc_ms, hlc_counter FROM (
                    SELECT hlc_ms, hlc_counter FROM sync_outbox
                    UNION ALL
                    SELECT hlc_ms, hlc_counter FROM sync_record_hlc
                 ) ORDER BY hlc_ms DESC, hlc_counter DESC LIMIT 1",
                [],
                |row| {
                    let ms: i64 = row.get(0)?;
                    let ctr: i64 = row.get(1)?;
                    Ok((ms, u32::try_from(ctr).unwrap_or(0)))
                },
            )
            .optional()
            .map_err(db_err)?
            .unwrap_or((0, 0));

        Ok(Self {
            conn,
            last_hlc_ms,
            last_hlc_counter,
        })
    }

    fn next_hlc(&mut self) -> (i64, u32) {
        let now_ms = Utc::now().timestamp_millis();
        if now_ms > self.last_hlc_ms {
            self.last_hlc_ms = now_ms;
            self.last_hlc_counter = 0;
        } else {
            self.last_hlc_counter = self.last_hlc_counter.saturating_add(1);
        }
        (self.last_hlc_ms, self.last_hlc_counter)
    }

    // ---------------------------------------------------------------------
    // Vault Header Metadata
    // ---------------------------------------------------------------------

    /// Persists an arbitrary string value in `vault_meta`.
    pub fn set_meta(&mut self, key: &str, value: &str) -> SutraResult<()> {
        self.conn
            .execute(
                "INSERT INTO vault_meta (key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![key, value],
            )
            .map_err(db_err)?;
        Ok(())
    }

    /// Reads an arbitrary string value from `vault_meta`.
    pub fn get_meta(&self, key: &str) -> SutraResult<Option<String>> {
        self.conn
            .query_row(
                "SELECT value FROM vault_meta WHERE key = ?1",
                params![key],
                |row| row.get(0),
            )
            .optional()
            .map_err(db_err)
    }

    /// Deletes a key from `vault_meta`.
    pub fn delete_meta(&mut self, key: &str) -> SutraResult<()> {
        self.conn
            .execute("DELETE FROM vault_meta WHERE key = ?1", params![key])
            .map_err(db_err)?;
        Ok(())
    }

    /// Persists the zero-knowledge `VaultHeader` (contains no plaintext keys).
    pub fn save_vault_header(&mut self, header: &VaultHeader) -> SutraResult<()> {
        let json = serde_json::to_string(header).map_err(serde_err)?;
        self.set_meta("vault_header", &json)
    }

    /// Loads the stored `VaultHeader`, if a vault has been initialized.
    pub fn load_vault_header(&self) -> SutraResult<Option<VaultHeader>> {
        match self.get_meta("vault_header")? {
            None => Ok(None),
            Some(json) => Ok(Some(serde_json::from_str(&json).map_err(serde_err)?)),
        }
    }

    // ---------------------------------------------------------------------
    // Books (Wooden Bookshelf)
    // ---------------------------------------------------------------------

    /// Inserts or updates a physical book and records a sync outbox mutation.
    pub fn upsert_book(&mut self, book: &Book) -> SutraResult<()> {
        if book.title.trim().is_empty() {
            return Err(SutraError::Validation(
                "book title must not be empty".to_string(),
            ));
        }
        let (hlc_ms, hlc_counter) = self.next_hlc();
        let theme_json = serde_json::to_string(&book.theme).map_err(serde_err)?;
        let fabric_json = serde_json::to_string(&book.cover_fabric).map_err(serde_err)?;
        let payload_json = serde_json::to_string(book).map_err(serde_err)?;

        let tx = self.conn.transaction().map_err(db_err)?;
        tx.execute(
            "INSERT INTO books (
                id, title, subtitle, theme, cover_fabric, seal_inscription,
                cover_ascii, sort_order, is_archived, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                subtitle = excluded.subtitle,
                theme = excluded.theme,
                cover_fabric = excluded.cover_fabric,
                seal_inscription = excluded.seal_inscription,
                cover_ascii = excluded.cover_ascii,
                sort_order = excluded.sort_order,
                is_archived = excluded.is_archived,
                updated_at = excluded.updated_at",
            params![
                book.id.0.to_string(),
                book.title,
                book.subtitle,
                theme_json,
                fabric_json,
                book.seal_inscription,
                book.cover_ascii,
                book.sort_order,
                i32::from(book.is_archived),
                book.created_at.to_rfc3339(),
                book.updated_at.to_rfc3339(),
            ],
        )
        .map_err(db_err)?;

        enqueue_outbox(&tx, "book", book.id.0, hlc_ms, hlc_counter, &payload_json)?;
        record_local_hlc(&tx, "book", book.id.0, hlc_ms, hlc_counter)?;
        tx.commit().map_err(db_err)?;
        Ok(())
    }

    /// Fetches a single book by ID.
    pub fn get_book(&self, id: BookId) -> SutraResult<Option<Book>> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, title, subtitle, theme, cover_fabric, seal_inscription,
                        cover_ascii, sort_order, is_archived, created_at, updated_at
                 FROM books WHERE id = ?1",
            )
            .map_err(db_err)?;
        let row = stmt
            .query_row(params![id.0.to_string()], row_to_book)
            .optional()
            .map_err(db_err)?;
        row.transpose()
    }

    /// Lists all books on the wooden shelf ordered by `sort_order`, then `created_at`.
    pub fn list_books(&self, include_archived: bool) -> SutraResult<Vec<Book>> {
        let sql = if include_archived {
            "SELECT id, title, subtitle, theme, cover_fabric, seal_inscription,
                    cover_ascii, sort_order, is_archived, created_at, updated_at
             FROM books ORDER BY sort_order ASC, created_at ASC"
        } else {
            "SELECT id, title, subtitle, theme, cover_fabric, seal_inscription,
                    cover_ascii, sort_order, is_archived, created_at, updated_at
             FROM books WHERE is_archived = 0 ORDER BY sort_order ASC, created_at ASC"
        };
        let mut stmt = self.conn.prepare(sql).map_err(db_err)?;
        let rows = stmt.query_map([], row_to_book).map_err(db_err)?;
        let mut books = Vec::new();
        for item in rows {
            books.push(item.map_err(db_err)??);
        }
        Ok(books)
    }

    /// Deletes a book and cascades deletion to all its spreads, attachments, and FTS index rows.
    pub fn delete_book(&mut self, id: BookId) -> SutraResult<bool> {
        let (hlc_ms, hlc_counter) = self.next_hlc();
        let id_str = id.0.to_string();
        let tx = self.conn.transaction().map_err(db_err)?;
        tx.execute(
            "DELETE FROM entries_fts WHERE book_id = ?1",
            params![id_str],
        )
        .map_err(db_err)?;
        let affected = tx
            .execute("DELETE FROM books WHERE id = ?1", params![id_str])
            .map_err(db_err)?;
        if affected > 0 {
            let tombstone = serde_json::json!({ "deleted": true, "id": id.0 }).to_string();
            enqueue_outbox(&tx, "book_delete", id.0, hlc_ms, hlc_counter, &tombstone)?;
            record_local_hlc(&tx, "book", id.0, hlc_ms, hlc_counter)?;
        }
        tx.commit().map_err(db_err)?;
        Ok(affected > 0)
    }

    // ---------------------------------------------------------------------
    // Two-Page Spread Entries
    // ---------------------------------------------------------------------

    /// Inserts or updates a daily spread, updates its `FTS5` search document, and logs a sync op.
    pub fn upsert_entry(&mut self, entry: &SpreadEntry, now: DateTime<Utc>) -> SutraResult<()> {
        self.upsert_entry_inner(entry, now, false)
    }

    fn upsert_entry_inner(
        &mut self,
        entry: &SpreadEntry,
        now: DateTime<Utc>,
        allow_locked_edit: bool,
    ) -> SutraResult<()> {
        entry.validate()?;
        if !allow_locked_edit {
            if let Some(existing) = self.get_entry_raw(entry.id)? {
                if existing.is_time_capsule_locked(now) {
                    return Err(SutraError::Validation(
                        "cannot edit a sealed time capsule before its unlock date".to_string(),
                    ));
                }
            }
        }
        let (hlc_ms, hlc_counter) = self.next_hlc();

        let extra_pages_json = serde_json::to_string(&entry.extra_pages).map_err(serde_err)?;
        let emotions_json = serde_json::to_string(&entry.emotions).map_err(serde_err)?;
        let hanko_json = entry
            .hanko_stamp
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(serde_err)?;
        let tags_json = serde_json::to_string(&entry.tags).map_err(serde_err)?;
        let payload_json = serde_json::to_string(entry).map_err(serde_err)?;

        let tx = self.conn.transaction().map_err(db_err)?;
        tx.execute(
            "INSERT INTO entries (
                id, book_id, entry_date, title, day_narrative, truth_narrative,
                extra_pages_json, emotions_json, energy_level, calm_level,
                body_feel, hanko_stamp_json, sealed_flap, time_capsule_unlock_at,
                is_bookmarked, burned_at, tags_json, version, created_at, updated_at
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6,
                ?7, ?8, ?9, ?10,
                ?11, ?12, ?13, ?14,
                ?15, ?16, ?17, ?18, ?19, ?20
             )
             ON CONFLICT(id) DO UPDATE SET
                entry_date = excluded.entry_date,
                title = excluded.title,
                day_narrative = excluded.day_narrative,
                truth_narrative = excluded.truth_narrative,
                extra_pages_json = excluded.extra_pages_json,
                emotions_json = excluded.emotions_json,
                energy_level = excluded.energy_level,
                calm_level = excluded.calm_level,
                body_feel = excluded.body_feel,
                hanko_stamp_json = excluded.hanko_stamp_json,
                sealed_flap = excluded.sealed_flap,
                time_capsule_unlock_at = excluded.time_capsule_unlock_at,
                is_bookmarked = excluded.is_bookmarked,
                burned_at = excluded.burned_at,
                tags_json = excluded.tags_json,
                version = excluded.version,
                updated_at = excluded.updated_at",
            params![
                entry.id.0.to_string(),
                entry.book_id.0.to_string(),
                entry.entry_date.format("%Y-%m-%d").to_string(),
                entry.title,
                entry.day_narrative,
                entry.truth_narrative,
                extra_pages_json,
                emotions_json,
                entry.energy_level.map(i32::from),
                entry.calm_level.map(i32::from),
                entry.body_feel,
                hanko_json,
                entry.sealed_flap,
                entry.time_capsule_unlock_at.map(format_utc_ms),
                i32::from(entry.is_bookmarked),
                entry.burned_at.map(format_utc_ms),
                tags_json,
                i64::try_from(entry.version).unwrap_or(i64::MAX),
                format_utc_ms(entry.created_at),
                format_utc_ms(entry.updated_at),
            ],
        )
        .map_err(db_err)?;

        sync_fts_row(&tx, entry, now)?;
        enqueue_outbox(&tx, "entry", entry.id.0, hlc_ms, hlc_counter, &payload_json)?;
        record_local_hlc(&tx, "entry", entry.id.0, hlc_ms, hlc_counter)?;
        tx.commit().map_err(db_err)?;
        Ok(())
    }

    /// Loads an entry and applies time-capsule redaction if `now < time_capsule_unlock_at`.
    pub fn get_entry(&self, id: EntryId, now: DateTime<Utc>) -> SutraResult<Option<SpreadEntry>> {
        Ok(self.get_entry_raw(id)?.map(|entry| entry.view_at(now)))
    }

    /// Loads the raw stored entry without time-capsule redaction (used for sync/internal ops).
    pub fn get_entry_raw(&self, id: EntryId) -> SutraResult<Option<SpreadEntry>> {
        let mut stmt = self
            .conn
            .prepare(&format!("{ENTRY_SELECT_SQL} WHERE id = ?1"))
            .map_err(db_err)?;
        let row = stmt
            .query_row(params![id.0.to_string()], row_to_entry)
            .optional()
            .map_err(db_err)?;
        row.transpose()
    }

    /// Lists all entries in a book ordered chronologically (`entry_date ASC, created_at ASC`).
    pub fn list_entries_for_book(
        &self,
        book_id: BookId,
        now: DateTime<Utc>,
    ) -> SutraResult<Vec<SpreadEntry>> {
        let mut stmt = self
            .conn
            .prepare(&format!(
                "{ENTRY_SELECT_SQL} WHERE book_id = ?1 ORDER BY entry_date ASC, created_at ASC"
            ))
            .map_err(db_err)?;
        let rows = stmt
            .query_map(params![book_id.0.to_string()], row_to_entry)
            .map_err(db_err)?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item.map_err(db_err)??.view_at(now));
        }
        Ok(out)
    }

    /// Lists entries within a given calendar month (`year`, `month` in `1..=12`) for the Calendar/Index tab.
    pub fn list_entries_in_month(
        &self,
        book_id: BookId,
        year: i32,
        month: u32,
        now: DateTime<Utc>,
    ) -> SutraResult<Vec<SpreadEntry>> {
        if !(1..=12).contains(&month) {
            return Err(SutraError::Validation(format!(
                "month must be 1..=12, got {month}"
            )));
        }
        let prefix = format!("{year:04}-{month:02}-%");
        let mut stmt = self
            .conn
            .prepare(&format!(
                "{ENTRY_SELECT_SQL} WHERE book_id = ?1 AND entry_date LIKE ?2
                 ORDER BY entry_date ASC, created_at ASC"
            ))
            .map_err(db_err)?;
        let rows = stmt
            .query_map(params![book_id.0.to_string(), prefix], row_to_entry)
            .map_err(db_err)?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item.map_err(db_err)??.view_at(now));
        }
        Ok(out)
    }

    /// Lists ribbon-bookmarked entries for quick jumping.
    pub fn list_bookmarked_entries(
        &self,
        book_id: BookId,
        now: DateTime<Utc>,
    ) -> SutraResult<Vec<SpreadEntry>> {
        let mut stmt = self
            .conn
            .prepare(&format!(
                "{ENTRY_SELECT_SQL} WHERE book_id = ?1 AND is_bookmarked = 1
                 ORDER BY entry_date DESC"
            ))
            .map_err(db_err)?;
        let rows = stmt
            .query_map(params![book_id.0.to_string()], row_to_entry)
            .map_err(db_err)?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item.map_err(db_err)??.view_at(now));
        }
        Ok(out)
    }

    /// Toggles the silk ribbon bookmark on an entry and queues a sync mutation.
    pub fn set_bookmark(&mut self, entry_id: EntryId, bookmarked: bool) -> SutraResult<bool> {
        let Some(mut entry) = self.get_entry_raw(entry_id)? else {
            return Ok(false);
        };
        let now = Utc::now();
        entry.is_bookmarked = bookmarked;
        entry.updated_at = now;
        entry.version = entry.version.saturating_add(1);
        self.upsert_entry_inner(&entry, now, true)?;
        Ok(true)
    }

    /// Performs the Impermanence ("Let Go") burn ritual on a spread.
    ///
    /// - `hard_wipe = true`: permanently wipes text, continuation pages, sealed flap, and attachments
    ///   atomically, enqueues attachment delete tombstones for peers, and purges prior outbox rows.
    /// - `hard_wipe = false`: stamps `burned_at` and removes the spread from `FTS5` search.
    pub fn burn_entry(&mut self, entry_id: EntryId, hard_wipe: bool) -> SutraResult<bool> {
        let Some(mut entry) = self.get_entry_raw(entry_id)? else {
            return Ok(false);
        };
        let now = Utc::now();
        entry.burned_at = Some(now);
        entry.updated_at = now;
        entry.version = entry.version.saturating_add(1);

        let att_ids_to_wipe: Vec<Uuid> = if hard_wipe {
            entry.day_narrative.clear();
            entry.truth_narrative.clear();
            entry.extra_pages.clear();
            entry.body_feel.clear();
            entry.sealed_flap = None;
            entry.tags.clear();
            self.list_attachments(entry_id)?
                .into_iter()
                .map(|a| a.id)
                .collect()
        } else {
            Vec::new()
        };

        let mut att_hlcs = Vec::with_capacity(att_ids_to_wipe.len());
        for _ in &att_ids_to_wipe {
            att_hlcs.push(self.next_hlc());
        }
        let (entry_hlc_ms, entry_hlc_counter) = self.next_hlc();

        let extra_pages_json = serde_json::to_string(&entry.extra_pages).map_err(serde_err)?;
        let emotions_json = serde_json::to_string(&entry.emotions).map_err(serde_err)?;
        let hanko_json = entry
            .hanko_stamp
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(serde_err)?;
        let tags_json = serde_json::to_string(&entry.tags).map_err(serde_err)?;
        let payload_json = serde_json::to_string(&entry).map_err(serde_err)?;

        let tx = self.conn.transaction().map_err(db_err)?;

        if hard_wipe {
            wipe_entry_attachments_tx(&tx, entry_id, &att_ids_to_wipe, &att_hlcs)?;
        }

        tx.execute(
            "UPDATE entries SET
                day_narrative = ?2,
                truth_narrative = ?3,
                extra_pages_json = ?4,
                emotions_json = ?5,
                body_feel = ?6,
                hanko_stamp_json = ?7,
                sealed_flap = ?8,
                burned_at = ?9,
                tags_json = ?10,
                version = ?11,
                updated_at = ?12
             WHERE id = ?1",
            params![
                entry.id.0.to_string(),
                entry.day_narrative,
                entry.truth_narrative,
                extra_pages_json,
                emotions_json,
                entry.body_feel,
                hanko_json,
                entry.sealed_flap,
                entry.burned_at.map(format_utc_ms),
                tags_json,
                i64::try_from(entry.version).unwrap_or(i64::MAX),
                format_utc_ms(entry.updated_at),
            ],
        )
        .map_err(db_err)?;

        sync_fts_row(&tx, &entry, now)?;
        enqueue_outbox(
            &tx,
            "entry",
            entry.id.0,
            entry_hlc_ms,
            entry_hlc_counter,
            &payload_json,
        )?;
        record_local_hlc(&tx, "entry", entry.id.0, entry_hlc_ms, entry_hlc_counter)?;
        tx.commit().map_err(db_err)?;
        Ok(true)
    }

    // ---------------------------------------------------------------------
    // Attachments (ASCII Polaroids, Voice Memos, Ink Doodles)
    // ---------------------------------------------------------------------

    /// Attaches a Polaroid, voice memo, or ink doodle to an entry.
    pub fn add_attachment(&mut self, attachment: &Attachment) -> SutraResult<()> {
        let (hlc_ms, hlc_counter) = self.next_hlc();
        let kind_json = serde_json::to_string(&attachment.kind).map_err(serde_err)?;
        let side_json = serde_json::to_string(&attachment.side).map_err(serde_err)?;
        let payload_json = serde_json::to_string(attachment).map_err(serde_err)?;

        let tx = self.conn.transaction().map_err(db_err)?;
        tx.execute(
            "INSERT INTO attachments (
                id, entry_id, kind, side, title, ascii_payload, blob_ref, duration_ms, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                attachment.id.to_string(),
                attachment.entry_id.0.to_string(),
                kind_json,
                side_json,
                attachment.title,
                attachment.ascii_payload,
                attachment.blob_ref,
                attachment.duration_ms.map(i64::from),
                attachment.created_at.to_rfc3339(),
            ],
        )
        .map_err(db_err)?;

        enqueue_outbox(
            &tx,
            "attachment",
            attachment.id,
            hlc_ms,
            hlc_counter,
            &payload_json,
        )?;
        record_local_hlc(&tx, "attachment", attachment.id, hlc_ms, hlc_counter)?;
        tx.commit().map_err(db_err)?;
        Ok(())
    }

    /// Lists all attachments belonging to a spread entry.
    pub fn list_attachments(&self, entry_id: EntryId) -> SutraResult<Vec<Attachment>> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, entry_id, kind, side, title, ascii_payload, blob_ref, duration_ms, created_at
                 FROM attachments WHERE entry_id = ?1 ORDER BY created_at ASC",
            )
            .map_err(db_err)?;
        let rows = stmt
            .query_map(params![entry_id.0.to_string()], row_to_attachment)
            .map_err(db_err)?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item.map_err(db_err)??);
        }
        Ok(out)
    }

    /// Removes a single attachment by ID and records a sync outbox tombstone.
    pub fn delete_attachment(&mut self, id: Uuid) -> SutraResult<bool> {
        let (hlc_ms, hlc_counter) = self.next_hlc();
        let tx = self.conn.transaction().map_err(db_err)?;
        let affected = tx
            .execute(
                "DELETE FROM attachments WHERE id = ?1",
                params![id.to_string()],
            )
            .map_err(db_err)?;
        if affected > 0 {
            let tombstone = serde_json::json!({ "deleted": true, "id": id }).to_string();
            enqueue_outbox(
                &tx,
                "attachment_delete",
                id,
                hlc_ms,
                hlc_counter,
                &tombstone,
            )?;
            record_local_hlc(&tx, "attachment", id, hlc_ms, hlc_counter)?;
        }
        tx.commit().map_err(db_err)?;
        Ok(affected > 0)
    }

    // ---------------------------------------------------------------------
    // Full-Text Search (SQLite FTS5)
    // ---------------------------------------------------------------------

    /// Searches unlocked, unburned journal spreads using SQLite `FTS5` with BM25 ranking.
    pub fn search_entries(
        &self,
        query: &str,
        book_filter: Option<BookId>,
        limit: usize,
        now: DateTime<Utc>,
    ) -> SutraResult<Vec<SearchHit>> {
        let Some(safe_query) = build_safe_fts_query(query) else {
            return Ok(Vec::new());
        };
        if limit == 0 {
            return Ok(Vec::new());
        }

        // Index any time-capsule entries whose unlock timestamp has now passed.
        self.reindex_newly_unlocked_capsules(now)?;

        let limit_i64 = i64::try_from(limit).unwrap_or(100);
        let now_rfc3339 = format_utc_ms(now);

        let sql = if book_filter.is_some() {
            "SELECT e.id, e.book_id, e.entry_date, e.title,
                    snippet(entries_fts, -1, '[', ']', '...', 12) AS snip,
                    bm25(entries_fts) AS rank
             FROM entries_fts
             JOIN entries e ON e.id = entries_fts.entry_id
             WHERE entries_fts MATCH ?1
               AND e.book_id = ?2
               AND e.burned_at IS NULL
               AND (e.time_capsule_unlock_at IS NULL OR e.time_capsule_unlock_at <= ?3)
             ORDER BY rank ASC
             LIMIT ?4"
        } else {
            "SELECT e.id, e.book_id, e.entry_date, e.title,
                    snippet(entries_fts, -1, '[', ']', '...', 12) AS snip,
                    bm25(entries_fts) AS rank
             FROM entries_fts
             JOIN entries e ON e.id = entries_fts.entry_id
             WHERE entries_fts MATCH ?1
               AND e.burned_at IS NULL
               AND (e.time_capsule_unlock_at IS NULL OR e.time_capsule_unlock_at <= ?2)
             ORDER BY rank ASC
             LIMIT ?3"
        };

        let mut stmt = self.conn.prepare(sql).map_err(db_err)?;
        let mut hits = Vec::new();
        if let Some(book_id) = book_filter {
            let rows = stmt
                .query_map(
                    params![safe_query, book_id.0.to_string(), now_rfc3339, limit_i64],
                    row_to_search_hit,
                )
                .map_err(db_err)?;
            for item in rows {
                hits.push(item.map_err(db_err)??);
            }
        } else {
            let rows = stmt
                .query_map(
                    params![safe_query, now_rfc3339, limit_i64],
                    row_to_search_hit,
                )
                .map_err(db_err)?;
            for item in rows {
                hits.push(item.map_err(db_err)??);
            }
        }

        Ok(hits)
    }

    fn reindex_newly_unlocked_capsules(&self, now: DateTime<Utc>) -> SutraResult<()> {
        let mut stmt = self
            .conn
            .prepare(&format!(
                "{ENTRY_SELECT_SQL}
                 WHERE burned_at IS NULL
                   AND time_capsule_unlock_at IS NOT NULL
                   AND id NOT IN (SELECT entry_id FROM entries_fts)"
            ))
            .map_err(db_err)?;
        let rows = stmt.query_map([], row_to_entry).map_err(db_err)?;
        let mut unlocked = Vec::new();
        for item in rows {
            let entry = item.map_err(db_err)??;
            if !entry.is_time_capsule_locked(now) {
                unlocked.push(entry);
            }
        }
        for entry in &unlocked {
            insert_fts_document(&self.conn, entry)?;
        }
        Ok(())
    }

    // ---------------------------------------------------------------------
    // Local-First Sync Outbox
    // ---------------------------------------------------------------------

    /// Returns the count of local mutations waiting to be synced to `sutra-server`.
    pub fn pending_outbox_count(&self) -> SutraResult<usize> {
        let count: i64 = self
            .conn
            .query_row(
                "SELECT COUNT(*) FROM sync_outbox WHERE synced = 0",
                [],
                |row| row.get(0),
            )
            .map_err(db_err)?;
        Ok(usize::try_from(count).unwrap_or(0))
    }

    /// Reads up to `limit` unsynced outbox mutations in HLC causal order.
    pub fn list_pending_outbox(&self, limit: usize) -> SutraResult<Vec<OutboxMutation>> {
        let limit_i64 = i64::try_from(limit).unwrap_or(100);
        let mut stmt = self
            .conn
            .prepare(
                "SELECT op_id, record_kind, record_id, hlc_ms, hlc_counter, payload_json
                 FROM sync_outbox
                 WHERE synced = 0
                 ORDER BY hlc_ms ASC, hlc_counter ASC
                 LIMIT ?1",
            )
            .map_err(db_err)?;
        let rows = stmt
            .query_map(params![limit_i64], |row| {
                let op_id_str: String = row.get(0)?;
                let record_kind: String = row.get(1)?;
                let record_id_str: String = row.get(2)?;
                let hlc_ms: i64 = row.get(3)?;
                let hlc_counter: u32 = row.get(4)?;
                let payload_json: String = row.get(5)?;
                Ok((
                    op_id_str,
                    record_kind,
                    record_id_str,
                    hlc_ms,
                    hlc_counter,
                    payload_json,
                ))
            })
            .map_err(db_err)?;

        let mut out = Vec::new();
        for item in rows {
            let (op_id_str, record_kind, record_id_str, hlc_ms, hlc_counter, payload_json) =
                item.map_err(db_err)?;
            out.push(OutboxMutation {
                op_id: parse_uuid(&op_id_str)?,
                record_kind,
                record_id: parse_uuid(&record_id_str)?,
                hlc_ms,
                hlc_counter,
                payload_json,
            });
        }
        Ok(out)
    }

    /// Re-queues all existing local books, entries, and attachments into `sync_outbox`
    /// (used when linking an existing local journal to a sync server for the first time).
    pub fn enqueue_full_snapshot_for_sync(&mut self) -> SutraResult<usize> {
        let books = self.list_books(true)?;
        let mut all_entries = Vec::new();
        let mut all_attachments = Vec::new();
        for book in &books {
            let mut stmt = self
                .conn
                .prepare(&format!(
                    "{ENTRY_SELECT_SQL} WHERE book_id = ?1 ORDER BY entry_date ASC, created_at ASC"
                ))
                .map_err(db_err)?;
            let rows = stmt
                .query_map(params![book.id.0.to_string()], row_to_entry)
                .map_err(db_err)?;
            for row in rows {
                let entry = row.map_err(db_err)??;
                let atts = self.list_attachments(entry.id)?;
                all_attachments.extend(atts);
                all_entries.push(entry);
            }
        }

        let mut queued = 0usize;
        let now_ms = Utc::now().timestamp_millis();
        let base_ms = now_ms.max(self.last_hlc_ms);
        let mut counter = if base_ms == self.last_hlc_ms {
            self.last_hlc_counter.saturating_add(1)
        } else {
            0
        };

        let tx = self.conn.transaction().map_err(db_err)?;

        for book in &books {
            if has_pending_outbox(&tx, "book", book.id.0)? {
                continue;
            }
            let payload = serde_json::to_string(book).map_err(serde_err)?;
            enqueue_outbox(&tx, "book", book.id.0, base_ms, counter, &payload)?;
            record_local_hlc(&tx, "book", book.id.0, base_ms, counter)?;
            counter = counter.saturating_add(1);
            queued += 1;
        }
        for entry in &all_entries {
            if has_pending_outbox(&tx, "entry", entry.id.0)? {
                continue;
            }
            let payload = serde_json::to_string(entry).map_err(serde_err)?;
            enqueue_outbox(&tx, "entry", entry.id.0, base_ms, counter, &payload)?;
            record_local_hlc(&tx, "entry", entry.id.0, base_ms, counter)?;
            counter = counter.saturating_add(1);
            queued += 1;
        }
        for att in &all_attachments {
            if has_pending_outbox(&tx, "attachment", att.id)? {
                continue;
            }
            let payload = serde_json::to_string(att).map_err(serde_err)?;
            enqueue_outbox(&tx, "attachment", att.id, base_ms, counter, &payload)?;
            record_local_hlc(&tx, "attachment", att.id, base_ms, counter)?;
            counter = counter.saturating_add(1);
            queued += 1;
        }

        tx.commit().map_err(db_err)?;
        if queued > 0 {
            self.last_hlc_ms = base_ms;
            self.last_hlc_counter = counter;
        }
        Ok(queued)
    }

    /// Clears all pending outbox rows (used before joining an existing remote account on a fresh device).
    pub fn clear_pending_outbox(&mut self) -> SutraResult<usize> {
        self.conn
            .execute("DELETE FROM sync_outbox WHERE synced = 0", [])
            .map_err(db_err)
    }

    /// Applies a decrypted remote mutation received from a peer device via deterministic HLC
    /// Last-Write-Wins without re-enqueuing it to `sync_outbox`.
    #[allow(clippy::too_many_arguments)]
    pub fn apply_remote_mutation(
        &mut self,
        record_kind: &str,
        record_id: Uuid,
        origin_device_id: &str,
        hlc_ms: i64,
        hlc_counter: u32,
        payload_json: &str,
        now: DateTime<Utc>,
    ) -> SutraResult<bool> {
        let lww_kind = match record_kind {
            "book" | "book_delete" => "book",
            "entry" => "entry",
            "attachment" | "attachment_delete" => "attachment",
            other => {
                return Err(SutraError::Sync(format!(
                    "unsupported remote mutation kind: {other}"
                )));
            }
        };

        // Advance local HLC clock so future local edits always sort after received remote ops.
        if hlc_ms > self.last_hlc_ms
            || (hlc_ms == self.last_hlc_ms && hlc_counter > self.last_hlc_counter)
        {
            self.last_hlc_ms = hlc_ms;
            self.last_hlc_counter = hlc_counter;
        }

        let tx = self.conn.transaction().map_err(db_err)?;
        let prev_hlc: Option<(i64, i64, String)> = tx
            .query_row(
                "SELECT hlc_ms, hlc_counter, device_id FROM sync_record_hlc
                 WHERE record_kind = ?1 AND record_id = ?2",
                params![lww_kind, record_id.to_string()],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()
            .map_err(db_err)?;

        if let Some((prev_ms, prev_ctr, prev_dev)) = prev_hlc {
            let incoming = (hlc_ms, i64::from(hlc_counter), origin_device_id);
            let existing = (prev_ms, prev_ctr, prev_dev.as_str());
            if incoming <= existing {
                tx.commit().map_err(db_err)?;
                return Ok(false);
            }
        }

        let applied = match record_kind {
            "book" => apply_remote_book(&tx, record_id, payload_json)?,
            "book_delete" => {
                let id_str = record_id.to_string();
                tx.execute(
                    "DELETE FROM entries_fts WHERE book_id = ?1",
                    params![id_str],
                )
                .map_err(db_err)?;
                tx.execute("DELETE FROM books WHERE id = ?1", params![id_str])
                    .map_err(db_err)?;
                true
            }
            "entry" => apply_remote_entry(&tx, record_id, payload_json, now)?,
            "attachment" => apply_remote_attachment(&tx, record_id, payload_json)?,
            "attachment_delete" => {
                tx.execute(
                    "DELETE FROM attachments WHERE id = ?1",
                    params![record_id.to_string()],
                )
                .map_err(db_err)?;
                true
            }
            _ => false,
        };

        tx.execute(
            "INSERT INTO sync_record_hlc (record_kind, record_id, hlc_ms, hlc_counter, device_id)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(record_kind, record_id) DO UPDATE SET
                hlc_ms = excluded.hlc_ms,
                hlc_counter = excluded.hlc_counter,
                device_id = excluded.device_id",
            params![
                lww_kind,
                record_id.to_string(),
                hlc_ms,
                i64::from(hlc_counter),
                origin_device_id,
            ],
        )
        .map_err(db_err)?;

        tx.commit().map_err(db_err)?;
        Ok(applied)
    }

    /// Deletes acknowledged outbox operations so historical plaintext never lingers in `sync_outbox`.
    pub fn mark_outbox_synced(&mut self, op_ids: &[Uuid]) -> SutraResult<usize> {
        let tx = self.conn.transaction().map_err(db_err)?;
        let mut marked = 0usize;
        for op_id in op_ids {
            marked += tx
                .execute(
                    "DELETE FROM sync_outbox WHERE op_id = ?1",
                    params![op_id.to_string()],
                )
                .map_err(db_err)?;
        }
        tx.commit().map_err(db_err)?;
        Ok(marked)
    }
}

const ENTRY_SELECT_SQL: &str = "SELECT
    id, book_id, entry_date, title, day_narrative, truth_narrative,
    extra_pages_json, emotions_json, energy_level, calm_level,
    body_feel, hanko_stamp_json, sealed_flap, time_capsule_unlock_at,
    is_bookmarked, burned_at, tags_json, version, created_at, updated_at
FROM entries";

const SCHEMA_V1_SQL: &str = "CREATE TABLE IF NOT EXISTS vault_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    theme TEXT NOT NULL,
    cover_fabric TEXT NOT NULL,
    seal_inscription TEXT NOT NULL,
    cover_ascii TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY NOT NULL,
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    entry_date TEXT NOT NULL,
    title TEXT NOT NULL,
    day_narrative TEXT NOT NULL,
    truth_narrative TEXT NOT NULL,
    extra_pages_json TEXT NOT NULL,
    emotions_json TEXT NOT NULL,
    energy_level INTEGER,
    calm_level INTEGER,
    body_feel TEXT NOT NULL,
    hanko_stamp_json TEXT,
    sealed_flap TEXT,
    time_capsule_unlock_at TEXT,
    is_bookmarked INTEGER NOT NULL DEFAULT 0,
    burned_at TEXT,
    tags_json TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entries_book_date ON entries(book_id, entry_date);
CREATE INDEX IF NOT EXISTS idx_entries_bookmarked ON entries(book_id, is_bookmarked);

CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(
    entry_id UNINDEXED,
    book_id UNINDEXED,
    title,
    day_narrative,
    truth_narrative,
    body_feel,
    tags_text
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY NOT NULL,
    entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    side TEXT NOT NULL,
    title TEXT NOT NULL,
    ascii_payload TEXT,
    blob_ref TEXT,
    duration_ms INTEGER,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attachments_entry ON attachments(entry_id);

CREATE TABLE IF NOT EXISTS sync_outbox (
    op_id TEXT PRIMARY KEY NOT NULL,
    record_kind TEXT NOT NULL,
    record_id TEXT NOT NULL,
    hlc_ms INTEGER NOT NULL,
    hlc_counter INTEGER NOT NULL,
    payload_json TEXT NOT NULL,
    synced INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_sync_outbox_pending
    ON sync_outbox(synced, hlc_ms, hlc_counter);";

fn wipe_entry_attachments_tx(
    tx: &Transaction<'_>,
    entry_id: EntryId,
    att_ids: &[Uuid],
    att_hlcs: &[(i64, u32)],
) -> SutraResult<()> {
    for (att_id, (hlc_ms, hlc_ctr)) in att_ids.iter().zip(att_hlcs.iter()) {
        tx.execute(
            "DELETE FROM attachments WHERE id = ?1",
            params![att_id.to_string()],
        )
        .map_err(db_err)?;
        let tombstone = serde_json::json!({ "deleted": true, "id": att_id }).to_string();
        enqueue_outbox(
            tx,
            "attachment_delete",
            *att_id,
            *hlc_ms,
            *hlc_ctr,
            &tombstone,
        )?;
        record_local_hlc(tx, "attachment", *att_id, *hlc_ms, *hlc_ctr)?;
    }
    // Purge any prior plaintext snapshots of this burned entry from the local outbox.
    tx.execute(
        "DELETE FROM sync_outbox WHERE record_id = ?1",
        params![entry_id.0.to_string()],
    )
    .map_err(db_err)?;
    Ok(())
}

fn run_migrations(conn: &Connection) -> SutraResult<()> {
    let version: i32 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(db_err)?;

    if version < 1 {
        conn.execute_batch(SCHEMA_V1_SQL).map_err(db_err)?;
        conn.execute_batch("PRAGMA user_version = 1;")
            .map_err(db_err)?;
    }

    if version < 2 {
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS sync_record_hlc (
                record_kind TEXT NOT NULL,
                record_id TEXT NOT NULL,
                hlc_ms INTEGER NOT NULL,
                hlc_counter INTEGER NOT NULL,
                PRIMARY KEY (record_kind, record_id)
            );
            PRAGMA user_version = 2;",
        )
        .map_err(db_err)?;
    }

    if version < 3 {
        let has_device_col: bool = conn
            .prepare("PRAGMA table_info(sync_record_hlc)")
            .map_err(db_err)?
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(db_err)?
            .filter_map(Result::ok)
            .any(|name| name == "device_id");
        if !has_device_col {
            conn.execute_batch(
                "ALTER TABLE sync_record_hlc ADD COLUMN device_id TEXT NOT NULL DEFAULT '';",
            )
            .map_err(db_err)?;
        }
        conn.execute_batch(&format!("PRAGMA user_version = {CURRENT_SCHEMA_VERSION};"))
            .map_err(db_err)?;
    }

    Ok(())
}

fn apply_remote_book(
    tx: &Transaction<'_>,
    expected_id: Uuid,
    payload_json: &str,
) -> SutraResult<bool> {
    let book: Book = serde_json::from_str(payload_json).map_err(serde_err)?;
    if book.id.0 != expected_id {
        return Err(SutraError::Sync(
            "remote book payload id does not match envelope record_id".to_string(),
        ));
    }
    if book.title.trim().is_empty() {
        return Err(SutraError::Validation(
            "remote book title must not be empty".to_string(),
        ));
    }
    let theme_json = serde_json::to_string(&book.theme).map_err(serde_err)?;
    let fabric_json = serde_json::to_string(&book.cover_fabric).map_err(serde_err)?;
    tx.execute(
        "INSERT INTO books (
            id, title, subtitle, theme, cover_fabric, seal_inscription,
            cover_ascii, sort_order, is_archived, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
         ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            subtitle = excluded.subtitle,
            theme = excluded.theme,
            cover_fabric = excluded.cover_fabric,
            seal_inscription = excluded.seal_inscription,
            cover_ascii = excluded.cover_ascii,
            sort_order = excluded.sort_order,
            is_archived = excluded.is_archived,
            updated_at = excluded.updated_at",
        params![
            book.id.0.to_string(),
            book.title,
            book.subtitle,
            theme_json,
            fabric_json,
            book.seal_inscription,
            book.cover_ascii,
            book.sort_order,
            i32::from(book.is_archived),
            format_utc_ms(book.created_at),
            format_utc_ms(book.updated_at),
        ],
    )
    .map_err(db_err)?;
    Ok(true)
}

fn apply_remote_entry(
    tx: &Transaction<'_>,
    expected_id: Uuid,
    payload_json: &str,
    now: DateTime<Utc>,
) -> SutraResult<bool> {
    let entry: SpreadEntry = serde_json::from_str(payload_json).map_err(serde_err)?;
    if entry.id.0 != expected_id {
        return Err(SutraError::Sync(
            "remote entry payload id does not match envelope record_id".to_string(),
        ));
    }
    entry.validate()?;

    // Skip orphaned entry if its parent book was deleted or does not exist locally (prevents FK deadlock).
    let book_exists: bool = tx
        .query_row(
            "SELECT 1 FROM books WHERE id = ?1",
            params![entry.book_id.0.to_string()],
            |_| Ok(()),
        )
        .optional()
        .map_err(db_err)?
        .is_some();
    if !book_exists {
        return Ok(false);
    }

    let extra_pages_json = serde_json::to_string(&entry.extra_pages).map_err(serde_err)?;
    let emotions_json = serde_json::to_string(&entry.emotions).map_err(serde_err)?;
    let hanko_json = entry
        .hanko_stamp
        .as_ref()
        .map(serde_json::to_string)
        .transpose()
        .map_err(serde_err)?;
    let tags_json = serde_json::to_string(&entry.tags).map_err(serde_err)?;
    tx.execute(
        "INSERT INTO entries (
            id, book_id, entry_date, title, day_narrative, truth_narrative,
            extra_pages_json, emotions_json, energy_level, calm_level,
            body_feel, hanko_stamp_json, sealed_flap, time_capsule_unlock_at,
            is_bookmarked, burned_at, tags_json, version, created_at, updated_at
         ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6,
            ?7, ?8, ?9, ?10,
            ?11, ?12, ?13, ?14,
            ?15, ?16, ?17, ?18, ?19, ?20
         )
         ON CONFLICT(id) DO UPDATE SET
            entry_date = excluded.entry_date,
            title = excluded.title,
            day_narrative = excluded.day_narrative,
            truth_narrative = excluded.truth_narrative,
            extra_pages_json = excluded.extra_pages_json,
            emotions_json = excluded.emotions_json,
            energy_level = excluded.energy_level,
            calm_level = excluded.calm_level,
            body_feel = excluded.body_feel,
            hanko_stamp_json = excluded.hanko_stamp_json,
            sealed_flap = excluded.sealed_flap,
            time_capsule_unlock_at = excluded.time_capsule_unlock_at,
            is_bookmarked = excluded.is_bookmarked,
            burned_at = excluded.burned_at,
            tags_json = excluded.tags_json,
            version = excluded.version,
            updated_at = excluded.updated_at",
        params![
            entry.id.0.to_string(),
            entry.book_id.0.to_string(),
            entry.entry_date.format("%Y-%m-%d").to_string(),
            entry.title,
            entry.day_narrative,
            entry.truth_narrative,
            extra_pages_json,
            emotions_json,
            entry.energy_level.map(i32::from),
            entry.calm_level.map(i32::from),
            entry.body_feel,
            hanko_json,
            entry.sealed_flap,
            entry.time_capsule_unlock_at.map(format_utc_ms),
            i32::from(entry.is_bookmarked),
            entry.burned_at.map(format_utc_ms),
            tags_json,
            i64::try_from(entry.version).unwrap_or(i64::MAX),
            format_utc_ms(entry.created_at),
            format_utc_ms(entry.updated_at),
        ],
    )
    .map_err(db_err)?;

    // Mirror hard-wipe burn semantics on peer devices.
    if entry.burned_at.is_some()
        && entry.day_narrative.is_empty()
        && entry.truth_narrative.is_empty()
        && entry.extra_pages.is_empty()
    {
        tx.execute(
            "DELETE FROM attachments WHERE entry_id = ?1",
            params![entry.id.0.to_string()],
        )
        .map_err(db_err)?;
    }

    sync_fts_row(tx, &entry, now)?;
    Ok(true)
}

fn apply_remote_attachment(
    tx: &Transaction<'_>,
    expected_id: Uuid,
    payload_json: &str,
) -> SutraResult<bool> {
    let attachment: Attachment = serde_json::from_str(payload_json).map_err(serde_err)?;
    if attachment.id != expected_id {
        return Err(SutraError::Sync(
            "remote attachment payload id does not match envelope record_id".to_string(),
        ));
    }

    let entry_exists: bool = tx
        .query_row(
            "SELECT 1 FROM entries WHERE id = ?1",
            params![attachment.entry_id.0.to_string()],
            |_| Ok(()),
        )
        .optional()
        .map_err(db_err)?
        .is_some();
    if !entry_exists {
        return Ok(false);
    }

    let kind_json = serde_json::to_string(&attachment.kind).map_err(serde_err)?;
    let side_json = serde_json::to_string(&attachment.side).map_err(serde_err)?;
    tx.execute(
        "INSERT INTO attachments (
            id, entry_id, kind, side, title, ascii_payload, blob_ref, duration_ms, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            ascii_payload = excluded.ascii_payload,
            blob_ref = excluded.blob_ref,
            duration_ms = excluded.duration_ms",
        params![
            attachment.id.to_string(),
            attachment.entry_id.0.to_string(),
            kind_json,
            side_json,
            attachment.title,
            attachment.ascii_payload,
            attachment.blob_ref,
            attachment.duration_ms.map(i64::from),
            format_utc_ms(attachment.created_at),
        ],
    )
    .map_err(db_err)?;
    Ok(true)
}

fn build_safe_fts_query(raw: &str) -> Option<String> {
    let tokens: Vec<String> = raw
        .split_whitespace()
        .filter_map(|word| {
            let trimmed = word.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(format!("\"{}\"", trimmed.replace('"', "\"\"")))
            }
        })
        .collect();
    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" "))
    }
}

fn insert_fts_document(conn: &Connection, entry: &SpreadEntry) -> SutraResult<()> {
    let extra_text: String = entry
        .extra_pages
        .iter()
        .map(|p| p.body.as_str())
        .collect::<Vec<_>>()
        .join("\n");
    let full_day = if extra_text.is_empty() {
        entry.day_narrative.clone()
    } else {
        format!("{}\n{extra_text}", entry.day_narrative)
    };
    let tags_text = entry.tags.join(" ");

    conn.execute(
        "INSERT INTO entries_fts (
            entry_id, book_id, title, day_narrative, truth_narrative, body_feel, tags_text
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            entry.id.0.to_string(),
            entry.book_id.0.to_string(),
            entry.title,
            full_day,
            entry.truth_narrative,
            entry.body_feel,
            tags_text,
        ],
    )
    .map_err(db_err)?;
    Ok(())
}

fn sync_fts_row(tx: &Transaction<'_>, entry: &SpreadEntry, now: DateTime<Utc>) -> SutraResult<()> {
    let entry_id_str = entry.id.0.to_string();
    tx.execute(
        "DELETE FROM entries_fts WHERE entry_id = ?1",
        params![entry_id_str],
    )
    .map_err(db_err)?;

    // Never expose burned entries or future-locked time capsules in plaintext search.
    if entry.burned_at.is_some() || entry.is_time_capsule_locked(now) {
        return Ok(());
    }

    insert_fts_document(tx, entry)
}

fn has_pending_outbox(
    tx: &Transaction<'_>,
    record_kind: &str,
    record_id: Uuid,
) -> SutraResult<bool> {
    let exists: Option<i32> = tx
        .query_row(
            "SELECT 1 FROM sync_outbox WHERE synced = 0 AND record_kind = ?1 AND record_id = ?2 LIMIT 1",
            params![record_kind, record_id.to_string()],
            |r| r.get(0),
        )
        .optional()
        .map_err(db_err)?;
    Ok(exists.is_some())
}

fn record_local_hlc(
    tx: &Transaction<'_>,
    lww_kind: &str,
    record_id: Uuid,
    hlc_ms: i64,
    hlc_counter: u32,
) -> SutraResult<()> {
    let local_device: String = tx
        .query_row(
            "SELECT value FROM vault_meta WHERE key = 'sync_device_id'",
            [],
            |r| r.get(0),
        )
        .optional()
        .map_err(db_err)?
        .unwrap_or_default();

    tx.execute(
        "INSERT INTO sync_record_hlc (record_kind, record_id, hlc_ms, hlc_counter, device_id)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(record_kind, record_id) DO UPDATE SET
            hlc_ms = excluded.hlc_ms,
            hlc_counter = excluded.hlc_counter,
            device_id = excluded.device_id",
        params![
            lww_kind,
            record_id.to_string(),
            hlc_ms,
            i64::from(hlc_counter),
            local_device,
        ],
    )
    .map_err(db_err)?;
    Ok(())
}

fn enqueue_outbox(
    tx: &Transaction<'_>,
    record_kind: &str,
    record_id: Uuid,
    hlc_ms: i64,
    hlc_counter: u32,
    payload_json: &str,
) -> SutraResult<()> {
    tx.execute(
        "INSERT INTO sync_outbox (
            op_id, record_kind, record_id, hlc_ms, hlc_counter, payload_json, synced
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)",
        params![
            Uuid::now_v7().to_string(),
            record_kind,
            record_id.to_string(),
            hlc_ms,
            hlc_counter,
            payload_json,
        ],
    )
    .map_err(db_err)?;
    Ok(())
}

fn row_to_book(row: &rusqlite::Row<'_>) -> rusqlite::Result<SutraResult<Book>> {
    let id_str: String = row.get(0)?;
    let title: String = row.get(1)?;
    let subtitle: String = row.get(2)?;
    let theme_json: String = row.get(3)?;
    let fabric_json: String = row.get(4)?;
    let seal_inscription: String = row.get(5)?;
    let cover_ascii: String = row.get(6)?;
    let sort_order: i32 = row.get(7)?;
    let is_archived: i32 = row.get(8)?;
    let created_str: String = row.get(9)?;
    let updated_str: String = row.get(10)?;

    Ok((|| -> SutraResult<Book> {
        let theme: BookTheme = serde_json::from_str(&theme_json).map_err(serde_err)?;
        let cover_fabric: CoverFabric = serde_json::from_str(&fabric_json).map_err(serde_err)?;
        Ok(Book {
            id: BookId(parse_uuid(&id_str)?),
            title,
            subtitle,
            theme,
            cover_fabric,
            seal_inscription,
            cover_ascii,
            sort_order,
            is_archived: is_archived != 0,
            created_at: parse_dt(&created_str)?,
            updated_at: parse_dt(&updated_str)?,
        })
    })())
}

fn row_to_entry(row: &rusqlite::Row<'_>) -> rusqlite::Result<SutraResult<SpreadEntry>> {
    let id_str: String = row.get(0)?;
    let book_id_str: String = row.get(1)?;
    let date_str: String = row.get(2)?;
    let title: String = row.get(3)?;
    let day_narrative: String = row.get(4)?;
    let truth_narrative: String = row.get(5)?;
    let extra_pages_json: String = row.get(6)?;
    let emotions_json: String = row.get(7)?;
    let energy_level: Option<i32> = row.get(8)?;
    let calm_level: Option<i32> = row.get(9)?;
    let body_feel: String = row.get(10)?;
    let hanko_json: Option<String> = row.get(11)?;
    let sealed_flap: Option<String> = row.get(12)?;
    let unlock_str: Option<String> = row.get(13)?;
    let is_bookmarked: i32 = row.get(14)?;
    let burned_str: Option<String> = row.get(15)?;
    let tags_json: String = row.get(16)?;
    let version: i64 = row.get(17)?;
    let created_str: String = row.get(18)?;
    let updated_str: String = row.get(19)?;

    Ok((|| -> SutraResult<SpreadEntry> {
        let extra_pages: Vec<ContinuationPage> =
            serde_json::from_str(&extra_pages_json).map_err(serde_err)?;
        let emotions: Vec<EmotionWeight> =
            serde_json::from_str(&emotions_json).map_err(serde_err)?;
        let hanko_stamp: Option<HankoStamp> = hanko_json
            .as_deref()
            .map(serde_json::from_str)
            .transpose()
            .map_err(serde_err)?;
        let tags: Vec<String> = serde_json::from_str(&tags_json).map_err(serde_err)?;

        Ok(SpreadEntry {
            id: EntryId(parse_uuid(&id_str)?),
            book_id: BookId(parse_uuid(&book_id_str)?),
            entry_date: NaiveDate::parse_from_str(&date_str, "%Y-%m-%d")
                .map_err(|err| SutraError::Storage(format!("invalid date {date_str}: {err}")))?,
            title,
            day_narrative,
            truth_narrative,
            extra_pages,
            emotions,
            energy_level: energy_level.map(|v| u8::try_from(v).unwrap_or(100)),
            calm_level: calm_level.map(|v| u8::try_from(v).unwrap_or(100)),
            body_feel,
            hanko_stamp,
            sealed_flap,
            time_capsule_unlock_at: unlock_str.as_deref().map(parse_dt).transpose()?,
            is_bookmarked: is_bookmarked != 0,
            burned_at: burned_str.as_deref().map(parse_dt).transpose()?,
            tags,
            version: u64::try_from(version).unwrap_or(1),
            created_at: parse_dt(&created_str)?,
            updated_at: parse_dt(&updated_str)?,
        })
    })())
}

fn row_to_attachment(row: &rusqlite::Row<'_>) -> rusqlite::Result<SutraResult<Attachment>> {
    let id_str: String = row.get(0)?;
    let entry_id_str: String = row.get(1)?;
    let kind_json: String = row.get(2)?;
    let side_json: String = row.get(3)?;
    let title: String = row.get(4)?;
    let ascii_payload: Option<String> = row.get(5)?;
    let blob_ref: Option<String> = row.get(6)?;
    let duration_ms: Option<i64> = row.get(7)?;
    let created_str: String = row.get(8)?;

    Ok((|| -> SutraResult<Attachment> {
        let kind: AttachmentKind = serde_json::from_str(&kind_json).map_err(serde_err)?;
        let side: SpreadSide = serde_json::from_str(&side_json).map_err(serde_err)?;
        Ok(Attachment {
            id: parse_uuid(&id_str)?,
            entry_id: EntryId(parse_uuid(&entry_id_str)?),
            kind,
            side,
            title,
            ascii_payload,
            blob_ref,
            duration_ms: duration_ms.map(|v| u32::try_from(v).unwrap_or(u32::MAX)),
            created_at: parse_dt(&created_str)?,
        })
    })())
}

fn row_to_search_hit(row: &rusqlite::Row<'_>) -> rusqlite::Result<SutraResult<SearchHit>> {
    let entry_id_str: String = row.get(0)?;
    let book_id_str: String = row.get(1)?;
    let date_str: String = row.get(2)?;
    let title: String = row.get(3)?;
    let snippet: String = row.get(4)?;
    let rank: f64 = row.get(5)?;

    Ok((|| -> SutraResult<SearchHit> {
        Ok(SearchHit {
            entry_id: EntryId(parse_uuid(&entry_id_str)?),
            book_id: BookId(parse_uuid(&book_id_str)?),
            entry_date: NaiveDate::parse_from_str(&date_str, "%Y-%m-%d")
                .map_err(|err| SutraError::Storage(format!("invalid date {date_str}: {err}")))?,
            title,
            snippet,
            rank,
        })
    })())
}

fn parse_uuid(raw: &str) -> SutraResult<Uuid> {
    Uuid::parse_str(raw).map_err(|err| SutraError::Storage(format!("invalid uuid {raw}: {err}")))
}

fn parse_dt(raw: &str) -> SutraResult<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(raw)
        .map(|dt| dt.with_timezone(&Utc))
        .map_err(|err| SutraError::Storage(format!("invalid timestamp {raw}: {err}")))
}

#[allow(clippy::needless_pass_by_value)]
fn db_err(err: rusqlite::Error) -> SutraError {
    SutraError::Storage(err.to_string())
}

#[allow(clippy::needless_pass_by_value)]
fn serde_err(err: serde_json::Error) -> SutraError {
    SutraError::Storage(format!("json serialization error: {err}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::{KdfParams, VaultHeader};
    use crate::model::{EmotionKind, EmotionWeight};
    use chrono::Duration;

    #[test]
    fn persists_books_and_reopens_file_database_idempotently() {
        let tmp_path = std::env::temp_dir().join(format!("sutra_test_{}.db", Uuid::now_v7()));
        let book = Book::new(
            "Winter Chronicle",
            "Kyoto Notes",
            BookTheme::WashiInk,
            CoverFabric::CharcoalSilk,
        )
        .unwrap();

        {
            let mut store = JournalStore::open(&tmp_path).expect("open db");
            store.upsert_book(&book).expect("insert book");
        }

        {
            let store = JournalStore::open(&tmp_path).expect("reopen db");
            let loaded = store.get_book(book.id).expect("get book").expect("exists");
            assert_eq!(loaded.title, "Winter Chronicle");
            assert_eq!(loaded.subtitle, "Kyoto Notes");
        }

        let _ = std::fs::remove_file(&tmp_path);
        let _ = std::fs::remove_file(tmp_path.with_extension("db-wal"));
        let _ = std::fs::remove_file(tmp_path.with_extension("db-shm"));
    }

    #[test]
    fn full_spread_lifecycle_fts5_search_and_month_filter() {
        let mut store = JournalStore::open_in_memory().expect("in-memory db");
        let now = Utc::now();

        let book_a = Book::new(
            "Daily Sutra",
            "",
            BookTheme::WashiInk,
            CoverFabric::IndigoCloth,
        )
        .unwrap();
        let book_b = Book::new(
            "Dream Scroll",
            "",
            BookTheme::MidnightObsidian,
            CoverFabric::CharcoalSilk,
        )
        .unwrap();
        store.upsert_book(&book_a).unwrap();
        store.upsert_book(&book_b).unwrap();

        let mut spread =
            SpreadEntry::new(book_a.id, NaiveDate::from_ymd_opt(2026, 12, 24).unwrap());
        spread.title = "Lantern Walk in Rain".into();
        spread.day_narrative = "Walked past cedar trees while rain tapped the umbrella.".into();
        spread.truth_narrative = "Underneath the busy week, I felt quietly hopeful.".into();
        spread.extra_pages.push(ContinuationPage {
            page_number: 2,
            body: "Stayed up brewing roasted green tea by the window.".into(),
        });
        spread
            .emotions
            .push(EmotionWeight::new(EmotionKind::QuietHope, 78, None).unwrap());
        spread.energy_level = Some(62);
        spread.calm_level = Some(84);
        spread.body_feel = "Warm hands, relaxed shoulders".into();
        spread.hanko_stamp = Some(HankoStamp {
            glyph: "静".into(),
            caption: Some("Stillness".into()),
            stamped_at: now,
        });
        spread.sealed_flap = Some("Unfiltered midnight secret".into());
        spread.tags = vec!["rain".into(), "tea".into()];
        store.upsert_entry(&spread, now).unwrap();

        // Full round-trip equality
        let loaded = store.get_entry(spread.id, now).unwrap().unwrap();
        assert_eq!(loaded, spread);

        // Month calendar query
        let dec = store
            .list_entries_in_month(book_a.id, 2026, 12, now)
            .unwrap();
        assert_eq!(dec.len(), 1);
        let nov = store
            .list_entries_in_month(book_a.id, 2026, 11, now)
            .unwrap();
        assert_eq!(nov.len(), 0);

        // FTS5 finds words in day_narrative, truth_narrative, and continuation pages
        let hits_cedar = store.search_entries("cedar", None, 10, now).unwrap();
        assert_eq!(hits_cedar.len(), 1);
        assert_eq!(hits_cedar[0].entry_id, spread.id);

        let hits_tea = store
            .search_entries("roasted", Some(book_a.id), 10, now)
            .unwrap();
        assert_eq!(hits_tea.len(), 1);

        // Scoped to another book returns no matches
        let hits_other_book = store
            .search_entries("cedar", Some(book_b.id), 10, now)
            .unwrap();
        assert_eq!(hits_other_book.len(), 0);

        // Sealed flap content must NEVER leak into FTS5 search results
        let hits_secret = store.search_entries("Unfiltered", None, 10, now).unwrap();
        assert_eq!(hits_secret.len(), 0);

        // Ribbon bookmark toggle
        assert!(store.set_bookmark(spread.id, true).unwrap());
        let bookmarked = store.list_bookmarked_entries(book_a.id, now).unwrap();
        assert_eq!(bookmarked.len(), 1);
    }

    #[test]
    fn time_capsule_is_hidden_from_search_and_redacted_until_unlock() {
        let mut store = JournalStore::open_in_memory().unwrap();
        let now = Utc::now();
        let book = Book::new(
            "Capsules",
            "",
            BookTheme::BambooScroll,
            CoverFabric::RawHemp,
        )
        .unwrap();
        store.upsert_book(&book).unwrap();

        let mut capsule = SpreadEntry::new(book.id, NaiveDate::from_ymd_opt(2026, 12, 24).unwrap());
        capsule.title = "Future Self".into();
        capsule.truth_narrative = "Confidential future reflection".into();
        capsule.time_capsule_unlock_at = Some(now + Duration::days(10));
        store.upsert_entry(&capsule, now).unwrap();

        let locked = store.get_entry(capsule.id, now).unwrap().unwrap();
        assert_eq!(locked.truth_narrative, "");
        assert_eq!(
            store
                .search_entries("Confidential", None, 10, now)
                .unwrap()
                .len(),
            0
        );

        // Once unlocked, reading reveals the full entry
        let future = now + Duration::days(11);
        let unlocked = store.get_entry(capsule.id, future).unwrap().unwrap();
        assert_eq!(unlocked.truth_narrative, "Confidential future reflection");
    }

    #[test]
    fn burn_ritual_hard_wipe_clears_text_attachments_and_search() {
        let mut store = JournalStore::open_in_memory().unwrap();
        let now = Utc::now();
        let book = Book::new(
            "Vent Book",
            "",
            BookTheme::MidnightObsidian,
            CoverFabric::CharcoalSilk,
        )
        .unwrap();
        store.upsert_book(&book).unwrap();

        let mut vent = SpreadEntry::new(book.id, NaiveDate::from_ymd_opt(2026, 12, 24).unwrap());
        vent.title = "Heavy Evening".into();
        vent.truth_narrative = "Letting go of everything that weighed on me tonight.".into();
        store.upsert_entry(&vent, now).unwrap();

        let attachment = Attachment {
            id: Uuid::now_v7(),
            entry_id: vent.id,
            kind: AttachmentKind::VoiceMemo,
            side: SpreadSide::RightTruth,
            title: "Midnight exhale".into(),
            ascii_payload: Some("▁▃▆█▆▃▁".into()),
            blob_ref: Some("blob:audio:001".into()),
            duration_ms: Some(18_400),
            created_at: now,
        };
        store.add_attachment(&attachment).unwrap();
        assert_eq!(store.list_attachments(vent.id).unwrap().len(), 1);
        assert_eq!(
            store
                .search_entries("weighed", None, 10, now)
                .unwrap()
                .len(),
            1
        );

        // Hard-wipe burn ritual
        assert!(store.burn_entry(vent.id, true).unwrap());
        let ash = store.get_entry(vent.id, now).unwrap().unwrap();
        assert!(ash.burned_at.is_some());
        assert_eq!(ash.truth_narrative, "");
        assert_eq!(store.list_attachments(vent.id).unwrap().len(), 0);
        assert_eq!(
            store
                .search_entries("weighed", None, 10, now)
                .unwrap()
                .len(),
            0
        );
    }

    #[test]
    fn sync_outbox_records_mutations_and_marks_them_synced() {
        let mut store = JournalStore::open_in_memory().unwrap();
        let now = Utc::now();
        let book = Book::new("Sync Test", "", BookTheme::WashiInk, CoverFabric::MossLinen).unwrap();
        store.upsert_book(&book).unwrap();

        let spread = SpreadEntry::new(book.id, NaiveDate::from_ymd_opt(2026, 12, 24).unwrap());
        store.upsert_entry(&spread, now).unwrap();

        assert_eq!(store.pending_outbox_count().unwrap(), 2);
        let ops = store.list_pending_outbox(10).unwrap();
        assert_eq!(ops.len(), 2);
        assert_eq!(ops[0].record_kind, "book");
        assert_eq!(ops[1].record_kind, "entry");

        let ids: Vec<Uuid> = ops.iter().map(|o| o.op_id).collect();
        assert_eq!(store.mark_outbox_synced(&ids).unwrap(), 2);
        assert_eq!(store.pending_outbox_count().unwrap(), 0);
    }

    #[test]
    fn vault_header_persists_cleanly_in_vault_meta() {
        let mut store = JournalStore::open_in_memory().unwrap();
        assert!(store.load_vault_header().unwrap().is_none());

        let (header, _recovery, _session) =
            VaultHeader::create("washi-vault-passphrase", KdfParams::FAST_TEST).unwrap();
        store.save_vault_header(&header).unwrap();
        let loaded = store.load_vault_header().unwrap().expect("header present");
        assert_eq!(loaded, header);
    }

    #[test]
    fn margin_note_attachment_persists_and_deletes_cleanly() {
        let mut store = JournalStore::open_in_memory().unwrap();
        let now = Utc::now();
        let book = Book::new("Notes Book", "", BookTheme::WashiInk, CoverFabric::RawHemp).unwrap();
        store.upsert_book(&book).unwrap();
        let spread = SpreadEntry::new(book.id, NaiveDate::from_ymd_opt(2026, 12, 25).unwrap());
        store.upsert_entry(&spread, now).unwrap();

        let note = Attachment {
            id: Uuid::now_v7(),
            entry_id: spread.id,
            kind: AttachmentKind::MarginNote,
            side: SpreadSide::LeftDay,
            title: "ochre".into(),
            ascii_payload: Some("Remember to buy roasted sencha tomorrow.".into()),
            blob_ref: None,
            duration_ms: None,
            created_at: now,
        };
        store.add_attachment(&note).unwrap();
        let list = store.list_attachments(spread.id).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].kind, AttachmentKind::MarginNote);

        assert!(store.delete_attachment(note.id).unwrap());
        assert_eq!(store.list_attachments(spread.id).unwrap().len(), 0);
    }
}
