/**
 * Pure download arithmetic, kept free of React Native imports so it can be
 * unit tested with jest (no native modules).
 */

export type DownloadStateName =
  | 'idle'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'installing'
  | 'failed'
  | 'completed';

export interface ProgressSnapshot {
  bytesReceived: number;
  totalBytes: number;
  state: DownloadStateName;
}

export function clampFraction(received: number, total: number): number {
  if (!Number.isFinite(received) || !Number.isFinite(total) || total <= 0) return 0;
  const value = received / total;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/** Speed in bytes/second from two samples. Returns 0 when the delta is invalid. */
export function computeSpeed(prevBytes: number, prevMs: number, bytes: number, nowMs: number): number {
  const dt = (nowMs - prevMs) / 1000;
  const db = bytes - prevBytes;
  if (dt <= 0 || db <= 0) return 0;
  return db / dt;
}

export function formatBytes(bytes: number, fractionDigits = 1): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : fractionDigits;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function estimateRemainingSeconds(received: number, total: number, speed: number): number | null {
  if (speed <= 0 || total <= 0) return null;
  const left = Math.max(0, total - received);
  return Math.round(left / speed);
}
