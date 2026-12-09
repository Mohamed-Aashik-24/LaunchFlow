use std::collections::{HashMap, HashSet};

use crate::types::{StartupGroup, StartupItem};

pub fn get_target_group_id(argv: &[String], additional_argv: Option<&[String]>) -> Option<String> {
    let raw_argv = additional_argv.unwrap_or(argv);

    // 1. Check unreordered argv or --launch-group=<id> syntax
    for (i, arg) in raw_argv.iter().enumerate() {
        if let Some(val) = arg.strip_prefix("--launch-group=") {
            let trimmed = val.trim_matches(|c| c == '"' || c == '\'').trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
        if arg == "--launch-group" && i + 1 < raw_argv.len() {
            let next = raw_argv[i + 1]
                .trim_matches(|c| c == '"' || c == '\'')
                .trim();
            if !next.is_empty() && !next.starts_with("--") {
                return Some(next.to_string());
            }
        }
    }

    // 2. Fallback: Chromium single-instance commandLine reorders --flags before positional args
    if argv.iter().any(|a| a == "--launch-group") {
        for candidate in argv.iter().skip(1) {
            let c = candidate.trim_matches(|ch| ch == '"' || ch == '\'').trim();
            if c.is_empty() || c.starts_with("--") || c.starts_with('/') {
                continue;
            }
            let lower = c.to_lowercase();
            if lower.ends_with(".exe") || lower.ends_with(".js") || lower.ends_with(".asar") {
                continue;
            }
            return Some(c.to_string());
        }
    }

    None
}

/// Returns enabled items for a single group strictly in `group.item_ids` visual order.
pub fn get_enabled_group_items(group: &StartupGroup, items: &[StartupItem]) -> Vec<StartupItem> {
    let item_by_id: HashMap<&str, &StartupItem> = items
        .iter()
        .map(|item| (item.id.as_str(), item))
        .collect();

    let mut ordered = Vec::new();
    let mut seen: HashSet<&str> = HashSet::new();

    for id in &group.item_ids {
        if !seen.insert(id.as_str()) {
            continue;
        }
        if let Some(&item) = item_by_id.get(id.as_str()) {
            let is_enabled = if let Some(ref states) = group.item_states {
                states.get(&item.id).copied().unwrap_or(item.enabled)
            } else {
                item.enabled
            };
            if is_enabled {
                ordered.push(item.clone());
            }
        }
    }

    ordered
}

/// Returns the deterministic launch queue for "Launch All" / Startup:
/// 1. Iterates groups in configured order; within each group launches its enabled items in group order (deduped).
/// 2. Appends any ungrouped items whose `enabled` is true, in configured `items` order.
pub fn get_all_launch_queue(groups: &[StartupGroup], items: &[StartupItem]) -> Vec<StartupItem> {
    let mut grouped_ids: HashSet<&str> = HashSet::new();
    for group in groups {
        for id in &group.item_ids {
            grouped_ids.insert(id.as_str());
        }
    }

    let mut launched_ids: HashSet<String> = HashSet::new();
    let mut queue: Vec<StartupItem> = Vec::new();

    // 1. Groups in order -> enabled items inside each group in order
    for group in groups {
        for item in get_enabled_group_items(group, items) {
            if launched_ids.insert(item.id.clone()) {
                queue.push(item);
            }
        }
    }

    // 2. Remaining standalone/ungrouped items in items order
    for item in items {
        if !grouped_ids.contains(item.id.as_str()) && item.enabled {
            if launched_ids.insert(item.id.clone()) {
                queue.push(item.clone());
            }
        }
    }

    queue
}
