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

pub fn get_enabled_group_items(group: &StartupGroup, items: &[StartupItem]) -> Vec<StartupItem> {
    items
        .iter()
        .filter(|item| {
            if !group.item_ids.iter().any(|id| id == &item.id) {
                return false;
            }
            if let Some(ref states) = group.item_states {
                if let Some(&override_enabled) = states.get(&item.id) {
                    return override_enabled;
                }
            }
            item.enabled
        })
        .cloned()
        .collect()
}
