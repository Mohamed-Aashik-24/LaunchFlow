import { v4 as uuidv4 } from 'uuid';
import { StartupItem, HistoryEntry, LaunchResult } from './types';
import * as configManager from './configManager';

/**
 * Record a launch attempt to persistent history.
 */
export function recordLaunch(item: StartupItem, result: LaunchResult): HistoryEntry {
  const entry: HistoryEntry = {
    id: uuidv4(),
    itemId: item.id,
    itemName: item.name,
    itemType: item.type,
    timestamp: new Date().toISOString(),
    status: result.success ? 'success' : 'failed',
    errorMessage: result.error,
    duration: result.duration,
  };

  // Detect specific error types
  if (!result.success && result.error) {
    const msg = result.error.toLowerCase();
    if (msg.includes('enoent') || msg.includes('not found') || msg.includes('does not exist')) {
      entry.status = 'not_found';
    } else if (msg.includes('eperm') || msg.includes('access denied') || msg.includes('permission')) {
      entry.status = 'access_denied';
    }
  }

  configManager.addHistoryEntry(entry);
  return entry;
}

/**
 * Get all history entries.
 */
export function getHistory(): HistoryEntry[] {
  return configManager.getHistory();
}

/**
 * Clear all history entries.
 */
export function clearHistory(): void {
  configManager.clearHistory();
}
