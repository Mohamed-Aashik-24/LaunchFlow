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

pub fn record_launch_batch(
    user_data: &str,
    records: &[(StartupItem, LaunchResult)],
) -> Vec<HistoryEntry> {
    let mut cfg = config_manager::load_config(user_data);
    let mut created = Vec::with_capacity(records.len());

    for (item, result) in records {
        let mut status = if result.success {
            "success".to_string()
        } else {
            "failed".to_string()
        };

        if !result.success {
            if let Some(ref err) = result.error {
                let msg = err.to_lowercase();
                if msg.contains("enoent")
                    || msg.contains("not found")
                    || msg.contains("does not exist")
                {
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
        created.push(entry.clone());
        cfg.history.insert(0, entry);
    }

    if cfg.history.len() > 500 {
        cfg.history.truncate(500);
    }
    let _ = config_manager::save_config(user_data, &cfg);
    created
}

pub fn get_history(user_data: &str) -> Vec<HistoryEntry> {
    config_manager::get_history(user_data)
}

pub fn clear_history(user_data: &str) {
    config_manager::clear_history(user_data);
}
