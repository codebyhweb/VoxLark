import { requireOptionalNativeModule } from 'expo';

import { findManifestEntry } from '../constants/models';
import { getModel } from '../database/modelsRepository';
import type {
  LanguageModelLoadResult,
  LanguageModelMemoryInfo,
  LinguaMindLanguageModelModule,
} from '../../modules/language-understanding';
import { ModelManager } from './ModelManager';
import { safeJoin } from './StorageManager';

// Expo modules live in Expo's registry, not React Native's `NativeModules`.
const native = requireOptionalNativeModule<LinguaMindLanguageModelModule>(
  'LinguaMindLanguageModel',
);

function requireNative(): LinguaMindLanguageModelModule {
  if (!native) throw new Error('The offline language model runtime is not included in this Android build.');
  return native;
}

export const LanguageModelService = {
  async loadInstalled(modelId: string): Promise<LanguageModelLoadResult> {
    const entry = findManifestEntry(modelId);
    if (!entry || entry.type !== 'language_understanding') {
      throw new Error('No supported offline language model is installed.');
    }
    const model = await getModel(modelId);
    if (!model || model.status !== 'installed' || !(await ModelManager.verifyInstalled(entry))) {
      throw new Error('The offline language model is missing or damaged. Reinstall it before use.');
    }
    const modelFile = entry.files[0];
    const path = modelFile ? safeJoin(model.modelPath, modelFile.name) : null;
    if (!path) throw new Error('The installed language model path is invalid.');

    const runtime = requireNative();
    const memory = await runtime.memoryInfo();
    if (memory.lowMemory || memory.availableRamBytes < entry.minFreeRamBytes) {
      throw new Error('There is not enough free memory to load local understanding. The original speech was kept.');
    }
    return runtime.loadModel(path);
  },

  generate(prompt: string, maxOutputTokens: number): Promise<string> {
    return requireNative().generate(prompt, maxOutputTokens);
  },

  cancel(): Promise<void> {
    return native?.cancelInference() ?? Promise.resolve();
  },

  unload(): Promise<void> {
    return native?.unloadModel() ?? Promise.resolve();
  },

  memoryInfo(): Promise<LanguageModelMemoryInfo> {
    return requireNative().memoryInfo();
  },

  isVoiceAvailable(language: string): Promise<boolean> {
    return requireNative().isVoiceAvailable(language);
  },

  speak(text: string, language: string, rate = 0.9): Promise<void> {
    return requireNative().speak(text, language, rate);
  },

  stopSpeech(): Promise<void> {
    return native?.stopSpeech() ?? Promise.resolve();
  },

  copyText(text: string): Promise<void> {
    return requireNative().copyText(text);
  },
};