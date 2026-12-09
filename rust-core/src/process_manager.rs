use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::{Instant, SystemTime};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use crate::file_manager::resolve_lnk_shortcut;
use crate::types::{LaunchResult, ResolvedShortcut};

#[derive(Debug, Clone, Serialize)]
pub struct ActionResult {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
}

struct CachedLnk {
    modified: Option<SystemTime>,
    resolved: ResolvedShortcut,
}

static LNK_CACHE: OnceLock<Mutex<HashMap<String, CachedLnk>>> = OnceLock::new();

fn resolve_lnk_cached(lnk_path: &str) -> Option<ResolvedShortcut> {
    let modified = fs::metadata(lnk_path).ok().and_then(|m| m.modified().ok());
    let key = lnk_path.to_lowercase();
    let cache = LNK_CACHE.get_or_init(|| Mutex::new(HashMap::new()));

    if let Ok(guard) = cache.lock() {
        if let Some(entry) = guard.get(&key) {
            if entry.modified == modified {
                return Some(entry.resolved.clone());
            }
        }
    }

    let resolved = resolve_lnk_shortcut(lnk_path)?;
    if let Ok(mut guard) = cache.lock() {
        guard.insert(
            key,
            CachedLnk {
                modified,
                resolved: resolved.clone(),
            },
        );
    }
    Some(resolved)
}

/// Split Windows command line arguments while properly preserving quoted spans
/// such as `--profile-directory="Profile 12"` as a single argument `--profile-directory=Profile 12`.
pub fn split_windows_args(raw: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    let mut has_token = false;

    let chars: Vec<char> = raw.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let ch = chars[i];
        if ch == '"' {
            has_token = true;
            in_quotes = !in_quotes;
        } else if ch.is_whitespace() && !in_quotes {
            if has_token || !current.is_empty() {
                args.push(std::mem::take(&mut current));
                has_token = false;
            }
        } else {
            has_token = true;
            current.push(ch);
        }
        i += 1;
    }
    if has_token || !current.is_empty() {
        args.push(current);
    }
    args
}

struct ResolvedInfo {
    target_path: String,
    working_dir: String,
    args: String,
    exe_name: String,
    proc_name: String,
}

fn resolve_app_info(app_path: &str, user_args: &str) -> ResolvedInfo {
    let mut target_path = app_path.replace('/', "\\");
    let mut working_dir = Path::new(&target_path)
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let mut args = user_args.to_string();

    if target_path.to_lowercase().ends_with(".lnk") {
        if let Some(res) = resolve_lnk_cached(&target_path) {
            if !res.target_path.is_empty() {
                target_path = res.target_path.replace('/', "\\");
                if !res.working_dir.is_empty() {
                    working_dir = res.working_dir.replace('/', "\\");
                }
                if args.is_empty() && !res.args.is_empty() {
                    args = res.args;
                } else if !args.is_empty() && !res.args.is_empty() {
                    args = format!("{} {}", res.args, args);
                }
            }
        }
    }

    let exe_name = Path::new(&target_path)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_string();
    let proc_name = Path::new(&target_path)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_string();

    ResolvedInfo {
        target_path,
        working_dir,
        args,
        exe_name,
        proc_name,
    }
}

fn run_vbs_script(script_content: &str) -> ActionResult {
    let tmp_vbs = std::env::temp_dir().join(format!(
        "launchflow_ctl_{}_{:x}.vbs",
        std::process::id(),
        crate::config_manager::random_u64()
    ));

    if let Err(e) = fs::write(&tmp_vbs, script_content) {
        return ActionResult {
            success: false,
            output: None,
            error: Some(e.to_string()),
            pid: None,
        };
    }

    let mut cmd = Command::new("cscript.exe");
    cmd.args(["//nologo", &tmp_vbs.to_string_lossy()]);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    let out = cmd.output();
    let _ = fs::remove_file(&tmp_vbs);

    match out {
        Ok(o) if o.status.success() => ActionResult {
            success: true,
            output: Some(String::from_utf8_lossy(&o.stdout).trim().to_string()),
            error: None,
            pid: None,
        },
        Ok(o) => ActionResult {
            success: false,
            output: None,
            error: Some(String::from_utf8_lossy(&o.stderr).trim().to_string()),
            pid: None,
        },
        Err(e) => ActionResult {
            success: false,
            output: None,
            error: Some(e.to_string()),
            pid: None,
        },
    }
}

