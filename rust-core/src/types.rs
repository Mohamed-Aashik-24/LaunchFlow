use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StartupGroup {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(default)]
    pub item_ids: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub item_states: Option<HashMap<String, bool>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub run_at_startup: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_quick: Option<bool>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupGroupInput {
    #[serde(default)]
    pub id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub item_ids: Vec<String>,
    #[serde(default)]
    pub item_states: Option<HashMap<String, bool>>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub run_at_startup: Option<bool>,
    #[serde(default)]
    pub is_quick: Option<bool>,
    #[serde(default)]
    pub created_at: Option<String>,
    #[serde(default)]
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StartupItem {
    pub id: String,
    pub name: String,
    pub path: String,
    #[serde(rename = "type")]
    pub item_type: String,
    pub enabled: bool,
    #[serde(default)]
    pub delay: u64,
    #[serde(default)]
    pub arguments: String,
    #[serde(default)]
    pub start_minimized: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auto_close: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auto_close_delay: Option<u64>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupItemInput {
    #[serde(default)]
    pub id: Option<String>,
    pub name: String,
    pub path: String,
    #[serde(rename = "type")]
    pub item_type: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub delay: u64,
    #[serde(default)]
    pub arguments: String,
    #[serde(default)]
    pub start_minimized: bool,
    #[serde(default)]
    pub auto_close: Option<bool>,
    #[serde(default)]
    pub auto_close_delay: Option<u64>,
    #[serde(default)]
    pub created_at: Option<String>,
    #[serde(default)]
    pub updated_at: Option<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default)]
    pub start_with_windows: bool,
    #[serde(default)]
    pub minimize_to_tray: bool,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_true")]
    pub notifications: bool,
    #[serde(default)]
    pub start_minimized: bool,
    #[serde(default)]
    pub default_delay: u64,
    #[serde(default)]
    pub launch_enabled_on_start: bool,
    #[serde(default = "default_accent_color")]
    pub accent_color: Option<String>,
    #[serde(default = "default_true_opt")]
    pub collapse_groups_by_default: Option<bool>,
    #[serde(default = "default_false_opt")]
    pub compact_mode: Option<bool>,
    #[serde(default = "default_empty_opt")]
    pub custom_title: Option<String>,
}

fn default_theme() -> String {
    "dark".to_string()
}
fn default_accent_color() -> Option<String> {
    Some("#7C5CFC".to_string())
}
fn default_true_opt() -> Option<bool> {
    Some(true)
}
fn default_false_opt() -> Option<bool> {
    Some(false)
}
fn default_empty_opt() -> Option<String> {
    Some(String::new())
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            start_with_windows: false,
            minimize_to_tray: false,
            theme: "dark".to_string(),
            notifications: true,
            start_minimized: false,
            default_delay: 0,
            launch_enabled_on_start: false,
            accent_color: Some("#7C5CFC".to_string()),
            collapse_groups_by_default: Some(true),
            compact_mode: Some(false),
            custom_title: Some(String::new()),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: String,
    pub item_id: String,
    pub item_name: String,
    pub item_type: String,
    pub timestamp: String,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_message: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default)]
    pub settings: AppSettings,
    #[serde(default)]
    pub startup_items: Vec<StartupItem>,
    #[serde(default)]
    pub history: Vec<HistoryEntry>,
    #[serde(default)]
    pub groups: Vec<StartupGroup>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ValidationResult {
    pub valid: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LaunchResult {
    pub success: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FileInfo {
    pub name: String,
    pub extension: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedShortcut {
    pub target_path: String,
    pub working_dir: String,
    pub args: String,
}
