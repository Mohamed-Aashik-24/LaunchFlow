import { app } from 'electron';
import { execFileSync, spawn, ChildProcessWithoutNullStreams } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

let cachedBinPath: string | null = null;
let daemonProc: ChildProcessWithoutNullStreams | null = null;
let nextRpcId = 1;
const pendingRpcs = new Map<
  number,
  { resolve: (val: any) => void; reject: (err: Error) => void }
>();

export function getRustBinaryPath(): string | null {
  if (cachedBinPath && fs.existsSync(cachedBinPath)) {
    return cachedBinPath;
  }

  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'launchflow-core.exe') : '',
    path.join(
      __dirname,
      '..',
      'rust-core',
      'target',
      'x86_64-pc-windows-gnu',
      'release',
      'launchflow-core.exe'
    ),
    path.join(
      app.getAppPath(),
      'rust-core',
      'target',
      'x86_64-pc-windows-gnu',
      'release',
      'launchflow-core.exe'
    ),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      cachedBinPath = candidate;
      return candidate;
    }
  }
  return null;
}

function getUserDataDir(): string {
  try {
    return app.getPath('userData');
  } catch {
    return '';
  }
}

/**
 * Execute a single operation synchronously against `launchflow-core.exe`.
 */
export function callRustSync<T = any>(op: string, params: Record<string, any> = {}): T {
  const binPath = getRustBinaryPath();
  if (!binPath) {
    throw new Error('Rust core binary launchflow-core.exe not found');
  }

  const payload = {
    ...params,
    userData: params.userData ?? getUserDataDir(),
  };

  try {
    const out = execFileSync(binPath, [op, JSON.stringify(payload)], {
      windowsHide: true,
      encoding: 'utf-8',
      timeout: 15000,
    });
    return JSON.parse(out.trim()) as T;
  } catch (err: any) {
    if (err.stderr) {
      try {
        const parsedErr = JSON.parse(String(err.stderr).trim());
        if (parsedErr && parsedErr.error) {
          throw new Error(parsedErr.error);
        }
      } catch (inner) {
        if (inner instanceof Error && inner.message && !inner.message.includes('Unexpected')) {
          throw inner;
        }
      }
    }
    throw err;
  }
}

function ensureDaemon(): ChildProcessWithoutNullStreams | null {
  if (daemonProc && !daemonProc.killed && daemonProc.exitCode === null) {
    return daemonProc;
  }
  const binPath = getRustBinaryPath();
  if (!binPath) return null;

  const proc = spawn(binPath, ['serve'], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const rl = readline.createInterface({ input: proc.stdout });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    try {
      const msg = JSON.parse(line);
      const entry = pendingRpcs.get(msg.id);
      if (entry) {
        pendingRpcs.delete(msg.id);
        if (msg.ok) entry.resolve(msg.result);
        else entry.reject(new Error(msg.error || 'Rust core error'));
      }
    } catch {
      // Ignore malformed lines
    }
  });

  proc.on('exit', () => {
    rl.close();
    if (daemonProc === proc) {
      daemonProc = null;
    }
    for (const [id, entry] of pendingRpcs.entries()) {
      pendingRpcs.delete(id);
      entry.reject(new Error('Rust core daemon exited'));
    }
  });

  daemonProc = proc;
  return proc;
}

/**
 * Execute an operation asynchronously via the persistent `launchflow-core.exe serve` daemon.
 */
export function callRustAsync<T = any>(op: string, params: Record<string, any> = {}): Promise<T> {
  const proc = ensureDaemon();
  if (!proc) {
    return Promise.reject(new Error('Rust core binary launchflow-core.exe not found'));
  }

  const payload = {
    ...params,
    userData: params.userData ?? getUserDataDir(),
  };

  return new Promise<T>((resolve, reject) => {
    const id = nextRpcId++;
    pendingRpcs.set(id, { resolve, reject });
    proc.stdin.write(JSON.stringify({ id, op, params: payload }) + '\n');
  });
}

export function warmRustDaemon(): void {
  ensureDaemon();
}

export function shutdownRustDaemon(): void {
  if (daemonProc && !daemonProc.killed) {
    try {
      daemonProc.stdin.end();
      daemonProc.kill();
    } catch {
      // Ignore
    }
    daemonProc = null;
  }
}
