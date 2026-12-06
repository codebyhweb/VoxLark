import { ConversationContextManager } from '../../app/services/ConversationContextManager';
import { ConversationUnderstandingService } from '../../app/services/ConversationUnderstandingService';

describe('ConversationContextManager', () => {
  it('keeps bounded recent Arabic turns in their original order', () => {
    const context = new ConversationContextManager().build(null, [
      { speaker: 'speaker', text: 'هل أنت جديد هنا؟', language: 'ar' },
      { speaker: 'you', text: 'نعم، أنا جديد هنا.', language: 'ar' },
      { speaker: 'speaker', text: 'من أين أنت؟', language: 'ar' },
    ]);

    expect(context.turns.map((turn) => turn.text)).toEqual([
      'هل أنت جديد هنا؟',
      'نعم، أنا جديد هنا.',
      'من أين أنت؟',
    ]);
    expect(context.turns).toHaveLength(3);
  });

  it('caps the context size and retains the most recent text', () => {
    const turns = Array.from({ length: 10 }, (_, index) => ({
      speaker: 'speaker' as const,
      text: `محادثة ${index} `.repeat(30),
      language: 'ar',
    }));
    const context = new ConversationContextManager().build('ملخص سابق', turns);

    expect(context.turns.length).toBeLessThanOrEqual(8);
    expect(context.summary).toBe('ملخص سابق');
    expect(context.turns.at(-1)?.text).toContain('محادثة 9');
    expect(context.summary.length + context.turns.reduce((sum, turn) => sum + turn.text.length, 0))
      .toBeLessThanOrEqual(1200);
  });
});

describe('ConversationUnderstandingService', () => {
  const input = {
    originalText: 'من أين أنت؟',
    detectedLanguage: 'ar',
    speakerLanguage: 'ar',
    preferredResponseLanguage: 'en',
    responseStyle: 'friendly' as const,
    previousTurns: [],
  };

  it('preserves recognized Arabic when the runtime returns malformed output', async () => {
    const generate = jest.fn().mockResolvedValue('not json');
    const service = new ConversationUnderstandingService({ generate });
    const result = await service.analyze(input);

    expect(generate).toHaveBeenCalledTimes(2);
    expect(result.originalText).toBe(input.originalText);
    expect(result.processingStatus).toBe('failed');
    expect(result.responses).toEqual([]);
  });

  it('accepts a structurally valid result without inventing a confidence score', async () => {
    const generate = jest.fn().mockResolvedValue(JSON.stringify({
      englishMeaning: 'They are asking where you are from.',
      speakerIntention: 'Asking about your country of origin.',
      questionDetected: true,
      uncertaintyNote: null,
      responses: [{
        englishResponse: 'I am from Nigeria.',
        translatedResponse: 'أنا من نيجيريا.',
        pronunciation: 'Ana min Nigeria.',
      }],
    }));
    const service = new ConversationUnderstandingService({ generate });
    const result = await service.analyze(input);

    expect(result.processingStatus).toBe('completed');
    expect(result.originalText).toBe(input.originalText);
    expect(result.responses[0]?.translatedResponse).toBe('أنا من نيجيريا.');
    expect('confidence' in result).toBe(false);
  });

  it('does not call inference for an empty transcript', async () => {
    const generate = jest.fn();
    const service = new ConversationUnderstandingService({ generate });
    const result = await service.analyze({ ...input, originalText: '   ' });

    expect(generate).not.toHaveBeenCalled();
    expect(result.processingStatus).toBe('failed');
  });

  it('summarizes older Arabic turns in order without dropping earlier batches', async () => {
    const generate = jest.fn()
      .mockResolvedValueOnce('ملخص للأسئلة الأولى')
      .mockResolvedValueOnce('ملخص للمحادثة كاملة');
    const service = new ConversationUnderstandingService({ generate });
    const turns = Array.from({ length: 10 }, (_, index) => ({
      speaker: 'speaker' as const,
      text: `سؤال ${index + 1}`,
      language: 'ar',
    }));

    const result = await service.summarize(null, turns);

    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[0]?.[0]).toContain('سؤال 1');
    expect(generate.mock.calls[0]?.[0]).toContain('سؤال 8');
    expect(generate.mock.calls[1]?.[0]).toContain('ملخص للأسئلة الأولى');
    expect(generate.mock.calls[1]?.[0]).toContain('سؤال 9');
    expect(generate.mock.calls[1]?.[0]).toContain('سؤال 10');
    expect(result).toBe('ملخص للمحادثة كاملة');
  });
});