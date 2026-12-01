import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { execSync } from 'child_process';
import { app } from 'electron';
import { StartupItem } from './types';
import { resolveLnkShortcut } from './fileManager';

const SHORTCUT_PREFIX = 'LaunchFlow_';

/**
 * Get the Windows Startup folder path.
 */
function getStartupFolderPath(): string {
  return path.join(
    app.getPath('home'),
    'AppData',
    'Roaming',
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    'Startup'
  );
}

/**
 * Get the directory where delay launcher VBS scripts are stored.
 */
function getLaunchersDir(): string {
  const dir = path.join(app.getPath('userData'), 'launchers');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/**
 * Sanitize a name for use as a filename.
 */
function sanitizeFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, '_');
}

/**
 * Get the .lnk shortcut file path for a startup item.
 */
function getShortcutPath(item: StartupItem): string {
  const safeName = sanitizeFilename(item.name);
  return path.join(getStartupFolderPath(), `${SHORTCUT_PREFIX}${safeName}.lnk`);
}

/**
 * Get the VBS launcher script path for a startup item with delay.
 */
function getVbsScriptPath(item: StartupItem): string {
  const safeName = sanitizeFilename(item.name);
  return path.join(getLaunchersDir(), `${SHORTCUT_PREFIX}${safeName}.vbs`);
}

/**
 * Create a VBS delay launcher script for an application.
 */
