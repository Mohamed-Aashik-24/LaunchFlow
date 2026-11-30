import type { AppSettings, ConfirmWindowOptions, HistoryEntry, StartupGroup, StartupItem } from '../types';

type MockConfirmRequest = ConfirmWindowOptions & { resolve: (confirmed: boolean) => void };
const mockConfirmListeners = new Set<(req: MockConfirmRequest) => void>();

export function subscribeMockConfirm(cb: (req: MockConfirmRequest) => void): () => void {
  mockConfirmListeners.add(cb);
  return () => {
    mockConfirmListeners.delete(cb);
  };
}

const now = new Date().toISOString();

let mockItems: StartupItem[] = [
  {
    id: 'item_fenn',
    name: 'Fenn Dynamic Island',
    path: 'D:\\Customization\\Fenn\\fenn.exe',
    type: 'application',
    enabled: true,
    delay: 0,
    arguments: '',
    startMinimized: false,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'item_windhawk',
    name: 'Windhawk',
    path: 'C:\\Program Files\\Windhawk\\windhawk.exe',
    type: 'application',
    enabled: true,
    delay: 5,
    arguments: '-tray-only',
    startMinimized: true,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'item_vscode',
    name: 'Visual Studio Code',
    path: 'C:\\Users\\Demo\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
    type: 'application',
    enabled: true,
    delay: 0,
    arguments: '',
    startMinimized: false,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'item_terminal',
    name: 'Windows Terminal',
    path: 'C:\\Users\\Demo\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe',
    type: 'application',
    enabled: false,
    delay: 10,
    arguments: '--maximized',
    startMinimized: false,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'item_onedrive',
    name: 'Projects Workspace',
    path: 'D:\\OneDrive\\Projects\\Automation\\Startup',
    type: 'folder',
    enabled: true,
    delay: 0,
    arguments: '',
    startMinimized: false,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'item_downloads',
    name: 'Downloads',
    path: 'C:\\Users\\Demo\\Downloads',
    type: 'folder',
    enabled: false,
    delay: 0,
    arguments: '',
    startMinimized: false,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'item_spotify',
    name: 'Spotify',
    path: 'C:\\Users\\Demo\\AppData\\Roaming\\Spotify\\Spotify.exe',
    type: 'application',
    enabled: true,
    delay: 15,
    arguments: '--minimized',
    startMinimized: true,
    createdAt: now,
    updatedAt: now,
  },
];

let mockGroups: StartupGroup[] = [
  {
    id: 'grp_customisation',
    name: 'Customisation',
    description: 'Desktop HUD, Windhawk mods, and workspace utilities',
    itemIds: ['item_fenn', 'item_windhawk', 'item_onedrive'],
    color: '#F43F5E',
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'grp_dev',
    name: 'Dev Environment',
    description: 'Code editor and shell workspace',
    itemIds: ['item_vscode', 'item_terminal', 'item_downloads'],
    color: '#7C5CFC',
    createdAt: now,
    updatedAt: now,
  },
];

const DEFAULT_MOCK_SETTINGS: AppSettings = {
  startWithWindows: false,
  minimizeToTray: true,
  theme: 'dark',
  notifications: true,
  startMinimized: false,
  defaultDelay: 0,
  launchEnabledOnStart: false,
  accentColor: '#7C5CFC',
  collapseGroupsByDefault: true,
  compactMode: false,
  customTitle: 'Startup Manager',
};

let mockSettings: AppSettings = { ...DEFAULT_MOCK_SETTINGS };

let mockHistory: HistoryEntry[] = [
  {
    id: 'hist_1',
    itemId: 'item_fenn',
    itemName: 'Fenn Dynamic Island',
    itemType: 'application',
    timestamp: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    status: 'success',
    duration: 145,
  },
  {
    id: 'hist_2',
    itemId: 'item_onedrive',
    itemName: 'Projects Workspace',
    itemType: 'folder',
    timestamp: new Date(Date.now() - 1000 * 60 * 11).toISOString(),
    status: 'success',
    duration: 62,
  },
  {
    id: 'hist_3',
    itemId: 'item_terminal',
    itemName: 'Windows Terminal',
    itemType: 'application',
    timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    status: 'not_found',
    errorMessage: 'Executable path was temporarily unreachable',
  },
];

const itemsListeners = new Set<() => void>();
const groupsListeners = new Set<() => void>();
const navigateListeners = new Set<(route: string) => void>();

function logCall(name: string, ...args: unknown[]): void {
  console.info(`[mockLaunchflow] ${name}`, ...args);
  const w = window as unknown as { __mockCalls?: Array<{ method: string; args: unknown[] }> };
  if (!w.__mockCalls) {
    w.__mockCalls = [];
  }
  w.__mockCalls.push({ method: name, args });
}

