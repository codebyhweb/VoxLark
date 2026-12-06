/**
 * TypeScript surface of the LinguaMindSpeech native module.
 *
 * Every method rejects with a `SpeechError`-shaped object
 * ({ code, message }) where `code` is one of the SpeechErrorCode values.
 * Messages are already user-safe; raw native detail never crosses the bridge.
 */

export type SpeechErrorCode =
  | 'E_MODEL_MISSING'
  | 'E_MODEL_INVALID'
  | 'E_LOW_MEMORY'
  | 'E_MIC_PERMISSION'
  | 'E_MIC_BUSY'
  | 'E_ENGINE_INIT'
  | 'E_AUDIO'
  | 'E_STATE'
  | 'E_UNSUPPORTED_ABI';

export interface NativeError {
  code: SpeechErrorCode;
  message: string;
}

export interface EnginePaths {
  modelDir: string;
  tokens: string;
  encoder: string;
  decoder: string;
  vadModel?: string | null;
}

export interface EngineOptions {
  numThreads: number;
  vadThreshold: number;
  vadMinSilenceMs: number;
  vadMinSpeechMs: number;
  /** '' = auto detect (Whisper). */
  language: string;
}

export interface EngineInitResult {
  loadedMs: number;
  abi: string;
  memoryClassMb: number;
}

export interface NativeRecognitionEvent {
  text: string;
  language: string;
  isFinal: boolean;
  startMs: number;
  endMs: number;
}

/**
 * Events emitted by the native speech module. Declaring them lets
 * `EventEmitter` type `addListener` correctly on the TypeScript side.
 */
export type LinguaMindSpeechEvents = {
  onFinal: (event: NativeRecognitionEvent) => void;
  onPartial: (event: NativeRecognitionEvent) => void;
  onLevel: (event: { rms: number }) => void;
  onState: (event: { state: string }) => void;
  onError: (event: NativeError) => void;
};

export interface LinguaMindSpeechModule {
  isAvailable(): Promise<boolean>;
  loadModel(paths: EnginePaths, options: EngineOptions): Promise<EngineInitResult>;
  unloadModel(): Promise<void>;
  startListening(): Promise<void>;
  pauseListening(): Promise<void>;
  resumeListening(): Promise<void>;
  stopListening(): Promise<void>;
  getState(): Promise<{ state: string }>;
  /** Current process memory info, for the performance screen. */
  memoryInfo(): Promise<{ totalPssKb: number; freeRamBytes: number; abi: string }>;
}
