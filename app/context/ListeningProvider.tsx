import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { addMessage, createConversation, deleteConversation, finishConversation } from '../database/conversationsRepository';
import {
  clearConversationSummary,
  getConversationSummary,
  saveConversationSummary,
  saveInterpretation,
} from '../database/interpretationsRepository';
import { ensureMicrophonePermission, releaseAudioResources } from '../services/AudioManager';
import { buildEngineConfig } from '../services/EngineConfig';
import { ModelManager } from '../services/ModelManager';
import { ConversationUnderstandingService } from '../services/ConversationUnderstandingService';
import { LanguageModelService } from '../services/LanguageModelService';
import { SpeechRecognition } from '../services/SpeechRecognition';
import type { ListeningState, RecognitionResult } from '../types';
import { AppError, toAppError } from '../utils/errors';
import { log } from '../utils/log';
import { uuidv4 } from '../utils/uuid';
import { useSettings } from './SettingsProvider';

export interface TranscriptLine extends RecognitionResult {
  id: string;
  messageId?: number;
  interpretation?: Awaited<ReturnType<ConversationUnderstandingService['analyze']>>;
}

interface ListeningContextValue {
  state: ListeningState;
  error: AppError | null;
  level: number;
  lines: TranscriptLine[];
  conversationUuid: string | null;
  elapsedSeconds: number;
  engineReady: boolean;
  engineLoading: boolean;
  processingLineId: string | null;
  start(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  understand(lineId: string): Promise<void>;
  clearContext(): Promise<void>;
  clearError(): void;
}

const ListeningContext = createContext<ListeningContextValue | null>(null);

export function ListeningProvider({ children }: { children: React.ReactNode }) {
  const { settings } = useSettings();
  const [state, setState] = useState<ListeningState>('idle');
  const [error, setError] = useState<AppError | null>(null);
  const [level, setLevel] = useState(0);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [conversationUuid, setConversationUuid] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [engineReady, setEngineReady] = useState(false);
  const [engineLoading, setEngineLoading] = useState(false);
  const [processingLineId, setProcessingLineId] = useState<string | null>(null);

  const conversationRef = useRef<string | null>(null);
  const historyEnabledRef = useRef(settings.historyEnabled);
  historyEnabledRef.current = settings.historyEnabled;
  const stateRef = useRef<ListeningState>('idle');
  stateRef.current = state;
  const resumedFromBackground = useRef(false);
  const contextStartIndex = useRef(0);

  // The engine must be unloaded before its model files are deleted.
  useEffect(() => {
    ModelManager.setUnloadHook(async () => {
      try {
        await SpeechRecognition.stopListening();
        await SpeechRecognition.unloadModel();
      } catch {
        // engine may already be idle
      }
      setEngineReady(false);
      setState('idle');
    });
    return () => ModelManager.setUnloadHook(null);
  }, []);

  // Native events -> React state + persistence.
  useEffect(() => {
    const unsubscribe = SpeechRecognition.subscribe({
      onFinal: (event) => {
        const line: TranscriptLine = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          text: event.text,
          language: event.language,
          isFinal: true,
          startMs: event.startMs,
          endMs: event.endMs,
        };
        setLines((prev) => [...prev, line]);
        const uuid = conversationRef.current;
        if (uuid) {
          addMessage(uuid, event.text, event.language)
            .then((messageId) => {
              if (messageId !== null) {
                setLines((previous) => previous.map((item) => item.id === line.id ? { ...item, messageId } : item));
              }
            })
            .catch((e) => log.warn('save message failed', e));
        }
      },
      onLevel: (event) => setLevel(event.rms),
      onError: (event) => setError(toAppError(event)),
      onState: (event) => {
        if (event.state === 'error') setState('idle');
      },
    });
    return unsubscribe;
  }, []);

