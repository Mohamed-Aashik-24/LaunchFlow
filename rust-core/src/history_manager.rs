use crate::config_manager;
use crate::types::{HistoryEntry, LaunchResult, StartupItem};

pub fn record_launch(
    user_data: &str,
    item: &StartupItem,
    result: &LaunchResult,
) -> HistoryEntry {
    let mut status = if result.success {
        "success".to_string()
    } else {
        "failed".to_string()
    };

    if !result.success {
        if let Some(ref err) = result.error {
            let msg = err.to_lowercase();
            if msg.contains("enoent") || msg.contains("not found") || msg.contains("does not exist") {
                status = "not_found".to_string();
            } else if msg.contains("eperm")
                || msg.contains("access denied")
                || msg.contains("permission")
            {
                status = "access_denied".to_string();
            }
        }
    }

    let entry = HistoryEntry {
        id: config_manager::new_uuid_v4(),
        item_id: item.id.clone(),
        item_name: item.name.clone(),
        item_type: item.item_type.clone(),
        timestamp: config_manager::now_iso(),
        status,
        error_message: result.error.clone(),
        duration: result.duration,
    };

    config_manager::add_history_entry(user_data, entry.clone());
    entry
}

pub fn get_history(user_data: &str) -> Vec<HistoryEntry> {
    config_manager::get_history(user_data)
}

pub fn clear_history(user_data: &str) {
    config_manager::clear_history(user_data);
}
