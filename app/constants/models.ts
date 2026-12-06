/**
 * Model manifest — every value below was verified against the official
 * k2-fsa/sherpa-onnx GitHub release `asr-models` assets.
 *
 * Verification method (documented in docs/MODEL_COMPATIBILITY.md):
 *   1. Asset size read from the GitHub Releases API.
 *   2. Archive downloaded over HTTPS from the official release URL.
 *   3. SHA-256 computed locally and pinned here (GitHub does not publish a
 *      digest for the whisper archive, so this hash is the trust anchor).
 *
 * NEVER add an entry here without a real, measured checksum.
 */

import type { ModelManifestEntry } from '../types';

export const MODEL_MANIFEST: ModelManifestEntry[] = [
  {
    id: 'whisper_tiny_multilingual',
    name: 'Whisper Tiny (Multilingual)',
    description:
      'Offline multilingual speech recognition (Whisper tiny, int8) running through sherpa-onnx on-device. Covers 99 languages including Arabic and English.',
    type: 'speech_recognition',
    version: '1.0.0',
    languages: ['ar', 'en', 'fr', 'es', 'de', 'zh', 'ru', 'hi', 'ur', 'tr', '+89 more'],
    downloadUrl:
      'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-tiny.tar.bz2',
    sha256: 'c46116994e539aa165266d96b325252728429c12535eb9d8b6a2b10f129e66b1',
    downloadSize: 116204861,
    // Sum of the int8 encoder/decoder + tokens file, measured after extraction.
    installedSize: 12937772 + 89855401 + 816730,
    format: 'tar.bz2',
    archiveRootDir: 'sherpa-onnx-whisper-tiny',
    files: [
      { name: 'tiny-encoder.int8.onnx', size: 12937772 },
      { name: 'tiny-decoder.int8.onnx', size: 89855401 },
      { name: 'tiny-tokens.txt', size: 816730 },
    ],
    minFreeRamBytes: 700 * 1024 * 1024,
    license: 'MIT (model: OpenAI Whisper, MIT; runtime: sherpa-onnx, Apache-2.0)',
    homepage: 'https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models',
    checksumSource:
      'Measured locally from the official release archive on 2026-10-30 (GitHub release publishes size but not a digest).',
  },
  {
    id: 'qwen3_0_6b_litert_int4',
    name: 'Qwen3 0.6B (Experimental)',
    description:
      'Experimental offline conversation understanding via LiteRT-LM. Arabic output quality and 4 GB device performance have not yet been verified on Redmi Note 13.',
    type: 'language_understanding',
    version: 'a3c5d805ae362dff7f580bc25f2dfb9a5a7eaa76',
    languages: ['en'],
    downloadUrl:
      'https://huggingface.co/litert-community/Qwen3-0.6B/resolve/a3c5d805ae362dff7f580bc25f2dfb9a5a7eaa76/Qwen3-0.6B_dynamic_wi4b32_afp32.litertlm',
    sha256: '03e7da1eb1108b50dffaa9bb52cc7bcbad2eb0c66ca990267f480c1e545d2856',
    downloadSize: 344671744,
    installedSize: 344671744,
    format: 'litertlm',
    files: [{ name: 'qwen3-0-6b-int4.litertlm', size: 344671744 }],
    minFreeRamBytes: 1024 * 1024 * 1024,
    quantization: 'Dynamic INT4, block size 32, float activations',
    estimatedRamBytes: 3 * 1024 * 1024 * 1024,
    license: 'Apache-2.0',
    homepage: 'https://huggingface.co/litert-community/Qwen3-0.6B',
    checksumSource:
      'Hugging Face model tree LFS SHA-256 and exact artifact size; model revision a3c5d805ae362dff7f580bc25f2dfb9a5a7eaa76.',
  },
];

export const VAD_MANIFEST: ModelManifestEntry = {
  id: 'silero_vad',
  name: 'Silero VAD v4',
  description:
    'Voice-activity detector (sherpa-onnx) used to split continuous microphone audio into speech segments so the recogniser only decodes real speech.',
  type: 'vad',
  version: '4.0.0',
  languages: ['*'],
  downloadUrl: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx',
  sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
  downloadSize: 643854,
  installedSize: 643854,
  format: 'onnx',
  files: [{ name: 'silero_vad.onnx', size: 643854 }],
  minFreeRamBytes: 64 * 1024 * 1024,
  license: 'MIT',
  homepage: 'https://github.com/snakers4/silero-vad',
  checksumSource:
    'GitHub Releases API asset digest (sha256) verified against a local download on 2026-10-30.',
};

export const ALL_MANIFEST_ENTRIES: ModelManifestEntry[] = [...MODEL_MANIFEST, VAD_MANIFEST];

export function findManifestEntry(id: string): ModelManifestEntry | undefined {
  return ALL_MANIFEST_ENTRIES.find((m) => m.id === id);
}

/** Entries the user can explicitly download from the Model Setup screen. */
export const USER_DOWNLOADABLE_MODELS = MODEL_MANIFEST;

/**
 * Filenames the native engine expects inside a model directory.
 * Shared with the Kotlin module (keep both sides in sync).
 */
export const ENGINE_FILES = {
  tokens: 'tiny-tokens.txt',
  encoder: 'tiny-encoder.int8.onnx',
  decoder: 'tiny-decoder.int8.onnx',
  vad: 'silero_vad.onnx',
} as const;