  // Session timer.
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  // Pause the microphone when the app leaves the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' || next === 'inactive') {
        if (stateRef.current === 'listening') {
          resumedFromBackground.current = true;
          setState('paused');
          SpeechRecognition.pauseListening().catch(() => undefined);
        }
        return;
      }
      if (next === 'active' && resumedFromBackground.current) {
        resumedFromBackground.current = false;
        SpeechRecognition.resumeListening()
          .then(() => setState('listening'))
          .catch(() => setState('paused'));
      }
    });
    return () => sub.remove();
  }, []);

  const prepareEngine = useCallback(async () => {
    if (!settings.activeModelId) {
      throw new AppError('MODEL_MISSING', 'No speech model is installed yet. Download one to start listening.');
    }
    setEngineLoading(true);
    try {
      const available = await SpeechRecognition.isAvailable();
      if (!available) {
        throw new AppError(
          'ENGINE_INIT_FAILED',
          'The offline speech engine is missing from this build. Rebuild the development client.',
        );
      }
      const { paths, options } = await buildEngineConfig(
        settings.activeModelId,
        settings.numThreads,
        settings.vadEnabled,
        settings.autoLanguageDetection,
      );
      await SpeechRecognition.loadModel(paths, options);
      setEngineReady(true);
    } finally {
      setEngineLoading(false);
    }
  }, [settings.activeModelId, settings.numThreads, settings.vadEnabled, settings.autoLanguageDetection]);

  const start = useCallback(async () => {
    if (stateRef.current === 'listening' || stateRef.current === 'preparing') return;
    // A paused session resumes rather than starting a new conversation.
    if (stateRef.current === 'paused' && conversationRef.current) {
      try {
        await SpeechRecognition.resumeListening();
        setState('listening');
      } catch (e) {
        setError(toAppError(e));
      }
      return;
    }

    setError(null);
    setState('preparing');
    try {
      const permission = await ensureMicrophonePermission();
      if (permission !== 'granted') {
        throw new AppError(
          'MIC_PERMISSION',
          permission === 'blocked'
            ? 'Microphone access is blocked. Enable it in Android settings to keep listening.'
            : 'Microphone access is off. Allow it in Android settings to start listening.',
        );
      }

      if (!engineReady) await prepareEngine();

      // A conversation row always exists while listening so phrases are never
      // lost mid-session; it is deleted on stop when history is disabled.
      const uuid = uuidv4();
      conversationRef.current = uuid;
      setConversationUuid(uuid);
      setLines([]);
      contextStartIndex.current = 0;
      await createConversation(uuid, '');

      await SpeechRecognition.startListening();
      setStartedAt(Date.now());
      setElapsedSeconds(0);
      setState('listening');
    } catch (e) {
      const appError = toAppError(e);
      log.error('start failed', appError.technical ?? appError.message);
      setError(appError);
      setState('idle');
      conversationRef.current = null;
      setConversationUuid(null);
      await releaseAudioResources();
    }
  }, [engineReady, prepareEngine]);

  const pause = useCallback(async () => {
    if (stateRef.current !== 'listening') return;
    try {
      await SpeechRecognition.pauseListening();
      setState('paused');
    } catch (e) {
      setError(toAppError(e));
    }
  }, []);

  const resume = useCallback(async () => {
    if (stateRef.current !== 'paused') return;
    try {
      if (!engineReady) {
        await prepareEngine();
        await SpeechRecognition.startListening();
      } else {
        await SpeechRecognition.resumeListening();
      }
      setState('listening');
    } catch (e) {
      setError(toAppError(e));
    }
  }, [engineReady, prepareEngine]);

  const stop = useCallback(async () => {
    if (stateRef.current === 'idle' || stateRef.current === 'stopping') return;
    setState('stopping');
    const uuid = conversationRef.current;
    const duration = startedAt ? (Date.now() - startedAt) / 1000 : 0;
    try {
      await SpeechRecognition.stopListening();
    } catch (e) {
      log.warn('stop failed', e);
    }

    if (uuid) {
      try {
        if (historyEnabledRef.current) {
          await finishConversation(uuid, duration, 'completed');
        } else {
          await deleteConversation(uuid);
        }
      } catch (e) {
        log.warn('finalise conversation failed', e);
      }
    }

    conversationRef.current = null;
    setConversationUuid(null);
    setStartedAt(null);
    setLevel(0);
    setState('idle');
  }, [startedAt]);

  const understand = useCallback(async (lineId: string) => {
    if (stateRef.current === 'listening' || processingLineId) return;
    const line = lines.find((item) => item.id === lineId);
    const conversationUuid = conversationRef.current;
    if (!line || !conversationUuid || !line.messageId) {
      setError(new AppError('UNKNOWN', 'Pause listening and wait for the phrase to finish saving first.'));
      return;
    }

    setProcessingLineId(lineId);
    setError(null);
    const speechWasReady = engineReady;
    try {
      if (speechWasReady) {
        await SpeechRecognition.unloadModel();
        setEngineReady(false);
      }

      const installedLanguageModel = (await ModelManager.installedModels())
        .find((model) => model.modelType === 'language_understanding' && model.status === 'installed');
      if (!installedLanguageModel) {
        throw new AppError('MODEL_MISSING', 'Download the experimental offline language model first.');
      }

      await LanguageModelService.loadInstalled(installedLanguageModel.modelId);
      const understanding = new ConversationUnderstandingService(LanguageModelService);
      const lineIndex = lines.findIndex((item) => item.id === lineId);
      const previousTurns = lines
        .slice(contextStartIndex.current, Math.max(contextStartIndex.current, lineIndex))
        .map((item) => ({ speaker: 'speaker' as const, text: item.text, language: item.language }));
      const priorSummary = await getConversationSummary(conversationUuid);
      let summary = priorSummary?.summaryText ?? null;
      if (previousTurns.length > 8) {
        const recentTurnCount = 8;
        const olderTurns = previousTurns.slice(0, -recentTurnCount);
        summary = await understanding.summarize(summary, olderTurns);
        await saveConversationSummary({
          summaryUuid: priorSummary?.summaryUuid ?? uuidv4(),
          conversationUuid,
          summaryText: summary,
          updatedAt: new Date().toISOString(),
        });
        contextStartIndex.current = Math.max(contextStartIndex.current, lineIndex - recentTurnCount);
      }
      const result = await understanding.analyze({
        originalText: line.text,
        detectedLanguage: line.language,
        speakerLanguage: line.language,
        preferredResponseLanguage: settings.outputLanguage,
        responseStyle: 'friendly',
        previousTurns,
        summary,
      });

      await saveInterpretation({
        interpretationUuid: uuidv4(),
        conversationUuid,
        messageId: line.messageId,
        originalText: line.text,
        detectedLanguage: line.language,
        englishMeaning: result.englishMeaning,
        speakerIntention: result.speakerIntention,
        questionDetected: result.questionDetected,
        uncertaintyNote: result.uncertaintyNote,
        processingStatus: result.processingStatus,
        createdAt: new Date().toISOString(),
        responses: result.responses.map((response) => ({
          responseUuid: uuidv4(),
          ...response,
          responseStyle: 'friendly',
        })),
      });
      setLines((previous) => previous.map((item) => item.id === lineId ? { ...item, interpretation: result } : item));
      if (result.processingStatus === 'failed') {
        setError(new AppError('UNKNOWN', result.uncertaintyNote ?? 'The phrase could not be interpreted.'));
      }
    } catch (e) {
      setError(e instanceof AppError ? e : new AppError('UNKNOWN', e instanceof Error ? e.message : 'Local understanding failed.'));
    } finally {
      await LanguageModelService.unload().catch((e) => log.warn('language model unload failed', e));
      setProcessingLineId(null);
    }
  }, [engineReady, lines, processingLineId, settings.outputLanguage]);

  const clearContext = useCallback(async () => {
    const uuid = conversationRef.current;
    contextStartIndex.current = lines.length;
    if (uuid) await clearConversationSummary(uuid);
  }, [lines.length]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<ListeningContextValue>(
    () => ({
      state,
      error,
      level,
      lines,
      conversationUuid,
      elapsedSeconds,
      engineReady,
      engineLoading,
      processingLineId,
      start,
      pause,
      resume,
      stop,
      understand,
      clearContext,
      clearError,
    }),
    [
      state,
      error,
      level,
      lines,
      conversationUuid,
      elapsedSeconds,
      engineReady,
      engineLoading,
      processingLineId,
      start,
      pause,
      resume,
      stop,
      understand,
      clearContext,
      clearError,
    ],
  );

  return <ListeningContext.Provider value={value}>{children}</ListeningContext.Provider>;
}

export function useListening(): ListeningContextValue {
  const ctx = useContext(ListeningContext);
  if (!ctx) throw new Error('useListening must be used inside ListeningProvider');
  return ctx;
}
