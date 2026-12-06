/**
 * Filesystem layout and safety helpers for model storage.
 *
 * Everything lives under the app-private documents directory:
 *
 *   <documents>/models/<modelId>/           installed files (sandbox root)
 *   <documents>/models/<modelId>.archive    downloaded artifact
 *   <documents>/models/<modelId>.meta.json  resumable-download metadata
 *
 * The pure helpers here are unit tested; the async wrappers call
 * expo-file-system.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { AppError } from '../utils/errors';
import { log } from '../utils/log';

export const ROOT_DIR = `${FileSystem.documentDirectory ?? ''}models/`;

/** Rejects any identifier that could escape its directory. */
export function isSafeSegment(value: string): boolean {
  if (value.length === 0 || value.length > 96) return false;
  if (value === '.' || value === '..') return false;
  if (value.includes('/') || value.includes('\\') || value.includes('..')) return false;
  // Baseline allowlist: letters, digits, dot, hyphen, underscore. This also
  // excludes shell/special characters such as ':' ';' '$' and spaces.
  return /^[A-Za-z0-9._-]+$/.test(value);
}

/**
 * Resolves a relative filename inside `root` and guarantees the result stays
 * inside. Returns null when the input is unsafe.
 */
export function safeJoin(root: string, name: string): string | null {
  if (name.length === 0 || name.length > 128) return null;
  if (name.includes('/') || name.includes('\\') || name.includes('..')) return null;
  if (name.startsWith('.')) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(name)) return null;
  const base = root.endsWith('/') ? root : `${root}/`;
  return `${base}${name}`;
}

/**
 * Normalises a path from an archive (which may use any separator) into a
 * safe relative segment list. Returns null on traversal attempts.
 */
export function sanitizeArchivePath(path: string): string[] | null {
  if (path.startsWith('/') || path.startsWith('\\')) return null;
  if (/^[A-Za-z]:/.test(path)) return null;
  // Reject trailing separators and empty segments rather than silently
  // normalising them away — an unusual path is a signal, not a nuisance.
  if (/[/\\]$/.test(path)) return null;
  if (/[/\\]{2,}/.test(path)) return null;
  const parts = path.split(/[/\\]+/).filter((p) => p.length > 0 && p !== '.');
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (!isSafeSegment(part)) return null;
  }
  return parts;
}


/** Only HTTPS is accepted, so downloads cannot be downgraded to plaintext. */
export function isTrustedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function requireId(modelId: string): string {
  if (!isSafeSegment(modelId)) {
    throw new AppError('UNSUPPORTED_MODEL', 'This model identifier is not valid.', modelId);
  }
  return modelId;
}

export function modelDirPath(modelId: string): string {
  return `${ROOT_DIR}${requireId(modelId)}/`;
}

export function archiveFilePath(modelId: string): string {
  return `${ROOT_DIR}${requireId(modelId)}.archive`;
}

export function metaFilePath(modelId: string): string {
  return `${ROOT_DIR}${requireId(modelId)}.meta.json`;
}

export async function ensureModelRoot(): Promise<void> {
  const info = await FileSystem.getInfoAsync(ROOT_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(ROOT_DIR, { intermediates: true });
  }
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(path);
    return info.exists;
  } catch {
    return false;
  }
}

export async function fileSize(path: string): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(path);
    return info.exists && !info.isDirectory ? (info.size ?? 0) : 0;
  } catch {
    return 0;
  }
}

export async function freeDiskBytes(): Promise<number> {
  try {
    return await FileSystem.getFreeDiskStorageAsync();
  } catch (error) {
    log.warn('freeDiskBytes failed', error);
    return Number.MAX_SAFE_INTEGER;
  }
}

export async function removePathRecursive(path: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(path, { idempotent: true });
  } catch (error) {
    log.warn('delete failed', path, String(error));
  }
}

export async function directorySize(path: string): Promise<number> {
  try {
    const names = await FileSystem.readDirectoryAsync(path);
    let total = 0;
    for (const name of names) {
      const info = await FileSystem.getInfoAsync(`${path}${name}`);
      if (info.exists && !info.isDirectory) total += info.size ?? 0;
    }
    return total;
  } catch {
    return 0;
  }
}

export async function moveFile(from: string, to: string): Promise<void> {
  const targetDir = to.substring(0, to.lastIndexOf('/') + 1);
  const dirInfo = await FileSystem.getInfoAsync(targetDir);
  if (!dirInfo.exists) await FileSystem.makeDirectoryAsync(targetDir, { intermediates: true });
  await FileSystem.moveAsync({ from, to });
}
