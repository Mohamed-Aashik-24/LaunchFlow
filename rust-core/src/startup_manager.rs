use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

use crate::file_manager::{parse_lnk_binary, resolve_lnk_shortcut};
use crate::types::{StartupGroup, StartupItem};

const SHORTCUT_PREFIX: &str = "LaunchFlow_";

pub fn get_startup_folder_path() -> String {
    if let Ok(appdata) = std::env::var("APPDATA") {
        return PathBuf::from(appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Startup")
            .to_string_lossy()
            .to_string();
    }
    String::new()
}

pub fn get_desktop_folder_path() -> String {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let onedrive_desktop = PathBuf::from(&profile).join("OneDrive").join("Desktop");
        let direct_desktop = PathBuf::from(&profile).join("Desktop");
        // Prefer registry/shell desktop via powershell if non-standard (like D:\User\Desktop)
        let mut cmd = Command::new("powershell");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "[Environment]::GetFolderPath('Desktop')",
        ]);
        #[cfg(windows)]
        cmd.creation_flags(0x08000000);
        if let Ok(out) = cmd.output() {
            let p = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !p.is_empty() {
                return p;
            }
        }
        if direct_desktop.exists() {
            return direct_desktop.to_string_lossy().to_string();
        }
        return onedrive_desktop.to_string_lossy().to_string();
    }
    String::new()
}

fn get_launchers_dir(user_data: &str) -> PathBuf {
    let dir = Path::new(user_data).join("launchers");
    if !dir.exists() {
        let _ = fs::create_dir_all(&dir);
    }
    dir
}

pub fn sanitize_filename(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut in_ws = false;
    for ch in name.chars() {
        if ch.is_whitespace() {
            if !in_ws {
                out.push('_');
                in_ws = true;
            }
            continue;
        }
        in_ws = false;
        if matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
            out.push('_');
        } else {
            out.push(ch);
        }
    }
    out
}

pub fn get_shortcut_path(startup_dir: &str, name: &str) -> PathBuf {
    Path::new(startup_dir).join(format!("{}{}.lnk", SHORTCUT_PREFIX, sanitize_filename(name)))
}

pub fn get_vbs_script_path(user_data: &str, name: &str) -> PathBuf {
    get_launchers_dir(user_data).join(format!("{}{}.vbs", SHORTCUT_PREFIX, sanitize_filename(name)))
}

pub fn create_app_delay_script(user_data: &str, item: &StartupItem) -> Result<PathBuf, String> {
    let vbs_path = get_vbs_script_path(user_data, &item.name);
    let delay_ms = item.delay * 1000;

    let mut resolved_target = item.path.clone();
    let mut resolved_args = item.arguments.clone();
    if item.path.to_lowercase().ends_with(".lnk") {
        if let Some(res) = resolve_lnk_shortcut(&item.path) {
            if !res.target_path.is_empty() {
                resolved_target = res.target_path;
                if resolved_args.is_empty() && !res.args.is_empty() {
                    resolved_args = res.args;
                }
            }
        }
    }

    let target_escaped = resolved_target.replace('"', "\"\"");
    let args_expr = if resolved_args.trim().is_empty() {
        String::new()
    } else {
        format!(" & \" {}\"", resolved_args.replace('"', "\"\""))
    };
    let window_style = if item.start_minimized { 7 } else { 1 };
    let proc_name = Path::new(&resolved_target)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .replace('"', "\"\"");
    let display_name = item.name.replace('"', "\"\"");

    let minimize_block = if item.start_minimized {
        format!(
            "\n' Minimize application window via Alt+Space then n\nWScript.Sleep 1500\nIf WshShell.AppActivate(\"{}\") Or WshShell.AppActivate(\"{}\") Then\n    WScript.Sleep 200\n    WshShell.SendKeys \"% n\"\nEnd If\n",
            proc_name, display_name
        )
    } else {
        String::new()
    };

    let sleep_line = if delay_ms > 0 {
        format!("WScript.Sleep {}\n", delay_ms)
    } else {
        String::new()
    };

    let script = format!(
        "' LaunchFlow launcher for: {}\n' Auto-generated — do not edit manually\n{}Set WshShell = CreateObject(\"WScript.Shell\")\nWshShell.Run \"\"\"{}\"\"\"{}, {}, False\n{}\n",
        item.name, sleep_line, target_escaped, args_expr, window_style, minimize_block
    );

    fs::write(&vbs_path, script).map_err(|e| e.to_string())?;
    Ok(vbs_path)
}

