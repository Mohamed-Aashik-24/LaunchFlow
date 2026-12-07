import {
  AppConfig,
  AppSettings,
  StartupItem,
  StartupGroup,
  HistoryEntry,
} from './types';
import { callRustSync } from './rustBridge';

export function loadConfig(): AppConfig {
  return callRustSync<AppConfig>('loadConfig');
}

export function saveConfig(_config: AppConfig): void {
  // Atomic saves are handled directly inside launchflow-core.exe mutations
}

// ── Startup Items ──────────────────────────────────────────────

export function getStartupItems(): StartupItem[] {
  return callRustSync<StartupItem[]>('getStartupItems');
}

export function addStartupItem(item: StartupItem): StartupItem[] {
  return callRustSync<StartupItem[]>('addStartupItem', { item });
}

export function updateStartupItem(updated: StartupItem): StartupItem[] {
  return callRustSync<StartupItem[]>('updateStartupItem', { item: updated });
}

export function removeStartupItem(id: string): StartupItem[] {
  return callRustSync<StartupItem[]>('removeStartupItem', { id });
}

export function toggleStartupItem(id: string, enabled: boolean): StartupItem[] {
  return callRustSync<StartupItem[]>('toggleStartupItem', { id, enabled });
}

export function reorderStartupItems(orderedIds: string[]): StartupItem[] {
  return callRustSync<StartupItem[]>('reorderStartupItems', { orderedIds });
}

// ── Settings ───────────────────────────────────────────────────

export function getSettings(): AppSettings {
  return callRustSync<AppSettings>('getSettings');
}

export function updateSettings(settings: Partial<AppSettings>): AppSettings {
  return callRustSync<AppSettings>('updateSettings', { settings });
}

export function resetSettings(): AppSettings {
  return callRustSync<AppSettings>('resetSettings');
}

// ── History ────────────────────────────────────────────────────

export function getHistory(): HistoryEntry[] {
  return callRustSync<HistoryEntry[]>('getHistory');
}

export function addHistoryEntry(entry: HistoryEntry): void {
  callRustSync('addHistoryEntry', { entry });
}

export function clearHistory(): void {
  callRustSync('clearHistory');
}

// ── Export / Import ────────────────────────────────────────────

export function exportConfig(filePath: string): void {
  callRustSync('exportConfig', { filePath });
}

export function importConfig(filePath: string): AppConfig {
  return callRustSync<AppConfig>('importConfig', { filePath });
}

// ── Groups ────────────────────────────────────────────────────────

export function getGroups(): StartupGroup[] {
  return callRustSync<StartupGroup[]>('getGroups');
}

export function addGroup(group: StartupGroup): StartupGroup[] {
  return callRustSync<StartupGroup[]>('addGroup', { group });
}

export function updateGroup(updated: StartupGroup): StartupGroup[] {
  return callRustSync<StartupGroup[]>('updateGroup', { group: updated });
}

export function removeGroup(id: string): StartupGroup[] {
  return callRustSync<StartupGroup[]>('removeGroup', { id });
}

export function addItemToGroup(groupId: string, itemId: string): StartupGroup[] {
  return callRustSync<StartupGroup[]>('addItemToGroup', { groupId, itemId });
}

export function removeItemFromGroup(groupId: string, itemId: string): StartupGroup[] {
  return callRustSync<StartupGroup[]>('removeItemFromGroup', { groupId, itemId });
}

export function toggleGroupItem(groupId: string, itemId: string, enabled: boolean): StartupGroup[] {
  return callRustSync<StartupGroup[]>('toggleGroupItem', { groupId, itemId, enabled });
}

export function toggleGroupStartup(groupId: string, runAtStartup: boolean): StartupGroup[] {
  return callRustSync<StartupGroup[]>('toggleGroupStartup', { groupId, runAtStartup });
}

export function toggleGroupQuick(groupId: string, isQuick: boolean): StartupGroup[] {
  return callRustSync<StartupGroup[]>('toggleGroupQuick', { groupId, isQuick });
}
