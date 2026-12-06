import type { ConversationRow, MessageRow } from '../types';
import { db } from './client';

interface ConversationDbRow {
  conversation_uuid: string;
  detected_language: string;
  started_at: string;
  ended_at: string | null;
  duration: number;
  message_count: number;
  status: string;
  preview: string | null;
}

function mapConversation(row: ConversationDbRow): ConversationRow {
  return {
    id: 0,
    conversationUuid: row.conversation_uuid,
    detectedLanguage: row.detected_language,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSeconds: Number(row.duration ?? 0),
    messageCount: Number(row.message_count ?? 0),
    preview: row.preview ?? '',
    status: (row.status as ConversationRow['status']) ?? 'completed',
  };
}

export async function createConversation(uuid: string, language: string): Promise<void> {
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO conversations
       (conversation_uuid, detected_language, started_at, ended_at, duration,
        message_count, status, created_at)
     VALUES (?, ?, ?, NULL, 0, 0, 'active', ?)`,
    [uuid, language, now, now],
  );
}

export async function finishConversation(
  uuid: string,
  durationSeconds: number,
  status: 'completed' | 'interrupted',
): Promise<void> {
  await db.execute(
    `UPDATE conversations
       SET ended_at = ?, duration = ?, status = ?
     WHERE conversation_uuid = ?`,
    [new Date().toISOString(), Math.max(0, Math.round(durationSeconds)), status, uuid],
  );
}

export async function addMessage(
  uuid: string,
  text: string,
  language: string,
): Promise<number | null> {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const seqRow = await db.query<{ next_seq: number }>(
    'SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq FROM conversation_messages WHERE conversation_uuid = ?',
    [uuid],
  );
  const seq = Number(seqRow[0]?.next_seq ?? 1);
  let messageId: number | null = null;
  await db.transaction(async () => {
    const result = await db.execute(
      `INSERT INTO conversation_messages
         (conversation_uuid, recognized_text, language, timestamp, seq)
       VALUES (?, ?, ?, ?, ?)`,
      [uuid, trimmed, language, new Date().toISOString(), seq],
    );
    messageId = result.insertId > 0 ? result.insertId : null;
    await db.execute(
      `UPDATE conversations
         SET message_count = message_count + 1,
             detected_language = CASE
               WHEN detected_language = '' THEN ?
               ELSE detected_language
             END
       WHERE conversation_uuid = ?`,
      [language, uuid],
    );
  });
  return messageId;
}

export async function ensureConversation(uuid: string, language: string): Promise<void> {
  const rows = await db.query<{ n: number }>(
    'SELECT COUNT(*) AS n FROM conversations WHERE conversation_uuid = ?',
    [uuid],
  );
  if (Number(rows[0]?.n ?? 0) === 0) {
    await createConversation(uuid, language);
  }
}

export async function listConversations(limit = 100): Promise<ConversationRow[]> {
  const rows = await db.query<ConversationDbRow>(
    `SELECT c.conversation_uuid, c.detected_language, c.started_at, c.ended_at,
            c.duration, c.message_count, c.status,
            (SELECT recognized_text FROM conversation_messages m
               WHERE m.conversation_uuid = c.conversation_uuid
               ORDER BY m.seq ASC LIMIT 1) AS preview
       FROM conversations c
      WHERE c.message_count > 0 OR c.status = 'active'
      ORDER BY c.started_at DESC
      LIMIT ?`,
    [limit],
  );
  return rows.map(mapConversation);
}

export async function getMessages(uuid: string): Promise<MessageRow[]> {
  const rows = await db.query<{
    id: number;
    conversation_uuid: string;
    recognized_text: string;
    language: string;
    timestamp: string;
  }>(
    `SELECT id, conversation_uuid, recognized_text, language, timestamp
       FROM conversation_messages
      WHERE conversation_uuid = ?
      ORDER BY seq ASC`,
    [uuid],
  );
  return rows.map((r) => ({
    id: r.id,
    conversationUuid: r.conversation_uuid,
    recognizedText: r.recognized_text,
    language: r.language,
    timestamp: r.timestamp,
  }));
}

export async function deleteConversation(uuid: string): Promise<void> {
  await db.transaction(async () => {
    await db.execute('DELETE FROM conversation_messages WHERE conversation_uuid = ?', [uuid]);
    await db.execute('DELETE FROM conversations WHERE conversation_uuid = ?', [uuid]);
  });
}

/**
 * Removes conversations that produced no recognised speech (for example a
 * session where history was disabled). Keeps the history list honest.
 */
export async function deleteEmptyConversations(): Promise<void> {
  await db.execute(
    `DELETE FROM conversations
      WHERE message_count = 0
        AND NOT EXISTS (
          SELECT 1 FROM conversation_messages m
          WHERE m.conversation_uuid = conversations.conversation_uuid
        )`,
  );
}

export async function deleteAllConversations(): Promise<void> {
  await db.transaction(async () => {
    await db.execute('DELETE FROM conversation_messages');
    await db.execute('DELETE FROM conversations');
  });
}

export async function countConversations(): Promise<number> {
  const rows = await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM conversations');
  return Number(rows[0]?.n ?? 0);
}
