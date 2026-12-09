import { StartupItem, HistoryEntry, LaunchResult } from './types';
import { callRustAsync, callRustSync } from './rustBridge';

export function recordLaunch(item: StartupItem, result: LaunchResult): HistoryEntry {
  return callRustSync<HistoryEntry>('recordLaunch', { item, result });
}

export async function recordLaunchAsync(
  item: StartupItem,
  result: LaunchResult
): Promise<HistoryEntry> {
  return callRustAsync<HistoryEntry>('recordLaunch', { item, result });
}

export async function recordLaunchBatchAsync(
  records: [StartupItem, LaunchResult][]
): Promise<HistoryEntry[]> {
  if (records.length === 0) return [];
  return callRustAsync<HistoryEntry[]>('recordLaunchBatch', { records });
}

export function getHistory(): HistoryEntry[] {
  return callRustSync<HistoryEntry[]>('getHistory');
}

export function clearHistory(): void {
  callRustSync('clearHistory');
}
