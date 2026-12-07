/**
 * rust-anything Step 1: Record Behavior
 * Captures real inputs, outputs, errors, and state transitions from the original TypeScript
 * implementation (`dist-electron/`) in an isolated sandbox directory.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const Module = require('module');

const sandboxRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lf_record_'));
const userDataDir = path.join(sandboxRoot, 'userData');
const desktopDir = path.join(sandboxRoot, 'Desktop');
const homeDir = path.join(sandboxRoot, 'Home');
const startupFolder = path.join(homeDir, 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
const docsDir = path.join(sandboxRoot, 'Documents');
const sampleDir = path.join(sandboxRoot, 'SampleFolder');
const sampleExe = path.join(sandboxRoot, 'sample_app.exe');
const badExtFile = path.join(sandboxRoot, 'notes.txt');

fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(desktopDir, { recursive: true });
fs.mkdirSync(startupFolder, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });
fs.mkdirSync(sampleDir, { recursive: true });
fs.writeFileSync(sampleExe, 'MZ-fake-exe-for-validation', 'utf-8');
fs.writeFileSync(badExtFile, 'hello', 'utf-8');

// Mock Electron module cleanly before requiring dist-electron/*.js
const originalRequire = Module.prototype.require;
Module.prototype.require = function (request) {
  if (request === 'electron') {
    return {
      app: {
        getPath: (name) => {
          if (name === 'userData') return userDataDir;
          if (name === 'desktop') return desktopDir;
          if (name === 'home') return homeDir;
          if (name === 'documents') return docsDir;
          if (name === 'exe') return 'C:\\Program Files\\LaunchFlow\\LaunchFlow.exe';
          if (name === 'appData') return path.join(homeDir, 'AppData', 'Roaming');
          return sandboxRoot;
        },
        getAppPath: () => path.resolve(__dirname, '..'),
        getVersion: () => '1.0.0',
      },
      shell: {
        openPath: async () => '',
      },
    };
  }
  return originalRequire.apply(this, arguments);
};

const configManager = require('../dist-electron/configManager.js');
const fileManager = require('../dist-electron/fileManager.js');
const historyManager = require('../dist-electron/historyManager.js');

const recorded = {
  recordedAt: new Date().toISOString(),
  fileManager: [],
  configManager: [],
  historyManager: [],
  startupManager: [],
};

// 1. Record fileManager cases
const pathCases = [
  { label: 'empty_path', input: '' },
  { label: 'whitespace_path', input: '   ' },
  { label: 'nonexistent_path', input: path.join(sandboxRoot, 'missing_file.exe') },
  { label: 'valid_exe', input: sampleExe },
  { label: 'valid_folder', input: sampleDir },
  { label: 'unsupported_ext', input: badExtFile },
];

for (const tc of pathCases) {
  recorded.fileManager.push({
    fn: 'validatePath',
    label: tc.label,
    input: tc.input,
    output: fileManager.validatePath(tc.input),
  });
}

recorded.fileManager.push({
  fn: 'validateApplicationPath',
  label: 'folder_passed_as_app',
  input: sampleDir,
  output: fileManager.validateApplicationPath(sampleDir),
});
recorded.fileManager.push({
  fn: 'validateFolderPath',
  label: 'file_passed_as_folder',
  input: sampleExe,
  output: fileManager.validateFolderPath(sampleExe),
});
recorded.fileManager.push({
  fn: 'getFileInfo',
  label: 'valid_exe_info',
  input: sampleExe,
  output: fileManager.getFileInfo(sampleExe),
});
recorded.fileManager.push({
  fn: 'getFileInfo',
  label: 'missing_file_info',
  input: path.join(sandboxRoot, 'missing.exe'),
  output: fileManager.getFileInfo(path.join(sandboxRoot, 'missing.exe')),
});

// 2. Record configManager cases
const initialCfg = configManager.loadConfig();
recorded.configManager.push({
  step: 'loadConfig_initial',
  settings: initialCfg.settings,
  itemCount: initialCfg.startupItems.length,
  groupCount: initialCfg.groups.length,
});

const item1 = {
  id: 'item_app_1',
  name: 'App One',
  path: sampleExe,
  type: 'application',
  enabled: true,
  delay: 5,
  arguments: '--minimized',
  startMinimized: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const afterAdd1 = configManager.addStartupItem({ ...item1 });
recorded.configManager.push({
  step: 'addStartupItem_1',
  count: afterAdd1.length,
  item0Name: afterAdd1[0].name,
});

// Duplicate path error test (case-insensitive normalization)
let dupErr = null;
try {
  configManager.addStartupItem({ ...item1, id: 'item_dup', path: sampleExe.toUpperCase() });
} catch (err) {
  dupErr = err.message;
}
recorded.configManager.push({
  step: 'addStartupItem_duplicate_path',
  error: dupErr,
});

const item2 = {
  id: 'item_folder_1',
  name: 'Work Folder',
  path: sampleDir,
  type: 'folder',
  enabled: false,
  delay: 0,
  arguments: '',
  startMinimized: false,
  createdAt: '2026-01-02T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};
const afterAdd2 = configManager.addStartupItem({ ...item2 });
const reordered = configManager.reorderStartupItems(['item_folder_1', 'item_app_1']);
recorded.configManager.push({
  step: 'reorderStartupItems',
  order: reordered.map((i) => i.id),
});

const toggled = configManager.toggleStartupItem('item_folder_1', true);
recorded.configManager.push({
  step: 'toggleStartupItem',
  enabled: toggled.find((i) => i.id === 'item_folder_1').enabled,
});

// Groups
const grp1 = {
  id: 'grp_1',
  name: 'Projects',
  description: 'Dev apps',
  color: '#F59E0B',
  itemIds: ['item_app_1'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};
configManager.addGroup({ ...grp1 });
configManager.addItemToGroup('grp_1', 'item_folder_1');
const afterGrpToggle = configManager.toggleGroupItem('grp_1', 'item_app_1', false);
const afterGrpStartup = configManager.toggleGroupStartup('grp_1', true);
const gSnapshot = afterGrpStartup.find((g) => g.id === 'grp_1');
recorded.configManager.push({
  step: 'group_operations',
  itemIds: gSnapshot.itemIds,
  itemStates: gSnapshot.itemStates,
  runAtStartup: gSnapshot.runAtStartup,
});

// Settings
const updatedSettings = configManager.updateSettings({ theme: 'light', defaultDelay: 10 });
const resetSettings = configManager.resetSettings();
recorded.configManager.push({
  step: 'settings_update_and_reset',
  updatedTheme: updatedSettings.theme,
  updatedDelay: updatedSettings.defaultDelay,
  resetTheme: resetSettings.theme,
  resetDelay: resetSettings.defaultDelay,
});

// 3. Record historyManager status classification
const histSuccess = historyManager.recordLaunch(item1, { success: true, duration: 42 });
const histNotFound = historyManager.recordLaunch(item1, { success: false, error: 'ENOENT: no such file' });
const histDenied = historyManager.recordLaunch(item1, { success: false, error: 'EPERM: Access Denied' });
const histFailed = historyManager.recordLaunch(item1, { success: false, error: 'Unknown exit 1' });
recorded.historyManager.push(
  { case: 'success', status: histSuccess.status, duration: histSuccess.duration },
  { case: 'not_found', status: histNotFound.status },
  { case: 'access_denied', status: histDenied.status },
  { case: 'failed', status: histFailed.status }
);

// 4. Record history 500 cap
for (let i = 0; i < 505; i++) {
  configManager.addHistoryEntry({
    id: `h_${i}`,
    itemId: 'item_app_1',
    itemName: 'App One',
    itemType: 'application',
    timestamp: '2026-01-01T00:00:00.000Z',
    status: 'success',
  });
}
const histAll = configManager.getHistory();
recorded.historyManager.push({
  case: 'history_cap_500',
  length: histAll.length,
  newestId: histAll[0].id,
});

const outPath = path.join(__dirname, 'recorded-cases.json');
fs.writeFileSync(outPath, JSON.stringify(recorded, null, 2), 'utf-8');
fs.rmSync(sandboxRoot, { recursive: true, force: true });
console.log('Recorded baseline cases to:', outPath);
console.log(JSON.stringify({
  fileManagerCases: recorded.fileManager.length,
  configManagerCases: recorded.configManager.length,
  historyManagerCases: recorded.historyManager.length,
}, null, 2));