pub fn create_folder_delay_script(user_data: &str, item: &StartupItem) -> Result<PathBuf, String> {
    let vbs_path = get_vbs_script_path(user_data, &item.name);
    let delay_ms = item.delay * 1000;
    let folder_escaped = item.path.replace('"', "\"\"");

    let script = format!(
        "' LaunchFlow delay launcher for folder: {}\n' Auto-generated — do not edit manually\nWScript.Sleep {}\nSet WshShell = CreateObject(\"WScript.Shell\")\nWshShell.Run \"explorer.exe \"\"{}\"\"\", 1, False\n",
        item.name, delay_ms, folder_escaped
    );

    fs::write(&vbs_path, script).map_err(|e| e.to_string())?;
    Ok(vbs_path)
}

pub fn remove_vbs_script(user_data: &str, name: &str) {
    let vbs_path = get_vbs_script_path(user_data, name);
    if vbs_path.exists() {
        let _ = fs::remove_file(vbs_path);
    }
}

pub fn create_lnk_shortcut(
    lnk_path: &Path,
    target_path: &str,
    args: &str,
    description: &str,
    working_dir: &str,
    icon_location: &str,
) -> Result<(), String> {
    let work_dir = if working_dir.is_empty() {
        Path::new(target_path)
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default()
    } else {
        working_dir.to_string()
    };

    let tmp_vbs = std::env::temp_dir().join(format!(
        "lf_mkshortcut_{}_{:x}.vbs",
        std::process::id(),
        crate::config_manager::random_u64()
    ));

    let icon_line = if icon_location.is_empty() {
        String::new()
    } else {
        format!("s.IconLocation = \"{},0\"\n", icon_location.replace('"', "\"\""))
    };

    let vbs_content = format!(
        "Set ws = CreateObject(\"WScript.Shell\")\nSet s = ws.CreateShortcut(\"{}\")\ns.TargetPath = \"{}\"\ns.Arguments = \"{}\"\ns.Description = \"{}\"\ns.WorkingDirectory = \"{}\"\n{}s.Save",
        lnk_path.to_string_lossy().replace('"', "\"\""),
        target_path.replace('"', "\"\""),
        args.replace('"', "\"\""),
        description.replace('"', "\"\""),
        work_dir.replace('"', "\"\""),
        icon_line
    );

    fs::write(&tmp_vbs, &vbs_content).map_err(|e| e.to_string())?;

    let mut cmd = Command::new("cscript.exe");
    cmd.args(["//nologo", &tmp_vbs.to_string_lossy()]);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);

    let res = cmd.output();
    let _ = fs::remove_file(&tmp_vbs);

    match res {
        Ok(out) if out.status.success() => Ok(()),
        _ => {
            let esc = |s: &str| s.replace('\'', "''");
            let icon_ps = if icon_location.is_empty() {
                String::new()
            } else {
                format!("$shortcut.IconLocation = '{},0'; ", esc(icon_location))
            };
            let ps_script = format!(
                "$ws = New-Object -ComObject WScript.Shell; $shortcut = $ws.CreateShortcut('{}'); $shortcut.TargetPath = '{}'; $shortcut.Arguments = '{}'; $shortcut.Description = '{}'; $shortcut.WorkingDirectory = '{}'; {}$shortcut.Save()",
                esc(&lnk_path.to_string_lossy()),
                esc(target_path),
                esc(args),
                esc(description),
                esc(&work_dir),
                icon_ps
            );
            let mut ps = Command::new("powershell");
            ps.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]);
            #[cfg(windows)]
            ps.creation_flags(0x08000000);
            let ps_out = ps.output().map_err(|e| e.to_string())?;
            if ps_out.status.success() {
                Ok(())
            } else {
                Err(format!(
                    "Failed to create shortcut at {}: {}",
                    lnk_path.display(),
                    String::from_utf8_lossy(&ps_out.stderr)
                ))
            }
        }
    }
}

