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

fn read_u16_le(buf: &[u8], off: usize) -> Option<u16> {
    if off + 2 > buf.len() {
        return None;
    }
    Some(u16::from_le_bytes([buf[off], buf[off + 1]]))
}

fn read_u32_le(buf: &[u8], off: usize) -> Option<u32> {
    if off + 4 > buf.len() {
        return None;
    }
    Some(u32::from_le_bytes([buf[off], buf[off + 1], buf[off + 2], buf[off + 3]]))
}

fn read_cstr(buf: &[u8], off: usize) -> String {
    if off >= buf.len() {
        return String::new();
    }
    let end = buf[off..]
        .iter()
        .position(|&b| b == 0)
        .map(|p| off + p)
        .unwrap_or(buf.len());
    String::from_utf8_lossy(&buf[off..end]).trim().to_string()
}

fn read_utf16_cstr(buf: &[u8], off: usize) -> String {
    if off + 2 > buf.len() {
        return String::new();
    }
    let mut u16s = Vec::new();
    let mut pos = off;
    while pos + 2 <= buf.len() {
        let ch = u16::from_le_bytes([buf[pos], buf[pos + 1]]);
        if ch == 0 {
            break;
        }
        u16s.push(ch);
        pos += 2;
    }
    String::from_utf16_lossy(&u16s).trim().to_string()
}

fn read_string_data(buf: &[u8], cursor: &mut usize, is_unicode: bool) -> String {
    let count = match read_u16_le(buf, *cursor) {
        Some(c) => c as usize,
        None => {
            *cursor = buf.len();
            return String::new();
        }
    };
    *cursor += 2;

    if is_unicode {
        let byte_len = count.saturating_mul(2);
        if *cursor + byte_len > buf.len() {
            *cursor = buf.len();
            return String::new();
        }
        let mut u16s = Vec::with_capacity(count);
        for i in 0..count {
            let off = *cursor + i * 2;
            u16s.push(u16::from_le_bytes([buf[off], buf[off + 1]]));
        }
        *cursor += byte_len;
        String::from_utf16_lossy(&u16s).trim().to_string()
    } else {
        if *cursor + count > buf.len() {
            *cursor = buf.len();
            return String::new();
        }
        let s = String::from_utf8_lossy(&buf[*cursor..*cursor + count])
            .trim()
            .to_string();
        *cursor += count;
        s
    }
}

