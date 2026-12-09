import { ipcMain, dialog, shell, app, BrowserWindow } from 'electron';
import * as path from 'path';
import { IPC_CHANNELS, StartupItem, StartupGroup, AppSettings } from './types';
import * as configManager from './configManager';
import * as startupManager from './startupManager';
import * as processManager from './processManager';
import * as fileManager from './fileManager';
import * as historyManager from './historyManager';
import { callRustAsync } from './rustBridge';

/**
 * Register all IPC handlers. Call this once during app initialization.
 */
export function registerIpcHandlers(): void {
  // ── File/Folder dialogs ──────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.SELECT_APPLICATION, async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Application',
        filters: [
          { name: 'Executables (*.exe)', extensions: ['exe'] },
          { name: 'Applications (*.exe, *.bat, *.cmd, *.lnk)', extensions: ['exe', 'bat', 'cmd', 'lnk'] },
          { name: 'All Files', extensions: ['*'] },
        ],
        properties: ['openFile'],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }
      const selectedPath = result.filePaths[0];
      const parsed = path.parse(selectedPath);

      // If a shortcut (.lnk) was selected, resolve to the actual target executable
      let finalPath = selectedPath;
      let finalArgs = '';
      if (parsed.ext.toLowerCase() === '.lnk') {
        const resolved = fileManager.resolveLnkShortcut(selectedPath);
        if (resolved && resolved.targetPath) {
          finalPath = resolved.targetPath;
          finalArgs = resolved.args;
        }
      }

      return {
        path: finalPath,
        name: parsed.name,
        arguments: finalArgs,
      };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.SELECT_FOLDER, async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Folder',
        properties: ['openDirectory'],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return null;
      }
      const selectedPath = result.filePaths[0];
      const name = path.basename(selectedPath) || selectedPath;
      return {
        path: selectedPath,
        name,
      };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  // ── Startup Items CRUD ───────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.GET_STARTUP_ITEMS, async () => {
    try {
      return configManager.getStartupItems();
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.ADD_STARTUP_ITEM, async (_event, item: StartupItem) => {
    try {
      const val = fileManager.validatePath(item.path);
      if (!val.valid) {
        return { error: val.error || 'Invalid file or folder path' };
      }
      const items = configManager.addStartupItem(item);
      // Run shortcut sync asynchronously without blocking the UI
      setImmediate(() => {
        const added = items.find((i) => i.id === item.id || i.path === item.path);
        if (added && added.enabled) {
          startupManager.createStartupShortcut(added);
        }
      });
      return items;
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_STARTUP_ITEM, async (_event, item: StartupItem) => {
    try {
      const items = configManager.updateStartupItem(item);
      // Run shortcut sync asynchronously without blocking the UI
      setImmediate(() => {
        if (item.enabled) {
          startupManager.createStartupShortcut(item);
        } else {
          startupManager.removeStartupShortcut(item);
        }
      });
      return items;
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.REMOVE_STARTUP_ITEM, async (_event, id: string) => {
    try {
      const currentItems = configManager.getStartupItems();
      const itemToRemove = currentItems.find((i) => i.id === id);
      if (itemToRemove) {
        startupManager.removeStartupShortcut(itemToRemove);
      }
      const items = configManager.removeStartupItem(id);
      return items;
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.TOGGLE_STARTUP_ITEM, async (_event, id: string, enabled: boolean) => {
    try {
      const items = configManager.toggleStartupItem(id, enabled);
      // Ultra-fast single item shortcut update in background
      setImmediate(() => {
        const item = items.find((i) => i.id === id);
        if (item) {
          if (enabled) {
            startupManager.createStartupShortcut(item);
          } else {
            startupManager.removeStartupShortcut(item);
          }
        }
      });
      return items;
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.REORDER_STARTUP_ITEMS, async (_event, orderedIds: string[]) => {
    try {
      return configManager.reorderStartupItems(orderedIds);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  // ── Launch operations ────────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.LAUNCH_ITEM, async (_event, id: string) => {
    try {
      const items = await callRustAsync<StartupItem[]>('getStartupItems');
      const item = items.find((i) => i.id === id);
      if (!item) {
        return { error: `Item not found: ${id}` };
      }

      const result = await processManager.launchItem(item);
      await historyManager.recordLaunchAsync(item, result);
      return result;
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LAUNCH_ALL_ENABLED, async () => {
    try {
      const [groups, items] = await Promise.all([
        callRustAsync<StartupGroup[]>('getGroups'),
        callRustAsync<StartupItem[]>('getStartupItems'),
      ]);

      // Deterministic order: groups order -> enabled apps inside each group -> standalone enabled apps
      const orderedQueue = await callRustAsync<StartupItem[]>('getAllLaunchQueue', {
        groups,
        items,
      });

      const seqResults = await processManager.launchItemsSequentially(orderedQueue);

      await historyManager.recordLaunchBatchAsync(
        seqResults.map(({ item, result }) => [item, result])
      );

      return seqResults.map(({ item, result }) => ({
        itemId: item.id,
        result,
      }));
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.VALIDATE_PATH, async (_event, targetPath: string) => {
    try {
      return fileManager.validatePath(targetPath);
    } catch (err: any) {
      return { valid: false, error: err.message };
    }
  });

  // ── Settings ─────────────────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.GET_SETTINGS, async () => {
    try {
      return configManager.getSettings();
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_SETTINGS, async (_event, settings: Partial<AppSettings>) => {
    try {
      const updated = configManager.updateSettings(settings);

      // Sync self-startup setting
      if (settings.startWithWindows !== undefined) {
        if (settings.startWithWindows) {
          startupManager.enableSelfStartup();
        } else {
          startupManager.disableSelfStartup();
        }
      }

      return updated;
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.RESET_SETTINGS, async () => {
    try {
      const settings = configManager.resetSettings();
      startupManager.disableSelfStartup();
      return settings;
    } catch (err: any) {
      return { error: err.message };
    }
  });

  // ── History ──────────────────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.GET_HISTORY, async () => {
    try {
      return historyManager.getHistory();
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.CLEAR_HISTORY, async () => {
    try {
      historyManager.clearHistory();
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  // ── System ───────────────────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.OPEN_STARTUP_FOLDER, async () => {
    try {
      const startupPath = path.join(
        app.getPath('home'),
        'AppData',
        'Roaming',
        'Microsoft',
        'Windows',
        'Start Menu',
        'Programs',
        'Startup'
      );
      await shell.openPath(startupPath);
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.OPEN_DATA_DIRECTORY, async () => {
    try {
      await shell.openPath(app.getPath('userData'));
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.EXPORT_CONFIG, async () => {
    try {
      const result = await dialog.showSaveDialog({
        title: 'Export LaunchFlow Configuration',
        defaultPath: path.join(app.getPath('documents'), 'launchflow-config.json'),
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
      });

      if (result.canceled || !result.filePath) {
        return { cancelled: true };
      }

      configManager.exportConfig(result.filePath);
      return { success: true, path: result.filePath };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_CONFIG, async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Import LaunchFlow Configuration',
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
        properties: ['openFile'],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { cancelled: true };
      }

      const config = configManager.importConfig(result.filePaths[0]);
      startupManager.syncStartupShortcuts(config.startupItems);
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.GET_APP_INFO, async () => {
    try {
      return {
        version: app.getVersion(),
        dataPath: app.getPath('userData'),
      };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  // ── Window controls ──────────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.MINIMIZE_TO_TRAY, async () => {
    try {
      const windows = BrowserWindow.getAllWindows();
      if (windows.length > 0) {
        windows[0].hide();
      }
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.MINIMIZE_WINDOW, async () => {
    try {
      const windows = BrowserWindow.getAllWindows();
      if (windows.length > 0) {
        windows[0].minimize();
      }
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.MAXIMIZE_WINDOW, async () => {
    try {
      const windows = BrowserWindow.getAllWindows();
      if (windows.length > 0) {
        if (windows[0].isMaximized()) {
          windows[0].unmaximize();
        } else {
          windows[0].maximize();
        }
      }
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.CLOSE_WINDOW, async () => {
    try {
      const windows = BrowserWindow.getAllWindows();
      if (windows.length > 0) {
        windows[0].close();
      }
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.EXIT_APP, async () => {
    try {
      app.exit(0);
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.MINIMIZE_ITEM, async (_event, id: string) => {
    try {
      const items = configManager.getStartupItems();
      const item = items.find((i) => i.id === id);
      if (!item) {
        return { error: `Item not found: ${id}` };
      }
      return processManager.minimizeAppWindow(item.path, undefined, item.name);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.CLOSE_ITEM, async (_event, id: string) => {
    try {
      const items = configManager.getStartupItems();
      const item = items.find((i) => i.id === id);
      if (!item) {
        return { error: `Item not found: ${id}` };
      }
      return processManager.closeApplication(item.path, undefined, item.name);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.CLOSE_ALL_RUNNING, async () => {
    try {
      const items = configManager.getStartupItems();
      return await processManager.closeAllRunning(items);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.TEST_OPEN_AND_CLOSE, async (_event, id: string, delaySeconds?: number) => {
    try {
      const items = configManager.getStartupItems();
      const item = items.find((i) => i.id === id);
      if (!item) {
        return { error: `Item not found: ${id}` };
      }
      return await processManager.testOpenAndClose(item, delaySeconds || 3);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  // ── Groups ──────────────────────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.GET_GROUPS, async () => {
    try {
      return configManager.getGroups();
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.ADD_GROUP, async (_event, group: StartupGroup) => {
    try {
      return configManager.addGroup(group);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_GROUP, async (_event, group: StartupGroup) => {
    try {
      return configManager.updateGroup(group);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.REMOVE_GROUP, async (_event, id: string) => {
    try {
      return configManager.removeGroup(id);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.ADD_ITEM_TO_GROUP, async (_event, groupId: string, itemId: string) => {
    try {
      return configManager.addItemToGroup(groupId, itemId);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.REMOVE_ITEM_FROM_GROUP, async (_event, groupId: string, itemId: string) => {
    try {
      return configManager.removeItemFromGroup(groupId, itemId);
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.TOGGLE_GROUP_ITEM,
    async (_event, groupId: string, itemId: string, enabled: boolean) => {
      try {
        return configManager.toggleGroupItem(groupId, itemId, enabled);
      } catch (err: any) {
        return { error: err.message };
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.LAUNCH_GROUP, async (_event, groupId: string) => {
    try {
      const [groups, items] = await Promise.all([
        callRustAsync<StartupGroup[]>('getGroups'),
        callRustAsync<StartupItem[]>('getStartupItems'),
      ]);
      const group = groups.find((g) => g.id === groupId);
      if (!group) {
        return { error: `Group not found: ${groupId}` };
      }

      const groupItems = await callRustAsync<StartupItem[]>('getEnabledGroupItems', {
        group,
        items,
      });
      if (groupItems.length === 0) {
        return { error: 'No enabled items in this group' };
      }

      const seqResults = await processManager.launchItemsSequentially(groupItems);
      await historyManager.recordLaunchBatchAsync(
        seqResults.map(({ item, result }) => [item, result])
      );

      return {
        success: true,
        results: seqResults.map(({ item, result }) => ({
          name: item.name,
          success: result.success,
          error: result.error,
        })),
      };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.KILL_GROUP, async (_event, groupId: string) => {
    try {
      const [groups, items] = await Promise.all([
        callRustAsync<StartupGroup[]>('getGroups'),
        callRustAsync<StartupItem[]>('getStartupItems'),
      ]);
      const group = groups.find((g) => g.id === groupId);
      if (!group) {
        return { error: `Group not found: ${groupId}` };
      }
      const groupItems = items.filter(
        (item) => group.itemIds.includes(item.id) && item.type === 'application'
      );
      for (const item of groupItems) {
        await processManager.killItemAsync(item.path, item.id, item.name);
      }
      return { success: true, count: groupItems.length };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.TOGGLE_GROUP_STARTUP,
    async (_event, groupId: string, runAtStartup: boolean) => {
      try {
        const groups = configManager.toggleGroupStartup(groupId, runAtStartup);
        const group = groups.find((g) => g.id === groupId);
        if (group) {
          if (runAtStartup) {
            startupManager.createGroupStartupShortcut(group);
          } else {
            startupManager.removeGroupStartupShortcut(group);
          }
        }
        return groups;
      } catch (err: any) {
        return { error: err.message };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CREATE_GROUP_DESKTOP_SHORTCUT,
    async (_event, groupId: string) => {
      try {
        const groups = configManager.getGroups();
        const group = groups.find((g) => g.id === groupId);
        if (!group) {
          return { error: `Group not found: ${groupId}` };
        }
        const createdPath = startupManager.createGroupDesktopShortcut(group);
        return { success: true, path: createdPath };
      } catch (err: any) {
        return { error: err.message };
      }
    }
  );

  // ── Kill process ────────────────────────────────────────────────

  ipcMain.handle(IPC_CHANNELS.KILL_ITEM, async (_event, id: string) => {
    try {
      const items = await callRustAsync<StartupItem[]>('getStartupItems');
      const item = items.find((i) => i.id === id);
      if (!item) {
        return { error: `Item not found: ${id}` };
      }
      return await processManager.killItemAsync(item.path, item.id, item.name);
    } catch (err: any) {
      return { error: err.message };
    }
  });
}