pub fn create_startup_shortcut(
    user_data: &str,
    startup_dir: &str,
    item: &StartupItem,
) -> Result<(), String> {
    let lnk_path = get_shortcut_path(startup_dir, &item.name);
    let needs_wrapper = item.delay > 0 || (item.item_type == "application" && item.start_minimized);

    if needs_wrapper {
        let vbs_path = if item.item_type == "folder" {
            create_folder_delay_script(user_data, item)?
        } else {
            create_app_delay_script(user_data, item)?
        };
        let mut desc = format!("LaunchFlow: {}", item.name);
        if item.delay > 0 {
            desc.push_str(&format!(" (delayed {}s)", item.delay));
        }
        if item.start_minimized {
            desc.push_str(" (minimized)");
        }
        create_lnk_shortcut(
            &lnk_path,
            "wscript.exe",
            &format!("\"{}\"", vbs_path.to_string_lossy()),
            &desc,
            "",
            "",
        )
    } else if item.item_type == "folder" {
        create_lnk_shortcut(
            &lnk_path,
            "explorer.exe",
            &format!("\"{}\"", item.path),
            &format!("LaunchFlow: {}", item.name),
            "",
            "",
        )
    } else {
        let mut resolved_target = item.path.clone();
        let mut resolved_args = item.arguments.clone();
        let mut working_dir = Path::new(&item.path)
            .parent()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        if item.path.to_lowercase().ends_with(".lnk") {
            if let Some(res) = resolve_lnk_shortcut(&item.path) {
                if !res.target_path.is_empty() {
                    resolved_target = res.target_path;
                    if resolved_args.is_empty() && !res.args.is_empty() {
                        resolved_args = res.args;
                    }
                    if !res.working_dir.is_empty() {
                        working_dir = res.working_dir;
                    }
                }
            }
        }

        create_lnk_shortcut(
            &lnk_path,
            &resolved_target,
            &resolved_args,
            &format!("LaunchFlow: {}", item.name),
            &working_dir,
            "",
        )
    }
}

pub fn remove_startup_shortcut(user_data: &str, startup_dir: &str, item: &StartupItem) {
    let lnk_path = get_shortcut_path(startup_dir, &item.name);
    if lnk_path.exists() {
        let _ = fs::remove_file(lnk_path);
    }
    remove_vbs_script(user_data, &item.name);
}

pub fn sync_startup_shortcuts(user_data: &str, startup_dir: &str, items: &[StartupItem]) {
    let mut expected_files = std::collections::HashSet::new();
    for item in items {
        if item.enabled {
            expected_files.insert(format!("{}{}.lnk", SHORTCUT_PREFIX, sanitize_filename(&item.name)));
        }
    }

    if let Ok(entries) = fs::read_dir(startup_dir) {
        for entry in entries.flatten() {
            let fname = entry.file_name().to_string_lossy().to_string();
            if fname.starts_with(SHORTCUT_PREFIX)
                && fname.ends_with(".lnk")
                && !fname.starts_with("LaunchFlow_Group_")
                && !expected_files.contains(&fname)
            {
                let _ = fs::remove_file(entry.path());
            }
        }
    }

    for item in items {
        if item.enabled {
            let shortcut_path = get_shortcut_path(startup_dir, &item.name);
            if !shortcut_path.exists() {
                let _ = create_startup_shortcut(user_data, startup_dir, item);
            }
        } else {
            remove_startup_shortcut(user_data, startup_dir, item);
        }
    }
}

