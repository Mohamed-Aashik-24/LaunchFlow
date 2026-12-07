use serde_json::Value;
use std::collections::hash_map::RandomState;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::types::{
    AppConfig, AppSettings, HistoryEntry, StartupGroup, StartupGroupInput, StartupItem,
    StartupItemInput,
};

const CONFIG_FILENAME: &str = "launchflow-config.json";

pub fn default_user_data_dir() -> String {
    if let Ok(appdata) = std::env::var("APPDATA") {
        return PathBuf::from(appdata)
            .join("launchflow")
            .to_string_lossy()
            .to_string();
    }
    std::env::temp_dir()
        .join("launchflow")
        .to_string_lossy()
        .to_string()
}

pub fn now_iso() -> String {
    let dur = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let total_secs = dur.as_secs() as i64;
    let millis = dur.subsec_millis();
    let days = total_secs.div_euclid(86400);
    let secs_of_day = total_secs.rem_euclid(86400);
    let hour = secs_of_day / 3600;
    let min = (secs_of_day % 3600) / 60;
    let sec = secs_of_day % 60;

    // Civil calendar conversion from Unix epoch days (Howard Hinnant algorithm)
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
        year, m, d, hour, min, sec, millis
    )
}

pub fn random_u64() -> u64 {
    let rs = RandomState::new();
    let mut h = rs.build_hasher();
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    h.write_u64(nanos);
    h.write_u32(std::process::id());
    h.finish()
}

pub fn new_uuid_v4() -> String {
    let a = random_u64();
    let b = random_u64();
    let mut bytes = [0u8; 16];
    bytes[0..8].copy_from_slice(&a.to_le_bytes());
    bytes[8..16].copy_from_slice(&b.to_le_bytes());
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 1
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        bytes[0], bytes[1], bytes[2], bytes[3],
        bytes[4], bytes[5],
        bytes[6], bytes[7],
        bytes[8], bytes[9],
        bytes[10], bytes[11], bytes[12], bytes[13], bytes[14], bytes[15]
    )
}

fn gen_short_id(prefix: &str) -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let r = random_u64() & 0xfffff;
    format!("{}{:x}_{:05x}", prefix, millis, r)
}

fn config_path(user_data: &str) -> PathBuf {
    Path::new(user_data).join(CONFIG_FILENAME)
}

fn backup_path(user_data: &str) -> PathBuf {
    Path::new(user_data).join(format!("{}.backup", CONFIG_FILENAME))
}

/// Normalize path consistently with Node.js `path.normalize(p).toLowerCase()` on Windows.
pub fn normalize_path_key(p: &str) -> String {
    let replaced = p.replace('/', "\\");
    let mut parts: Vec<&str> = Vec::new();
    let has_unc = replaced.starts_with("\\\\");
    let mut drive_prefix: Option<String> = None;

    for (idx, seg) in replaced.split('\\').enumerate() {
        if idx == 0 && seg.ends_with(':') && seg.len() == 2 {
            drive_prefix = Some(seg.to_string());
            continue;
        }
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            parts.pop();
        } else {
            parts.push(seg);
        }
    }

    let joined = parts.join("\\");
    let out = if has_unc {
        format!("\\\\{}", joined)
    } else if let Some(drv) = drive_prefix {
        format!("{}\\{}", drv, joined)
    } else if replaced.starts_with('\\') {
        format!("\\{}", joined)
    } else {
        joined
    };
    out.to_lowercase()
}

