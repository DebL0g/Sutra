//! `sutra-ffi` — Shared C-ABI bridge for SUTRA Android & mobile clients.

pub mod engine;
pub mod ffi;

pub use engine::SutraEngine;

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};
    use std::ffi::{CStr, CString};

    #[test]
    fn ffi_lifecycle_books_entries_and_vault_roundtrip() {
        let path = CString::new(":memory:").expect("cstr");
        #[allow(unsafe_code)]
        unsafe {
            let handle = ffi::sutra_open(path.as_ptr());
            assert!(!handle.is_null(), "sutra_open should return valid handle");

            let call = |method: &str, payload: Value| -> Value {
                let m = CString::new(method).expect("method");
                let p = CString::new(payload.to_string()).expect("payload");
                let raw = ffi::sutra_call(handle, m.as_ptr(), p.as_ptr());
                assert!(!raw.is_null());
                let text = CStr::from_ptr(raw).to_str().expect("utf8").to_string();
                ffi::sutra_free_string(raw);
                serde_json::from_str(&text).expect("valid json")
            };

            let status = call("core_status", json!({}));
            assert_eq!(status["ok"], true);
            assert_eq!(status["data"]["app_name"], "SUTRA");

            let books = call("list_books", json!({}));
            assert_eq!(books["ok"], true);
            let list = books["data"].as_array().expect("books array");
            assert_eq!(list.len(), 3);
            let first_book_id = list[0]["id"].as_str().expect("book id").to_string();

            let entries = call("list_entries", json!({ "book_id": first_book_id }));
            assert_eq!(entries["ok"], true);
            assert_eq!(entries["data"].as_array().expect("entries").len(), 2);

            let vault = call(
                "setup_vault_passphrase",
                json!({ "passphrase": "edo-moonlight-passphrase" }),
            );
            assert_eq!(vault["ok"], true);
            assert!(vault["data"]["recovery_key"]
                .as_str()
                .expect("recovery key")
                .starts_with("SUTRA-"));
            assert_eq!(vault["data"]["status"]["vault_unlocked"], true);

            let locked = call("lock_vault", json!({}));
            assert_eq!(locked["data"]["vault_unlocked"], false);

            let unlocked = call(
                "unlock_vault",
                json!({ "passphrase": "edo-moonlight-passphrase" }),
            );
            assert_eq!(unlocked["ok"], true);
            assert_eq!(unlocked["data"]["vault_unlocked"], true);

            let burn_frame = call(
                "render_burn_ritual",
                json!({ "width": 32, "height": 12, "progress": 0.5, "seed": 7 }),
            );
            assert_eq!(burn_frame["ok"], true);
            assert_eq!(
                burn_frame["data"]["lines"].as_array().expect("lines").len(),
                12
            );

            let first_entry_id = entries["data"][0]["entry"]["id"]
                .as_str()
                .expect("entry id")
                .to_string();
            let voice = call(
                "add_attachment",
                json!({
                    "entry_id": first_entry_id,
                    "kind": "voice_memo",
                    "side": "left_day",
                    "title": "Rainy walk reflection",
                    "duration_ms": 24000
                }),
            );
            assert_eq!(voice["ok"], true);

            let burned = call(
                "burn_entry",
                json!({ "entry_id": first_entry_id, "hard_wipe": false }),
            );
            assert_eq!(burned["ok"], true);
            assert_eq!(burned["data"]["burned"], true);

            ffi::sutra_close(handle);
        }
    }

    #[test]
    fn desktop_and_android_ffi_sync_end_to_end_over_live_server() {
        let rt = tokio::runtime::Runtime::new().expect("rt");
        let addr = rt.block_on(async {
            let state = sutra_server::AppState::open_in_memory().expect("server");
            let app = sutra_server::build_router(state);
            let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
                .await
                .expect("bind");
            let addr = listener.local_addr().expect("addr");
            tokio::spawn(async move {
                let _ = axum::serve(listener, app).await;
            });
            addr
        });

        let server_url = format!("http://{addr}");
        let desktop = SutraEngine::open(":memory:").expect("desktop engine");
        let android = SutraEngine::open(":memory:").expect("android engine");

        let connect_desktop: Value = serde_json::from_str(
            &desktop.call_json(
                "connect_sync_account",
                &json!({
                    "server_url": server_url,
                    "account_handle": "cross-device@sutra.ink",
                    "account_password": "strong-account-password",
                    "vault_passphrase": "shared-e2ee-passphrase",
                    "mode": "register",
                    "device_name": "Windows Desktop"
                })
                .to_string(),
            ),
        )
        .expect("json");
        assert_eq!(connect_desktop["ok"], true, "{connect_desktop}");
        assert!(connect_desktop["data"]["pushed"].as_u64().unwrap_or(0) >= 3);

        // Android logs in on the same zero-knowledge account and pulls encrypted desktop books!
        let connect_android: Value = serde_json::from_str(
            &android.call_json(
                "connect_sync_account",
                &json!({
                    "server_url": server_url,
                    "account_handle": "cross-device@sutra.ink",
                    "account_password": "strong-account-password",
                    "vault_passphrase": "shared-e2ee-passphrase",
                    "mode": "login",
                    "device_name": "Pixel 9 Pro"
                })
                .to_string(),
            ),
        )
        .expect("json");
        assert_eq!(connect_android["ok"], true, "{connect_android}");
        assert!(connect_android["data"]["applied"].as_u64().unwrap_or(0) >= 3);

        // Verify live WebSocket URL is derived with token for real-time auto-sync
        let ws_url: Value =
            serde_json::from_str(&android.call_json("get_sync_ws_url", "{}")).expect("json");
        assert_eq!(ws_url["ok"], true);
        let ws_str = ws_url["data"].as_str().expect("ws url");
        assert!(
            ws_str.starts_with("ws://") && ws_str.contains("/v1/sync/ws?token="),
            "unexpected ws url: {ws_str}"
        );

        // Create a new book on Android, sync it up, and verify Desktop pulls it down!
        let created_book: Value = serde_json::from_str(
            &android.call_json(
                "create_book",
                &json!({
                    "title": "Pocket Train Haiku",
                    "subtitle": "Written on Android",
                    "theme": "washi_ink",
                    "cover_fabric": "indigo_cloth",
                    "seal_inscription": "旅"
                })
                .to_string(),
            ),
        )
        .expect("json");
        assert_eq!(created_book["ok"], true);

        let android_sync: Value =
            serde_json::from_str(&android.call_json("sync_now", "{}")).expect("json");
        assert_eq!(android_sync["ok"], true);
        assert!(android_sync["data"]["pushed"].as_u64().unwrap_or(0) >= 1);

        let desktop_sync: Value =
            serde_json::from_str(&desktop.call_json("sync_now", "{}")).expect("json");
        assert_eq!(desktop_sync["ok"], true);
        assert!(desktop_sync["data"]["applied"].as_u64().unwrap_or(0) >= 1);

        let desktop_books: Value =
            serde_json::from_str(&desktop.call_json("list_books", "{}")).expect("json");
        let titles: Vec<&str> = desktop_books["data"]
            .as_array()
            .expect("books")
            .iter()
            .filter_map(|b| b["title"].as_str())
            .collect();
        assert!(
            titles.contains(&"Pocket Train Haiku"),
            "Desktop should have received Android's encrypted book: {titles:?}"
        );
    }
}
