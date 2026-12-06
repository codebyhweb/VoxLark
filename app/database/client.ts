/**
 * Thin, typed wrapper around the small native SQLite module
 * (`modules/sqlite-runner`). It intentionally exposes only what Phase 1
 * needs: execute (write) and query (read) with positional parameters,
 * plus a transaction helper.
 *
 * Every public method rejects with a `DatabaseError` carrying a
 * user-safe message; technical detail goes to the developer log only.
 */

import { requireOptionalNativeModule } from 'expo';

export class DatabaseError extends Error {
  constructor(
    public readonly code: string,
    /** Safe to show to a normal user. */
    public readonly userMessage: string,
    technicalDetail?: string,
  ) {
    super(technicalDetail ?? userMessage);
    this.name = 'DatabaseError';
  }
}

type SqliteRunnerModule = {
  open(name: string, version: number): Promise<{ path: string; created: boolean }>;
  execute(sql: string, params: unknown[]): Promise<{ rowsAffected: number; insertId: number }>;
  query(sql: string, params: unknown[]): Promise<Record<string, unknown>[]>;
  close(): Promise<void>;
};

// Expo modules are registered in Expo's own registry, not on React Native's
// legacy `NativeModules` bridge, so they must be resolved through expo-modules-core.
const nativeRunner = requireOptionalNativeModule<SqliteRunnerModule>('LinguaMindSqlite');

let opened = false;

function runner(): SqliteRunnerModule {
  if (!nativeRunner) {
    throw new DatabaseError(
      'E_DB_UNAVAILABLE',
      'Local storage is unavailable on this build.',
      'LinguaMindSqlite native module is missing. Rebuild the development client.',
    );
  }
  return nativeRunner;
}

function wrap<T>(promise: Promise<T>): Promise<T> {
  return promise.catch((err: unknown) => {
    const detail = err instanceof Error ? err.message : String(err);
    // eslint-disable-next-line no-console
    console.warn('[sqlite]', detail);
    if (detail.includes('disk full') || detail.includes('SQLITE_FULL')) {
      throw new DatabaseError('E_DB_FULL', 'Your device storage is full.', detail);
    }
    throw new DatabaseError(
      'E_DB',
      'Something went wrong while reading your local data.',
      detail,
    );
  });
}

export const db = {
  async open(name: string, version: number) {
    if (opened) return;
    await wrap(runner().open(name, version));
    opened = true;
  },

  execute(sql: string, params: unknown[] = []) {
    return wrap(runner().execute(sql, params));
  },

  query<T extends object>(sql: string, params: unknown[] = []) {
    return wrap(runner().query(sql, params)) as Promise<T[]>;
  },

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    await wrap(runner().execute('BEGIN IMMEDIATE', []));
    try {
      const result = await work();
      await wrap(runner().execute('COMMIT', []));
      return result;
    } catch (error) {
      try {
        await wrap(runner().execute('ROLLBACK', []));
      } catch {
        // ignore rollback failure; original error is more useful
      }
      throw error;
    }
  },

  async close() {
    if (!opened) return;
    await wrap(runner().close());
    opened = false;
  },
};