fn parse_hex_color(hex: &str) -> (u8, u8, u8) {
    let clean = hex.trim().trim_start_matches('#');
    if clean.len() == 6 {
        if let (Ok(r), Ok(g), Ok(b)) = (
            u8::from_str_radix(&clean[0..2], 16),
            u8::from_str_radix(&clean[2..4], 16),
            u8::from_str_radix(&clean[4..6], 16),
        ) {
            return (r, g, b);
        }
    }
    (0x7C, 0x5C, 0xFC)
}

/// 5x7 crisp bitmap glyph patterns for A-Z and 0-9.
fn glyph_rows(ch: char) -> Option<[u8; 7]> {
    match ch.to_ascii_uppercase() {
        'A' => Some([0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001]),
        'B' => Some([0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110]),
        'C' => Some([0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110]),
        'D' => Some([0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110]),
        'E' => Some([0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111]),
        'F' => Some([0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000]),
        'G' => Some([0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110]),
        'H' => Some([0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001]),
        'I' => Some([0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110]),
        'J' => Some([0b00111, 0b00010, 0b00010, 0b00010, 0b10010, 0b10010, 0b01100]),
        'K' => Some([0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001]),
        'L' => Some([0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111]),
        'M' => Some([0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001]),
        'N' => Some([0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001]),
        'O' => Some([0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110]),
        'P' => Some([0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000]),
        'Q' => Some([0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101]),
        'R' => Some([0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001]),
        'S' => Some([0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110]),
        'T' => Some([0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100]),
        'U' => Some([0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110]),
        'V' => Some([0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100]),
        'W' => Some([0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001]),
        'X' => Some([0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001]),
        'Y' => Some([0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100]),
        'Z' => Some([0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111]),
        '0' => Some([0b01110, 0b10011, 0b10101, 0b10101, 0b11001, 0b10001, 0b01110]),
        '1' => Some([0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110]),
        '2' => Some([0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111]),
        '3' => Some([0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110]),
        '4' => Some([0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010]),
        '5' => Some([0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110]),
        '6' => Some([0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110]),
        '7' => Some([0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000]),
        '8' => Some([0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110]),
        '9' => Some([0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110]),
        _ => None,
    }
}