function createAppDelayScript(item: StartupItem): string {
  const vbsPath = getVbsScriptPath(item);
  const delayMs = (item.delay || 0) * 1000;

  // Resolve .lnk if necessary
  let resolvedTarget = item.path;
  let resolvedArgs = item.arguments || '';
  if (item.path.toLowerCase().endsWith('.lnk')) {
    const res = resolveLnkShortcut(item.path);
    if (res && res.targetPath) {
      resolvedTarget = res.targetPath;
      if (!resolvedArgs && res.args) resolvedArgs = res.args;
    }
  }

  const targetPath = resolvedTarget.replace(/"/g, '""');
  const args = resolvedArgs ? ` ${resolvedArgs}` : '';
  const windowStyle = item.startMinimized ? 7 : 1; // 7 = minimized, 1 = normal
  const exeName = path.basename(resolvedTarget).replace(/"/g, '""');
  const procName = path.basename(resolvedTarget, path.extname(resolvedTarget)).replace(/"/g, '""');
  const displayName = (item.name || '').replace(/"/g, '""');

  let minimizeBlock = '';
  if (item.startMinimized) {
    minimizeBlock = `
' Minimize application window via Alt+Space then n
WScript.Sleep 1500
If WshShell.AppActivate("${procName}") Or WshShell.AppActivate("${displayName}") Then
    WScript.Sleep 200
    WshShell.SendKeys "% n"
End If
`;
  }

  const script = `' LaunchFlow launcher for: ${item.name}
' Auto-generated — do not edit manually
${delayMs > 0 ? `WScript.Sleep ${delayMs}` : ''}
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run """${targetPath}"""${args ? ` & " ${args.replace(/"/g, '""')}"` : ''}, ${windowStyle}, False
${minimizeBlock}
`;

  fs.writeFileSync(vbsPath, script, 'utf-8');
  return vbsPath;
}

/**
 * Create a VBS delay launcher script for a folder.
 */
function createFolderDelayScript(item: StartupItem): string {
  const vbsPath = getVbsScriptPath(item);
  const delayMs = item.delay * 1000;
  const folderPath = item.path.replace(/"/g, '""');

  const script = `' LaunchFlow delay launcher for folder: ${item.name}
' Auto-generated — do not edit manually
WScript.Sleep ${delayMs}
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "explorer.exe ""${folderPath}""", 1, False
`;

  fs.writeFileSync(vbsPath, script, 'utf-8');
  return vbsPath;
}

/**
 * Remove the VBS delay script for an item if it exists.
 */
function removeVbsScript(item: StartupItem): void {
  const vbsPath = getVbsScriptPath(item);
  try {
    if (fs.existsSync(vbsPath)) {
      fs.unlinkSync(vbsPath);
    }
  } catch (err) {
    console.error(`Failed to remove VBS script ${vbsPath}:`, err);
  }
}

/**
 * Create a .lnk shortcut file using PowerShell.
 * This is the only reliable cross-version approach without native COM bindings.
 */
function createLnkShortcut(
  lnkPath: string,
  targetPath: string,
  args: string = '',
  description: string = '',
  workingDirectory: string = '',
  iconLocation: string = ''
): void {
  const tmpVbs = path.join(
    os.tmpdir(),
    `lf_mkshortcut_${Date.now()}_${Math.floor(Math.random() * 10000)}.vbs`
  );
  const workDir = workingDirectory || path.dirname(targetPath);
  const iconLineVbs = iconLocation ? `s.IconLocation = "${iconLocation.replace(/"/g, '""')},0"` : '';

  const vbsContent = `
Set ws = CreateObject("WScript.Shell")
Set s = ws.CreateShortcut("${lnkPath.replace(/"/g, '""')}")
s.TargetPath = "${targetPath.replace(/"/g, '""')}"
s.Arguments = "${args.replace(/"/g, '""')}"
s.Description = "${description.replace(/"/g, '""')}"
s.WorkingDirectory = "${workDir.replace(/"/g, '""')}"
${iconLineVbs}
s.Save
`.trim();

  try {
    fs.writeFileSync(tmpVbs, vbsContent, 'utf-8');
    execSync(`cscript.exe //nologo "${tmpVbs}"`, {
      windowsHide: true,
      timeout: 8000,
    });
  } catch (err: any) {
    // Fallback to powershell if cscript encounters issues
    const esc = (s: string) => s.replace(/'/g, "''");
    const iconLinePs = iconLocation ? `$shortcut.IconLocation = '${esc(iconLocation)},0'; ` : '';
    const psScript = `
$ws = New-Object -ComObject WScript.Shell
$shortcut = $ws.CreateShortcut('${esc(lnkPath)}')
$shortcut.TargetPath = '${esc(targetPath)}'
$shortcut.Arguments = '${esc(args)}'
$shortcut.Description = '${esc(description)}'
$shortcut.WorkingDirectory = '${esc(workDir)}'
${iconLinePs}
$shortcut.Save()
`.trim();
    try {
      execSync(
        `powershell -NoProfile -NonInteractive -Command "${psScript.replace(/"/g, '\\"').replace(/\n/g, '; ')}"`,
        { windowsHide: true, timeout: 15000 }
      );
    } catch (psErr: any) {
      throw new Error(`Failed to create shortcut at ${lnkPath}: ${psErr.message}`);
    }
  } finally {
    try {
      if (fs.existsSync(tmpVbs)) {
        fs.unlinkSync(tmpVbs);
      }
    } catch {}
  }
}

/**
 * Create a startup shortcut for an item.
 * If the item has a delay > 0, a VBS wrapper script is created first.
 */
export function createStartupShortcut(item: StartupItem): void {
  const lnkPath = getShortcutPath(item);
  const needsWrapper = item.delay > 0 || (item.type === 'application' && item.startMinimized);

  if (needsWrapper) {
    // Create the VBS delay/minimize wrapper, then point the .lnk at it
    let vbsPath: string;
    if (item.type === 'folder') {
      vbsPath = createFolderDelayScript(item);
    } else {
      vbsPath = createAppDelayScript(item);
    }
    const description = `LaunchFlow: ${item.name}${item.delay ? ` (delayed ${item.delay}s)` : ''}${item.startMinimized ? ' (minimized)' : ''}`;
    createLnkShortcut(
      lnkPath,
      'wscript.exe',
      `"${vbsPath}"`,
      description
    );
  } else {
    // No delay — point directly at the target
    if (item.type === 'folder') {
      createLnkShortcut(
        lnkPath,
        'explorer.exe',
        `"${item.path}"`,
        `LaunchFlow: ${item.name}`
      );
    } else {
      let resolvedTarget = item.path;
      let resolvedArgs = item.arguments || '';
      let workingDir = path.dirname(item.path);
      if (item.path.toLowerCase().endsWith('.lnk')) {
        const res = resolveLnkShortcut(item.path);
        if (res && res.targetPath) {
          resolvedTarget = res.targetPath;
          if (!resolvedArgs && res.args) resolvedArgs = res.args;
          if (res.workingDir) workingDir = res.workingDir;
        }
      }
      createLnkShortcut(
        lnkPath,
        resolvedTarget,
        resolvedArgs,
        `LaunchFlow: ${item.name}`,
        workingDir
      );
    }
  }
}

/**
 * Remove the startup shortcut (and VBS wrapper) for an item.
 */
export function removeStartupShortcut(item: StartupItem): void {
  const lnkPath = getShortcutPath(item);
  try {
    if (fs.existsSync(lnkPath)) {
      fs.unlinkSync(lnkPath);
    }
  } catch (err) {
    console.error(`Failed to remove shortcut ${lnkPath}:`, err);
  }
  removeVbsScript(item);
}

/**
 * Remove ALL LaunchFlow-managed shortcuts from the Startup folder.
 */
export function removeAllLaunchFlowShortcuts(): void {
  const startupFolder = getStartupFolderPath();
  try {
    const files = fs.readdirSync(startupFolder);
    for (const file of files) {
      if (file.startsWith(SHORTCUT_PREFIX) && file.endsWith('.lnk')) {
        const fullPath = path.join(startupFolder, file);
        try {
          fs.unlinkSync(fullPath);
        } catch (err) {
          console.error(`Failed to remove shortcut ${fullPath}:`, err);
        }
      }
    }
  } catch (err) {
    console.error('Failed to read startup folder:', err);
  }

  // Also clean up all VBS launcher scripts
  const launchersDir = getLaunchersDir();
  try {
    const files = fs.readdirSync(launchersDir);
    for (const file of files) {
      if (file.startsWith(SHORTCUT_PREFIX) && file.endsWith('.vbs')) {
        const fullPath = path.join(launchersDir, file);
        try {
          fs.unlinkSync(fullPath);
        } catch (err) {
          console.error(`Failed to remove VBS script ${fullPath}:`, err);
        }
      }
    }
  } catch (err) {
    console.error('Failed to clean launchers dir:', err);
  }
}

/**
 * Synchronize all startup shortcuts:
 * - Enabled items get shortcuts created
 * - Disabled items get shortcuts removed
 * - Stale LaunchFlow_ shortcuts that don't match any item are removed
 */
export function syncStartupShortcuts(items: StartupItem[]): void {
  const startupFolder = getStartupFolderPath();

  // Build a set of expected shortcut filenames for enabled items
  const expectedFiles = new Set<string>();
  for (const item of items) {
    if (item.enabled) {
      const safeName = sanitizeFilename(item.name);
      expectedFiles.add(`${SHORTCUT_PREFIX}${safeName}.lnk`);
    }
  }

  // Remove stale LaunchFlow shortcuts that shouldn't exist
  try {
    const existing = fs.readdirSync(startupFolder);
    for (const file of existing) {
      if (file.startsWith(SHORTCUT_PREFIX) && file.endsWith('.lnk') && !expectedFiles.has(file)) {
        try {
          fs.unlinkSync(path.join(startupFolder, file));
        } catch (err) {
          console.error(`Failed to remove stale shortcut ${file}:`, err);
        }
      }
    }
  } catch (err) {
    console.error('Failed to read startup folder for sync:', err);
  }

  // Create/update shortcuts for enabled items; remove for disabled
  for (const item of items) {
    if (item.enabled) {
      const shortcutPath = getShortcutPath(item);
      // Fast path: if shortcut already exists on disk, skip expensive cscript/powershell invocation
      if (!fs.existsSync(shortcutPath)) {
        try {
          createStartupShortcut(item);
        } catch (err) {
          console.error(`Failed to create shortcut for ${item.name}:`, err);
        }
      }
    } else {
      removeStartupShortcut(item);
    }
  }
}

/**
 * Get the Windows Desktop folder path.
 */
export function getDesktopFolderPath(): string {
  return app.getPath('desktop');
}

function getFallbackIconPath(): string {
  const iconName = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const candidates = [
    path.join(__dirname, '..', 'public', iconName),
    path.join(__dirname, '..', 'dist', iconName),
    path.join(app.getAppPath(), 'public', iconName),
    path.join(app.getAppPath(), 'dist', iconName),
    path.join(__dirname, '..', 'public', 'icon.png'),
    path.join(app.getAppPath(), 'public', 'icon.png'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return '';
}

/**
 * Generate a dynamic .ico file using the group's first letter (in black) and its color.
 */
export function ensureGroupIcon(group: { id: string; name: string; color?: string }): string {
  const iconsDir = path.join(app.getPath('userData'), 'icons');
  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }

  const safeId = sanitizeFilename(group.id);
  const iconPath = path.join(iconsDir, `group_${safeId}.ico`);
  const firstLetter = (group.name.trim()[0] || 'G').toUpperCase();
  const hexColor = group.color || '#7C5CFC';

  try {
    const psScript = `
Add-Type -AssemblyName System.Drawing;
$bmp = New-Object System.Drawing.Bitmap 128, 128;
$g = [System.Drawing.Graphics]::FromImage($bmp);
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias;
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit;
$color = [System.Drawing.ColorTranslator]::FromHtml('${hexColor}');
$brush = New-Object System.Drawing.SolidBrush $color;
$g.FillEllipse($brush, 4, 4, 120, 120);
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(110, 0, 0, 0), 2.5);
$g.DrawEllipse($pen, 5, 5, 118, 118);
$font = New-Object System.Drawing.Font ('Segoe UI', [float]62, [System.Drawing.FontStyle]::Bold);
$sf = New-Object System.Drawing.StringFormat;
$sf.Alignment = [System.Drawing.StringAlignment]::Center;
$sf.LineAlignment = [System.Drawing.StringAlignment]::Center;
$rect = New-Object System.Drawing.RectangleF 0, 2, 128, 128;
$g.DrawString('${firstLetter}', $font, [System.Drawing.Brushes]::Black, $rect, $sf);
$hIcon = $bmp.GetHicon();
$icon = [System.Drawing.Icon]::FromHandle($hIcon);
$fs = [System.IO.File]::Create('${iconPath.replace(/'/g, "''")}');
$icon.Save($fs);
$fs.Close();
$icon.Dispose();
$bmp.Dispose();
`.trim();

    execSync(
      `powershell -NoProfile -NonInteractive -Command "${psScript.replace(/"/g, '\\"').replace(/\n/g, '; ')}"`,
      { windowsHide: true, timeout: 8000 }
    );
    if (fs.existsSync(iconPath)) {
      return iconPath;
    }
  } catch (err) {
    console.error(`Failed to generate custom icon for group ${group.name}:`, err);
  }

  return getFallbackIconPath();
}

/**
 * Notify Windows Explorer to refresh desktop/shell icon cache.
 */
function refreshShellIcons(): void {
  try {
    execSync('ie4uinit.exe -show', { windowsHide: true, timeout: 3000 });
  } catch {
    // Ignore on non-supported Windows builds
  }
}

/**
 * Get the .lnk shortcut file path for a group on the Desktop.
 */
export function getGroupDesktopShortcutPath(group: { name: string }): string {
  const safeName = sanitizeFilename(group.name);
  return path.join(getDesktopFolderPath(), `${safeName}.lnk`);
}

/**
 * Get the .lnk shortcut file path for a group in the Windows Startup folder.
 */
export function getGroupStartupShortcutPath(group: { name: string }): string {
  const safeName = sanitizeFilename(group.name);
  return path.join(getStartupFolderPath(), `${SHORTCUT_PREFIX}Group_${safeName}.lnk`);
}

/**
 * Create a desktop shortcut for a group that launches all its items via LaunchFlow.
 */
export function createGroupDesktopShortcut(group: { id: string; name: string; color?: string }): string {
  const lnkPath = getGroupDesktopShortcutPath(group);
  const exePath = app.getPath('exe');
  const iconPath = ensureGroupIcon(group);
  createLnkShortcut(
    lnkPath,
    exePath,
    `--launch-group=${group.id}`,
    `LaunchFlow: Launch ${group.name} group`,
    path.dirname(exePath),
    iconPath
  );
  refreshShellIcons();
  return lnkPath;
}

/**
 * Create a Windows Startup shortcut for a group.
 */
export function createGroupStartupShortcut(group: { id: string; name: string; color?: string }): string {
  const lnkPath = getGroupStartupShortcutPath(group);
  const exePath = app.getPath('exe');
  const iconPath = ensureGroupIcon(group);
  createLnkShortcut(
    lnkPath,
    exePath,
    `--launch-group=${group.id}`,
    `LaunchFlow Startup: ${group.name}`,
    path.dirname(exePath),
    iconPath
  );
  return lnkPath;
}

/**
 * Remove a Windows Startup shortcut for a group.
 */
export function removeGroupStartupShortcut(group: { name: string }): void {
  const lnkPath = getGroupStartupShortcutPath(group);
  try {
    if (fs.existsSync(lnkPath)) {
      fs.unlinkSync(lnkPath);
    }
  } catch (err) {
    console.error(`Failed to remove group startup shortcut ${lnkPath}:`, err);
  }
}

/**
 * Synchronize all group startup shortcuts and update any existing desktop shortcuts.
 */
export function syncGroupStartupShortcuts(groups: { id: string; name: string; color?: string; runAtStartup?: boolean }[]): void {
  for (const group of groups) {
    if (group.runAtStartup) {
      try {
        createGroupStartupShortcut(group);
      } catch (err) {
        console.error(`Failed to create group startup shortcut for ${group.name}:`, err);
      }
    } else {
      removeGroupStartupShortcut(group);
    }

    // Refresh existing desktop shortcut if user already placed it on Desktop
    const desktopShortcutPath = getGroupDesktopShortcutPath(group);
    if (fs.existsSync(desktopShortcutPath)) {
      try {
        createGroupDesktopShortcut(group);
      } catch (err) {
        console.error(`Failed to refresh desktop shortcut for ${group.name}:`, err);
      }
    }
  }
}

/**
 * Enable LaunchFlow itself to start with Windows.
 */
export function enableSelfStartup(): void {
  const exePath = app.getPath('exe');
  const lnkPath = path.join(getStartupFolderPath(), 'LaunchFlow.lnk');

  createLnkShortcut(
    lnkPath,
    exePath,
    '--launch-startup',
    'LaunchFlow Startup Manager'
  );
}

/**
 * Disable LaunchFlow from starting with Windows.
 */
export function disableSelfStartup(): void {
  const lnkPath = path.join(getStartupFolderPath(), 'LaunchFlow.lnk');
  try {
    if (fs.existsSync(lnkPath)) {
      fs.unlinkSync(lnkPath);
    }
  } catch (err) {
    console.error('Failed to remove self startup shortcut:', err);
  }
}
