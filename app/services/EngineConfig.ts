import * as Application from 'expo-application';

import { APP_VERSION } from '../constants/config';
import { ENGINE_FILES, findManifestEntry } from '../constants/models';
import { getModel } from '../database/modelsRepository';
import type { EnginePaths, EngineOptions } from '../../modules/speech-engine';
import { AppError } from '../utils/errors';
import { hasMicrophonePermission } from './AudioManager';
import { pathExists, safeJoin } from './StorageManager';
import { SpeechRecognition } from './SpeechRecognition';

/**
 * Resolves the installed speech model into the exact native configuration.
 * Kept separate from the React context so both the listening flow and the
 * settings screen can reuse the same validation.
 */
export async function buildEngineConfig(
  modelId: string,
  numThreads: number,
  vadEnabled: boolean,
  autoLanguageDetection = true,
): Promise<{ paths: EnginePaths; options: EngineOptions }> {
  const entry = findManifestEntry(modelId);
  if (!entry) {
    throw new AppError('UNSUPPORTED_MODEL', 'This model is not supported by this version of LinguaMind.');
  }
  const installed = await getModel(modelId);
  if (!installed || installed.status !== 'installed') {
    throw new AppError('MODEL_MISSING', 'No speech model is installed yet. Download one to start listening.');
  }

  const encoder = safeJoin(installed.modelPath, ENGINE_FILES.encoder);
  const decoder = safeJoin(installed.modelPath, ENGINE_FILES.decoder);
  const tokens = safeJoin(installed.modelPath, ENGINE_FILES.tokens);
  if (!encoder || !decoder || !tokens) {
    throw new AppError('MODEL_CORRUPT', 'The model files are in an unexpected location.');
  }
  for (const p of [encoder, decoder, tokens]) {
    if (!(await pathExists(p))) {
      throw new AppError('MODEL_CORRUPT', 'The model files are missing. Delete the model and download it again.');
    }
  }

  let vadModel: string | null = null;
  if (vadEnabled) {
    const vadRecord = await getModel('silero_vad');
    if (vadRecord) {
      const candidate = safeJoin(vadRecord.modelPath, ENGINE_FILES.vad);
      if (candidate && (await pathExists(candidate))) vadModel = candidate;
    }
  }

  return {
    paths: { modelDir: installed.modelPath, encoder, decoder, tokens, vadModel },
    options: {
      numThreads,
      vadThreshold: 0.5,
      vadMinSilenceMs: 600,
      vadMinSpeechMs: 250,
      // '' tells Whisper to auto-detect the spoken language per phrase.
      language: autoLanguageDetection ? '' : 'en',
    },
  };
}

/** Human-readable device summary used in Settings/About. */
export async function deviceSummary(): Promise<{
  appVersion: string;
  nativeVersion: string | null;
  engineAvailable: boolean;
  micGranted: boolean;
  abi: string;
}> {
  const engineAvailable = await SpeechRecognition.isAvailable();
  let abi = 'unknown';
  try {
    const info = await SpeechRecognition.memoryInfo();
    abi = info.abi;
  } catch {
    // engine not loaded yet is fine
  }
  return {
    appVersion: APP_VERSION,
    nativeVersion: Application.nativeApplicationVersion ?? null,
    engineAvailable,
    micGranted: await hasMicrophonePermission(),
    abi,
  };
}
