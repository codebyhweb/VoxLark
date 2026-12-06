import { EventEmitter, requireOptionalNativeModule } from 'expo';
import type {
  EngineInitResult,
  EngineOptions,
  EnginePaths,
  LinguaMindSpeechEvents,
  LinguaMindSpeechModule,
  NativeError,
  NativeRecognitionEvent,
} from '../../modules/speech-engine';

// Expo modules live in Expo's registry, not React Native's `NativeModules`.
const native = requireOptionalNativeModule<LinguaMindSpeechModule>('LinguaMindSpeech');

export class SpeechUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpeechUnavailableError';
  }
}

function requireNative(): LinguaMindSpeechModule {
  if (!native) {
    throw new SpeechUnavailableError(
      'The offline speech engine is not present in this build. Create a development build (npx expo run:android).',
    );
  }
  return native;
}

export const SpeechRecognition = {
  isAvailable(): Promise<boolean> {
    if (!native) return Promise.resolve(false);
    return native.isAvailable().catch(() => false);
  },

  loadModel(paths: EnginePaths, options: EngineOptions): Promise<EngineInitResult> {
    return requireNative().loadModel(paths, options);
  },

  unloadModel(): Promise<void> {
    return requireNative().unloadModel();
  },

  startListening(): Promise<void> {
    return requireNative().startListening();
  },

  pauseListening(): Promise<void> {
    return requireNative().pauseListening();
  },

  resumeListening(): Promise<void> {
    return requireNative().resumeListening();
  },

  stopListening(): Promise<void> {
    return requireNative().stopListening();
  },

  getState(): Promise<{ state: string }> {
    return requireNative().getState();
  },

  memoryInfo() {
    return requireNative().memoryInfo();
  },

  /** Subscribes to native recognition events. Returns an unsubscribe fn. */
  subscribe(handlers: {
    onFinal?: (event: NativeRecognitionEvent) => void;
    onPartial?: (event: NativeRecognitionEvent) => void;
    onLevel?: (event: { rms: number }) => void;
    onState?: (event: { state: string }) => void;
    onError?: (event: NativeError) => void;
  }): () => void {
    if (!native) return () => undefined;
    // Since Expo SDK 52 the native module object itself is the EventEmitter,
    // so it only needs to be narrowed to the declared events map.
    const emitter = native as unknown as EventEmitter<LinguaMindSpeechEvents>;
    const subs: { remove: () => void }[] = [];

    if (handlers.onFinal) subs.push(emitter.addListener('onFinal', handlers.onFinal));
    if (handlers.onPartial) subs.push(emitter.addListener('onPartial', handlers.onPartial));
    if (handlers.onLevel) subs.push(emitter.addListener('onLevel', handlers.onLevel));
    if (handlers.onState) subs.push(emitter.addListener('onState', handlers.onState));
    if (handlers.onError) subs.push(emitter.addListener('onError', handlers.onError));

    return () => subs.forEach((sub) => sub.remove());
  },
};
