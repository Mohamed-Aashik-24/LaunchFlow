import { StartupItem, HistoryEntry, LaunchResult } from './types';
import { callRustSync } from './rustBridge';

export function recordLaunch(item: StartupItem, result: LaunchResult): HistoryEntry {
  return callRustSync<HistoryEntry>('recordLaunch', { item, result });
}

export function getHistory(): HistoryEntry[] {
  return callRustSync<HistoryEntry[]>('getHistory');
}

export function clearHistory(): void {
  callRustSync('clearHistory');
}