fn expand_windows_env_vars(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '%' {
            if let Some(rel_end) = chars[i + 1..].iter().position(|&c| c == '%') {
                let var_name: String = chars[i + 1..i + 1 + rel_end].iter().collect();
                if !var_name.is_empty() {
                    if let Ok(val) = std::env::var(&var_name) {
                        out.push_str(&val);
                        i += rel_end + 2;
                        continue;
                    }
                }
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

/// Fast pure-Rust binary [MS-SHLLINK] `.lnk` parser (~20-50 microseconds, zero PowerShell spawn).
pub fn parse_lnk_binary(lnk_path: &str) -> Option<ResolvedShortcut> {
    let bytes = fs::read(lnk_path).ok()?;
    if bytes.len() < 76 || read_u32_le(&bytes, 0)? != 0x0000_004C {
        return None;
    }

    let link_flags = read_u32_le(&bytes, 0x14)?;
    let has_target_id_list = (link_flags & 0x0000_0001) != 0;
    let has_link_info = (link_flags & 0x0000_0002) != 0;
    let has_name = (link_flags & 0x0000_0004) != 0;
    let has_relative_path = (link_flags & 0x0000_0008) != 0;
    let has_working_dir = (link_flags & 0x0000_0010) != 0;
    let has_arguments = (link_flags & 0x0000_0020) != 0;
    let is_unicode = (link_flags & 0x0000_0080) != 0;

    let mut cursor = 76usize;

    // 1. LinkTargetIDList
    if has_target_id_list {
        let id_list_size = read_u16_le(&bytes, cursor)? as usize;
        cursor = cursor.checked_add(2 + id_list_size)?;
        if cursor > bytes.len() {
            return None;
        }
    }

    let mut target_path = String::new();
    let mut working_dir = String::new();
    let mut args = String::new();
    let mut relative_path = String::new();

    // 2. LinkInfo
    if has_link_info {
        let info_start = cursor;
        let info_size = read_u32_le(&bytes, info_start)? as usize;
        let info_header_size = read_u32_le(&bytes, info_start + 4)? as usize;
        let info_flags = read_u32_le(&bytes, info_start + 8)?;

        // VolumeIDAndLocalBasePath = bit 0
        if (info_flags & 0x01) != 0 && info_start + info_size <= bytes.len() {
            let mut local_base = String::new();
            let mut common_suffix = String::new();

            if info_header_size >= 0x24 {
                if let (Some(lb_u), Some(cs_u)) = (
                    read_u32_le(&bytes, info_start + 0x1C),
                    read_u32_le(&bytes, info_start + 0x20),
                ) {
                    if (lb_u as usize) < info_size {
                        local_base = read_utf16_cstr(&bytes, info_start + lb_u as usize);
                    }
                    if (cs_u as usize) < info_size {
                        common_suffix = read_utf16_cstr(&bytes, info_start + cs_u as usize);
                    }
                }
            }

            if local_base.is_empty() {
                if let (Some(lb_a), Some(cs_a)) = (
                    read_u32_le(&bytes, info_start + 0x10),
                    read_u32_le(&bytes, info_start + 0x18),
                ) {
                    if (lb_a as usize) < info_size {
                        local_base = read_cstr(&bytes, info_start + lb_a as usize);
                    }
                    if (cs_a as usize) < info_size {
                        common_suffix = read_cstr(&bytes, info_start + cs_a as usize);
                    }
                }
            }

            if !local_base.is_empty() {
                if common_suffix.is_empty() {
                    target_path = local_base;
                } else {
                    target_path = Path::new(&local_base)
                        .join(common_suffix)
                        .to_string_lossy()
                        .to_string();
                }
            }
        }

        cursor = info_start.saturating_add(info_size);
        if cursor > bytes.len() {
            cursor = bytes.len();
        }
    }

    // 3. StringData in spec order: Name -> RelativePath -> WorkingDir -> Arguments -> IconLocation
    if has_name {
        let _ = read_string_data(&bytes, &mut cursor, is_unicode);
    }
    if has_relative_path {
        relative_path = read_string_data(&bytes, &mut cursor, is_unicode);
    }
    if has_working_dir {
        working_dir = read_string_data(&bytes, &mut cursor, is_unicode);
    }
    if has_arguments {
        args = read_string_data(&bytes, &mut cursor, is_unicode);
    }
    if (link_flags & 0x0000_0040) != 0 {
        let _ = read_string_data(&bytes, &mut cursor, is_unicode);
    }

    // 4. ExtraData: check EnvironmentVariableDataBlock (0xA0000001) if target still empty
    while cursor + 8 <= bytes.len() {
        let block_size = read_u32_le(&bytes, cursor).unwrap_or(0) as usize;
        if block_size < 4 || cursor + block_size > bytes.len() {
            break;
        }
        let block_sig = read_u32_le(&bytes, cursor + 4).unwrap_or(0);
        if block_sig == 0xA000_0001 && block_size >= 788 {
            let unicode_target = read_utf16_cstr(&bytes, cursor + 268);
            let ansi_target = read_cstr(&bytes, cursor + 8);
            let env_raw = if !unicode_target.is_empty() {
                unicode_target
            } else {
                ansi_target
            };
            if !env_raw.is_empty() && target_path.is_empty() {
                target_path = expand_windows_env_vars(&env_raw);
            }
        }
        cursor += block_size;
    }

    // Resolve RelativePath fallback if LocalBasePath wasn't present
    if target_path.is_empty() && !relative_path.is_empty() {
        if let Some(parent) = Path::new(lnk_path).parent() {
            let joined = parent.join(&relative_path);
            if joined.exists() {
                target_path = fs::canonicalize(&joined)
                    .unwrap_or(joined)
                    .to_string_lossy()
                    .trim_start_matches("\\\\?\\")
                    .to_string();
            } else {
                target_path = joined.to_string_lossy().to_string();
            }
        }
    }

    target_path = expand_windows_env_vars(target_path.trim());
    working_dir = expand_windows_env_vars(working_dir.trim());

    if target_path.is_empty() {
        return None;
    }

    Some(ResolvedShortcut {
        target_path,
        working_dir,
        args,
    })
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

    // Fast path: Pure-Rust binary [MS-SHLLINK] parser (~0.03 ms)
    if let Some(parsed) = parse_lnk_binary(lnk_path) {
        if Path::new(&parsed.target_path).exists() || !parsed.target_path.is_empty() {
            return Some(parsed);
        }
    }

    // Fallback for exotic shell-advertised/MSI shortcuts: PowerShell COM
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
