import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import {
  AppConfig,
  AppSettings,
  StartupItem,
  StartupGroup,
  HistoryEntry,
} from './types';

const CONFIG_FILENAME = 'launchflow-config.json';

const DEFAULT_SETTINGS: AppSettings = {
  startWithWindows: false,
  minimizeToTray: false,
  theme: 'dark',
  notifications: true,
  startMinimized: false,
  defaultDelay: 0,
  launchEnabledOnStart: false,
  accentColor: '#7C5CFC',
  collapseGroupsByDefault: true,
  compactMode: false,
  customTitle: '',
};

const DEFAULT_CONFIG: AppConfig = {
  settings: { ...DEFAULT_SETTINGS },
  startupItems: [],
  history: [],
  groups: [],
};

function getConfigPath(): string {
  return path.join(app.getPath('userData'), CONFIG_FILENAME);
}

function getBackupPath(): string {
  return path.join(app.getPath('userData'), `${CONFIG_FILENAME}.backup`);
}

/**
 * Write a file atomically: write to a temp file first, then rename over the target.
 * This prevents corruption if the process crashes mid-write.
 */
function writeAtomic(filePath: string, data: string): void {
  const tempPath = filePath + '.tmp';
  fs.writeFileSync(tempPath, data, 'utf-8');
  // On Windows, rename will fail if the target exists, so remove it first
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  fs.renameSync(tempPath, filePath);
}

export function loadConfig(): AppConfig {
  const configPath = getConfigPath();

  if (!fs.existsSync(configPath)) {
    saveConfig(DEFAULT_CONFIG);
    return { ...DEFAULT_CONFIG, startupItems: [], history: [] };
  }

  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppConfig>;

    // Merge with defaults to ensure all fields exist
    const config: AppConfig = {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      startupItems: Array.isArray(parsed.startupItems) ? parsed.startupItems : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
    };

    return config;
  } catch (err) {
    console.error('Config file corrupted, backing up and recreating:', err);
    // Backup the corrupt file
    try {
      fs.copyFileSync(configPath, getBackupPath());
    } catch {
      // Ignore backup failure
    }
    saveConfig(DEFAULT_CONFIG);
    return { ...DEFAULT_CONFIG, startupItems: [], history: [] };
  }
}

export function saveConfig(config: AppConfig): void {
  const configPath = getConfigPath();
  const dir = path.dirname(configPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  writeAtomic(configPath, JSON.stringify(config, null, 2));
}

// ── Startup Items ──────────────────────────────────────────────

export function getStartupItems(): StartupItem[] {
  return loadConfig().startupItems;
}

export function addStartupItem(item: StartupItem): StartupItem[] {
  const config = loadConfig();
  
  // Check for duplicate path
  const normalizedNewPath = path.normalize(item.path).toLowerCase();
  const existing = config.startupItems.find(
    (i) => path.normalize(i.path).toLowerCase() === normalizedNewPath
  );
  if (existing) {
    throw new Error(`An item with this path already exists: "${existing.name}"`);
  }

  if (!item.id) {
    item.id = 'lf_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
  }
  if (!item.createdAt) {
    item.createdAt = new Date().toISOString();
  }
  item.updatedAt = new Date().toISOString();

  config.startupItems.push(item);
  saveConfig(config);
  return config.startupItems;
}

export function updateStartupItem(updated: StartupItem): StartupItem[] {
  const config = loadConfig();
  const idx = config.startupItems.findIndex((i) => i.id === updated.id);
  if (idx === -1) {
    throw new Error(`Startup item not found: ${updated.id}`);
  }
  config.startupItems[idx] = updated;
  saveConfig(config);
  return config.startupItems;
}

export function removeStartupItem(id: string): StartupItem[] {
  const config = loadConfig();
  config.startupItems = config.startupItems.filter((i) => i.id !== id);
  saveConfig(config);
  return config.startupItems;
}

export function toggleStartupItem(id: string, enabled: boolean): StartupItem[] {
  const config = loadConfig();
  const item = config.startupItems.find((i) => i.id === id);
  if (!item) {
    throw new Error(`Startup item not found: ${id}`);
  }
  item.enabled = enabled;
  item.updatedAt = new Date().toISOString();
  saveConfig(config);
  return config.startupItems;
}

export function reorderStartupItems(orderedIds: string[]): StartupItem[] {
  const config = loadConfig();
  const idMap = new Map(config.startupItems.map((item) => [item.id, item]));
  const reordered: StartupItem[] = [];

  for (const id of orderedIds) {
    const item = idMap.get(id);
    if (item) {
      reordered.push(item);
      idMap.delete(id);
    }
  }
  // Append any items that were not in orderedIds to preserve data
  for (const remaining of idMap.values()) {
    reordered.push(remaining);
  }

  config.startupItems = reordered;
  saveConfig(config);
  return config.startupItems;
}

// ── Settings ───────────────────────────────────────────────────

export function getSettings(): AppSettings {
  return loadConfig().settings;
}

export function updateSettings(settings: Partial<AppSettings>): AppSettings {
  const config = loadConfig();
  config.settings = { ...config.settings, ...settings };
  saveConfig(config);
  return config.settings;
}

export function resetSettings(): AppSettings {
  const config = loadConfig();
  config.settings = { ...DEFAULT_SETTINGS };
  saveConfig(config);
  return config.settings;
}

// ── History ────────────────────────────────────────────────────

export function getHistory(): HistoryEntry[] {
  return loadConfig().history;
}

export function addHistoryEntry(entry: HistoryEntry): void {
  const config = loadConfig();
  config.history.unshift(entry); // newest first
  // Keep last 500 entries to prevent unbounded growth
  if (config.history.length > 500) {
    config.history = config.history.slice(0, 500);
  }
  saveConfig(config);
}

export function clearHistory(): void {
  const config = loadConfig();
  config.history = [];
  saveConfig(config);
}

// ── Export / Import ────────────────────────────────────────────

export function exportConfig(filePath: string): void {
  const config = loadConfig();
  const exportData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: config.settings,
    startupItems: config.startupItems,
  };
  fs.writeFileSync(filePath, JSON.stringify(exportData, null, 2), 'utf-8');
}