/// Pure-Rust 64x64 32-bit BGRA Windows ICO generator rendering a colored circular badge
/// with a bold black first letter. Zero external dependencies or subprocess overhead.
fn write_pure_rust_ico(icon_path: &Path, letter: char, rgb: (u8, u8, u8)) -> Result<(), String> {
    let rows = glyph_rows(letter).ok_or("Unsupported glyph")?;
    const SIZE: usize = 64;
    let center = (SIZE as f32 - 1.0) / 2.0;
    let outer_r = 29.5_f32;
    let border_r = 27.5_f32;

    // DIB pixel array is bottom-up BGRA
    let pixel_bytes = SIZE * SIZE * 4;
    let and_mask_row = ((SIZE + 31) / 32) * 4; // 8 bytes per row
    let and_mask_bytes = and_mask_row * SIZE;
    let bmp_info_size = 40_u32;
    let image_size = bmp_info_size + (pixel_bytes + and_mask_bytes) as u32;

    let mut out = Vec::with_capacity(22 + image_size as usize);
    // ICONDIR (6 bytes)
    out.extend_from_slice(&0_u16.to_le_bytes()); // Reserved
    out.extend_from_slice(&1_u16.to_le_bytes()); // Type: ICO
    out.extend_from_slice(&1_u16.to_le_bytes()); // Count: 1
    // ICONDIRENTRY (16 bytes)
    out.push(SIZE as u8);
    out.push(SIZE as u8);
    out.push(0); // ColorCount
    out.push(0); // Reserved
    out.extend_from_slice(&1_u16.to_le_bytes()); // Planes
    out.extend_from_slice(&32_u16.to_le_bytes()); // BitCount
    out.extend_from_slice(&image_size.to_le_bytes());
    out.extend_from_slice(&22_u32.to_le_bytes()); // ImageOffset

    // BITMAPINFOHEADER (40 bytes)
    out.extend_from_slice(&40_u32.to_le_bytes()); // biSize
    out.extend_from_slice(&(SIZE as i32).to_le_bytes()); // biWidth
    out.extend_from_slice(&((SIZE * 2) as i32).to_le_bytes()); // biHeight (XOR + AND)
    out.extend_from_slice(&1_u16.to_le_bytes()); // biPlanes
    out.extend_from_slice(&32_u16.to_le_bytes()); // biBitCount
    out.extend_from_slice(&0_u32.to_le_bytes()); // biCompression (BI_RGB)
    out.extend_from_slice(&((pixel_bytes + and_mask_bytes) as u32).to_le_bytes());
    out.extend_from_slice(&0_i32.to_le_bytes());
    out.extend_from_slice(&0_i32.to_le_bytes());
    out.extend_from_slice(&0_u32.to_le_bytes());
    out.extend_from_slice(&0_u32.to_le_bytes());

    // Glyph box: 5x7 scaled smoothly onto a 28x35 region centered inside 64x64
    let glyph_x0 = 18.0_f32;
    let glyph_y0 = 15.0_f32;
    let cell_w = 5.6_f32;
    let cell_h = 5.0_f32;

    for y_rev in 0..SIZE {
        let y = (SIZE - 1 - y_rev) as f32;
        for x_idx in 0..SIZE {
            let x = x_idx as f32;
            let dx = x - center;
            let dy = y - center;
            let dist = (dx * dx + dy * dy).sqrt();

            if dist > outer_r + 1.0 {
                out.extend_from_slice(&[0, 0, 0, 0]);
                continue;
            }

            let alpha_edge = (outer_r + 0.5 - dist).clamp(0.0, 1.0);
            let alpha = (alpha_edge * 255.0).round() as u8;

            // Check if inside bold black letter
            let gx = ((x - glyph_x0) / cell_w).floor() as isize;
            let gy = ((y - glyph_y0) / cell_h).floor() as isize;
            let in_letter = if (0..5).contains(&gx) && (0..7).contains(&gy) {
                let row_bits = rows[gy as usize];
                (row_bits & (1 << (4 - gx))) != 0
            } else {
                false
            };

            if in_letter {
                // Solid crisp black letter
                out.extend_from_slice(&[0, 0, 0, alpha]);
            } else if dist >= border_r {
                // Subtle dark border blend
                let t = ((dist - border_r) / (outer_r - border_r)).clamp(0.0, 1.0) * 0.45;
                let r = (rgb.0 as f32 * (1.0 - t)).round() as u8;
                let g = (rgb.1 as f32 * (1.0 - t)).round() as u8;
                let b = (rgb.2 as f32 * (1.0 - t)).round() as u8;
                out.extend_from_slice(&[b, g, r, alpha]);
            } else {
                out.extend_from_slice(&[rgb.2, rgb.1, rgb.0, alpha]);
            }
        }
    }

    // AND mask (all 0s since 32-bit alpha handles transparency cleanly)
    out.resize(out.len() + and_mask_bytes, 0);

    fs::write(icon_path, out).map_err(|e| e.to_string())
}

