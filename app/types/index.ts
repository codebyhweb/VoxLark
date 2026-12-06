export type ModelType = 'speech_recognition' | 'vad' | 'language_understanding';

export type ModelInstallStatus =
  | 'not_installed'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'installing'
  | 'installed'
  | 'failed'
  | 'corrupt';

export interface ModelFile {
  /** Filename relative to the model directory. Never contains separators. */
  name: string;
  /** Expected byte size of the extracted file. */
  size: number;
  /** Optional per-file SHA-256 (lowercase hex). */
  sha256?: string;
}

export interface ModelManifestEntry {
  id: string;
  name: string;
  description: string;
  type: ModelType;
  version: string;
  languages: string[];
  /** HTTPS URL of the distributable archive or single file. */
  downloadUrl: string;
  /** SHA-256 of the downloadable artifact (lowercase hex). */
  sha256: string;
  /** Exact byte size of the downloadable artifact. */
  downloadSize: number;
  /** Exact byte size after extraction on disk. */
  installedSize: number;
  format: 'tar.bz2' | 'onnx' | 'litertlm';
  archiveRootDir?: string;
  files: ModelFile[];
  /** Minimum free RAM the app should see before loading, in bytes. */
  minFreeRamBytes: number;
  quantization?: string;
  estimatedRamBytes?: number;
  license: string;
  homepage: string;
  /** Where the pinned checksum was obtained from. */
  checksumSource: string;
}

export interface InstalledModel {
  modelUuid: string;
  modelId: string;
  modelName: string;
  modelType: ModelType;
  modelVersion: string;
  /** Absolute path to the model directory (app-private storage). */
  modelPath: string;
  modelSize: number;
  installedAt: string;
  status: ModelInstallStatus;
}

export type DownloadState = 'idle' | 'downloading' | 'paused' | 'verifying' | 'installing' | 'failed' | 'completed';

export interface DownloadProgress {
  modelId: string;
  state: DownloadState;
  bytesReceived: number;
  totalBytes: number;
  /** 0..1, clamped. */
  fraction: number;
  errorMessage?: string;
  resumed: boolean;
}

export type ListeningState = 'idle' | 'preparing' | 'listening' | 'paused' | 'stopping';

export interface RecognitionResult {
  text: string;
  /** ISO-639-1 language code reported by the engine, '' when unknown. */
  language: string;
  isFinal: boolean;
  startMs: number;
  endMs: number;
}

export interface RecognitionEventMap {
  partial: RecognitionResult;
  final: RecognitionResult;
  error: { code: string; message: string };
  state: { state: ListeningState };
  level: { rms: number };
}

export interface EngineConfig {
  tokens: string;
  encoder: string;
  decoder: string;
  plm?: string;
  vadModel?: string;
  numThreads: number;
  language: string;
}

export interface ConversationRow {
  id: number;
  conversationUuid: string;
  detectedLanguage: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  messageCount: number;
  preview: string;
  status: 'active' | 'completed' | 'interrupted';
}

export interface MessageRow {
  id: number;
  conversationUuid: string;
  recognizedText: string;
  language: string;
  timestamp: string;
  interpretation?: {
    englishMeaning: string;
    speakerIntention: string;
    questionDetected: boolean;
    uncertaintyNote: string | null;
    processingStatus: 'pending' | 'completed' | 'failed';
    responses: Array<{
      englishResponse: string;
      translatedResponse: string;
      pronunciation: string;
      responseStyle: 'simple' | 'friendly' | 'polite' | 'formal';
    }>;
  };
}

export interface AppSettings {
  onboardingComplete: boolean;
  theme: 'dark' | 'light' | 'system';
  appLanguage: string;
  outputLanguage: string;
  autoLanguageDetection: boolean;
  numThreads: number;
  vadEnabled: boolean;
  historyEnabled: boolean;
  activeModelId: string | null;
  wifiOnlyDownloads: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  onboardingComplete: false,
  theme: 'system',
  appLanguage: 'en',
  outputLanguage: 'en',
  autoLanguageDetection: true,
  numThreads: 2,
  vadEnabled: true,
  historyEnabled: true,
  activeModelId: null,
  wifiOnlyDownloads: true,
};
