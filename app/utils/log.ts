/* eslint-disable no-console */
/**
 * Developer logging. In development everything goes to Metro; in production
 * only warnings and errors are emitted so that no conversation text or paths
 * leak into logcat by default.
 */
const isDev = typeof __DEV__ === 'undefined' ? false : __DEV__;

export const log = {
  debug(...args: unknown[]) {
    if (isDev) console.log('[LinguaMind]', ...args);
  },
  warn(...args: unknown[]) {
    console.warn('[LinguaMind]', ...args);
  },
  error(...args: unknown[]) {
    console.error('[LinguaMind]', ...args);
  },
};
