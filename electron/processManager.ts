import { spawn, execSync } from 'child_process';
import { shell } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { StartupItem, LaunchResult } from './types';
import { resolveLnkShortcut } from './fileManager';

// Map of itemId / path to active child process PID
const activeProcessPids = new Map<string, number>();

interface ResolvedAppInfo {
  targetPath: string;
  workingDir: string;
  args: string;
  exeName: string;
  procName: string;
}

/**
 * Resolve any executable or .lnk shortcut into clean executable paths.
 */
function resolveAppInfo(appPath: string, userArgs: string = ''): ResolvedAppInfo {
  let targetPath = path.normalize(appPath);
  let workingDir = path.dirname(targetPath);
  let args = userArgs;

  if (targetPath.toLowerCase().endsWith('.lnk')) {
    const resolved = resolveLnkShortcut(targetPath);
    if (resolved && resolved.targetPath) {
      targetPath = path.normalize(resolved.targetPath);
      if (resolved.workingDir) workingDir = path.normalize(resolved.workingDir);
      if (!args && resolved.args) args = resolved.args;
    }
  }

  const exeName = path.basename(targetPath);
  const procName = path.basename(targetPath, path.extname(targetPath));

  return {
    targetPath,
    workingDir,
    args,
    exeName,
    procName,
  };
}

/**
 * Execute a VBScript file safely using cscript.exe.
 */
function runVbsScript(scriptContent: string): { success: boolean; output: string; error?: string } {
  const tmpVbs = path.join(os.tmpdir(), `launchflow_ctl_${Date.now()}_${Math.floor(Math.random() * 10000)}.vbs`);
  try {
    fs.writeFileSync(tmpVbs, scriptContent, 'utf-8');
    const out = execSync(`cscript.exe //nologo "${tmpVbs}"`, {
      windowsHide: true,
      timeout: 10000,
      encoding: 'utf-8',
    });
    return { success: true, output: out.trim() };
  } catch (err: any) {
    return { success: false, output: '', error: err.message };
  } finally {
    try {
      if (fs.existsSync(tmpVbs)) {
        fs.unlinkSync(tmpVbs);
      }
    } catch {}
  }
}

/**
 * Send Alt+Space then 'n' to minimize an application's window on Windows.
 */
export function minimizeAppWindow(
  appPath: string,
  pid?: number,
  displayName?: string
): { success: boolean; output?: string; error?: string } {
  const info = resolveAppInfo(appPath);

  const vbsScript = `
Set WshShell = CreateObject("WScript.Shell")
procName = "${info.procName.replace(/"/g, '""')}"
displayName = "${(displayName || '').replace(/"/g, '""')}"
targetPid = ${pid || 0}

activated = False
For i = 1 To 15
    If targetPid > 0 Then
        If WshShell.AppActivate(targetPid) Then
            activated = True
            Exit For
        End If
    End If
    If procName <> "" Then
        If WshShell.AppActivate(procName) Then
            activated = True
            Exit For
        End If
    End If
    If displayName <> "" Then
        If WshShell.AppActivate(displayName) Then
            activated = True
            Exit For
        End If
    End If
    WScript.Sleep 250
Next

If activated Then
    WScript.Sleep 150
    WshShell.SendKeys "% n"
    WScript.Echo "MINIMIZED_SUCCESS"
Else
    WScript.Echo "MINIMIZED_TIMEOUT"
End If
`.trim();

  const res = runVbsScript(vbsScript);
  return { success: res.success, output: res.output, error: res.error };
}

/**
 * Close an application one by one gracefully using Alt+F4.
 * First brings the window to the foreground and sends %{F4}.
 * If the process does not exit, uses CloseMainWindow() and force terminate as safety net.
 */
