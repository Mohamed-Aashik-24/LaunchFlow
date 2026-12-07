import { shell } from 'electron';
import { StartupItem, LaunchResult } from './types';
import { callRustSync } from './rustBridge';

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

  if (res.pid && itemId) activeProcessPids.set(itemId, res.pid);
  if (res.pid) activeProcessPids.set(appPath, res.pid);
  if (res.pid && res.targetPath) activeProcessPids.set(res.targetPath, res.pid);

  return {
    success: res.success,
    error: res.error,
    duration: res.duration,
  };
}

export async function launchFolder(folderPath: string): Promise<LaunchResult> {
  const startTime = Date.now();
  try {
    const errorMsg = await shell.openPath(folderPath);
    if (errorMsg) {
      return { success: false, error: errorMsg, duration: Date.now() - startTime };
    }
    return { success: true, duration: Date.now() - startTime };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Failed to open folder',
      duration: Date.now() - startTime,
    };
  }
}

export async function launchItem(item: StartupItem): Promise<LaunchResult> {
  if (item.type === 'folder') {
    return await launchFolder(item.path);
  }
  return launchApplication(item.path, item.arguments, item.startMinimized, item.name, item.id);
}

export async function launchAllEnabled(
  items: StartupItem[]
): Promise<{ itemId: string; result: LaunchResult }[]> {
  const enabled = items.filter((i) => i.enabled);
  const results: { itemId: string; result: LaunchResult }[] = [];

  for (const item of enabled) {
    if (item.delay && item.delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, item.delay * 1000));
    }
    const res = await launchItem(item);
    results.push({ itemId: item.id, result: res });
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  return results;
}

export async function closeAllRunning(items: StartupItem[]): Promise<{ closedCount: number }> {
  const appItems = items.filter((i) => i.type === 'application');
  let count = 0;
  for (const item of appItems) {
    killItem(item.path, item.id, item.name);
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
    const closeRes = closeApplication(item.path, pid, item.name);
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
