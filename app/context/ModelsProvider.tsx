import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { findManifestEntry, USER_DOWNLOADABLE_MODELS, VAD_MANIFEST } from '../constants/models';
import { listModels } from '../database/modelsRepository';
import { ModelManager } from '../services/ModelManager';
import type { DownloadProgress, InstalledModel } from '../types';
import { AppError } from '../utils/errors';
import { useSettings } from './SettingsProvider';

export interface ModelStatus {
  entryId: string;
  installed: InstalledModel | null;
  progress: DownloadProgress;
}

interface ModelsContextValue {
  models: ModelStatus[];
  installed: InstalledModel[];
  refresh(): Promise<void>;
  download(modelId: string): Promise<{ ok: boolean; error?: AppError }>;
  deleteModel(modelId: string): Promise<void>;
  pause(): void;
  cancel(): void;
  isEmpty: boolean;
}

const ModelsContext = createContext<ModelsContextValue | null>(null);

const CATALOG = [...USER_DOWNLOADABLE_MODELS, VAD_MANIFEST];

export function ModelsProvider({ children }: { children: React.ReactNode }) {
  const { settings, update, ready } = useSettings();
  const [installed, setInstalled] = useState<InstalledModel[]>([]);
  const [progressTick, setProgressTick] = useState(0);

  const refresh = useCallback(async () => {
    const rows = await listModels();
    setInstalled(rows);
  }, []);

  useEffect(() => {
    if (!ready) return;
    refresh().catch(() => undefined);
  }, [ready, refresh]);

  useEffect(() => {
    const unsubscribe = ModelManager.onProgress(() => setProgressTick((n) => n + 1));
    return unsubscribe;
  }, []);

  const models = useMemo<ModelStatus[]>(() => {
    return CATALOG.map((entry) => ({
      entryId: entry.id,
      installed: installed.find((m) => m.modelId === entry.id) ?? null,
      progress: ModelManager.getProgress(entry.id),
    }));
    // progressTick forces recomputation after native progress updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [installed, progressTick]);

  const download = useCallback(
    async (modelId: string) => {
      const entry = findManifestEntry(modelId);
      if (!entry) {
        return { ok: false, error: new AppError('UNSUPPORTED_MODEL', 'Unknown model.') };
      }
      const result = await ModelManager.download(entry);
      if (result.ok) {
        await refresh();
        if (!settings.activeModelId && entry.type === 'speech_recognition') {
          await update('activeModelId', entry.id);
        }
      }
      return result;
    },
    [refresh, settings.activeModelId, update],
  );

  const deleteModel = useCallback(
    async (modelId: string) => {
      await ModelManager.deleteModel(modelId);
      if (settings.activeModelId === modelId) {
        await update('activeModelId', null);
      }
      await refresh();
    },
    [refresh, settings.activeModelId, update],
  );

  const value = useMemo<ModelsContextValue>(
    () => ({
      models,
      installed,
      refresh,
      download,
      deleteModel,
      pause: () => ModelManager.pause(),
      cancel: () => ModelManager.cancel(),
      isEmpty: !installed.some((m) => m.modelType === 'speech_recognition'),
    }),
    [models, installed, refresh, download, deleteModel],
  );

  return <ModelsContext.Provider value={value}>{children}</ModelsContext.Provider>;
}

export function useModels(): ModelsContextValue {
  const ctx = useContext(ModelsContext);
  if (!ctx) throw new Error('useModels must be used inside ModelsProvider');
  return ctx;
}

export { CATALOG as MODEL_CATALOG };
export type { AppError };