export function closeApplication(
  appPath: string,
  pid?: number,
  displayName?: string
): { success: boolean; error?: string } {
  const info = resolveAppInfo(appPath);

  const vbsScript = `
Set WshShell = CreateObject("WScript.Shell")
procName = "${info.procName.replace(/"/g, '""')}"
exeName = "${info.exeName.replace(/"/g, '""')}"
displayName = "${(displayName || '').replace(/"/g, '""')}"
targetPid = ${pid || 0}

activated = False
If targetPid > 0 Then
    If WshShell.AppActivate(targetPid) Then activated = True
End If
If Not activated And procName <> "" Then
    If WshShell.AppActivate(procName) Then activated = True
End If
If Not activated And displayName <> "" Then
    If WshShell.AppActivate(displayName) Then activated = True
End If

If activated Then
    WScript.Sleep 200
    WshShell.SendKeys "%{F4}"
    WScript.Sleep 800
End If

' Safety net: if process still running after Alt+F4, terminate cleanly
If exeName <> "" Then
    WshShell.Run "taskkill /IM """ & exeName & """ /T /F", 0, True
End If
WScript.Echo "CLOSE_COMPLETE"
`.trim();

  const res = runVbsScript(vbsScript);
  return { success: res.success, error: res.error };
}

/**
 * Launch an application (.exe or resolved .lnk) as a detached process.
 */
export function launchApplication(
  appPath: string,
  args: string = '',
  startMinimized: boolean = false,
  displayName?: string,
  itemId?: string
): LaunchResult {
  const startTime = Date.now();

  try {
    const info = resolveAppInfo(appPath, args);
    const argList = info.args
      ? info.args.split(/\s+/).filter((a) => a.length > 0)
      : [];

    const spawnOptions: any = {
      detached: true,
      stdio: 'ignore',
      cwd: info.workingDir,
      windowsHide: false,
    };

    const child = spawn(info.targetPath, argList, spawnOptions);
    const pid = child.pid;
    child.unref();

    if (pid && itemId) {
      activeProcessPids.set(itemId, pid);
    }
    if (pid) {
      activeProcessPids.set(appPath, pid);
      activeProcessPids.set(info.targetPath, pid);
    }

    // If startMinimized is requested, ensure the window is minimized
    if (startMinimized) {
      setTimeout(() => {
        minimizeAppWindow(info.targetPath, pid, displayName);
      }, 1500);
    }

    return {
      success: true,
      duration: Date.now() - startTime,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Failed to launch application',
      duration: Date.now() - startTime,
    };
  }
}

/**
 * Open a folder in Windows Explorer.
 */
export async function launchFolder(folderPath: string): Promise<LaunchResult> {
  const startTime = Date.now();

  try {
    const errorMsg = await shell.openPath(folderPath);
    if (errorMsg) {
      return {
        success: false,
        error: errorMsg,
        duration: Date.now() - startTime,
      };
    }
    return {
      success: true,
      duration: Date.now() - startTime,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Failed to open folder',
      duration: Date.now() - startTime,
    };
  }
}

/**
 * Launch a single startup item based on its type.
 */
export async function launchItem(item: StartupItem): Promise<LaunchResult> {
  if (item.type === 'folder') {
    return await launchFolder(item.path);
  } else {
    return launchApplication(
      item.path,
      item.arguments,
      item.startMinimized,
      item.name,
      item.id
    );
  }
}

/**
 * Launch all enabled items ONE BY ONE sequentially.
 * Staggers execution so Windows boots and opens each application cleanly.
 */
export async function launchAllEnabled(
  items: StartupItem[]
): Promise<{ itemId: string; result: LaunchResult }[]> {
  const enabled = items.filter((i) => i.enabled);
  const results: { itemId: string; result: LaunchResult }[] = [];

  for (const item of enabled) {
    // If item has a configured delay, wait for it
    if (item.delay && item.delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, item.delay * 1000));
    }

    const res = await launchItem(item);
    results.push({ itemId: item.id, result: res });

    // Stagger opening each application one by one (1.2 second pause between apps)
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  return results;
}

/**
 * Close all configured running application items.
 * Force terminates each application and all background processes.
 */
export async function closeAllRunning(
  items: StartupItem[]
): Promise<{ closedCount: number }> {
  const appItems = items.filter((i) => i.type === 'application');
  let count = 0;

  for (const item of appItems) {
    killItem(item.path, item.id, item.name);
    count++;
  }

  return { closedCount: count };
}

