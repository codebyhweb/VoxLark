export type SqliteOpenResult = { path: string; created: boolean };
export type SqliteExecuteResult = { rowsAffected: number; insertId: number };
export type SqliteRow = Record<string, string | number | null>;

/**
 * Specification for the VoxLarkSqlite native module.
 * Implemented in Kotlin (modules/sqlite-runner/android) and consumed by
 * app/database/client.ts. Parameters are positional and only support
 * string | number | boolean | null.
 */
export interface VoxLarkSqlite {
  open(name: string, version: number): Promise<SqliteOpenResult>;
  execute(sql: string, params: unknown[]): Promise<SqliteExecuteResult>;
  query(sql: string, params: unknown[]): Promise<SqliteRow[]>;
  close(): Promise<void>;
}