fn write_atomic(file_path: &Path, data: &str) -> Result<(), String> {
    if let Some(parent) = file_path.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    let tmp_path = PathBuf::from(format!("{}.tmp", file_path.to_string_lossy()));
    fs::write(&tmp_path, data).map_err(|e| e.to_string())?;
    if file_path.exists() {
        fs::remove_file(file_path).map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp_path, file_path).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn load_config(user_data: &str) -> AppConfig {
    let cfg_path = config_path(user_data);
    if !cfg_path.exists() {
        let def = AppConfig::default();
        let _ = save_config(user_data, &def);
        return def;
    }

    match fs::read_to_string(&cfg_path) {
        Ok(raw) => match serde_json::from_str::<AppConfig>(&raw) {
            Ok(cfg) => cfg,
            Err(_) => {
                let _ = fs::copy(&cfg_path, backup_path(user_data));
                let def = AppConfig::default();
                let _ = save_config(user_data, &def);
                def
            }
        },
        Err(_) => {
            let def = AppConfig::default();
            let _ = save_config(user_data, &def);
            def
        }
    }
}

pub fn save_config(user_data: &str, cfg: &AppConfig) -> Result<(), String> {
    let json = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    write_atomic(&config_path(user_data), &json)
}

// ── Startup Items ──

pub fn get_startup_items(user_data: &str) -> Vec<StartupItem> {
    load_config(user_data).startup_items
}

pub fn add_startup_item(user_data: &str, input: StartupItemInput) -> Result<Vec<StartupItem>, String> {
    let mut cfg = load_config(user_data);
    let norm_new = normalize_path_key(&input.path);

    if let Some(existing) = cfg
        .startup_items
        .iter()
        .find(|i| normalize_path_key(&i.path) == norm_new)
    {
        return Err(format!(
            "An item with this path already exists: \"{}\"",
            existing.name
        ));
    }

    let now = now_iso();
    let item = StartupItem {
        id: input
            .id
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| gen_short_id("lf_")),
        name: input.name,
        path: input.path,
        item_type: input.item_type,
        enabled: input.enabled,
        delay: input.delay,
        arguments: input.arguments,
        start_minimized: input.start_minimized,
        auto_close: input.auto_close,
        auto_close_delay: input.auto_close_delay,
        created_at: input
            .created_at
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| now.clone()),
        updated_at: now,
    };

    cfg.startup_items.push(item);
    save_config(user_data, &cfg)?;
    Ok(cfg.startup_items)
}

pub fn update_startup_item(user_data: &str, updated: StartupItem) -> Result<Vec<StartupItem>, String> {
    let mut cfg = load_config(user_data);
    let idx = cfg
        .startup_items
        .iter()
        .position(|i| i.id == updated.id)
        .ok_or_else(|| format!("Startup item not found: {}", updated.id))?;
    cfg.startup_items[idx] = updated;
    save_config(user_data, &cfg)?;
    Ok(cfg.startup_items)
}

pub fn remove_startup_item(user_data: &str, id: &str) -> Vec<StartupItem> {
    let mut cfg = load_config(user_data);
    cfg.startup_items.retain(|i| i.id != id);
    let _ = save_config(user_data, &cfg);
    cfg.startup_items
}

pub fn toggle_startup_item(
    user_data: &str,
    id: &str,
    enabled: bool,
) -> Result<Vec<StartupItem>, String> {
    let mut cfg = load_config(user_data);
    let item = cfg
        .startup_items
        .iter_mut()
        .find(|i| i.id == id)
        .ok_or_else(|| format!("Startup item not found: {}", id))?;
    item.enabled = enabled;
    item.updated_at = now_iso();
    save_config(user_data, &cfg)?;
    Ok(cfg.startup_items)
}

pub fn reorder_startup_items(user_data: &str, ordered_ids: &[String]) -> Vec<StartupItem> {
    let mut cfg = load_config(user_data);
    let mut by_id: HashMap<String, StartupItem> = cfg
        .startup_items
        .drain(..)
        .map(|i| (i.id.clone(), i))
        .collect();
    let mut seen: HashSet<String> = HashSet::new();
    let mut reordered = Vec::with_capacity(by_id.len());

    for id in ordered_ids {
        if let Some(item) = by_id.remove(id) {
            seen.insert(id.clone());
            reordered.push(item);
        }
    }
    for (id, item) in by_id {
        if !seen.contains(&id) {
            reordered.push(item);
        }
    }

    cfg.startup_items = reordered;
    let _ = save_config(user_data, &cfg);
    cfg.startup_items
}