pub fn minimize_app_window(
    app_path: &str,
    pid: Option<u32>,
    display_name: Option<&str>,
) -> ActionResult {
    let info = resolve_app_info(app_path, "");
    let vbs = format!(
        "Set WshShell = CreateObject(\"WScript.Shell\")\nprocName = \"{}\"\ndisplayName = \"{}\"\ntargetPid = {}\nactivated = False\nFor i = 1 To 15\n    If targetPid > 0 Then\n        If WshShell.AppActivate(targetPid) Then\n            activated = True\n            Exit For\n        End If\n    End If\n    If procName <> \"\" Then\n        If WshShell.AppActivate(procName) Then\n            activated = True\n            Exit For\n        End If\n    End If\n    If displayName <> \"\" Then\n        If WshShell.AppActivate(displayName) Then\n            activated = True\n            Exit For\n        End If\n    End If\n    WScript.Sleep 250\nNext\nIf activated Then\n    WScript.Sleep 150\n    WshShell.SendKeys \"% n\"\n    WScript.Echo \"MINIMIZED_SUCCESS\"\nElse\n    WScript.Echo \"MINIMIZED_TIMEOUT\"\nEnd If",
        info.proc_name.replace('"', "\"\""),
        display_name.unwrap_or("").replace('"', "\"\""),
        pid.unwrap_or(0)
    );
    run_vbs_script(&vbs)
}

pub fn close_application(
    app_path: &str,
    pid: Option<u32>,
    display_name: Option<&str>,
) -> ActionResult {
    let info = resolve_app_info(app_path, "");
    let vbs = format!(
        "Set WshShell = CreateObject(\"WScript.Shell\")\nprocName = \"{}\"\nexeName = \"{}\"\ndisplayName = \"{}\"\ntargetPid = {}\nactivated = False\nIf targetPid > 0 Then\n    If WshShell.AppActivate(targetPid) Then activated = True\nEnd If\nIf Not activated And procName <> \"\" Then\n    If WshShell.AppActivate(procName) Then activated = True\nEnd If\nIf Not activated And displayName <> \"\" Then\n    If WshShell.AppActivate(displayName) Then activated = True\nEnd If\nIf activated Then\n    WScript.Sleep 200\n    WshShell.SendKeys \"%{{F4}}\"\n    WScript.Sleep 800\nEnd If\nIf exeName <> \"\" Then\n    WshShell.Run \"taskkill /IM \"\"\" & exeName & \"\"\" /T /F\", 0, True\nEnd If\nWScript.Echo \"CLOSE_COMPLETE\"",
        info.proc_name.replace('"', "\"\""),
        info.exe_name.replace('"', "\"\""),
        display_name.unwrap_or("").replace('"', "\"\""),
        pid.unwrap_or(0)
    );
    run_vbs_script(&vbs)
}

pub fn launch_application(
    app_path: &str,
    args: &str,
    start_minimized: bool,
    display_name: Option<&str>,
) -> serde_json::Value {
    let started = Instant::now();
    let info = resolve_app_info(app_path, args);
    let arg_list = split_windows_args(&info.args);

    let ext = Path::new(&info.target_path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_default();

    let spawn_res = if ext == "bat" || ext == "cmd" {
        let mut cmd = Command::new("cmd.exe");
        cmd.arg("/c").arg(&info.target_path).args(&arg_list);
        cmd.stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        if !info.working_dir.is_empty() && Path::new(&info.working_dir).exists() {
            cmd.current_dir(&info.working_dir);
        }
        #[cfg(windows)]
        cmd.creation_flags(0x00000200 | 0x00000008 | 0x08000000);
        cmd.spawn()
    } else {
        let mut cmd = Command::new(&info.target_path);
        cmd.args(&arg_list)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        if !info.working_dir.is_empty() && Path::new(&info.working_dir).exists() {
            cmd.current_dir(&info.working_dir);
        }
        #[cfg(windows)]
        {
            // CREATE_NEW_PROCESS_GROUP | DETACHED_PROCESS
            cmd.creation_flags(0x00000200 | 0x00000008);
        }
        cmd.spawn()
    };

    match spawn_res {
        Ok(child) => {
            let pid = child.id();
            if start_minimized {
                let target_clone = info.target_path.clone();
                let disp_clone = display_name.map(|s| s.to_string());
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(1200));
                    let _ = minimize_app_window(&target_clone, Some(pid), disp_clone.as_deref());
                });
            }
            let elapsed = started.elapsed().as_millis() as u64;
            serde_json::json!({
                "success": true,
                "duration": elapsed,
                "pid": pid,
                "targetPath": info.target_path,
            })
        }
        Err(e) => {
            let elapsed = started.elapsed().as_millis() as u64;
            let res = LaunchResult {
                success: false,
                error: Some(e.to_string()),
                duration: Some(elapsed),
            };
            serde_json::to_value(res).unwrap_or_default()
        }
    }
}

