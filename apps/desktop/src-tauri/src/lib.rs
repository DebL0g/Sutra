//! Tauri v2 desktop bridge for SUTRA.
//! Exposes `sutra-core` capabilities to the Svelte 5 / `WebGL2` desktop renderer.

use sutra_core::{core_status, CoreStatus};

#[tauri::command]
fn get_core_status() -> CoreStatus {
    core_status()
}

/// Launches the SUTRA Tauri v2 desktop runtime.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_core_status])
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
}