// ── Settings ──

pub fn get_settings(user_data: &str) -> AppSettings {
    load_config(user_data).settings
}

pub fn update_settings(user_data: &str, partial: Value) -> AppSettings {
    let mut cfg = load_config(user_data);
    if let Ok(mut base_val) = serde_json::to_value(&cfg.settings) {
        if let (Some(base_map), Some(patch_map)) = (base_val.as_object_mut(), partial.as_object()) {
            for (k, v) in patch_map {
                base_map.insert(k.clone(), v.clone());
            }
            if let Ok(merged) = serde_json::from_value::<AppSettings>(base_val) {
                cfg.settings = merged;
            }
        }
    }
    let _ = save_config(user_data, &cfg);
    cfg.settings
}

pub fn reset_settings(user_data: &str) -> AppSettings {
    let mut cfg = load_config(user_data);
    cfg.settings = AppSettings::default();
    let _ = save_config(user_data, &cfg);
    cfg.settings
}

// ── History ──

pub fn get_history(user_data: &str) -> Vec<HistoryEntry> {
    load_config(user_data).history
}

pub fn add_history_entry(user_data: &str, entry: HistoryEntry) {
    let mut cfg = load_config(user_data);
    cfg.history.insert(0, entry);
    if cfg.history.len() > 500 {
        cfg.history.truncate(500);
    }
    let _ = save_config(user_data, &cfg);
}

pub fn clear_history(user_data: &str) {
    let mut cfg = load_config(user_data);
    cfg.history.clear();
    let _ = save_config(user_data, &cfg);
}

// ── Export / Import ──

pub fn export_config(user_data: &str, file_path: &str) -> Result<(), String> {
    let cfg = load_config(user_data);
    let export_data = serde_json::json!({
        "version": 1,
        "exportedAt": now_iso(),
        "settings": cfg.settings,
        "startupItems": cfg.startup_items,
    });
    let serialized = serde_json::to_string_pretty(&export_data).map_err(|e| e.to_string())?;
    fs::write(file_path, serialized).map_err(|e| e.to_string())
}

pub fn import_config(user_data: &str, file_path: &str) -> Result<AppConfig, String> {
    let raw = fs::read_to_string(file_path).map_err(|e| e.to_string())?;
    let imported: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let mut cfg = load_config(user_data);

    if let Some(settings_val) = imported.get("settings") {
        if let Ok(mut def_val) = serde_json::to_value(AppSettings::default()) {
            if let (Some(base), Some(patch)) = (def_val.as_object_mut(), settings_val.as_object()) {
                for (k, v) in patch {
                    base.insert(k.clone(), v.clone());
                }
                if let Ok(merged) = serde_json::from_value::<AppSettings>(def_val) {
                    cfg.settings = merged;
                }
            }
        }
    }

    if let Some(items_val) = imported.get("startupItems") {
        if let Ok(items) = serde_json::from_value::<Vec<StartupItem>>(items_val.clone()) {
            cfg.startup_items = items;
        }
    }

    save_config(user_data, &cfg)?;
    Ok(cfg)
}

// ── Groups ──

pub fn get_groups(user_data: &str) -> Vec<StartupGroup> {
    load_config(user_data).groups
}

pub fn add_group(user_data: &str, input: StartupGroupInput) -> Vec<StartupGroup> {
    let mut cfg = load_config(user_data);
    let now = now_iso();
    let group = StartupGroup {
        id: input
            .id
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| gen_short_id("grp_")),
        name: input.name,
        description: input.description,
        item_ids: input.item_ids,
        item_states: input.item_states,
        color: input.color,
        run_at_startup: input.run_at_startup,
        is_quick: input.is_quick,
        created_at: input
            .created_at
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| now.clone()),
        updated_at: now,
    };
    cfg.groups.push(group);
    let _ = save_config(user_data, &cfg);
    cfg.groups
}

