export interface LanguageModelLoadResult {
  loadedMs: number;
  availableRamBytes: number;
  totalRamBytes: number;
}

export interface LanguageModelMemoryInfo {
  availableRamBytes: number;
  totalRamBytes: number;
  lowMemory: boolean;
}

export interface LinguaMindLanguageModelModule {
  isAvailable(): Promise<boolean>;
  loadModel(modelPath: string): Promise<LanguageModelLoadResult>;
  generate(prompt: string, maxOutputTokens: number): Promise<string>;
  cancelInference(): Promise<void>;
  unloadModel(): Promise<void>;
  memoryInfo(): Promise<LanguageModelMemoryInfo>;
  isVoiceAvailable(language: string): Promise<boolean>;
  speak(text: string, language: string, rate: number): Promise<void>;
  stopSpeech(): Promise<void>;
  copyText(text: string): Promise<void>;
}