import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS, StartupItem, StartupGroup, AppSettings, ConfirmWindowOptions } from './types';

/**
 * Preload script — exposes a safe `window.launchflow` API to the renderer
 * via contextBridge. All methods return Promises resolved through ipcRenderer.invoke.
 */
contextBridge.exposeInMainWorld('launchflow', {
  // ── File/Folder dialogs ──────────────────────────────────────
  selectApplication: (): Promise<{ path: string; name: string } | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.SELECT_APPLICATION),

  selectFolder: (): Promise<{ path: string; name: string } | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.SELECT_FOLDER),

  // ── Startup Items CRUD ───────────────────────────────────────
  getStartupItems: (): Promise<StartupItem[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_STARTUP_ITEMS),

  addStartupItem: (item: StartupItem): Promise<StartupItem[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.ADD_STARTUP_ITEM, item),

  updateStartupItem: (item: StartupItem): Promise<StartupItem[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_STARTUP_ITEM, item),

  removeStartupItem: (id: string): Promise<StartupItem[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.REMOVE_STARTUP_ITEM, id),

  toggleStartupItem: (id: string, enabled: boolean): Promise<StartupItem[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_STARTUP_ITEM, id, enabled),

  reorderStartupItems: (orderedIds: string[]): Promise<StartupItem[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.REORDER_STARTUP_ITEMS, orderedIds),

  // ── Launch operations ────────────────────────────────────────
  launchItem: (id: string): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.LAUNCH_ITEM, id),

  launchAllEnabled: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.LAUNCH_ALL_ENABLED),

  validatePath: (path: string): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.VALIDATE_PATH, path),

  // ── Settings ─────────────────────────────────────────────────
  getSettings: (): Promise<AppSettings> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_SETTINGS),

  updateSettings: (settings: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SETTINGS, settings),

  resetSettings: (): Promise<AppSettings> =>
    ipcRenderer.invoke(IPC_CHANNELS.RESET_SETTINGS),

  // ── History ──────────────────────────────────────────────────
  getHistory: (): Promise<any[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_HISTORY),

  clearHistory: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.CLEAR_HISTORY),

  // ── System ───────────────────────────────────────────────────
  openStartupFolder: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_STARTUP_FOLDER),

  openDataDirectory: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_DATA_DIRECTORY),

  exportConfig: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_CONFIG),

  importConfig: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.IMPORT_CONFIG),

  getAppInfo: (): Promise<{ version: string; dataPath: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_APP_INFO),

  // ── Window controls ──────────────────────────────────────────
  minimizeToTray: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.MINIMIZE_TO_TRAY),

  minimizeWindow: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.MINIMIZE_WINDOW),

  maximizeWindow: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.MAXIMIZE_WINDOW),

  closeWindow: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOSE_WINDOW),

  exitApp: (): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.EXIT_APP),

  minimizeItem: (id: string): Promise<{ success: boolean; output?: string; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.MINIMIZE_ITEM, id),

  closeItem: (id: string): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOSE_ITEM, id),

  closeAllRunning: (): Promise<{ closedCount: number } | { error: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOSE_ALL_RUNNING),

  testOpenAndClose: (id: string, delaySeconds?: number): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.TEST_OPEN_AND_CLOSE, id, delaySeconds),

  // ── Groups ──────────────────────────────────────────────────────
  getGroups: (): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_GROUPS),

  addGroup: (group: StartupGroup): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.ADD_GROUP, group),

  updateGroup: (group: StartupGroup): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GROUP, group),

  removeGroup: (id: string): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.REMOVE_GROUP, id),

  addItemToGroup: (groupId: string, itemId: string): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.ADD_ITEM_TO_GROUP, groupId, itemId),

  removeItemFromGroup: (groupId: string, itemId: string): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.REMOVE_ITEM_FROM_GROUP, groupId, itemId),

  toggleGroupItem: (groupId: string, itemId: string, enabled: boolean): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_GROUP_ITEM, groupId, itemId, enabled),

  launchGroup: (id: string): Promise<any> =>
    ipcRenderer.invoke(IPC_CHANNELS.LAUNCH_GROUP, id),

  killGroup: (id: string): Promise<{ success: boolean; count?: number; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.KILL_GROUP, id),

  toggleGroupStartup: (groupId: string, runAtStartup: boolean): Promise<StartupGroup[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_GROUP_STARTUP, groupId, runAtStartup),

  createGroupDesktopShortcut: (groupId: string): Promise<{ success: boolean; path?: string; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.CREATE_GROUP_DESKTOP_SHORTCUT, groupId),

  openAddItemWindow: (mode: 'application' | 'folder', itemId?: string): Promise<{ success: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_ADD_ITEM_WINDOW, mode, itemId),

  openGroupWindow: (groupId?: string): Promise<{ success: boolean }> =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_GROUP_WINDOW, groupId),

  openConfirmWindow: (options: ConfirmWindowOptions): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_CONFIRM_WINDOW, options),

  respondConfirmWindow: (requestId: string, confirmed: boolean): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.CONFIRM_WINDOW_RESPONSE, requestId, confirmed),

  resizeSubwindow: (height: number): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.RESIZE_SUBWINDOW, height),

  // ── Kill process ────────────────────────────────────────────────
  killItem: (id: string): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke(IPC_CHANNELS.KILL_ITEM, id),

  // ── Event listeners (main → renderer) ────────────────────────
  onNavigate: (callback: (route: string) => void): void => {
    ipcRenderer.on('navigate', (_event, route: string) => callback(route));
  },

  onItemsUpdated: (callback: () => void): void => {
    ipcRenderer.on('items-updated', () => callback());
  },

  onGroupsUpdated: (callback: () => void): void => {
    ipcRenderer.on('groups-updated', () => callback());
  },
});
