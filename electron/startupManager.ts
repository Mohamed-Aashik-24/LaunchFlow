import * as path from 'path';
import * as fs from 'fs';
import { app } from 'electron';
import { StartupItem } from './types';
import { callRustAsync, callRustSync } from './rustBridge';

const SHORTCUT_PREFIX = 'LaunchFlow_';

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

export function getDesktopFolderPath(): string {
  return app.getPath('desktop');
}

export function ensureGroupIcon(group: { id: string; name: string; color?: string }): string {
  const res = callRustSync<{ path: string }>('ensureGroupIcon', {
    id: group.id,
    name: group.name,
    color: group.color,
  });
  return res.path;
}

export function createStartupShortcut(item: StartupItem): void {
  callRustSync('createStartupShortcut', {
    item,
    startupDir: getStartupFolderPath(),
  });
}

export function removeStartupShortcut(item: StartupItem): void {
  callRustSync('removeStartupShortcut', {
    item,
    startupDir: getStartupFolderPath(),
  });
}

export function removeAllLaunchFlowShortcuts(): void {
  const startupFolder = getStartupFolderPath();
  try {
    const files = fs.readdirSync(startupFolder);
    for (const file of files) {
      if (file.startsWith(SHORTCUT_PREFIX) && file.endsWith('.lnk')) {
        try {
          fs.unlinkSync(path.join(startupFolder, file));
        } catch {}
      }
    }
  } catch {}

  const launchersDir = path.join(app.getPath('userData'), 'launchers');
  try {
    const files = fs.readdirSync(launchersDir);
    for (const file of files) {
      if (file.startsWith(SHORTCUT_PREFIX) && file.endsWith('.vbs')) {
        try {
          fs.unlinkSync(path.join(launchersDir, file));
        } catch {}
      }
    }
  } catch {}
}

export function syncStartupShortcuts(items: StartupItem[]): void {
  callRustSync('syncStartupShortcuts', {
    items,
    startupDir: getStartupFolderPath(),
  });
}

export function syncStartupShortcutsAsync(items: StartupItem[]): Promise<void> {
  return callRustAsync('syncStartupShortcuts', {
    items,
    startupDir: getStartupFolderPath(),
  });
}

export function getGroupDesktopShortcutPath(group: { name: string }): string {
  const safeName = callRustSync<string>('sanitizeFilename', { name: group.name });
  return path.join(getDesktopFolderPath(), `${safeName}.lnk`);
}

export function getGroupStartupShortcutPath(group: { name: string }): string {
  const safeName = callRustSync<string>('sanitizeFilename', { name: group.name });
  return path.join(getStartupFolderPath(), `${SHORTCUT_PREFIX}Group_${safeName}.lnk`);
}

export function createGroupDesktopShortcut(group: { id: string; name: string; color?: string }): string {
  const res = callRustSync<{ success: boolean; path: string }>('createGroupDesktopShortcut', {
    id: group.id,
    name: group.name,
    color: group.color,
    exePath: app.getPath('exe'),
    desktopDir: getDesktopFolderPath(),
  });
  return res.path;
}

export function createGroupStartupShortcut(group: { id: string; name: string; color?: string }): string {
  const res = callRustSync<{ success: boolean; path: string }>('createGroupStartupShortcut', {
    id: group.id,
    name: group.name,
    color: group.color,
    exePath: app.getPath('exe'),
    startupDir: getStartupFolderPath(),
  });
  return res.path;
}

export function removeGroupStartupShortcut(group: { name: string }): void {
  callRustSync('removeGroupStartupShortcut', {
    name: group.name,
    startupDir: getStartupFolderPath(),
  });
}

export function syncGroupStartupShortcuts(
  groups: { id: string; name: string; color?: string; runAtStartup?: boolean }[]
): void {
  callRustSync('syncGroupStartupShortcuts', {
    groups,
    exePath: app.getPath('exe'),
    startupDir: getStartupFolderPath(),
    desktopDir: getDesktopFolderPath(),
  });
}

export function syncGroupStartupShortcutsAsync(
  groups: { id: string; name: string; color?: string; runAtStartup?: boolean }[]
): Promise<void> {
  return callRustAsync('syncGroupStartupShortcuts', {
    groups,
    exePath: app.getPath('exe'),
    startupDir: getStartupFolderPath(),
    desktopDir: getDesktopFolderPath(),
  });
}

export function enableSelfStartup(): void {
  const exePath = app.getPath('exe');
  const lnkPath = path.join(getStartupFolderPath(), 'LaunchFlow.lnk');
  // Create via Rust startup shortcut helper or PowerShell
  callRustSync('createStartupShortcut', {
    item: {
      id: '__self__',
      name: 'LaunchFlowSelf',
      path: exePath,
      type: 'application',
      enabled: true,
      delay: 0,
      arguments: '--launch-startup',
      startMinimized: false,
      createdAt: '',
      updatedAt: '',
    },
    startupDir: getStartupFolderPath(),
  });
  const genPath = path.join(getStartupFolderPath(), `${SHORTCUT_PREFIX}LaunchFlowSelf.lnk`);
  if (fs.existsSync(genPath)) {
    try {
      if (fs.existsSync(lnkPath)) fs.unlinkSync(lnkPath);
      fs.renameSync(genPath, lnkPath);
    } catch {}
  }
}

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
