import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { ValidationResult } from './types';

const VALID_APP_EXTENSIONS = ['.exe', '.bat', '.cmd', '.com', '.msi', '.lnk', '.vbs', '.ps1'];

/**
 * Resolve a Windows .lnk shortcut to its target path, working directory, and arguments.
 */
export function resolveLnkShortcut(lnkPath: string): {
  targetPath: string;
  workingDir: string;
  args: string;
} | null {
  try {
    if (!path.extname(lnkPath).toLowerCase().includes('lnk')) {
      return null;
    }
    const escPath = lnkPath.replace(/'/g, "''");
    const script = `
$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut('${escPath}')
$out = $s.TargetPath + '|||' + $s.WorkingDirectory + '|||' + $s.Arguments
Write-Output $out
`.trim();

    const cmd = `powershell -NoProfile -NonInteractive -Command "${script.replace(/\r?\n/g, '; ')}"`;
    const out = execSync(cmd, { encoding: 'utf-8', timeout: 5000 }).trim();
    const parts = out.split('|||');
    const targetPath = parts[0]?.trim() || '';
    const workingDir = parts[1]?.trim() || '';
    const args = parts[2]?.trim() || '';

    if (targetPath) {
      return { targetPath, workingDir, args };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Check if a file path exists.
 */
export function pathExists(targetPath: string): boolean {
  try {
    fs.accessSync(targetPath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate that a path points to an executable application.
 */
export function validateApplicationPath(targetPath: string): ValidationResult {
  if (!targetPath || targetPath.trim() === '') {
    return { valid: false, error: 'Path is empty' };
  }

  const normalized = path.normalize(targetPath);

  if (!pathExists(normalized)) {
    return { valid: false, error: 'File does not exist' };
  }

  try {
    const stat = fs.statSync(normalized);
    if (!stat.isFile()) {
      return { valid: false, error: 'Path is not a file' };
    }
  } catch (err: any) {
    return { valid: false, error: `Cannot access file: ${err.message}` };
  }

  const ext = path.extname(normalized).toLowerCase();
  if (!VALID_APP_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: `Unsupported file type "${ext}". Supported: ${VALID_APP_EXTENSIONS.join(', ')}`,
    };
  }

  return { valid: true };
}

/**
 * Validate that a path points to an existing directory.
 */
export function validateFolderPath(targetPath: string): ValidationResult {
  if (!targetPath || targetPath.trim() === '') {
    return { valid: false, error: 'Path is empty' };
  }

  const normalized = path.normalize(targetPath);

  if (!pathExists(normalized)) {
    return { valid: false, error: 'Folder does not exist' };
  }

  try {
    const stat = fs.statSync(normalized);
    if (!stat.isDirectory()) {
      return { valid: false, error: 'Path is not a directory' };
    }
  } catch (err: any) {
    return { valid: false, error: `Cannot access folder: ${err.message}` };
  }

  return { valid: true };
}

/**
 * Auto-detect whether a path is a file or folder and validate accordingly.
 */
export function validatePath(targetPath: string): ValidationResult {
  if (!targetPath || targetPath.trim() === '') {
    return { valid: false, error: 'Path is empty' };
  }

  const normalized = path.normalize(targetPath);

  if (!pathExists(normalized)) {
    return { valid: false, error: 'Path does not exist' };
  }

  try {
    const stat = fs.statSync(normalized);
    if (stat.isDirectory()) {
      return validateFolderPath(normalized);
    } else if (stat.isFile()) {
      return validateApplicationPath(normalized);
    } else {
      return { valid: false, error: 'Path is neither a file nor a directory' };
    }
  } catch (err: any) {
    return { valid: false, error: `Cannot access path: ${err.message}` };
  }
}

/**
 * Get metadata about a file.
 */
export function getFileInfo(targetPath: string): {
  name: string;
  extension: string;
  size: number;
} | null {
  try {
    const normalized = path.normalize(targetPath);
    const stat = fs.statSync(normalized);
    return {
      name: path.basename(normalized),
      extension: path.extname(normalized),
      size: stat.size,
    };
  } catch {
    return null;
  }
}
