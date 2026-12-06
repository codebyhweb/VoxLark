export const APP_NAME = 'LinguaMind';
export const APP_TAGLINE = 'Understand Beyond Words';
export const APP_VERSION = '1.0.0';
export const DATABASE_NAME = 'linguamind.db';
export const DB_SCHEMA_VERSION = 2;

/** Every downloaded model is handled in 64 KiB chunks to keep memory flat. */
export const DOWNLOAD_CHUNK_RETRY_LIMIT = 3;

/** Warn the user before starting a download above this size (bytes). */
export const LARGE_DOWNLOAD_THRESHOLD_BYTES = 25 * 1024 * 1024;

/** Polling cadence for download progress (ms). */
export const DOWNLOAD_POLL_MS = 250;
