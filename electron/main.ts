import { app, BrowserWindow, shell, ipcMain } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { IPC_CHANNELS, ConfirmWindowOptions } from './types';
import { registerIpcHandlers } from './ipcHandlers';
import { createTray, destroyTray } from './trayManager';
import * as configManager from './configManager';
import * as startupManager from './startupManager';
import * as processManager from './processManager';
import * as historyManager from './historyManager';
import { callRustAsync, callRustSync, warmRustDaemon, shutdownRustDaemon } from './rustBridge';

let mainWindow: BrowserWindow | null = null;
let addItemWindow: BrowserWindow | null = null;
let groupWindow: BrowserWindow | null = null;
let confirmWindow: BrowserWindow | null = null;
const pendingConfirmResolvers = new Map<string, (confirmed: boolean) => void>();
let isQuitting = false;

export function openAddItemWindow(mode: 'application' | 'folder', itemId?: string): void {
  if (addItemWindow && !addItemWindow.isDestroyed()) {
    addItemWindow.focus();
    return;
  }

  const isFolder = mode === 'folder';
  const iconPath = getAppIconPath();
  addItemWindow = new BrowserWindow({
    width: 490,
    height: isFolder ? 425 : 565,
    minWidth: 440,
    minHeight: isFolder ? 340 : 460,
    useContentSize: true,
    center: true, // Always centered on screen
    resizable: true,
    minimizable: true,
    maximizable: true,
    title: itemId
      ? isFolder
        ? 'LaunchFlow – Edit Folder'
        : 'LaunchFlow – Edit Application'
      : isFolder
      ? 'LaunchFlow – Add Folder'
      : 'LaunchFlow – Add Application',
    backgroundColor: '#0B0D12',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const queryParam = `window=add-item&mode=${mode}${itemId ? `&itemId=${itemId}` : ''}`;
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    addItemWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}?${queryParam}`);
  } else if (isDev) {
    addItemWindow.loadURL(`http://localhost:5173?${queryParam}`).catch(() => {
      addItemWindow?.loadFile(path.join(__dirname, '../dist/index.html'), { query: { window: 'add-item', mode, itemId: itemId || '' } });
    });
  } else {
    addItemWindow.loadFile(path.join(__dirname, '../dist/index.html'), { query: { window: 'add-item', mode, itemId: itemId || '' } });
  }

  addItemWindow.on('closed', () => {
    addItemWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('items-updated');
    }
  });
}

export function openGroupWindow(groupId?: string): void {
  if (groupWindow && !groupWindow.isDestroyed()) {
    groupWindow.focus();
    return;
  }

  const iconPath = getAppIconPath();
  groupWindow = new BrowserWindow({
    width: 500,
    height: 550,
    minWidth: 440,
    minHeight: 340,
    useContentSize: true,
    center: true, // Always centered on screen
    resizable: true,
    minimizable: true,
    maximizable: true,
    title: groupId ? 'LaunchFlow – Edit Group' : 'LaunchFlow – Create Group',
    backgroundColor: '#0B0D12',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const queryParam = `window=group${groupId ? `&groupId=${groupId}` : ''}`;
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    groupWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}?${queryParam}`);
  } else if (isDev) {
    groupWindow.loadURL(`http://localhost:5173?${queryParam}`).catch(() => {
      groupWindow?.loadFile(path.join(__dirname, '../dist/index.html'), { query: { window: 'group', groupId: groupId || '' } });
    });
  } else {
    groupWindow.loadFile(path.join(__dirname, '../dist/index.html'), { query: { window: 'group', groupId: groupId || '' } });
  }

  groupWindow.on('closed', () => {
    groupWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('items-updated');
      mainWindow.webContents.send('groups-updated');
    }
  });
}

export function openConfirmWindow(options: ConfirmWindowOptions): Promise<boolean> {
  if (confirmWindow && !confirmWindow.isDestroyed()) {
    confirmWindow.close();
  }

  return new Promise((resolve) => {
    const requestId = `confirm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    pendingConfirmResolvers.set(requestId, resolve);

    const iconPath = getAppIconPath();
    confirmWindow = new BrowserWindow({
      width: 400,
      height: 185,
      useContentSize: true,
      center: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      frame: false,
      skipTaskbar: true,
      modal: Boolean(mainWindow && !mainWindow.isDestroyed()),
      parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
      backgroundColor: '#0B0D12',
      icon: iconPath,
      autoHideMenuBar: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    const queryObj: Record<string, string> = {
      window: 'confirm',
      requestId,
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel || 'Confirm',
      cancelLabel: options.cancelLabel || 'Cancel',
      confirmVariant: options.confirmVariant || 'primary',
    };
    const queryParam = new URLSearchParams(queryObj).toString();
    const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

    if (isDev && process.env.VITE_DEV_SERVER_URL) {
      confirmWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}?${queryParam}`);
    } else if (isDev) {
      confirmWindow.loadURL(`http://localhost:5173?${queryParam}`).catch(() => {
        confirmWindow?.loadFile(path.join(__dirname, '../dist/index.html'), { query: queryObj });
      });
    } else {
      confirmWindow.loadFile(path.join(__dirname, '../dist/index.html'), { query: queryObj });
    }

    confirmWindow.once('ready-to-show', () => {
      if (confirmWindow && !confirmWindow.isDestroyed()) {
        confirmWindow.show();
        confirmWindow.focus();
      }
    });

    confirmWindow.on('closed', () => {
      confirmWindow = null;
      const resolver = pendingConfirmResolvers.get(requestId);
      if (resolver) {
        pendingConfirmResolvers.delete(requestId);
        resolver(false);
      }
    });
  });
}