pub fn ensure_group_icon(
    user_data: &str,
    group_id: &str,
    name: &str,
    color: Option<&str>,
) -> Result<String, String> {
    let icons_dir = Path::new(user_data).join("icons");
    if !icons_dir.exists() {
        fs::create_dir_all(&icons_dir).map_err(|e| e.to_string())?;
    }

    let safe_id = sanitize_filename(group_id);
    let icon_path = icons_dir.join(format!("group_{}.ico", safe_id));
    let meta_path = icons_dir.join(format!("group_{}.ico.meta", safe_id));
    let first_char = name
        .trim()
        .chars()
        .next()
        .unwrap_or('G')
        .to_ascii_uppercase();
    let hex_color = color.unwrap_or("#7C5CFC");
    let expected_meta = format!("{}|{}|black", first_char, hex_color);

    // Fast path: if icon & matching black-letter metadata already exist, return immediately
    if icon_path.exists() {
        if let Ok(existing_meta) = fs::read_to_string(&meta_path) {
            if existing_meta.trim() == expected_meta {
                return Ok(icon_path.to_string_lossy().to_string());
            }
        }
    }

    let rgb = parse_hex_color(hex_color);

    // Try PowerShell System.Drawing first for smooth TrueType Segoe UI typography;
    // fall back to instant pure-Rust ICO renderer if PowerShell fails.
    let ps_script = format!(
        "Add-Type -AssemblyName System.Drawing; $bmp = New-Object System.Drawing.Bitmap 128, 128; $g = [System.Drawing.Graphics]::FromImage($bmp); $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias; $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit; $color = [System.Drawing.ColorTranslator]::FromHtml('{}'); $brush = New-Object System.Drawing.SolidBrush $color; $g.FillEllipse($brush, 4, 4, 120, 120); $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(110, 0, 0, 0), 2.5); $g.DrawEllipse($pen, 5, 5, 118, 118); $font = New-Object System.Drawing.Font ('Segoe UI', [float]62, [System.Drawing.FontStyle]::Bold); $sf = New-Object System.Drawing.StringFormat; $sf.Alignment = [System.Drawing.StringAlignment]::Center; $sf.LineAlignment = [System.Drawing.StringAlignment]::Center; $rect = New-Object System.Drawing.RectangleF 0, 2, 128, 128; $g.DrawString('{}', $font, [System.Drawing.Brushes]::Black, $rect, $sf); $hIcon = $bmp.GetHicon(); $icon = [System.Drawing.Icon]::FromHandle($hIcon); $fs = [System.IO.File]::Create('{}'); $icon.Save($fs); $fs.Close(); $icon.Dispose(); $bmp.Dispose();",
        hex_color,
        first_char,
        icon_path.to_string_lossy().replace('\'', "''")
    );

    let mut ps = Command::new("powershell");
    ps.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]);
    #[cfg(windows)]
    ps.creation_flags(0x08000000);

    if let Ok(out) = ps.output() {
        if out.status.success() && icon_path.exists() {
            let _ = fs::write(&meta_path, &expected_meta);
            return Ok(icon_path.to_string_lossy().to_string());
        }
    }

    // Pure-Rust fallback (no subprocess required)
    if write_pure_rust_ico(&icon_path, first_char, rgb).is_ok() && icon_path.exists() {
        let _ = fs::write(&meta_path, &expected_meta);
        return Ok(icon_path.to_string_lossy().to_string());
    }

    Err(format!("Failed to generate icon for group {}", name))
}

fn refresh_shell_icons() {
    let mut cmd = Command::new("ie4uinit.exe");
    cmd.arg("-show");
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    let _ = cmd.output();
}

pub fn get_group_desktop_shortcut_path(desktop_dir: &str, name: &str) -> PathBuf {
    Path::new(desktop_dir).join(format!("{}.lnk", sanitize_filename(name)))
}

pub fn get_group_startup_shortcut_path(startup_dir: &str, name: &str) -> PathBuf {
    Path::new(startup_dir).join(format!("{}Group_{}.lnk", SHORTCUT_PREFIX, sanitize_filename(name)))
}