pub fn launch_folder(folder_path: &str) -> serde_json::Value {
    let started = Instant::now();
    let normalized = folder_path.replace('/', "\\");
    if !Path::new(&normalized).exists() {
        let res = LaunchResult {
            success: false,
            error: Some(format!("Folder does not exist: {}", normalized)),
            duration: Some(started.elapsed().as_millis() as u64),
        };
        return serde_json::to_value(res).unwrap_or_default();
    }

    let mut cmd = Command::new("explorer.exe");
    cmd.arg(&normalized)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    cmd.creation_flags(0x00000200 | 0x00000008);

    match cmd.spawn() {
        Ok(child) => serde_json::json!({
            "success": true,
            "duration": started.elapsed().as_millis() as u64,
            "pid": child.id(),
        }),
        Err(e) => {
            let res = LaunchResult {
                success: false,
                error: Some(e.to_string()),
                duration: Some(started.elapsed().as_millis() as u64),
            };
            serde_json::to_value(res).unwrap_or_default()
        }
    }
}

pub fn kill_item(
    app_path: &str,
    pid: Option<u32>,
    display_name: Option<&str>,
) -> ActionResult {
    let info = resolve_app_info(app_path, "");
    let mut last_error: Option<String> = None;

    // 1. Special Windhawk clean stop
    let is_windhawk = info.proc_name.to_lowercase().contains("windhawk")
        || info.exe_name.to_lowercase().contains("windhawk")
        || display_name
            .map(|n| n.to_lowercase().contains("windhawk"))
            .unwrap_or(false);
    if is_windhawk {
        let mut c = Command::new(&info.target_path);
        c.args(["-exit", "-wait"]);
        #[cfg(windows)]
        c.creation_flags(0x08000000);
        let _ = c.output();
    }

    // 2. Kill by tracked PID
    if let Some(p) = pid {
        let mut c = Command::new("taskkill");
        c.args(["/PID", &p.to_string(), "/T", "/F"]);
        #[cfg(windows)]
        c.creation_flags(0x08000000);
        let _ = c.output();
    }

    // 3. Kill user session instances (SESSION ne 0)
    if !info.exe_name.is_empty() {
        let mut c = Command::new("taskkill");
        c.args(["/FI", "SESSION ne 0", "/IM", &info.exe_name, "/T", "/F"]);
        #[cfg(windows)]
        c.creation_flags(0x08000000);
        let _ = c.output();

        // 4. Fallback kill by exe name
        let mut c2 = Command::new("taskkill");
        c2.args(["/IM", &info.exe_name, "/T", "/F"]);
        #[cfg(windows)]
        c2.creation_flags(0x08000000);
        if let Ok(o) = c2.output() {
            if !o.status.success() {
                let err_msg = String::from_utf8_lossy(&o.stderr).to_lowercase();
                if !err_msg.contains("not found")
                    && !err_msg.contains("not running")
                    && !err_msg.contains("access is denied")
                {
                    let raw = String::from_utf8_lossy(&o.stderr).trim().to_string();
                    if !raw.is_empty() {
                        last_error = Some(raw);
                    }
                }
            }
        }
    }

    // 5. PowerShell Stop-Process safety net for user session
    if !info.proc_name.is_empty() {
        let ps_cmd = format!(
            "Get-Process -Name '*{}*' -ErrorAction SilentlyContinue | Where-Object {{ $_.SessionId -ne 0 }} | Stop-Process -Force",
            info.proc_name.replace('\'', "''")
        );
        let mut ps = Command::new("powershell");
        ps.args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd]);
        #[cfg(windows)]
        ps.creation_flags(0x08000000);
        let _ = ps.output();
    }

    ActionResult {
        success: true,
        output: None,
        error: last_error,
        pid: None,
    }
}
