/// <reference types="vite/client" />

interface LaunchFlowAPI {
  selectApplication: () => Promise<{ path: string; name: string } | null>;
  selectFolder: () => Promise<{ path: string; name: string } | null>;
  getStartupItems: () => Promise<import('./types').StartupItem[]>;
  addStartupItem: (item: Partial<import('./types').StartupItem> & { name: string; path: string; type: 'application' | 'folder' }) => Promise<import('./types').StartupItem[] | { error: string }>;
  updateStartupItem: (item: import('./types').StartupItem) => Promise<import('./types').StartupItem[] | { error: string }>;
  removeStartupItem: (id: string) => Promise<import('./types').StartupItem[] | { error: string }>;
  toggleStartupItem: (id: string, enabled: boolean) => Promise<import('./types').StartupItem[] | { error: string }>;
  reorderStartupItems: (orderedIds: string[]) => Promise<import('./types').StartupItem[] | { error: string }>;
  launchItem: (id: string) => Promise<import('./types').LaunchResult>;
  launchAllEnabled: () => Promise<any>;
  validatePath: (path: string) => Promise<import('./types').ValidationResult>;
  getSettings: () => Promise<import('./types').AppSettings>;
  updateSettings: (settings: Partial<import('./types').AppSettings>) => Promise<import('./types').AppSettings>;
  resetSettings: () => Promise<import('./types').AppSettings>;
  getHistory: () => Promise<import('./types').HistoryEntry[]>;
  clearHistory: () => Promise<void>;
  openStartupFolder: () => Promise<void>;
  openDataDirectory: () => Promise<void>;
  exportConfig: () => Promise<{ success?: boolean; path?: string; cancelled?: boolean; error?: string }>;
  importConfig: () => Promise<{ success?: boolean; cancelled?: boolean; error?: string }>;
  getAppInfo: () => Promise<{ version: string; dataPath: string }>;
  minimizeToTray: () => Promise<void>;
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<void>;
  closeWindow: () => Promise<void>;
  exitApp: () => Promise<void>;
  minimizeItem: (id: string) => Promise<{ success: boolean; output?: string; error?: string }>;
  closeItem: (id: string) => Promise<{ success: boolean; error?: string }>;
  closeAllRunning: () => Promise<{ closedCount: number } | { error: string }>;
  testOpenAndClose: (id: string, delaySeconds?: number) => Promise<{ success: boolean; message: string }>;
  // Groups
  getGroups: () => Promise<import('./types').StartupGroup[]>;
  addGroup: (group: import('./types').StartupGroup) => Promise<import('./types').StartupGroup[]>;
  updateGroup: (group: import('./types').StartupGroup) => Promise<import('./types').StartupGroup[]>;
  removeGroup: (id: string) => Promise<import('./types').StartupGroup[]>;
  addItemToGroup: (groupId: string, itemId: string) => Promise<import('./types').StartupGroup[]>;
  removeItemFromGroup: (groupId: string, itemId: string) => Promise<import('./types').StartupGroup[]>;
  toggleGroupItem: (groupId: string, itemId: string, enabled: boolean) => Promise<import('./types').StartupGroup[]>;
  launchGroup: (id: string) => Promise<any>;
  killGroup: (id: string) => Promise<{ success: boolean; count?: number; error?: string }>;
  toggleGroupStartup: (groupId: string, runAtStartup: boolean) => Promise<import('./types').StartupGroup[]>;
  createGroupDesktopShortcut: (groupId: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  openAddItemWindow: (mode: 'application' | 'folder', itemId?: string) => Promise<{ success: boolean }>;
  openGroupWindow: (groupId?: string) => Promise<{ success: boolean }>;
  openConfirmWindow: (options: import('./types').ConfirmWindowOptions) => Promise<boolean>;
  respondConfirmWindow: (requestId: string, confirmed: boolean) => Promise<void>;
  resizeSubwindow: (height: number) => Promise<void>;
  // Kill process
  killItem: (id: string) => Promise<{ success: boolean; error?: string }>;
  onNavigate?: (callback: (route: string) => void) => void;
  onItemsUpdated?: (callback: () => void) => void;
  onGroupsUpdated?: (callback: () => void) => void;
}

interface Window {
  launchflow: LaunchFlowAPI;
}
