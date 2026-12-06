import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { DATABASE_NAME } from '../constants/config';
import { db } from '../database/client';
import { migrate } from '../database/schema';
import { loadSettings, saveSetting } from '../services/SettingsService';
import { DEFAULT_SETTINGS, type AppSettings } from '../types';
import { AppError, toAppError } from '../utils/errors';
import { log } from '../utils/log';

interface SettingsContextValue {
  ready: boolean;
  error: AppError | null;
  settings: AppSettings;
  update<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await migrate(DATABASE_NAME);
        const loaded = await loadSettings();
        if (cancelled) return;
        setSettings(loaded);
        setReady(true);
      } catch (e) {
        const appError = toAppError(e);
        log.error('settings boot failed', e);
        if (!cancelled) {
          setError(appError);
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      db.close().catch(() => undefined);
    };
  }, []);

  const update = useCallback(async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    try {
      await saveSetting(key, value);
    } catch (e) {
      // Roll back so the UI never shows a value that was not persisted.
      setSettings((prev) => ({ ...prev, [key]: settingsRef.current[key] }));
      throw toAppError(e);
    }
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({ ready, error, settings, update }),
    [ready, error, settings, update],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
