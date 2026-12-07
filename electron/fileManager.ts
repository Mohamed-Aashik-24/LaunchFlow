import * as fs from 'fs';
import { ValidationResult } from './types';
import { callRustSync } from './rustBridge';

export function resolveLnkShortcut(lnkPath: string): {
  targetPath: string;
  workingDir: string;
  args: string;
} | null {
  return callRustSync('resolveLnkShortcut', { lnkPath });
}

export function pathExists(targetPath: string): boolean {
  try {
    fs.accessSync(targetPath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function validateApplicationPath(targetPath: string): ValidationResult {
  return callRustSync<ValidationResult>('validateApplicationPath', { targetPath });
}

export function validateFolderPath(targetPath: string): ValidationResult {
  return callRustSync<ValidationResult>('validateFolderPath', { targetPath });
}

export function validatePath(targetPath: string): ValidationResult {
  return callRustSync<ValidationResult>('validatePath', { targetPath });
}

export function getFileInfo(targetPath: string): {
  name: string;
  extension: string;
  size: number;
} | null {
  return callRustSync('getFileInfo', { targetPath });
}
