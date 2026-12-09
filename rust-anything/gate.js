/**
 * rust-anything Step 3: Gate on 100% Behavioral Parity
 * Runs the compiled Rust binary (`launchflow-core.exe`) against all recorded
 * inputs and edge cases from `recorded-cases.json` and verifies identical results.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const readline = require('readline');

const rustBin = path.resolve(
  __dirname,
  '..',
  'rust-core',
  'target',
  'x86_64-pc-windows-gnu',
  'release',
  'launchflow-core.exe'
);
const recordedPath = path.join(__dirname, 'recorded-cases.json');

if (!fs.existsSync(rustBin)) {
  console.error('Missing Rust binary:', rustBin);
  process.exit(1);
}

const recorded = JSON.parse(fs.readFileSync(recordedPath, 'utf-8'));

// Create fresh isolated sandbox for the Rust gate run
const sandboxRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lf_gate_'));
const userDataDir = path.join(sandboxRoot, 'userData');
const desktopDir = path.join(sandboxRoot, 'Desktop');
const startupDir = path.join(sandboxRoot, 'Startup');
const sampleDir = path.join(sandboxRoot, 'SampleFolder');
const sampleExe = path.join(sandboxRoot, 'sample_app.exe');
const badExtFile = path.join(sandboxRoot, 'notes.txt');

fs.mkdirSync(userDataDir, { recursive: true });
fs.mkdirSync(desktopDir, { recursive: true });
fs.mkdirSync(startupDir, { recursive: true });
fs.mkdirSync(sampleDir, { recursive: true });
fs.writeFileSync(sampleExe, 'MZ-fake-exe-for-validation', 'utf-8');
fs.writeFileSync(badExtFile, 'hello', 'utf-8');

function mapPathFromRecord(inputPath) {
  if (!inputPath || !inputPath.trim()) return inputPath;
  if (inputPath.endsWith('sample_app.exe')) return sampleExe;
  if (inputPath.endsWith('SampleFolder')) return sampleDir;
  if (inputPath.endsWith('notes.txt')) return badExtFile;
  if (inputPath.endsWith('missing_file.exe')) return path.join(sandboxRoot, 'missing_file.exe');
  if (inputPath.endsWith('missing.exe')) return path.join(sandboxRoot, 'missing.exe');
  return inputPath;
}

class RustRpcClient {
  constructor(binPath) {
    this.proc = spawn(binPath, ['serve'], { stdio: ['pipe', 'pipe', 'inherit'] });
    this.rl = readline.createInterface({ input: this.proc.stdout });
    this.pending = new Map();
    this.nextId = 1;
    this.rl.on('line', (line) => {
      if (!line.trim()) return;
      const msg = JSON.parse(line);
      const resolver = this.pending.get(msg.id);
      if (resolver) {
        this.pending.delete(msg.id);
        resolver(msg);
      }
    });
  }
  call(op, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, (resp) => {
        if (resp.ok) resolve(resp.result);
        else reject(new Error(resp.error || 'Rust RPC error'));
      });
      this.proc.stdin.write(JSON.stringify({ id, op, params }) + '\n');
    });
  }
  close() {
    this.rl.close();
    this.proc.stdin.end();
    this.proc.kill();
  }
}

(async () => {
  const client = new RustRpcClient(rustBin);
  let passed = 0;

  try {
    const ping = await client.call('ping');
    assert.strictEqual(ping.lang, 'rust');
    passed++;

    // Gate 1: fileManager parity
    for (const tc of recorded.fileManager) {
      const mappedInput = mapPathFromRecord(tc.input);
      const actual = await client.call(tc.fn, { targetPath: mappedInput });
      assert.deepStrictEqual(actual, tc.output, `Mismatch in ${tc.fn} (${tc.label})`);
      passed++;
    }

    // Gate 2: configManager parity
    const initialCfg = await client.call('loadConfig', { userData: userDataDir });
    const recInit = recorded.configManager.find((c) => c.step === 'loadConfig_initial');
    assert.deepStrictEqual(initialCfg.settings, recInit.settings);
    assert.strictEqual(initialCfg.startupItems.length, recInit.itemCount);
    assert.strictEqual(initialCfg.groups.length, recInit.groupCount);
    passed++;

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
    const afterAdd1 = await client.call('addStartupItem', { userData: userDataDir, item: item1 });
    const recAdd1 = recorded.configManager.find((c) => c.step === 'addStartupItem_1');
    assert.strictEqual(afterAdd1.length, recAdd1.count);
    assert.strictEqual(afterAdd1[0].name, recAdd1.item0Name);
    passed++;

    // Duplicate path error parity
    let rustDupErr = null;
    try {
      await client.call('addStartupItem', {
        userData: userDataDir,
        item: { ...item1, id: 'item_dup', path: sampleExe.toUpperCase() },
      });
    } catch (e) {
      rustDupErr = e.message;
    }
    const recDup = recorded.configManager.find((c) => c.step === 'addStartupItem_duplicate_path');
    assert.strictEqual(rustDupErr, recDup.error);
    passed++;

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
    await client.call('addStartupItem', { userData: userDataDir, item: item2 });
    const reordered = await client.call('reorderStartupItems', {
      userData: userDataDir,
      orderedIds: ['item_folder_1', 'item_app_1'],
    });
    const recReord = recorded.configManager.find((c) => c.step === 'reorderStartupItems');
    assert.deepStrictEqual(reordered.map((i) => i.id), recReord.order);
    passed++;

    const toggled = await client.call('toggleStartupItem', {
      userData: userDataDir,
      id: 'item_folder_1',
      enabled: true,
    });
    const recTog = recorded.configManager.find((c) => c.step === 'toggleStartupItem');
    assert.strictEqual(toggled.find((i) => i.id === 'item_folder_1').enabled, recTog.enabled);
    passed++;

    // Groups parity
    await client.call('addGroup', {
      userData: userDataDir,
      group: {
        id: 'grp_1',
        name: 'Projects',
        description: 'Dev apps',
        color: '#F59E0B',
        itemIds: ['item_app_1'],
      },
    });
    await client.call('addItemToGroup', { userData: userDataDir, groupId: 'grp_1', itemId: 'item_folder_1' });
    await client.call('toggleGroupItem', {
      userData: userDataDir,
      groupId: 'grp_1',
      itemId: 'item_app_1',
      enabled: false,
    });
    const afterGrpStartup = await client.call('toggleGroupStartup', {
      userData: userDataDir,
      groupId: 'grp_1',
      runAtStartup: true,
    });
    const gSnap = afterGrpStartup.find((g) => g.id === 'grp_1');
    const recGrp = recorded.configManager.find((c) => c.step === 'group_operations');
    assert.deepStrictEqual(gSnap.itemIds, recGrp.itemIds);
    assert.deepStrictEqual(gSnap.itemStates, recGrp.itemStates);
    assert.strictEqual(gSnap.runAtStartup, recGrp.runAtStartup);
    passed++;

    // Settings parity
    const updSettings = await client.call('updateSettings', {
      userData: userDataDir,
      settings: { theme: 'light', defaultDelay: 10 },
    });
    const rstSettings = await client.call('resetSettings', { userData: userDataDir });
    const recSet = recorded.configManager.find((c) => c.step === 'settings_update_and_reset');
    assert.strictEqual(updSettings.theme, recSet.updatedTheme);
    assert.strictEqual(updSettings.defaultDelay, recSet.updatedDelay);
    assert.strictEqual(rstSettings.theme, recSet.resetTheme);
    assert.strictEqual(rstSettings.defaultDelay, recSet.resetDelay);
    passed++;

    // Gate 3: historyManager status & 500-entry cap parity
    const hSuccess = await client.call('recordLaunch', {
      userData: userDataDir,
      item: item1,
      result: { success: true, duration: 42 },
    });
    const hNotFound = await client.call('recordLaunch', {
      userData: userDataDir,
      item: item1,
      result: { success: false, error: 'ENOENT: no such file' },
    });
    const hDenied = await client.call('recordLaunch', {
      userData: userDataDir,
      item: item1,
      result: { success: false, error: 'EPERM: Access Denied' },
    });
    const hFailed = await client.call('recordLaunch', {
      userData: userDataDir,
      item: item1,
      result: { success: false, error: 'Unknown exit 1' },
    });

    assert.strictEqual(hSuccess.status, 'success');
    assert.strictEqual(hSuccess.duration, 42);
    assert.strictEqual(hNotFound.status, 'not_found');
    assert.strictEqual(hDenied.status, 'access_denied');
    assert.strictEqual(hFailed.status, 'failed');
    passed += 4;

    for (let i = 0; i < 505; i++) {
      await client.call('addHistoryEntry', {
        userData: userDataDir,
        entry: {
          id: `h_${i}`,
          itemId: 'item_app_1',
          itemName: 'App One',
          itemType: 'application',
          timestamp: '2026-01-01T00:00:00.000Z',
          status: 'success',
        },
      });
    }
    const histAll = await client.call('getHistory', { userData: userDataDir });
    const recCap = recorded.historyManager.find((h) => h.case === 'history_cap_500');
    assert.strictEqual(histAll.length, recCap.length);
    assert.strictEqual(histAll[0].id, recCap.newestId);
    passed++;

    // Gate 4: Black-letter Group Icon & Desktop/Startup Shortcut creation + Arg parsing
    const icoRes = await client.call('ensureGroupIcon', {
      userData: userDataDir,
      id: 'grp_1',
      name: 'Projects',
      color: '#F59E0B',
    });
    assert.ok(fs.existsSync(icoRes.path), 'Group ICO must exist');
    const deskRes = await client.call('createGroupDesktopShortcut', {
      userData: userDataDir,
      desktopDir,
      id: 'grp_1',
      name: 'Projects',
      color: '#F59E0B',
      exePath: sampleExe,
    });
    assert.ok(fs.existsSync(deskRes.path), 'Desktop shortcut .lnk must exist');
    const parsedGid = await client.call('getTargetGroupId', {
      argv: ['LaunchFlow.exe', '--launch-group', '--allow-file-access-from-files', 'grp_1'],
    });
    assert.strictEqual(parsedGid, 'grp_1');
    passed += 3;

    // Gate 5: Fast Binary .lnk Resolution, Ordered Group & Launch-All Queue, Batch History
    const lnkResolved = await client.call('resolveLnkShortcut', { lnkPath: deskRes.path });
    assert.ok(lnkResolved && lnkResolved.targetPath.toLowerCase().includes('sample_app.exe'));
    assert.strictEqual(lnkResolved.args, '--launch-group=grp_1');
    passed++;

    const qItems = [
      { id: 'a1', name: 'A1', path: sampleExe, type: 'application', enabled: true, delay: 0, arguments: '', startMinimized: false, createdAt: '', updatedAt: '' },
      { id: 'a2', name: 'A2', path: sampleExe, type: 'application', enabled: true, delay: 0, arguments: '', startMinimized: false, createdAt: '', updatedAt: '' },
      { id: 'f1', name: 'F1', path: sampleDir, type: 'folder', enabled: true, delay: 0, arguments: '', startMinimized: false, createdAt: '', updatedAt: '' },
    ];
    const qGroups = [
      { id: 'gA', name: 'GA', itemIds: ['a2', 'a1'], itemStates: { a2: true, a1: false }, createdAt: '', updatedAt: '' },
      { id: 'gB', name: 'GB', itemIds: ['a1'], itemStates: { a1: true }, createdAt: '', updatedAt: '' },
    ];
    const grpQueue = await client.call('getEnabledGroupItems', { group: qGroups[0], items: qItems });
    assert.deepStrictEqual(grpQueue.map((x) => x.id), ['a2']);
    const allQueue = await client.call('getAllLaunchQueue', { groups: qGroups, items: qItems });
    assert.deepStrictEqual(allQueue.map((x) => x.id), ['a2', 'a1', 'f1']);
    passed += 2;

    const batchEntries = await client.call('recordLaunchBatch', {
      userData: userDataDir,
      records: [
        [qItems[0], { success: true, duration: 5 }],
        [qItems[2], { success: false, error: 'ENOENT: missing' }],
      ],
    });
    assert.strictEqual(batchEntries.length, 2);
    assert.strictEqual(batchEntries[0].status, 'success');
    assert.strictEqual(batchEntries[1].status, 'not_found');
    passed++;

    console.log(`RUST-ANYTHING GATE PASSED: ${passed}/${passed} checks (100% parity achieved!)`);
    client.close();
    fs.rmSync(sandboxRoot, { recursive: true, force: true });
    process.exit(0);
  } catch (err) {
    console.error('RUST-ANYTHING GATE FAILED:', err);
    client.close();
    fs.rmSync(sandboxRoot, { recursive: true, force: true });
    process.exit(1);
  }
})();