export function importConfig(filePath: string): AppConfig {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const imported = JSON.parse(raw);

  const config = loadConfig();

  if (imported.settings) {
    config.settings = { ...DEFAULT_SETTINGS, ...imported.settings };
  }
  if (Array.isArray(imported.startupItems)) {
    config.startupItems = imported.startupItems;
  }

  saveConfig(config);
  return config;
}


// ── Groups ────────────────────────────────────────────────────────

export function getGroups(): StartupGroup[] {
  return loadConfig().groups;
}

export function addGroup(group: StartupGroup): StartupGroup[] {
  const config = loadConfig();
  if (!group.id) {
    group.id = 'grp_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
  }
  if (!group.createdAt) {
    group.createdAt = new Date().toISOString();
  }
  group.updatedAt = new Date().toISOString();
  config.groups.push(group);
  saveConfig(config);
  return config.groups;
}

export function updateGroup(updated: StartupGroup): StartupGroup[] {
  const config = loadConfig();
  const idx = config.groups.findIndex((g) => g.id === updated.id);
  if (idx === -1) {
    throw new Error(`Group not found: ${updated.id}`);
  }
  updated.updatedAt = new Date().toISOString();
  config.groups[idx] = updated;
  saveConfig(config);
  return config.groups;
}

export function removeGroup(id: string): StartupGroup[] {
  const config = loadConfig();
  config.groups = config.groups.filter((g) => g.id !== id);
  saveConfig(config);
  return config.groups;
}

export function addItemToGroup(groupId: string, itemId: string): StartupGroup[] {
  const config = loadConfig();
  const group = config.groups.find((g) => g.id === groupId);
  if (!group) {
    throw new Error(`Group not found: ${groupId}`);
  }
  if (!group.itemIds.includes(itemId)) {
    group.itemIds.push(itemId);
    const targetItem = config.startupItems.find((i) => i.id === itemId);
    group.itemStates = {
      ...(group.itemStates || {}),
      [itemId]: targetItem ? targetItem.enabled : true,
    };
    group.updatedAt = new Date().toISOString();
    saveConfig(config);
  }
  return config.groups;
}

export function removeItemFromGroup(groupId: string, itemId: string): StartupGroup[] {
  const config = loadConfig();
  const group = config.groups.find((g) => g.id === groupId);
  if (!group) {
    throw new Error(`Group not found: ${groupId}`);
  }
  group.itemIds = group.itemIds.filter((id) => id !== itemId);
  if (group.itemStates && itemId in group.itemStates) {
    const nextStates = { ...group.itemStates };
    delete nextStates[itemId];
    group.itemStates = nextStates;
  }
  group.updatedAt = new Date().toISOString();
  saveConfig(config);
  return config.groups;
}

export function toggleGroupItem(groupId: string, itemId: string, enabled: boolean): StartupGroup[] {
  const config = loadConfig();
  const group = config.groups.find((g) => g.id === groupId);
  if (!group) {
    throw new Error(`Group not found: ${groupId}`);
  }
  group.itemStates = {
    ...(group.itemStates || {}),
    [itemId]: enabled,
  };
  group.updatedAt = new Date().toISOString();
  saveConfig(config);
  return config.groups;
}

export function toggleGroupStartup(groupId: string, runAtStartup: boolean): StartupGroup[] {
  const config = loadConfig();
  const group = config.groups.find((g) => g.id === groupId);
  if (!group) {
    throw new Error(`Group not found: ${groupId}`);
  }
  group.runAtStartup = runAtStartup;
  group.updatedAt = new Date().toISOString();
  saveConfig(config);
  return config.groups;
}

export function toggleGroupQuick(groupId: string, isQuick: boolean): StartupGroup[] {
  const config = loadConfig();
  const group = config.groups.find((g) => g.id === groupId);
  if (!group) {
    throw new Error(`Group not found: ${groupId}`);
  }
  group.isQuick = isQuick;
  group.updatedAt = new Date().toISOString();
  saveConfig(config);
  return config.groups;
}