function getTargetGroupId(argv: string[], additionalData?: unknown): string | null {
  const additionalArgv =
    additionalData &&
    typeof additionalData === 'object' &&
    'argv' in additionalData &&
    Array.isArray((additionalData as { argv?: unknown }).argv)
      ? (additionalData as { argv: string[] }).argv
      : undefined;

  return callRustSync<string | null>('getTargetGroupId', {
    argv,
    additionalArgv,
  });
}

async function executeGroupLaunch(targetGroupId: string): Promise<void> {
  const [groups, items] = await Promise.all([
    callRustAsync<ReturnType<typeof configManager.getGroups>>('getGroups'),
    callRustAsync<ReturnType<typeof configManager.getStartupItems>>('getStartupItems'),
  ]);
  const group = groups.find(
    (g) => g.id === targetGroupId || g.name.toLowerCase() === targetGroupId.toLowerCase()
  );
  if (!group) {
    console.error(`Group not found for execution: ${targetGroupId}`);
    return;
  }

  const groupItems = await callRustAsync<typeof items>('getEnabledGroupItems', { group, items });
  const seqResults = await processManager.launchItemsSequentially(groupItems);
  await historyManager.recordLaunchBatchAsync(
    seqResults.map(({ item, result }) => [item, result])
  );

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('items-updated');
  }
}

// Ensure single instance (pass original un-reordered process.argv via additionalData)
const gotTheLock = app.requestSingleInstanceLock({ argv: process.argv });

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine, _workingDirectory, additionalData) => {
    const targetGroupId = getTargetGroupId(commandLine, additionalData);
    if (targetGroupId) {
      // Minimize LaunchFlow window if visible so launched apps stay in focus
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
          mainWindow.minimize();
        }
      }
      executeGroupLaunch(targetGroupId);
      return;
    }

    // Someone tried to run a second instance normally, focus our window instead
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    // Pre-warm persistent Rust daemon so launches and IPC have ~0.3ms latency
    warmRustDaemon();

    // Register all IPC handlers
    registerIpcHandlers();

    ipcMain.handle(IPC_CHANNELS.OPEN_ADD_ITEM_WINDOW, async (_event, mode: 'application' | 'folder', itemId?: string) => {
      openAddItemWindow(mode, itemId);
      return { success: true };
    });

    ipcMain.handle(IPC_CHANNELS.OPEN_GROUP_WINDOW, async (_event, groupId?: string) => {
      openGroupWindow(groupId);
      return { success: true };
    });

    ipcMain.handle(IPC_CHANNELS.OPEN_CONFIRM_WINDOW, async (_event, options: ConfirmWindowOptions) => {
      return openConfirmWindow(options);
    });

    ipcMain.handle(IPC_CHANNELS.CONFIRM_WINDOW_RESPONSE, async (event, requestId: string, confirmed: boolean) => {
      const resolver = pendingConfirmResolvers.get(requestId);
      if (resolver) {
        pendingConfirmResolvers.delete(requestId);
        resolver(Boolean(confirmed));
      }
      const senderWin = BrowserWindow.fromWebContents(event.sender);
      if (senderWin && !senderWin.isDestroyed() && senderWin !== mainWindow) {
        senderWin.close();
      }
    });

    ipcMain.handle(IPC_CHANNELS.RESIZE_SUBWINDOW, async (event, height: number) => {
      const senderWin = BrowserWindow.fromWebContents(event.sender);
      if (!senderWin || senderWin.isDestroyed() || senderWin === mainWindow) return;
      const [width] = senderWin.getContentSize();
      const clampedHeight = Math.max(140, Math.min(760, Math.ceil(height)));
      const wasResizable = senderWin.isResizable();
      if (!wasResizable) senderWin.setResizable(true);
      senderWin.setContentSize(width, clampedHeight);
      if (!wasResizable) senderWin.setResizable(false);
      if (senderWin === confirmWindow) {
        senderWin.center();
      }
    });

    // Check startup or group launch flags
    const targetGroupId = getTargetGroupId(process.argv);
    const isStartupLaunch = process.argv.includes('--launch-startup');
    const settings = configManager.getSettings();

    // If launched via Windows startup, handle startup launch in exact group -> item enabled order
    if (isStartupLaunch) {
      setImmediate(async () => {
        const [groups, items] = await Promise.all([
          callRustAsync<ReturnType<typeof configManager.getGroups>>('getGroups'),
          callRustAsync<ReturnType<typeof configManager.getStartupItems>>('getStartupItems'),
        ]);
        const orderedQueue = await callRustAsync<typeof items>('getAllLaunchQueue', {
          groups,
          items,
        });
        const seqResults = await processManager.launchItemsSequentially(orderedQueue);
        await historyManager.recordLaunchBatchAsync(
          seqResults.map(({ item, result }) => [item, result])
        );
      });
    }

    // If launched to trigger a specific group
    if (targetGroupId) {
      setImmediate(() => {
        executeGroupLaunch(targetGroupId);
      });
    }

    createWindow();

    // Sync startup shortcuts asynchronously in the background via persistent Rust daemon (never blocks UI)
    setImmediate(async () => {
      try {
        const [items, groups] = await Promise.all([
          callRustAsync<ReturnType<typeof configManager.getStartupItems>>('getStartupItems'),
          callRustAsync<ReturnType<typeof configManager.getGroups>>('getGroups'),
        ]);
        await startupManager.syncStartupShortcutsAsync(items);
        await startupManager.syncGroupStartupShortcutsAsync(groups);

        if (settings.startWithWindows) {
          startupManager.enableSelfStartup();
        }
      } catch (err) {
        console.error('Background shortcut sync failed:', err);
      }
    });
  });
}