export function installMockLaunchflow(): void {
  if (typeof window === 'undefined' || window.launchflow) {
    return;
  }

  console.info('[mockLaunchflow] Installing browser dev mock for window.launchflow');

  const api: LaunchFlowAPI = {
    selectApplication: async () => {
      logCall('selectApplication');
      return { path: 'C:\\Windows\\System32\\notepad.exe', name: 'Notepad' };
    },
    selectFolder: async () => {
      logCall('selectFolder');
      return { path: 'C:\\Users\\Demo\\Documents', name: 'Documents' };
    },
    getStartupItems: async () => {
      logCall('getStartupItems');
      return [...mockItems];
    },
    addStartupItem: async (item) => {
      logCall('addStartupItem', item);
      const created: StartupItem = {
        id: item.id || `item_${Date.now()}`,
        name: item.name,
        path: item.path,
        type: item.type,
        enabled: item.enabled ?? true,
        delay: item.delay ?? 0,
        arguments: item.arguments ?? '',
        startMinimized: item.startMinimized ?? false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      mockItems = [...mockItems, created];
      itemsListeners.forEach((cb) => cb());
      return [...mockItems];
    },
    updateStartupItem: async (item) => {
      logCall('updateStartupItem', item);
      mockItems = mockItems.map((it) => (it.id === item.id ? { ...item, updatedAt: new Date().toISOString() } : it));
      itemsListeners.forEach((cb) => cb());
      return [...mockItems];
    },
    removeStartupItem: async (id) => {
      logCall('removeStartupItem', id);
      mockItems = mockItems.filter((it) => it.id !== id);
      mockGroups = mockGroups.map((g) => ({
        ...g,
        itemIds: g.itemIds.filter((itemId) => itemId !== id),
      }));
      itemsListeners.forEach((cb) => cb());
      groupsListeners.forEach((cb) => cb());
      return [...mockItems];
    },
    toggleStartupItem: async (id, enabled) => {
      logCall('toggleStartupItem', id, enabled);
      mockItems = mockItems.map((it) => (it.id === id ? { ...it, enabled } : it));
      return [...mockItems];
    },
    reorderStartupItems: async (orderedIds) => {
      logCall('reorderStartupItems', orderedIds);
      const idMap = new Map(mockItems.map((i) => [i.id, i]));
      const nextList: StartupItem[] = [];
      for (const id of orderedIds) {
        const item = idMap.get(id);
        if (item) {
          nextList.push(item);
          idMap.delete(id);
        }
      }
      for (const item of idMap.values()) {
        nextList.push(item);
      }
      mockItems = nextList;
      itemsListeners.forEach((cb) => cb());
      return [...mockItems];
    },
    launchItem: async (id) => {
      logCall('launchItem', id);
      return { success: true, duration: 85 };
    },
    launchAllEnabled: async () => {
      logCall('launchAllEnabled');
      return mockItems.filter((i) => i.enabled).map((i) => ({ itemId: i.id, result: { success: true } }));
    },
    validatePath: async (targetPath) => {
      logCall('validatePath', targetPath);
      return targetPath.trim().length > 0
        ? { valid: true }
        : { valid: false, error: 'Path cannot be empty' };
    },
    getSettings: async () => {
      logCall('getSettings');
      return { ...mockSettings };
    },
    updateSettings: async (partial) => {
      logCall('updateSettings', partial);
      mockSettings = { ...mockSettings, ...partial };
      return { ...mockSettings };
    },
    resetSettings: async () => {
      logCall('resetSettings');
      mockSettings = { ...DEFAULT_MOCK_SETTINGS };
      return { ...mockSettings };
    },
    getHistory: async () => {
      logCall('getHistory');
      return [...mockHistory];
    },
    clearHistory: async () => {
      logCall('clearHistory');
      mockHistory = [];
    },
    openStartupFolder: async () => {
      logCall('openStartupFolder');
    },
    openDataDirectory: async () => {
      logCall('openDataDirectory');
    },
    exportConfig: async () => {
      logCall('exportConfig');
      return { success: true, path: 'C:\\Users\\Demo\\Documents\\launchflow-config.json' };
    },
    importConfig: async () => {
      logCall('importConfig');
      return { success: true };
    },
    getAppInfo: async () => {
      logCall('getAppInfo');
      return { version: '1.0.0', dataPath: 'C:\\Users\\Demo\\AppData\\Roaming\\LaunchFlow' };
    },
    minimizeToTray: async () => {
      logCall('minimizeToTray');
    },
    minimizeWindow: async () => {
      logCall('minimizeWindow');
    },
    maximizeWindow: async () => {
      logCall('maximizeWindow');
    },
    closeWindow: async () => {
      logCall('closeWindow');
    },
    exitApp: async () => {
      logCall('exitApp');
    },
    minimizeItem: async (id) => {
      logCall('minimizeItem', id);
      return { success: true };
    },
    closeItem: async (id) => {
      logCall('closeItem', id);
      return { success: true };
    },
    closeAllRunning: async () => {
      logCall('closeAllRunning');
      return { closedCount: mockItems.filter((i) => i.type === 'application' && i.enabled).length };
    },
    testOpenAndClose: async (id, delaySeconds) => {
      logCall('testOpenAndClose', id, delaySeconds);
      return { success: true, message: 'Mock open and close completed' };
    },
    getGroups: async () => {
      logCall('getGroups');
      return [...mockGroups];
    },
    addGroup: async (group) => {
      logCall('addGroup', group);
      mockGroups = [...mockGroups, group];
      groupsListeners.forEach((cb) => cb());
      return [...mockGroups];
    },
    updateGroup: async (group) => {
      logCall('updateGroup', group);
      mockGroups = mockGroups.map((g) => (g.id === group.id ? group : g));
      groupsListeners.forEach((cb) => cb());
      return [...mockGroups];
    },
    removeGroup: async (id) => {
      logCall('removeGroup', id);
      mockGroups = mockGroups.filter((g) => g.id !== id);
      groupsListeners.forEach((cb) => cb());
      return [...mockGroups];
    },
    addItemToGroup: async (groupId, itemId) => {
      logCall('addItemToGroup', groupId, itemId);
      const targetItem = mockItems.find((i) => i.id === itemId);
      mockGroups = mockGroups.map((g) =>
        g.id === groupId && !g.itemIds.includes(itemId)
          ? {
              ...g,
              itemIds: [...g.itemIds, itemId],
              itemStates: {
                ...(g.itemStates || {}),
                [itemId]: targetItem ? targetItem.enabled : true,
              },
              updatedAt: new Date().toISOString(),
            }
          : g
      );
      return [...mockGroups];
    },
    removeItemFromGroup: async (groupId, itemId) => {
      logCall('removeItemFromGroup', groupId, itemId);
      mockGroups = mockGroups.map((g) => {
        if (g.id !== groupId) return g;
        const nextStates = g.itemStates ? { ...g.itemStates } : undefined;
        if (nextStates) delete nextStates[itemId];
        return {
          ...g,
          itemIds: g.itemIds.filter((id) => id !== itemId),
          itemStates: nextStates,
          updatedAt: new Date().toISOString(),
        };
      });
      return [...mockGroups];
    },
    toggleGroupItem: async (groupId, itemId, enabled) => {
      logCall('toggleGroupItem', groupId, itemId, enabled);
      mockGroups = mockGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              itemStates: { ...(g.itemStates || {}), [itemId]: enabled },
              updatedAt: new Date().toISOString(),
            }
          : g
      );
      return [...mockGroups];
    },
    launchGroup: async (id) => {
      logCall('launchGroup', id);
      return { success: true, results: [] };
    },
    killGroup: async (id) => {
      logCall('killGroup', id);
      return { success: true, count: 2 };
    },
    toggleGroupStartup: async (groupId, runAtStartup) => {
      logCall('toggleGroupStartup', groupId, runAtStartup);
      mockGroups = mockGroups.map((g) => (g.id === groupId ? { ...g, runAtStartup } : g));
      groupsListeners.forEach((cb) => cb());
      return [...mockGroups];
    },
    createGroupDesktopShortcut: async (groupId) => {
      logCall('createGroupDesktopShortcut', groupId);
      return { success: true, path: `C:\\Users\\Desktop\\LaunchFlow_Group.lnk` };
    },
    openAddItemWindow: async (mode, itemId) => {
      logCall('openAddItemWindow', mode, itemId);
      return { success: true };
    },
    openGroupWindow: async (groupId) => {
      logCall('openGroupWindow', groupId);
      return { success: true };
    },
    openConfirmWindow: async (options) => {
      logCall('openConfirmWindow', options);
      if (mockConfirmListeners.size > 0) {
        return new Promise<boolean>((resolve) => {
          mockConfirmListeners.forEach((cb) => cb({ ...options, resolve }));
        });
      }
      return window.confirm(`${options.title}\n\n${options.message}`);
    },
    respondConfirmWindow: async (requestId, confirmed) => {
      logCall('respondConfirmWindow', requestId, confirmed);
    },
    resizeSubwindow: async (height) => {
      logCall('resizeSubwindow', height);
    },
    killItem: async (id) => {
      logCall('killItem', id);
      return { success: true };
    },
    onNavigate: (cb) => {
      navigateListeners.add(cb);
    },
    onItemsUpdated: (cb) => {
      itemsListeners.add(cb);
    },
    onGroupsUpdated: (cb) => {
      groupsListeners.add(cb);
    },
  };

  window.launchflow = api;
}
