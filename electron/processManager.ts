import { StartupItem, LaunchResult } from './types';
import { callRustAsync, callRustSync } from './rustBridge';

const activeProcessPids = new Map<string, number>();

export function minimizeAppWindow(
  appPath: string,
  pid?: number,
  displayName?: string
): { success: boolean; output?: string; error?: string } {
  return callRustSync('minimizeAppWindow', { appPath, pid, displayName });
}

export function closeApplication(
  appPath: string,
  pid?: number,
  displayName?: string
): { success: boolean; error?: string } {
  return callRustSync('closeApplication', { appPath, pid, displayName });
}

function recordTrackedPid(
  item: { id?: string; path: string },
  res: LaunchResult & { pid?: number; targetPath?: string }
): LaunchResult {
  if (res.pid && item.id) activeProcessPids.set(item.id, res.pid);
  if (res.pid) activeProcessPids.set(item.path, res.pid);
  if (res.pid && res.targetPath) activeProcessPids.set(res.targetPath, res.pid);
  return {
    success: res.success,
    error: res.error,
    duration: res.duration,
  };
}

export function launchApplication(
  appPath: string,
  args: string = '',
  startMinimized: boolean = false,
  displayName?: string,
  itemId?: string
): LaunchResult {
  const res = callRustSync<LaunchResult & { pid?: number; targetPath?: string }>('launchApplication', {
    appPath,
    args,
    startMinimized,
    displayName,
  });
  return recordTrackedPid({ id: itemId, path: appPath }, res);
}

/**
 * Non-blocking launch via persistent Rust daemon (zero Electron UI freeze, zero PowerShell spawn).
 */
export async function launchItem(item: StartupItem): Promise<LaunchResult> {
  if (item.type === 'folder') {
    const res = await callRustAsync<LaunchResult & { pid?: number }>('launchFolder', {
      folderPath: item.path,
    });
    return recordTrackedPid(item, res);
  }
  const res = await callRustAsync<LaunchResult & { pid?: number; targetPath?: string }>(
    'launchApplication',
    {
      appPath: item.path,
      args: item.arguments,
      startMinimized: item.startMinimized,
      displayName: item.name,
    }
  );
  return recordTrackedPid(item, res);
}

/**
 * Execute an ordered list of items strictly one after another asynchronously.
 * Respects item delays and inserts a small non-blocking yield between consecutive launches
 * so each app opens cleanly in order without UI freezes.
 */
export async function launchItemsSequentially(
  orderedItems: StartupItem[]
): Promise<{ item: StartupItem; result: LaunchResult }[]> {
  const results: { item: StartupItem; result: LaunchResult }[] = [];

  for (let i = 0; i < orderedItems.length; i++) {
    const item = orderedItems[i];
    const delaySec = item.delay || 0;
    if (delaySec > 0) {
      await new Promise((resolve) => setTimeout(resolve, delaySec * 1000));
    }

    try {
      const res = await launchItem(item);
      results.push({ item, result: res });
    } catch (err: any) {
      results.push({
        item,
        result: {
          success: false,
          error: err?.message || 'Failed to launch item',
        },
      });
    }

    // Small non-blocking yield before next item so Windows initiates apps cleanly one after another
    if (i < orderedItems.length - 1 && delaySec === 0) {
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
  }

  return results;
}

export async function launchAllEnabled(
  items: StartupItem[]
): Promise<{ itemId: string; result: LaunchResult }[]> {
  const enabled = items.filter((i) => i.enabled);
  const seqResults = await launchItemsSequentially(enabled);
  return seqResults.map(({ item, result }) => ({ itemId: item.id, result }));
}

export async function closeAllRunning(items: StartupItem[]): Promise<{ closedCount: number }> {
  const appItems = items.filter((i) => i.type === 'application');
  let count = 0;
  for (const item of appItems) {
    await killItemAsync(item.path, item.id, item.name);
    count++;
  }
  return { closedCount: count };
}

export async function testOpenAndClose(
  item: StartupItem,
  delaySeconds: number = 3
): Promise<{ success: boolean; message: string }> {
  const launchRes = await launchItem(item);
  if (!launchRes.success) {
    return { success: false, message: launchRes.error || 'Failed to launch' };
  }
  await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));
  if (item.type === 'application') {
    const pid = activeProcessPids.get(item.id) || activeProcessPids.get(item.path);
    const closeRes = await callRustAsync<{ success: boolean; error?: string }>('closeApplication', {
      appPath: item.path,
      pid,
      displayName: item.name,
    });
    if (closeRes.success) {
      return { success: true, message: `Opened and closed "${item.name}" using Alt+F4!` };
    }
    return { success: true, message: `Opened "${item.name}". Note: ${closeRes.error || 'Closed'}` };
  }
  return { success: true, message: `Opened folder "${item.name}" in File Explorer!` };
}

export function killItem(
  appPath: string,
  itemId?: string,
  displayName?: string
): { success: boolean; error?: string } {
  const pid = (itemId && activeProcessPids.get(itemId)) || activeProcessPids.get(appPath);
  const res = callRustSync<{ success: boolean; error?: string }>('killItem', {
    appPath,
    pid,
    displayName,
  });
  if (itemId) activeProcessPids.delete(itemId);
  activeProcessPids.delete(appPath);
  return res;
}

export async function killItemAsync(
  appPath: string,
  itemId?: string,
  displayName?: string
): Promise<{ success: boolean; error?: string }> {
  const pid = (itemId && activeProcessPids.get(itemId)) || activeProcessPids.get(appPath);
  const res = await callRustAsync<{ success: boolean; error?: string }>('killItem', {
    appPath,
    pid,
    displayName,
  });
  if (itemId) activeProcessPids.delete(itemId);
  activeProcessPids.delete(appPath);
  return res;
}
