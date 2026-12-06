import { db } from './client';

export type ProcessingStatus = 'pending' | 'completed' | 'failed';
export type ResponseStyle = 'simple' | 'friendly' | 'polite' | 'formal';

export interface SuggestedResponseRecord {
  responseUuid: string;
  englishResponse: string;
  translatedResponse: string;
  pronunciation: string;
  responseStyle: ResponseStyle;
}

export interface InterpretationRecord {
  interpretationUuid: string;
  conversationUuid: string;
  messageId: number;
  originalText: string;
  detectedLanguage: string;
  englishMeaning: string;
  speakerIntention: string;
  questionDetected: boolean;
  uncertaintyNote: string | null;
  processingStatus: ProcessingStatus;
  createdAt: string;
  responses: SuggestedResponseRecord[];
}

export interface ConversationSummaryRecord {
  summaryUuid: string;
  conversationUuid: string;
  summaryText: string;
  updatedAt: string;
}

export async function getConversationSummary(
  conversationUuid: string,
): Promise<ConversationSummaryRecord | null> {
  const rows = await db.query<{
    summary_uuid: string;
    conversation_uuid: string;
    summary_text: string;
    updated_at: string;
  }>(
    `SELECT summary_uuid, conversation_uuid, summary_text, updated_at
       FROM conversation_summaries
      WHERE conversation_uuid = ?
      LIMIT 1`,
    [conversationUuid],
  );
  const row = rows[0];
  return row ? {
    summaryUuid: row.summary_uuid,
    conversationUuid: row.conversation_uuid,
    summaryText: row.summary_text,
    updatedAt: row.updated_at,
  } : null;
}

export async function clearConversationSummary(conversationUuid: string): Promise<void> {
  await db.execute('DELETE FROM conversation_summaries WHERE conversation_uuid = ?', [conversationUuid]);
}

export async function saveInterpretation(record: InterpretationRecord): Promise<void> {
  await db.transaction(async () => {
    const existing = await db.query<{ interpretation_uuid: string }>(
      'SELECT interpretation_uuid FROM conversation_interpretations WHERE message_id = ? LIMIT 1',
      [record.messageId],
    );
    const interpretationUuid = existing[0]?.interpretation_uuid ?? record.interpretationUuid;
    await db.execute(
      'DELETE FROM suggested_responses WHERE interpretation_uuid = ?',
      [interpretationUuid],
    );
    await db.execute(
      `INSERT INTO conversation_interpretations
         (interpretation_uuid, conversation_uuid, message_id, original_text,
          detected_language, english_meaning, speaker_intention, question_detected,
          uncertainty_note, processing_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(message_id) DO UPDATE SET
         english_meaning = excluded.english_meaning,
         speaker_intention = excluded.speaker_intention,
         question_detected = excluded.question_detected,
         uncertainty_note = excluded.uncertainty_note,
         processing_status = excluded.processing_status,
         created_at = excluded.created_at`,
      [
        interpretationUuid,
        record.conversationUuid,
        record.messageId,
        record.originalText,
        record.detectedLanguage,
        record.englishMeaning,
        record.speakerIntention,
        record.questionDetected ? 1 : 0,
        record.uncertaintyNote,
        record.processingStatus,
        record.createdAt,
      ],
    );

    for (const response of record.responses) {
      await db.execute(
        `INSERT INTO suggested_responses
           (response_uuid, interpretation_uuid, english_response,
            translated_response, pronunciation, response_style, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          response.responseUuid,
          interpretationUuid,
          response.englishResponse,
          response.translatedResponse,
          response.pronunciation,
          response.responseStyle,
          record.createdAt,
        ],
      );
    }
  });
}

export async function saveConversationSummary(
  summary: ConversationSummaryRecord,
): Promise<void> {
  await db.execute(
    `INSERT INTO conversation_summaries
       (summary_uuid, conversation_uuid, summary_text, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(conversation_uuid) DO UPDATE SET
       summary_text = excluded.summary_text,
       updated_at = excluded.updated_at`,
    [summary.summaryUuid, summary.conversationUuid, summary.summaryText, summary.updatedAt],
  );
}

export interface InterpretationHistoryRecord {
  messageId: number;
  englishMeaning: string;
  speakerIntention: string;
  questionDetected: boolean;
  uncertaintyNote: string | null;
  processingStatus: ProcessingStatus;
  responses: SuggestedResponseRecord[];
}

export async function getInterpretationsForConversation(
  conversationUuid: string,
): Promise<InterpretationHistoryRecord[]> {
  const rows = await db.query<{
    message_id: number;
    interpretation_uuid: string;
    english_meaning: string;
    speaker_intention: string;
    question_detected: number;
    uncertainty_note: string | null;
    processing_status: ProcessingStatus;
  }>(
    `SELECT message_id, interpretation_uuid, english_meaning, speaker_intention,
            question_detected, uncertainty_note, processing_status
       FROM conversation_interpretations
      WHERE conversation_uuid = ?
      ORDER BY id ASC`,
    [conversationUuid],
  );
  if (rows.length === 0) return [];

  const responseRows = await db.query<{
    interpretation_uuid: string;
    english_response: string;
    translated_response: string;
    pronunciation: string;
    response_style: ResponseStyle;
  }>(
    `SELECT interpretation_uuid, english_response, translated_response,
            pronunciation, response_style
       FROM suggested_responses
      WHERE interpretation_uuid IN (${rows.map(() => '?').join(', ')})
      ORDER BY id ASC`,
    rows.map((row) => row.interpretation_uuid),
  );

  return rows.map((row) => ({
    messageId: Number(row.message_id),
    englishMeaning: row.english_meaning,
    speakerIntention: row.speaker_intention,
    questionDetected: row.question_detected === 1,
    uncertaintyNote: row.uncertainty_note,
    processingStatus: row.processing_status,
    responses: responseRows
      .filter((response) => response.interpretation_uuid === row.interpretation_uuid)
      .map((response) => ({
        responseUuid: '',
        englishResponse: response.english_response,
        translatedResponse: response.translated_response,
        pronunciation: response.pronunciation,
        responseStyle: response.response_style,
      })),
  }));
}