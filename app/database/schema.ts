/**
 * Schema + migrations. Bump DB_SCHEMA_VERSION and append a migration when
 * changing tables. `PRAGMA user_version` tracks the applied version.
 */

import { DB_SCHEMA_VERSION } from '../constants/config';
import { db } from './client';

const MIGRATION_1 = [
  `CREATE TABLE IF NOT EXISTS app_settings (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     setting_key TEXT NOT NULL UNIQUE,
     setting_value TEXT NOT NULL,
     updated_at TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS installed_models (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     model_uuid TEXT NOT NULL UNIQUE,
     model_id TEXT NOT NULL UNIQUE,
     model_name TEXT NOT NULL,
     model_type TEXT NOT NULL,
     model_version TEXT NOT NULL,
     model_path TEXT NOT NULL,
     model_size INTEGER NOT NULL DEFAULT 0,
     installed_at TEXT NOT NULL,
     status TEXT NOT NULL DEFAULT 'installed'
   )`,
  `CREATE TABLE IF NOT EXISTS conversations (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     conversation_uuid TEXT NOT NULL UNIQUE,
     detected_language TEXT NOT NULL DEFAULT '',
     started_at TEXT NOT NULL,
     ended_at TEXT,
     duration INTEGER NOT NULL DEFAULT 0,
     message_count INTEGER NOT NULL DEFAULT 0,
     status TEXT NOT NULL DEFAULT 'active',
     created_at TEXT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_conversations_started
     ON conversations (started_at DESC)`,
  `CREATE TABLE IF NOT EXISTS conversation_messages (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     conversation_uuid TEXT NOT NULL,
     recognized_text TEXT NOT NULL,
     language TEXT NOT NULL DEFAULT '',
     timestamp TEXT NOT NULL,
     seq INTEGER NOT NULL DEFAULT 0,
     FOREIGN KEY (conversation_uuid)
       REFERENCES conversations (conversation_uuid) ON DELETE CASCADE
   )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_conversation
     ON conversation_messages (conversation_uuid, seq)`,
  'PRAGMA user_version = 1',
];

const MIGRATION_2 = [
  `CREATE TABLE IF NOT EXISTS conversation_interpretations (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     interpretation_uuid TEXT NOT NULL UNIQUE,
     conversation_uuid TEXT NOT NULL,
     message_id INTEGER NOT NULL UNIQUE,
     original_text TEXT NOT NULL,
     detected_language TEXT NOT NULL DEFAULT '',
     english_meaning TEXT NOT NULL DEFAULT '',
     speaker_intention TEXT NOT NULL DEFAULT '',
     question_detected INTEGER NOT NULL DEFAULT 0,
     uncertainty_note TEXT,
     processing_status TEXT NOT NULL DEFAULT 'completed',
     created_at TEXT NOT NULL,
     FOREIGN KEY (conversation_uuid)
       REFERENCES conversations (conversation_uuid) ON DELETE CASCADE,
     FOREIGN KEY (message_id)
       REFERENCES conversation_messages (id) ON DELETE CASCADE
   )`,
  `CREATE INDEX IF NOT EXISTS idx_interpretations_conversation
     ON conversation_interpretations (conversation_uuid, id)`,
  `CREATE TABLE IF NOT EXISTS suggested_responses (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     response_uuid TEXT NOT NULL UNIQUE,
     interpretation_uuid TEXT NOT NULL,
     english_response TEXT NOT NULL,
     translated_response TEXT NOT NULL,
     pronunciation TEXT NOT NULL DEFAULT '',
     response_style TEXT NOT NULL DEFAULT 'friendly',
     created_at TEXT NOT NULL,
     FOREIGN KEY (interpretation_uuid)
       REFERENCES conversation_interpretations (interpretation_uuid) ON DELETE CASCADE
   )`,
  `CREATE INDEX IF NOT EXISTS idx_responses_interpretation
     ON suggested_responses (interpretation_uuid, id)`,
  `CREATE TABLE IF NOT EXISTS conversation_summaries (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     summary_uuid TEXT NOT NULL UNIQUE,
     conversation_uuid TEXT NOT NULL UNIQUE,
     summary_text TEXT NOT NULL,
     updated_at TEXT NOT NULL,
     FOREIGN KEY (conversation_uuid)
       REFERENCES conversations (conversation_uuid) ON DELETE CASCADE
   )`,
  'PRAGMA user_version = 2',
];

export async function migrate(name: string) {
  await db.open(name, DB_SCHEMA_VERSION);
  const rows = await db.query<{ user_version: number }>('PRAGMA user_version');
  const current = Number(rows[0]?.user_version ?? 0);
  if (current >= DB_SCHEMA_VERSION) return;

  await db.transaction(async () => {
    if (current < 1) {
      for (const sql of MIGRATION_1) {
        await db.execute(sql);
      }
    }
    if (current < 2) {
      for (const sql of MIGRATION_2) {
        await db.execute(sql);
      }
    }
  });
}
