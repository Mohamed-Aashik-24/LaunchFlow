import { Tray, Menu, nativeImage, BrowserWindow, app, NativeImage } from 'electron';
import * as path from 'path';
import * as configManager from './configManager';
import * as processManager from './processManager';
import * as historyManager from './historyManager';

let tray: Tray | null = null;

/**
 * Get the tray icon. Tries to load from the public/resources directory,
 * falls back to a 16x16 empty nativeImage if not found.
 */
function getTrayIcon(): NativeImage {
  const possiblePaths = [
    path.join(app.getAppPath(), 'public', 'icon.ico'),
    path.join(__dirname, '..', 'public', 'icon.ico'),
    path.join(app.getAppPath(), 'public', 'icon.png'),
    path.join(app.getAppPath(), 'dist', 'icon.png'),
    path.join(__dirname, '..', 'public', 'icon.png'),
    path.join(__dirname, '..', 'dist', 'icon.png'),
  ];

  for (const iconPath of possiblePaths) {
    try {
      const img = nativeImage.createFromPath(iconPath);
      if (!img.isEmpty()) {
        return img.resize({ width: 16, height: 16 });
      }
    } catch {
      // Try next path
    }
  }

  // Fallback: create a small coloured icon programmatically
  return nativeImage.createEmpty();
}

/**
 * Build the context menu for the tray icon.
 */
function buildContextMenu(mainWindow: BrowserWindow | null): Menu {
  return Menu.buildFromTemplate([
    {
      label: 'Open LaunchFlow',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Launch All Enabled',
      click: async () => {
        const items = configManager.getStartupItems();
        const results = await processManager.launchAllEnabled(items);
        for (const { itemId, result } of results) {
          const item = items.find((i) => i.id === itemId);
          if (item) {
            historyManager.recordLaunch(item, result);
          }
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Pause Startup',
      type: 'checkbox',
      checked: false,
      click: (menuItem) => {
        // When paused, temporarily disable all items without persisting
        // This is a UI-only toggle; the actual pause state isn't persisted
        if (menuItem.checked) {
          console.log('Startup launching paused');
        } else {
          console.log('Startup launching resumed');
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Settings',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
          mainWindow.webContents.send('navigate', '/settings');
        }
      },
    },
    {
      label: 'Exit',
      click: () => {
        // Force quit — bypass the minimize-to-tray behavior
        app.exit(0);
      },
    },
  ]);
}

/**
 * Create the system tray icon with context menu.
 */
export function createTray(mainWindow: BrowserWindow): void {
  if (tray) {
    return; // Already created
  }

  const icon = getTrayIcon();
  tray = new Tray(icon);
  tray.setToolTip('LaunchFlow – Startup Manager');

  const contextMenu = buildContextMenu(mainWindow);
  tray.setContextMenu(contextMenu);

  // Double-click to show/focus the main window
  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

/**
 * Destroy the tray icon.
 */
export function destroyTray(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

/**
 * Get the tray instance (for external use).
 */
export function getTray(): Tray | null {
  return tray;
}
