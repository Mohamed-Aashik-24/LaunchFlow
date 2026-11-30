// Shared types used by both Electron main process and React renderer

export interface StartupGroup {
  id: string;
  name: string;
  description?: string;
  itemIds: string[];
  itemStates?: Record<string, boolean>;
  color?: string;
  runAtStartup?: boolean;
  isQuick?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StartupItem {
  id: string;
  name: string;
  path: string;
  type: 'application' | 'folder';
  enabled: boolean;
  delay: number;
  arguments: string;
  startMinimized: boolean;
  autoClose?: boolean;
  autoCloseDelay?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  startWithWindows: boolean;
  minimizeToTray: boolean;
  theme: 'dark' | 'light' | 'system';
  notifications: boolean;
  startMinimized: boolean;
  defaultDelay: number;
  launchEnabledOnStart: boolean;
  // Personalization & Customization
  accentColor?: string;
  collapseGroupsByDefault?: boolean;
  compactMode?: boolean;
  customTitle?: string;
}

export interface HistoryEntry {
  id: string;
  itemId: string;
  itemName: string;
  itemType: 'application' | 'folder';
  timestamp: string;
  status: 'success' | 'failed' | 'not_found' | 'access_denied' | 'cancelled';
  errorMessage?: string;
  duration?: number;
}

export interface AppConfig {
  settings: AppSettings;
  startupItems: StartupItem[];
  history: HistoryEntry[];
  groups: StartupGroup[];
}

export type LaunchResult = {
  success: boolean;
  error?: string;
  duration?: number;
};

export type ValidationResult = {
  valid: boolean;
  error?: string;
};

export interface ConfirmWindowOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'danger' | 'primary';
}

// IPC channel names
export const IPC_CHANNELS = {
  // File/Folder dialogs
  SELECT_APPLICATION: 'select-application',
  SELECT_FOLDER: 'select-folder',

  // Startup items CRUD
  GET_STARTUP_ITEMS: 'get-startup-items',
  ADD_STARTUP_ITEM: 'add-startup-item',
  UPDATE_STARTUP_ITEM: 'update-startup-item',
  REMOVE_STARTUP_ITEM: 'remove-startup-item',
  TOGGLE_STARTUP_ITEM: 'toggle-startup-item',

  // Launch operations
  LAUNCH_ITEM: 'launch-item',
  LAUNCH_ALL_ENABLED: 'launch-all-enabled',
  VALIDATE_PATH: 'validate-path',

  // Settings
  GET_SETTINGS: 'get-settings',
  UPDATE_SETTINGS: 'update-settings',

  // History
  GET_HISTORY: 'get-history',
  CLEAR_HISTORY: 'clear-history',

  // System
  OPEN_STARTUP_FOLDER: 'open-startup-folder',
  OPEN_DATA_DIRECTORY: 'open-data-directory',
  EXPORT_CONFIG: 'export-config',
  IMPORT_CONFIG: 'import-config',
  RESET_SETTINGS: 'reset-settings',
  GET_APP_INFO: 'get-app-info',

  // Window controls
  MINIMIZE_TO_TRAY: 'minimize-to-tray',
  MINIMIZE_WINDOW: 'minimize-window',
  MAXIMIZE_WINDOW: 'maximize-window',
  CLOSE_WINDOW: 'close-window',
  EXIT_APP: 'exit-app',
  CLOSE_ITEM: 'close-item',
  CLOSE_ALL_RUNNING: 'close-all-running',
  MINIMIZE_ITEM: 'minimize-item',
  TEST_OPEN_AND_CLOSE: 'test-open-and-close',

  // Groups
  GET_GROUPS: 'get-groups',
  ADD_GROUP: 'add-group',
  UPDATE_GROUP: 'update-group',
  REMOVE_GROUP: 'remove-group',
  ADD_ITEM_TO_GROUP: 'add-item-to-group',
  REMOVE_ITEM_FROM_GROUP: 'remove-item-from-group',
  TOGGLE_GROUP_ITEM: 'toggle-group-item',
  LAUNCH_GROUP: 'launch-group',
  KILL_GROUP: 'kill-group',
  TOGGLE_GROUP_STARTUP: 'toggle-group-startup',
  CREATE_GROUP_DESKTOP_SHORTCUT: 'create-group-desktop-shortcut',

  // Kill process
  KILL_ITEM: 'kill-item',

  // Separate window dialogs
  OPEN_ADD_ITEM_WINDOW: 'open-add-item-window',
  OPEN_GROUP_WINDOW: 'open-group-window',
  OPEN_CONFIRM_WINDOW: 'open-confirm-window',
  CONFIRM_WINDOW_RESPONSE: 'confirm-window-response',
  RESIZE_SUBWINDOW: 'resize-subwindow',
  REORDER_STARTUP_ITEMS: 'reorder-startup-items',
} as const;
