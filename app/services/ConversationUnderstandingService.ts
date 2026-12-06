import {
  ConversationContextManager,
  type ContextTurn,
} from './ConversationContextManager';
import type { ResponseStyle } from '../database/interpretationsRepository';

export interface LanguageModelRuntime {
  generate(prompt: string, maxOutputTokens: number): Promise<string>;
}

export interface UnderstandingInput {
  originalText: string;
  detectedLanguage: string;
  speakerLanguage: string;
  preferredResponseLanguage: string;
  responseStyle: ResponseStyle;
  previousTurns: ContextTurn[];
  summary?: string | null;
}

export interface SuggestedReply {
  englishResponse: string;
  translatedResponse: string;
  pronunciation: string;
}

export interface UnderstandingOutput {
  englishMeaning: string;
  speakerIntention: string;
  questionDetected: boolean;
  uncertaintyNote: string | null;
  responses: SuggestedReply[];
}

export interface UnderstandingResult extends UnderstandingOutput {
  originalText: string;
  detectedLanguage: string;
  processingStatus: 'completed' | 'failed';
}

const MAX_OUTPUT_TOKENS = 384;

function parseOutput(text: string): UnderstandingOutput {
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid model response');

  const value = parsed as Record<string, unknown>;
  if (
    typeof value.englishMeaning !== 'string' ||
    !value.englishMeaning.trim() ||
    typeof value.speakerIntention !== 'string' ||
    typeof value.questionDetected !== 'boolean' ||
    !(typeof value.uncertaintyNote === 'string' || value.uncertaintyNote === null) ||
    !Array.isArray(value.responses) ||
    value.responses.length > 3
  ) {
    throw new Error('Invalid model response');
  }

  const responses = value.responses.map((response): SuggestedReply => {
    if (!response || typeof response !== 'object') throw new Error('Invalid model response');
    const reply = response as Record<string, unknown>;
    if (
      typeof reply.englishResponse !== 'string' ||
      !reply.englishResponse.trim() ||
      typeof reply.translatedResponse !== 'string' ||
      !reply.translatedResponse.trim() ||
      typeof reply.pronunciation !== 'string'
    ) {
      throw new Error('Invalid model response');
    }
    return {
      englishResponse: reply.englishResponse.trim(),
      translatedResponse: reply.translatedResponse.trim(),
      pronunciation: reply.pronunciation.trim(),
    };
  });

  return {
    englishMeaning: value.englishMeaning.trim(),
    speakerIntention: value.speakerIntention.trim(),
    questionDetected: value.questionDetected,
    uncertaintyNote: value.uncertaintyNote?.trim() || null,
    responses,
  };
}

export class ConversationUnderstandingService {
  private readonly contextManager = new ConversationContextManager();

  constructor(private readonly runtime: LanguageModelRuntime) {}

  async summarize(summary: string | null, turns: ContextTurn[]): Promise<string> {
    let compact = summary?.trim().slice(-400) ?? '';
    for (let offset = 0; offset < turns.length; offset += 8) {
      const batch = this.contextManager.build(compact, turns.slice(offset, offset + 8));
      const prompt = [
        'Compress this conversation context into a factual note of at most 80 words. Preserve explicit names, places, preferences, questions and answers. Do not infer missing facts.',
        `Existing summary and next chronological turns: ${JSON.stringify(batch)}`,
        'Return only the compact summary.',
      ].join('\n');
      const result = await this.runtime.generate(prompt, 128);
      compact = result.trim().slice(0, 400);
      if (!compact) throw new Error('The local model returned an empty conversation summary.');
    }
    return compact;
  }

  async analyze(input: UnderstandingInput): Promise<UnderstandingResult> {
    const originalText = input.originalText;
    const fallback: UnderstandingResult = {
      originalText,
      detectedLanguage: input.detectedLanguage,
      englishMeaning: '',
      speakerIntention: '',
      questionDetected: false,
      uncertaintyNote: 'Interpretation is unavailable; the recognized speech is preserved.',
      responses: [],
      processingStatus: 'failed',
    };
    if (!originalText.trim()) return fallback;

    const context = this.contextManager.build(input.summary ?? null, input.previousTurns);
    const prompt = this.createPrompt(input, context);

    try {
      const first = await this.runtime.generate(prompt, MAX_OUTPUT_TOKENS);
      try {
        return this.complete(originalText, input.detectedLanguage, parseOutput(first));
      } catch {
        const retry = await this.runtime.generate(
          `${prompt}\nYour previous response was invalid. Return only valid JSON matching the requested fields.`,
          MAX_OUTPUT_TOKENS,
        );
        return this.complete(originalText, input.detectedLanguage, parseOutput(retry));
      }
    } catch {
      return fallback;
    }
  }

  private createPrompt(
    input: UnderstandingInput,
    context: ReturnType<ConversationContextManager['build']>,
  ): string {
    return [
      'You are an offline conversation interpreter. Explain what the speaker means in concise, natural English; distinguish literal meaning from inferred intent and state uncertainty instead of guessing. Do not invent missing words or confidence percentages.',
      'Use only the supplied speech and context. Suggest up to three useful replies in the requested language, with a readable Latin pronunciation when applicable. Do not claim certainty when the speech is unclear.',
      `Preferred response language: ${input.preferredResponseLanguage}`,
      `Translate each suggested reply into the speaker's language: ${input.speakerLanguage}`,
      `Reply style: ${input.responseStyle}`,
      `Recent context: ${JSON.stringify(context)}`,
      `Current recognized speech: ${JSON.stringify(input.originalText)}`,
      `Detected language code: ${JSON.stringify(input.detectedLanguage)}`,
      'Return only a JSON object with fields englishMeaning (string), speakerIntention (string), questionDetected (boolean), uncertaintyNote (string or null), and responses (array of at most three objects with englishResponse, translatedResponse, pronunciation strings).',
    ].join('\n');
  }

  private complete(
    originalText: string,
    detectedLanguage: string,
    output: UnderstandingOutput,
  ): UnderstandingResult {
    return {
      originalText,
      detectedLanguage,
      ...output,
      processingStatus: 'completed',
    };
  }
}