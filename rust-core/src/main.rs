pub mod args;
pub mod config_manager;
pub mod file_manager;
pub mod history_manager;
pub mod process_manager;
pub mod startup_manager;
pub mod types;

use std::io::{self, BufRead, Write};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Deserialize)]
struct RpcRequest {
    id: Option<Value>,
    op: String,
    #[serde(default)]
    params: Value,
}

#[derive(Serialize)]
struct RpcResponse {
    id: Option<Value>,
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

fn ok_resp(id: Option<Value>, val: Value) -> RpcResponse {
    RpcResponse {
        id,
        ok: true,
        result: Some(val),
        error: None,
    }
}

fn err_resp(id: Option<Value>, err: String) -> RpcResponse {
    RpcResponse {
        id,
        ok: false,
        result: None,
        error: Some(err),
    }
}

fn handle_op(op: &str, params: Value) -> Result<Value, String> {
    let user_data = params
        .get("userData")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(config_manager::default_user_data_dir);

    match op {
        "ping" => Ok(serde_json::json!({ "engine": "launchflow-core", "lang": "rust", "version": "1.0.0" })),

        // ── Config & Settings ──
        "loadConfig" => {
            let cfg = config_manager::load_config(&user_data);
            serde_json::to_value(cfg).map_err(|e| e.to_string())
        }
        "getSettings" => {
            let s = config_manager::get_settings(&user_data);
            serde_json::to_value(s).map_err(|e| e.to_string())
        }
        "updateSettings" => {
            let partial = params.get("settings").cloned().unwrap_or(Value::Object(Default::default()));
            let updated = config_manager::update_settings(&user_data, partial);
            serde_json::to_value(updated).map_err(|e| e.to_string())
        }
        "resetSettings" => {
            let s = config_manager::reset_settings(&user_data);
            serde_json::to_value(s).map_err(|e| e.to_string())
        }
        "exportConfig" => {
            let file_path = params.get("filePath").and_then(|v| v.as_str()).ok_or("Missing filePath")?;
            config_manager::export_config(&user_data, file_path)?;
            Ok(serde_json::json!({ "success": true }))
        }
        "importConfig" => {
            let file_path = params.get("filePath").and_then(|v| v.as_str()).ok_or("Missing filePath")?;
            let cfg = config_manager::import_config(&user_data, file_path)?;
            serde_json::to_value(cfg).map_err(|e| e.to_string())
        }

        // ── Startup Items CRUD ──
        "getStartupItems" => {
            let items = config_manager::get_startup_items(&user_data);
            serde_json::to_value(items).map_err(|e| e.to_string())
        }
        "addStartupItem" => {
            let item: types::StartupItemInput = serde_json::from_value(
                params.get("item").cloned().ok_or("Missing item")?
            ).map_err(|e| e.to_string())?;
            let items = config_manager::add_startup_item(&user_data, item)?;
            serde_json::to_value(items).map_err(|e| e.to_string())
        }
        "updateStartupItem" => {
            let item: types::StartupItem = serde_json::from_value(
                params.get("item").cloned().ok_or("Missing item")?
            ).map_err(|e| e.to_string())?;
            let items = config_manager::update_startup_item(&user_data, item)?;
            serde_json::to_value(items).map_err(|e| e.to_string())
        }
        "removeStartupItem" => {
            let id = params.get("id").and_then(|v| v.as_str()).ok_or("Missing id")?;
            let items = config_manager::remove_startup_item(&user_data, id);
            serde_json::to_value(items).map_err(|e| e.to_string())
        }
        "toggleStartupItem" => {
            let id = params.get("id").and_then(|v| v.as_str()).ok_or("Missing id")?;
            let enabled = params.get("enabled").and_then(|v| v.as_bool()).ok_or("Missing enabled")?;
            let items = config_manager::toggle_startup_item(&user_data, id, enabled)?;
            serde_json::to_value(items).map_err(|e| e.to_string())
        }
        "reorderStartupItems" => {
            let ordered_ids: Vec<String> = serde_json::from_value(
                params.get("orderedIds").cloned().ok_or("Missing orderedIds")?
            ).map_err(|e| e.to_string())?;
            let items = config_manager::reorder_startup_items(&user_data, &ordered_ids);
            serde_json::to_value(items).map_err(|e| e.to_string())
        }

        // ── Groups CRUD ──
        "getGroups" => {
            let groups = config_manager::get_groups(&user_data);
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "addGroup" => {
            let group: types::StartupGroupInput = serde_json::from_value(
                params.get("group").cloned().ok_or("Missing group")?
            ).map_err(|e| e.to_string())?;
            let groups = config_manager::add_group(&user_data, group);
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "updateGroup" => {
            let group: types::StartupGroup = serde_json::from_value(
                params.get("group").cloned().ok_or("Missing group")?
            ).map_err(|e| e.to_string())?;
            let groups = config_manager::update_group(&user_data, group)?;
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "removeGroup" => {
            let id = params.get("id").and_then(|v| v.as_str()).ok_or("Missing id")?;
            let groups = config_manager::remove_group(&user_data, id);
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "addItemToGroup" => {
            let group_id = params.get("groupId").and_then(|v| v.as_str()).ok_or("Missing groupId")?;
            let item_id = params.get("itemId").and_then(|v| v.as_str()).ok_or("Missing itemId")?;
            let groups = config_manager::add_item_to_group(&user_data, group_id, item_id)?;
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "removeItemFromGroup" => {
            let group_id = params.get("groupId").and_then(|v| v.as_str()).ok_or("Missing groupId")?;
            let item_id = params.get("itemId").and_then(|v| v.as_str()).ok_or("Missing itemId")?;
            let groups = config_manager::remove_item_from_group(&user_data, group_id, item_id)?;
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "toggleGroupItem" => {
            let group_id = params.get("groupId").and_then(|v| v.as_str()).ok_or("Missing groupId")?;
            let item_id = params.get("itemId").and_then(|v| v.as_str()).ok_or("Missing itemId")?;
            let enabled = params.get("enabled").and_then(|v| v.as_bool()).ok_or("Missing enabled")?;
            let groups = config_manager::toggle_group_item(&user_data, group_id, item_id, enabled)?;
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "toggleGroupStartup" => {
            let group_id = params.get("groupId").and_then(|v| v.as_str()).ok_or("Missing groupId")?;
            let run_at_startup = params.get("runAtStartup").and_then(|v| v.as_bool()).ok_or("Missing runAtStartup")?;
            let groups = config_manager::toggle_group_startup(&user_data, group_id, run_at_startup)?;
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }
        "toggleGroupQuick" => {
            let group_id = params.get("groupId").and_then(|v| v.as_str()).ok_or("Missing groupId")?;
            let is_quick = params.get("isQuick").and_then(|v| v.as_bool()).ok_or("Missing isQuick")?;
            let groups = config_manager::toggle_group_quick(&user_data, group_id, is_quick)?;
            serde_json::to_value(groups).map_err(|e| e.to_string())
        }

        // ── History ──
        "getHistory" => {
            let h = history_manager::get_history(&user_data);
            serde_json::to_value(h).map_err(|e| e.to_string())
        }
        "clearHistory" => {
            history_manager::clear_history(&user_data);
            Ok(serde_json::json!({ "success": true }))
        }
        "recordLaunch" => {
            let item: types::StartupItem = serde_json::from_value(
                params.get("item").cloned().ok_or("Missing item")?
            ).map_err(|e| e.to_string())?;
            let result: types::LaunchResult = serde_json::from_value(
                params.get("result").cloned().ok_or("Missing result")?
            ).map_err(|e| e.to_string())?;
            let entry = history_manager::record_launch(&user_data, &item, &result);
            serde_json::to_value(entry).map_err(|e| e.to_string())
        }
        "recordLaunchBatch" => {
            let records: Vec<(types::StartupItem, types::LaunchResult)> = serde_json::from_value(
                params.get("records").cloned().ok_or("Missing records")?
            ).map_err(|e| e.to_string())?;
            let entries = history_manager::record_launch_batch(&user_data, &records);
            serde_json::to_value(entries).map_err(|e| e.to_string())
        }
        "addHistoryEntry" => {
            let entry: types::HistoryEntry = serde_json::from_value(
                params.get("entry").cloned().ok_or("Missing entry")?
            ).map_err(|e| e.to_string())?;
            config_manager::add_history_entry(&user_data, entry);
            Ok(serde_json::json!({ "success": true }))
        }

        // ── File Validation ──
        "validatePath" => {
            let target = params.get("targetPath").and_then(|v| v.as_str()).unwrap_or("");
            serde_json::to_value(file_manager::validate_path(target)).map_err(|e| e.to_string())
        }
        "validateApplicationPath" => {
            let target = params.get("targetPath").and_then(|v| v.as_str()).unwrap_or("");
            serde_json::to_value(file_manager::validate_application_path(target)).map_err(|e| e.to_string())
        }
        "validateFolderPath" => {
            let target = params.get("targetPath").and_then(|v| v.as_str()).unwrap_or("");
            serde_json::to_value(file_manager::validate_folder_path(target)).map_err(|e| e.to_string())
        }
        "getFileInfo" => {
            let target = params.get("targetPath").and_then(|v| v.as_str()).unwrap_or("");
            serde_json::to_value(file_manager::get_file_info(target)).map_err(|e| e.to_string())
        }
        "resolveLnkShortcut" => {
            let lnk = params.get("lnkPath").and_then(|v| v.as_str()).unwrap_or("");
            serde_json::to_value(file_manager::resolve_lnk_shortcut(lnk)).map_err(|e| e.to_string())
        }

        // ── Startup & Icons & Shortcuts ──
        "ensureGroupIcon" => {
            let group_id = params.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let name = params.get("name").and_then(|v| v.as_str()).unwrap_or("G");
            let color = params.get("color").and_then(|v| v.as_str());
            let path = startup_manager::ensure_group_icon(&user_data, group_id, name, color)?;
            Ok(serde_json::json!({ "path": path }))
        }
        "sanitizeFilename" => {
            let name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
            Ok(Value::String(startup_manager::sanitize_filename(name)))
        }
        "createStartupShortcut" => {
            let item: types::StartupItem = serde_json::from_value(
                params.get("item").cloned().ok_or("Missing item")?
            ).map_err(|e| e.to_string())?;
            let startup_dir = params.get("startupDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_startup_folder_path);
            startup_manager::create_startup_shortcut(&user_data, &startup_dir, &item)?;
            Ok(serde_json::json!({ "success": true }))
        }
        "removeStartupShortcut" => {
            let item: types::StartupItem = serde_json::from_value(
                params.get("item").cloned().ok_or("Missing item")?
            ).map_err(|e| e.to_string())?;
            let startup_dir = params.get("startupDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_startup_folder_path);
            startup_manager::remove_startup_shortcut(&user_data, &startup_dir, &item);
            Ok(serde_json::json!({ "success": true }))
        }
        "syncStartupShortcuts" => {
            let items: Vec<types::StartupItem> = serde_json::from_value(
                params.get("items").cloned().ok_or("Missing items")?
            ).map_err(|e| e.to_string())?;
            let startup_dir = params.get("startupDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_startup_folder_path);
            startup_manager::sync_startup_shortcuts(&user_data, &startup_dir, &items);
            Ok(serde_json::json!({ "success": true }))
        }
        "createGroupDesktopShortcut" => {
            let id = params.get("id").and_then(|v| v.as_str()).ok_or("Missing id")?;
            let name = params.get("name").and_then(|v| v.as_str()).ok_or("Missing name")?;
            let color = params.get("color").and_then(|v| v.as_str());
            let exe_path = params.get("exePath").and_then(|v| v.as_str()).ok_or("Missing exePath")?;
            let desktop_dir = params.get("desktopDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_desktop_folder_path);
            let p = startup_manager::create_group_desktop_shortcut(&user_data, &desktop_dir, id, name, color, exe_path)?;
            Ok(serde_json::json!({ "success": true, "path": p }))
        }
        "createGroupStartupShortcut" => {
            let id = params.get("id").and_then(|v| v.as_str()).ok_or("Missing id")?;
            let name = params.get("name").and_then(|v| v.as_str()).ok_or("Missing name")?;
            let color = params.get("color").and_then(|v| v.as_str());
            let exe_path = params.get("exePath").and_then(|v| v.as_str()).ok_or("Missing exePath")?;
            let startup_dir = params.get("startupDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_startup_folder_path);
            let p = startup_manager::create_group_startup_shortcut(&user_data, &startup_dir, id, name, color, exe_path)?;
            Ok(serde_json::json!({ "success": true, "path": p }))
        }
        "removeGroupStartupShortcut" => {
            let name = params.get("name").and_then(|v| v.as_str()).ok_or("Missing name")?;
            let startup_dir = params.get("startupDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_startup_folder_path);
            startup_manager::remove_group_startup_shortcut(&startup_dir, name);
            Ok(serde_json::json!({ "success": true }))
        }
        "syncGroupStartupShortcuts" => {
            let groups: Vec<types::StartupGroup> = serde_json::from_value(
                params.get("groups").cloned().ok_or("Missing groups")?
            ).map_err(|e| e.to_string())?;
            let exe_path = params.get("exePath").and_then(|v| v.as_str()).ok_or("Missing exePath")?;
            let startup_dir = params.get("startupDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_startup_folder_path);
            let desktop_dir = params.get("desktopDir").and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(startup_manager::get_desktop_folder_path);
            startup_manager::sync_group_shortcuts(&user_data, &startup_dir, &desktop_dir, &groups, exe_path);
            Ok(serde_json::json!({ "success": true }))
        }

        // ── Args & Process Launch / Kill ──
        "getTargetGroupId" => {
            let argv: Vec<String> = serde_json::from_value(
                params.get("argv").cloned().unwrap_or(Value::Array(vec![]))
            ).map_err(|e| e.to_string())?;
            let additional_argv: Option<Vec<String>> = params.get("additionalArgv")
                .and_then(|v| serde_json::from_value(v.clone()).ok());
            let res = args::get_target_group_id(&argv, additional_argv.as_deref());
            Ok(serde_json::to_value(res).unwrap_or(Value::Null))
        }
        "getEnabledGroupItems" => {
            let group: types::StartupGroup = serde_json::from_value(
                params.get("group").cloned().ok_or("Missing group")?
            ).map_err(|e| e.to_string())?;
            let items: Vec<types::StartupItem> = serde_json::from_value(
                params.get("items").cloned().ok_or("Missing items")?
            ).map_err(|e| e.to_string())?;
            let filtered = args::get_enabled_group_items(&group, &items);
            serde_json::to_value(filtered).map_err(|e| e.to_string())
        }
        "getAllLaunchQueue" => {
            let groups: Vec<types::StartupGroup> = serde_json::from_value(
                params.get("groups").cloned().ok_or("Missing groups")?
            ).map_err(|e| e.to_string())?;
            let items: Vec<types::StartupItem> = serde_json::from_value(
                params.get("items").cloned().ok_or("Missing items")?
            ).map_err(|e| e.to_string())?;
            let queue = args::get_all_launch_queue(&groups, &items);
            serde_json::to_value(queue).map_err(|e| e.to_string())
        }
        "launchFolder" => {
            let folder_path = params.get("folderPath").and_then(|v| v.as_str()).ok_or("Missing folderPath")?;
            let res = process_manager::launch_folder(folder_path);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "launchApplication" => {
            let app_path = params.get("appPath").and_then(|v| v.as_str()).ok_or("Missing appPath")?;
            let app_args = params.get("args").and_then(|v| v.as_str()).unwrap_or("");
            let start_min = params.get("startMinimized").and_then(|v| v.as_bool()).unwrap_or(false);
            let display_name = params.get("displayName").and_then(|v| v.as_str());
            let res = process_manager::launch_application(app_path, app_args, start_min, display_name);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "killItem" => {
            let app_path = params.get("appPath").and_then(|v| v.as_str()).ok_or("Missing appPath")?;
            let display_name = params.get("displayName").and_then(|v| v.as_str());
            let pid = params.get("pid").and_then(|v| v.as_u64()).map(|p| p as u32);
            let res = process_manager::kill_item(app_path, pid, display_name);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "minimizeAppWindow" => {
            let app_path = params.get("appPath").and_then(|v| v.as_str()).ok_or("Missing appPath")?;
            let display_name = params.get("displayName").and_then(|v| v.as_str());
            let pid = params.get("pid").and_then(|v| v.as_u64()).map(|p| p as u32);
            let res = process_manager::minimize_app_window(app_path, pid, display_name);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }
        "closeApplication" => {
            let app_path = params.get("appPath").and_then(|v| v.as_str()).ok_or("Missing appPath")?;
            let display_name = params.get("displayName").and_then(|v| v.as_str());
            let pid = params.get("pid").and_then(|v| v.as_u64()).map(|p| p as u32);
            let res = process_manager::close_application(app_path, pid, display_name);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }

        _ => Err(format!("Unknown operation: {}", op)),
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();

    // Fast persistent JSON-lines stdio daemon mode (used by Electron backend)
    if args.get(1).map(|s| s.as_str()) == Some("serve") {
        let stdin = io::stdin();
        let stdout = io::stdout();
        let mut out = io::BufWriter::new(stdout.lock());

        for line in stdin.lock().lines() {
            let line = match line {
                Ok(l) => l,
                Err(_) => break,
            };
            if line.trim().is_empty() {
                continue;
            }
            let resp = match serde_json::from_str::<RpcRequest>(&line) {
                Ok(req) => match handle_op(&req.op, req.params) {
                    Ok(val) => ok_resp(req.id, val),
                    Err(e) => err_resp(req.id, e),
                },
                Err(e) => err_resp(None, format!("Invalid JSON request: {}", e)),
            };
            if let Ok(json_str) = serde_json::to_string(&resp) {
                let _ = writeln!(out, "{}", json_str);
                let _ = out.flush();
            }
        }
        return;
    }

    // One-shot CLI mode: launchflow-core <op> '<json-params>'
    if args.len() >= 2 {
        let op = &args[1];
        let params: Value = if args.len() >= 3 {
            serde_json::from_str(&args[2]).unwrap_or(Value::Object(Default::default()))
        } else {
            Value::Object(Default::default())
        };
        match handle_op(op, params) {
            Ok(val) => {
                println!("{}", serde_json::to_string(&val).unwrap_or_default());
            }
            Err(e) => {
                eprintln!("{}", serde_json::json!({ "error": e }));
                std::process::exit(1);
            }
        }
        return;
    }

    println!("LaunchFlow Rust Core v1.0.0 — pass 'serve' or '<op> <json>'");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use types::{LaunchResult, StartupGroupInput, StartupItemInput};

    #[test]
    fn test_args_parsing_and_reordering() {
        assert_eq!(
            args::get_target_group_id(&["app.exe".into(), "--launch-group".into(), "grp_1".into()], None),
            Some("grp_1".into())
        );
        assert_eq!(
            args::get_target_group_id(&["app.exe".into(), "--launch-group=grp_2".into()], None),
            Some("grp_2".into())
        );
        assert_eq!(
            args::get_target_group_id(
                &[
                    "LaunchFlow.exe".into(),
                    "--launch-group".into(),
                    "--allow-file-access-from-files".into(),
                    "grp_3".into()
                ],
                None
            ),
            Some("grp_3".into())
        );
        assert_eq!(
            args::get_target_group_id(&["LaunchFlow.exe".into()], None),
            None
        );
    }

    #[test]
    fn test_config_and_history_parity() {
        let tmp = std::env::temp_dir().join(format!("lf_rust_unit_{:x}", config_manager::random_u64()));
        fs::create_dir_all(&tmp).unwrap();
        let ud = tmp.to_string_lossy().to_string();

        let cfg = config_manager::load_config(&ud);
        assert_eq!(cfg.settings.theme, "dark");

        let exe_path = tmp.join("app.exe");
        fs::write(&exe_path, b"MZ").unwrap();

        let added = config_manager::add_startup_item(
            &ud,
            StartupItemInput {
                id: Some("i1".into()),
                name: "TestApp".into(),
                path: exe_path.to_string_lossy().to_string(),
                item_type: "application".into(),
                enabled: true,
                delay: 0,
                arguments: "".into(),
                start_minimized: false,
                auto_close: None,
                auto_close_delay: None,
                created_at: None,
                updated_at: None,
            },
        )
        .unwrap();
        assert_eq!(added.len(), 1);

        // Duplicate check (case-insensitive)
        let dup = config_manager::add_startup_item(
            &ud,
            StartupItemInput {
                id: Some("i2".into()),
                name: "Dup".into(),
                path: exe_path.to_string_lossy().to_uppercase(),
                item_type: "application".into(),
                enabled: true,
                delay: 0,
                arguments: "".into(),
                start_minimized: false,
                auto_close: None,
                auto_close_delay: None,
                created_at: None,
                updated_at: None,
            },
        );
        assert!(dup.is_err());

        // Groups & history
        config_manager::add_group(
            &ud,
            StartupGroupInput {
                id: Some("g1".into()),
                name: "Projects".into(),
                description: None,
                item_ids: vec!["i1".into()],
                item_states: None,
                color: Some("#F59E0B".into()),
                run_at_startup: Some(true),
                is_quick: None,
                created_at: None,
                updated_at: None,
            },
        );

        let e_nf = history_manager::record_launch(
            &ud,
            &added[0],
            &LaunchResult {
                success: false,
                error: Some("ENOENT: missing".into()),
                duration: None,
            },
        );
        assert_eq!(e_nf.status, "not_found");

        let ico = startup_manager::ensure_group_icon(&ud, "g1", "Projects", Some("#F59E0B")).unwrap();
        let bytes = fs::read(ico).unwrap();
        assert_eq!(&bytes[0..4], &[0x00, 0x00, 0x01, 0x00]);

        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_windows_arg_splitting_and_queue_order() {
        let parsed = process_manager::split_windows_args(
            " --profile-directory=\"Profile 12\" --app-id=mjoklplbddabcmpepnokjaffbmgbkkgg"
        );
        assert_eq!(
            parsed,
            vec![
                "--profile-directory=Profile 12".to_string(),
                "--app-id=mjoklplbddabcmpepnokjaffbmgbkkgg".to_string()
            ]
        );

        let items = vec![
            types::StartupItem {
                id: "i1".into(), name: "FirstAddedSecondInGroup".into(), path: "a.exe".into(),
                item_type: "application".into(), enabled: true, delay: 0, arguments: "".into(),
                start_minimized: false, auto_close: None, auto_close_delay: None,
                created_at: "".into(), updated_at: "".into(),
            },
            types::StartupItem {
                id: "i2".into(), name: "SecondAddedFirstInGroup".into(), path: "b.exe".into(),
                item_type: "application".into(), enabled: true, delay: 0, arguments: "".into(),
                start_minimized: false, auto_close: None, auto_close_delay: None,
                created_at: "".into(), updated_at: "".into(),
            },
            types::StartupItem {
                id: "i3".into(), name: "StandaloneEnabled".into(), path: "c.exe".into(),
                item_type: "application".into(), enabled: true, delay: 0, arguments: "".into(),
                start_minimized: false, auto_close: None, auto_close_delay: None,
                created_at: "".into(), updated_at: "".into(),
            },
        ];
        let groups = vec![types::StartupGroup {
            id: "g1".into(), name: "G1".into(), description: None,
            item_ids: vec!["i2".into(), "i1".into()],
            item_states: None, color: None, run_at_startup: None, is_quick: None,
            created_at: "".into(), updated_at: "".into(),
        }];

        let grp_queue = args::get_enabled_group_items(&groups[0], &items);
        assert_eq!(
            grp_queue.iter().map(|i| i.id.as_str()).collect::<Vec<_>>(),
            vec!["i2", "i1"]
        );

        let all_queue = args::get_all_launch_queue(&groups, &items);
        assert_eq!(
            all_queue.iter().map(|i| i.id.as_str()).collect::<Vec<_>>(),
            vec!["i2", "i1", "i3"]
        );
    }
}

