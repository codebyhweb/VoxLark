import { getSetting, getAllSettings, setSetting } from '../database/settingsRepository';
import { DEFAULT_SETTINGS, type AppSettings } from '../types';

const KEYS: Record<keyof AppSettings, string> = {
  onboardingComplete: 'onboarding_complete',
  theme: 'theme',
  appLanguage: 'app_language',
  outputLanguage: 'output_language',
  autoLanguageDetection: 'auto_language_detection',
  numThreads: 'num_threads',
  vadEnabled: 'vad_enabled',
  historyEnabled: 'history_enabled',
  activeModelId: 'active_model_id',
  wifiOnlyDownloads: 'wifi_only_downloads',
};

function parse<K extends keyof AppSettings>(key: K, raw: string | null): AppSettings[K] {
  const fallback = DEFAULT_SETTINGS[key];
  if (raw === null) return fallback;
  if (typeof fallback === 'boolean') return (raw === 'true') as AppSettings[K];
  if (typeof fallback === 'number') {
    const n = Number(raw);
    return (Number.isFinite(n) ? n : fallback) as AppSettings[K];
  }
  if (key === 'activeModelId') return (raw === '' ? null : raw) as AppSettings[K];
  return raw as AppSettings[K];
}

export async function loadSettings(): Promise<AppSettings> {
  const all = await getAllSettings();
  const result = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(KEYS) as (keyof AppSettings)[]) {
    const raw = all[KEYS[key]] ?? null;
    // @ts-expect-error index assignment across a union of value types
    result[key] = parse(key, raw);
  }
  return result;
}

export async function saveSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K],
): Promise<void> {
  const raw = value === null ? '' : String(value);
  await setSetting(KEYS[key], raw);
}

export async function readSetting<K extends keyof AppSettings>(key: K): Promise<AppSettings[K]> {
  return parse(key, await getSetting(KEYS[key]));
}