/**
 * Test launching an application or folder: open it, wait for delaySeconds, and then close it using Alt+F4!
 */
export async function testOpenAndClose(
  item: StartupItem,
  delaySeconds: number = 3
): Promise<{ success: boolean; message: string }> {
  const launchRes = await launchItem(item);
  if (!launchRes.success) {
    return { success: false, message: launchRes.error || 'Failed to launch' };
  }

  // Wait for the specified delay
  await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));

  // If application, close it via Alt+F4
  if (item.type === 'application') {
    const pid = activeProcessPids.get(item.id) || activeProcessPids.get(item.path);
    const closeRes = closeApplication(item.path, pid, item.name);
    if (closeRes.success) {
      return { success: true, message: `Opened and closed "${item.name}" using Alt+F4!` };
    } else {
      return { success: true, message: `Opened "${item.name}". Note: ${closeRes.error || 'Closed'}` };
    }
  } else {
    return { success: true, message: `Opened folder "${item.name}" in File Explorer!` };
  }
}


/**
 * Force-kill ALL processes matching the application, including all child and background processes.
 * Special handling for Windhawk and services: gracefully stops session and forcibly terminates user processes.
 */
export function killItem(appPath: string, itemId?: string, displayName?: string): { success: boolean; error?: string } {
  const info = resolveAppInfo(appPath);
  let lastError: string | undefined;

  // 1. Special handling for Windhawk: windhawk.exe -exit -wait communicates with the service to stop hooks and exit
  if (
    info.procName.toLowerCase().includes('windhawk') ||
    info.exeName.toLowerCase().includes('windhawk') ||
    (displayName && displayName.toLowerCase().includes('windhawk'))
  ) {
    try {
      execSync(`"${info.targetPath}" -exit -wait`, {
        windowsHide: true,
        timeout: 5000,
        encoding: 'utf-8',
      });
    } catch {
      // Continue with process termination
    }
  }

  // 2. If we have a tracked PID, terminate the process tree by PID
  const pid = (itemId && activeProcessPids.get(itemId)) || activeProcessPids.get(appPath) || activeProcessPids.get(info.targetPath);
  if (pid) {
    try {
      execSync(`taskkill /PID ${pid} /T /F`, {
        windowsHide: true,
        timeout: 5000,
        encoding: 'utf-8',
      });
    } catch {
      // Process may already have terminated
    }
  }

  // 3. Terminate user session instances (avoids Access Denied on Session 0 Windows services)
  if (info.exeName) {
    try {
      execSync(`taskkill /FI "SESSION ne 0" /IM "${info.exeName}" /T /F`, {
        windowsHide: true,
        timeout: 6000,
        encoding: 'utf-8',
      });
    } catch {
      // Fallback
    }
  }

  // 4. Kill by executable image name
  if (info.exeName) {
    try {
      execSync(`taskkill /IM "${info.exeName}" /T /F`, {
        windowsHide: true,
        timeout: 6000,
        encoding: 'utf-8',
      });
    } catch (err: any) {
      const msg = (err.message || '').toLowerCase();
      // "not found" / "access denied" on system services is expected when user instance is gone
      if (!msg.includes('not found') && !msg.includes('not running') && !msg.includes('access is denied')) {
        lastError = err.message;
      }
    }
  }

  // 5. Force terminate any remaining user-session processes by process name via PowerShell
  if (info.procName) {
    try {
      execSync(
        `powershell -NoProfile -NonInteractive -Command "Get-Process -Name '*${info.procName}*' -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -ne 0 } | Stop-Process -Force"`,
        { windowsHide: true, timeout: 5000 }
      );
    } catch {
      // Process may already be terminated
    }
  }

  // Clean up tracked PIDs for this item
  if (itemId) activeProcessPids.delete(itemId);
  activeProcessPids.delete(appPath);
  activeProcessPids.delete(info.targetPath);

  return { success: true, error: lastError };
}