pub fn update_group(user_data: &str, mut updated: StartupGroup) -> Result<Vec<StartupGroup>, String> {
    let mut cfg = load_config(user_data);
    let idx = cfg
        .groups
        .iter()
        .position(|g| g.id == updated.id)
        .ok_or_else(|| format!("Group not found: {}", updated.id))?;
    updated.updated_at = now_iso();
    cfg.groups[idx] = updated;
    save_config(user_data, &cfg)?;
    Ok(cfg.groups)
}

pub fn remove_group(user_data: &str, id: &str) -> Vec<StartupGroup> {
    let mut cfg = load_config(user_data);
    cfg.groups.retain(|g| g.id != id);
    let _ = save_config(user_data, &cfg);
    cfg.groups
}

pub fn add_item_to_group(
    user_data: &str,
    group_id: &str,
    item_id: &str,
) -> Result<Vec<StartupGroup>, String> {
    let mut cfg = load_config(user_data);
    let target_enabled = cfg
        .startup_items
        .iter()
        .find(|i| i.id == item_id)
        .map(|i| i.enabled)
        .unwrap_or(true);

    let group = cfg
        .groups
        .iter_mut()
        .find(|g| g.id == group_id)
        .ok_or_else(|| format!("Group not found: {}", group_id))?;

    if !group.item_ids.iter().any(|id| id == item_id) {
        group.item_ids.push(item_id.to_string());
        let mut states = group.item_states.take().unwrap_or_default();
        states.insert(item_id.to_string(), target_enabled);
        group.item_states = Some(states);
        group.updated_at = now_iso();
        save_config(user_data, &cfg)?;
    }

    Ok(cfg.groups)
}

pub fn remove_item_from_group(
    user_data: &str,
    group_id: &str,
    item_id: &str,
) -> Result<Vec<StartupGroup>, String> {
    let mut cfg = load_config(user_data);
    let group = cfg
        .groups
        .iter_mut()
        .find(|g| g.id == group_id)
        .ok_or_else(|| format!("Group not found: {}", group_id))?;

    group.item_ids.retain(|id| id != item_id);
    if let Some(ref mut states) = group.item_states {
        states.remove(item_id);
    }
    group.updated_at = now_iso();
    save_config(user_data, &cfg)?;
    Ok(cfg.groups)
}

pub fn toggle_group_item(
    user_data: &str,
    group_id: &str,
    item_id: &str,
    enabled: bool,
) -> Result<Vec<StartupGroup>, String> {
    let mut cfg = load_config(user_data);
    let group = cfg
        .groups
        .iter_mut()
        .find(|g| g.id == group_id)
        .ok_or_else(|| format!("Group not found: {}", group_id))?;

    let mut states = group.item_states.take().unwrap_or_default();
    states.insert(item_id.to_string(), enabled);
    group.item_states = Some(states);
    group.updated_at = now_iso();
    save_config(user_data, &cfg)?;
    Ok(cfg.groups)
}

pub fn toggle_group_startup(
    user_data: &str,
    group_id: &str,
    run_at_startup: bool,
) -> Result<Vec<StartupGroup>, String> {
    let mut cfg = load_config(user_data);
    let group = cfg
        .groups
        .iter_mut()
        .find(|g| g.id == group_id)
        .ok_or_else(|| format!("Group not found: {}", group_id))?;
    group.run_at_startup = Some(run_at_startup);
    group.updated_at = now_iso();
    save_config(user_data, &cfg)?;
    Ok(cfg.groups)
}

pub fn toggle_group_quick(
    user_data: &str,
    group_id: &str,
    is_quick: bool,
) -> Result<Vec<StartupGroup>, String> {
    let mut cfg = load_config(user_data);
    let group = cfg
        .groups
        .iter_mut()
        .find(|g| g.id == group_id)
        .ok_or_else(|| format!("Group not found: {}", group_id))?;
    group.is_quick = Some(is_quick);
    group.updated_at = now_iso();
    save_config(user_data, &cfg)?;
    Ok(cfg.groups)
}