pub fn create_group_desktop_shortcut(
    user_data: &str,
    desktop_dir: &str,
    id: &str,
    name: &str,
    color: Option<&str>,
    exe_path: &str,
) -> Result<String, String> {
    let lnk_path = get_group_desktop_shortcut_path(desktop_dir, name);
    let icon_path = ensure_group_icon(user_data, id, name, color).unwrap_or_default();
    let work_dir = Path::new(exe_path)
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    create_lnk_shortcut(
        &lnk_path,
        exe_path,
        &format!("--launch-group={}", id),
        &format!("LaunchFlow: Launch {} group", name),
        &work_dir,
        &icon_path,
    )?;
    refresh_shell_icons();
    Ok(lnk_path.to_string_lossy().to_string())
}

pub fn create_group_startup_shortcut(
    user_data: &str,
    startup_dir: &str,
    id: &str,
    name: &str,
    color: Option<&str>,
    exe_path: &str,
) -> Result<String, String> {
    let lnk_path = get_group_startup_shortcut_path(startup_dir, name);
    let icon_path = ensure_group_icon(user_data, id, name, color).unwrap_or_default();
    let work_dir = Path::new(exe_path)
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();

    create_lnk_shortcut(
        &lnk_path,
        exe_path,
        &format!("--launch-group={}", id),
        &format!("LaunchFlow Startup: {}", name),
        &work_dir,
        &icon_path,
    )?;
    Ok(lnk_path.to_string_lossy().to_string())
}

pub fn remove_group_startup_shortcut(startup_dir: &str, name: &str) {
    let lnk_path = get_group_startup_shortcut_path(startup_dir, name);
    if lnk_path.exists() {
        let _ = fs::remove_file(lnk_path);
    }
}

fn group_shortcut_needs_update(lnk_path: &Path, user_data: &str, group: &StartupGroup, exe_path: &str) -> bool {
    if !lnk_path.exists() {
        return true;
    }
    let icons_dir = Path::new(user_data).join("icons");
    let safe_id = sanitize_filename(&group.id);
    let meta_path = icons_dir.join(format!("group_{}.ico.meta", safe_id));
    let first_char = group.name.trim().chars().next().unwrap_or('G').to_ascii_uppercase();
    let expected_meta = format!("{}|{}|black", first_char, group.color.as_deref().unwrap_or("#7C5CFC"));
    if fs::read_to_string(&meta_path).map(|s| s.trim() == expected_meta).unwrap_or(false) == false {
        return true;
    }
    if let Some(parsed) = parse_lnk_binary(&lnk_path.to_string_lossy()) {
        let expected_arg = format!("--launch-group={}", group.id);
        let same_target = parsed.target_path.eq_ignore_ascii_case(exe_path);
        let same_arg = parsed.args.trim() == expected_arg;
        return !(same_target && same_arg);
    }
    true
}

pub fn sync_group_shortcuts(
    user_data: &str,
    startup_dir: &str,
    desktop_dir: &str,
    groups: &[StartupGroup],
    exe_path: &str,
) {
    for group in groups {
        if group.run_at_startup.unwrap_or(false) {
            let startup_lnk = get_group_startup_shortcut_path(startup_dir, &group.name);
            if group_shortcut_needs_update(&startup_lnk, user_data, group, exe_path) {
                let _ = create_group_startup_shortcut(
                    user_data,
                    startup_dir,
                    &group.id,
                    &group.name,
                    group.color.as_deref(),
                    exe_path,
                );
            }
        } else {
            remove_group_startup_shortcut(startup_dir, &group.name);
        }

        let desktop_lnk = get_group_desktop_shortcut_path(desktop_dir, &group.name);
        if desktop_lnk.exists() && group_shortcut_needs_update(&desktop_lnk, user_data, group, exe_path) {
            let _ = create_group_desktop_shortcut(
                user_data,
                desktop_dir,
                &group.id,
                &group.name,
                group.color.as_deref(),
                exe_path,
            );
        }
    }
}