function getAppIconPath(): string {
  const isWin = process.platform === 'win32';
  const iconName = isWin ? 'icon.ico' : 'icon.png';
  const candidates = [
    path.join(__dirname, '..', 'public', iconName),
    path.join(__dirname, '..', 'dist', iconName),
    path.join(app.getAppPath(), 'public', iconName),
    path.join(app.getAppPath(), 'dist', iconName),
    path.join(__dirname, '..', 'public', 'icon.png'),
    path.join(app.getAppPath(), 'public', 'icon.png'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return path.join(app.getAppPath(), 'public', 'icon.png');
}

function attachZoomShortcuts(win: BrowserWindow): void {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (!(input.control || input.meta) || input.alt) return;

    const key = input.key;
    const code = input.code;
    const current = win.webContents.getZoomLevel();

    if (key === '=' || key === '+' || code === 'NumpadAdd') {
      event.preventDefault();
      win.webContents.setZoomLevel(Math.min(4, Math.round((current + 0.5) * 10) / 10));
    } else if (key === '-' || key === '_' || code === 'NumpadSubtract') {
      event.preventDefault();
      win.webContents.setZoomLevel(Math.max(-4, Math.round((current - 0.5) * 10) / 10));
    } else if (key === '0' || code === 'Numpad0') {
      event.preventDefault();
      win.webContents.setZoomLevel(0);
    }
  });
}

function createWindow(): void {
  const iconPath = getAppIconPath();

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 720,
    minHeight: 500,
    title: 'LaunchFlow – Intelligent Windows Startup Manager',
    backgroundColor: '#0B0D12',
    icon: iconPath,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  attachZoomShortcuts(mainWindow);

  // Create system tray
  createTray(mainWindow);

  // Load renderer
  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev) {
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      mainWindow?.loadFile(path.join(__dirname, '../dist/index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    const isStartupLaunch = process.argv.includes('--launch-startup');
    const isGroupLaunch = Boolean(getTargetGroupId(process.argv));
    const settings = configManager.getSettings();
    if (isGroupLaunch) {
      if (settings.minimizeToTray) {
        mainWindow?.hide();
      } else {
        mainWindow?.showInactive();
        mainWindow?.minimize();
      }
    } else if (!isStartupLaunch || !settings.startMinimized) {
      mainWindow?.show();
    }
  });

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Handle close event: when user closes the app, cleanly terminate and do not run in background
  mainWindow.on('close', (event) => {
    const settings = configManager.getSettings();
    if (!isQuitting && settings.minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    } else {
      isQuitting = true;
      destroyTray();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    destroyTray();
    app.quit();
  });
}

// Before quit hook
app.on('before-quit', () => {
  isQuitting = true;
  destroyTray();
  shutdownRustDaemon();
});

app.on('window-all-closed', () => {
  const settings = configManager.getSettings();
  if (isQuitting || !settings.minimizeToTray || process.platform !== 'win32') {
    destroyTray();
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  } else {
    mainWindow.show();
  }
});
