export type ConversationSpeaker = 'speaker' | 'you';

export interface ContextTurn {
  speaker: ConversationSpeaker;
  text: string;
  language: string;
}

export interface BoundedConversationContext {
  summary: string;
  turns: ContextTurn[];
}

const MAX_CONTEXT_CHARS = 1200;
const MAX_SUMMARY_CHARS = 400;
const MAX_RECENT_TURNS = 8;

export class ConversationContextManager {
  build(summary: string | null, turns: ContextTurn[]): BoundedConversationContext {
    const compactSummary = (summary ?? '').trim().slice(-MAX_SUMMARY_CHARS);
    let remainingChars = Math.max(0, MAX_CONTEXT_CHARS - compactSummary.length);
    const recent: ContextTurn[] = [];

    for (const turn of turns.slice(-MAX_RECENT_TURNS).reverse()) {
      if (remainingChars <= 0) break;
      const text = turn.text.trim();
      if (!text) continue;
      const keptText = text.length > remainingChars ? text.slice(-remainingChars) : text;
      recent.push({ ...turn, text: keptText });
      remainingChars -= keptText.length;
    }

    return { summary: compactSummary, turns: recent.reverse() };
  }
}