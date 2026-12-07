use std::fs;
use std::path::Path;
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use crate::types::{FileInfo, ResolvedShortcut, ValidationResult};

const VALID_APP_EXTENSIONS: &[&str] = &[".exe", ".bat", ".cmd", ".com", ".msi", ".lnk", ".vbs", ".ps1"];

pub fn path_exists(target_path: &str) -> bool {
    Path::new(target_path).exists()
}

pub fn resolve_lnk_shortcut(lnk_path: &str) -> Option<ResolvedShortcut> {
    let ext = Path::new(lnk_path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase();
    if !ext.contains("lnk") {
        return None;
    }

    let esc_path = lnk_path.replace('\'', "''");
    let script = format!(
        "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut('{}'); Write-Output ($s.TargetPath + '|||' + $s.WorkingDirectory + '|||' + $s.Arguments)",
        esc_path
    );

    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-Command", &script]);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW

    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let parts: Vec<&str> = stdout.split("|||").collect();
    let target_path = parts.first().map(|s| s.trim()).unwrap_or("").to_string();
    if target_path.is_empty() {
        return None;
    }

    Some(ResolvedShortcut {
        target_path,
        working_dir: parts.get(1).map(|s| s.trim()).unwrap_or("").to_string(),
        args: parts.get(2).map(|s| s.trim()).unwrap_or("").to_string(),
    })
}

pub fn validate_application_path(target_path: &str) -> ValidationResult {
    if target_path.trim().is_empty() {
        return ValidationResult {
            valid: false,
            error: Some("Path is empty".to_string()),
        };
    }

    let normalized = target_path.replace('/', "\\");
    let p = Path::new(&normalized);

    if !p.exists() {
        return ValidationResult {
            valid: false,
            error: Some("File does not exist".to_string()),
        };
    }

    match fs::metadata(p) {
        Ok(meta) => {
            if !meta.is_file() {
                return ValidationResult {
                    valid: false,
                    error: Some("Path is not a file".to_string()),
                };
            }
        }
        Err(e) => {
            return ValidationResult {
                valid: false,
                error: Some(format!("Cannot access file: {}", e)),
            };
        }
    }

    let ext = p
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| format!(".{}", s.to_lowercase()))
        .unwrap_or_default();

    if !VALID_APP_EXTENSIONS.contains(&ext.as_str()) {
        return ValidationResult {
            valid: false,
            error: Some(format!(
                "Unsupported file type \"{}\". Supported: {}",
                ext,
                VALID_APP_EXTENSIONS.join(", ")
            )),
        };
    }

    ValidationResult {
        valid: true,
        error: None,
    }
}

pub fn validate_folder_path(target_path: &str) -> ValidationResult {
    if target_path.trim().is_empty() {
        return ValidationResult {
            valid: false,
            error: Some("Path is empty".to_string()),
        };
    }

    let normalized = target_path.replace('/', "\\");
    let p = Path::new(&normalized);

    if !p.exists() {
        return ValidationResult {
            valid: false,
            error: Some("Folder does not exist".to_string()),
        };
    }

    match fs::metadata(p) {
        Ok(meta) => {
            if !meta.is_dir() {
                return ValidationResult {
                    valid: false,
                    error: Some("Path is not a directory".to_string()),
                };
            }
        }
        Err(e) => {
            return ValidationResult {
                valid: false,
                error: Some(format!("Cannot access folder: {}", e)),
            };
        }
    }

    ValidationResult {
        valid: true,
        error: None,
    }
}

pub fn validate_path(target_path: &str) -> ValidationResult {
    if target_path.trim().is_empty() {
        return ValidationResult {
            valid: false,
            error: Some("Path is empty".to_string()),
        };
    }

    let normalized = target_path.replace('/', "\\");
    let p = Path::new(&normalized);

    if !p.exists() {
        return ValidationResult {
            valid: false,
            error: Some("Path does not exist".to_string()),
        };
    }

    match fs::metadata(p) {
        Ok(meta) => {
            if meta.is_dir() {
                validate_folder_path(&normalized)
            } else if meta.is_file() {
                validate_application_path(&normalized)
            } else {
                ValidationResult {
                    valid: false,
                    error: Some("Path is neither a file nor a directory".to_string()),
                }
            }
        }
        Err(e) => ValidationResult {
            valid: false,
            error: Some(format!("Cannot access path: {}", e)),
        },
    }
}

pub fn get_file_info(target_path: &str) -> Option<FileInfo> {
    let normalized = target_path.replace('/', "\\");
    let p = Path::new(&normalized);
    let meta = fs::metadata(p).ok()?;
    let name = p.file_name()?.to_string_lossy().to_string();
    let extension = p
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| format!(".{}", s))
        .unwrap_or_default();
    Some(FileInfo {
        name,
        extension,
        size: meta.len(),
    })
}
