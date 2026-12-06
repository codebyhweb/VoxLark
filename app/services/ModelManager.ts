import * as FileSystem from 'expo-file-system/legacy';
import { requireOptionalNativeModule } from 'expo';

import { DOWNLOAD_POLL_MS, LARGE_DOWNLOAD_THRESHOLD_BYTES } from '../constants/config';
import { deleteModelRecord, getModel, listModels, updateModelStatus, upsertModel } from '../database/modelsRepository';
import type { DownloadProgress, InstalledModel, ModelManifestEntry } from '../types';
import { AppError } from '../utils/errors';
import { log } from '../utils/log';
import { uuidv4 } from '../utils/uuid';
import type { LinguaMindFilesModule } from '../../modules/file-integrity';
import {
  ROOT_DIR,
  archiveFilePath,
  directorySize,
  ensureModelRoot,
  fileSize,
  freeDiskBytes,
  isTrustedUrl,
  metaFilePath,
  modelDirPath,
  moveFile,
  pathExists,
  removePathRecursive,
  safeJoin,
} from './StorageManager';

/**
 * Downloads, verifies, installs and deletes models.
 *
 * Security properties enforced here:
 *  - Only HTTPS URLs from the bundled manifest are used.
 *  - The artifact is hashed with SHA-256 (native, streaming) and compared to
 *    the pinned manifest digest before anything is extracted.
 *  - A mismatched digest deletes the artifact and marks the model corrupt.
 *  - Extraction refuses unsafe archive entries (see LinguaMindFiles).
 *  - Only manifest-listed files are kept in the model directory.
 *  - A model is recorded as installed only after every file exists at its
 *    expected size.
 *  - Deletion unloads the engine first (see `setUnloadHook`).
 */

type ProgressListener = (progress: DownloadProgress) => void;

// Expo modules live in Expo's registry, not React Native's `NativeModules`.
const files = requireOptionalNativeModule<LinguaMindFilesModule>('LinguaMindFiles');

export interface ModelDownloadResult {
  ok: boolean;
  error?: AppError;
}

function manager(): LinguaMindFilesModule {
  if (!files) {
    throw new AppError(
      'DOWNLOAD_FAILED',
      'Integrity checks are unavailable in this build. Rebuild the app.',
      'LinguaMindFiles native module missing',
    );
  }
  return files;
}

class DownloadSession {
  cancelled = false;
  paused = false;
}

class ModelDownloadManagerService {
  private listeners = new Set<ProgressListener>();
  private active: DownloadSession | null = null;
  private activeModelId: string | null = null;
  private state: Record<string, DownloadProgress> = {};
  private unloadHook: (() => Promise<void>) | null = null;

  onProgress(listener: ProgressListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Registered by the listening provider so deletes can unload the engine. */
  setUnloadHook(hook: (() => Promise<void>) | null) {
    this.unloadHook = hook;
  }

  getProgress(modelId: string): DownloadProgress {
    return (
      this.state[modelId] ?? {
        modelId,
        state: 'idle',
        bytesReceived: 0,
        totalBytes: 0,
        fraction: 0,
        resumed: false,
      }
    );
  }

  isBusy(): boolean {
    return this.active !== null;
  }

  isDownloading(modelId: string): boolean {
    return this.activeModelId === modelId;
  }

  requiredFreeBytes(entry: ModelManifestEntry): number {
    return entry.downloadSize + entry.installedSize + 32 * 1024 * 1024;
  }

  isLargeDownload(entry: ModelManifestEntry): boolean {
    return entry.downloadSize >= LARGE_DOWNLOAD_THRESHOLD_BYTES;
  }

  async canStart(entry: ModelManifestEntry): Promise<{ ok: true } | { ok: false; error: AppError }> {
    if (!isTrustedUrl(entry.downloadUrl)) {
      return { ok: false, error: new AppError('DOWNLOAD_FAILED', 'This model source is not secure (HTTPS required).') };
    }
    if (this.active) {
      return { ok: false, error: new AppError('DOWNLOAD_FAILED', 'Another download is already running.') };
    }
    const free = await freeDiskBytes();
    if (free < this.requiredFreeBytes(entry)) {
      return {
        ok: false,
        error: new AppError(
          'INSUFFICIENT_STORAGE',
          `This model needs about ${Math.ceil(this.requiredFreeBytes(entry) / (1024 * 1024))} MB of free space.`,
        ),
      };
    }
    return { ok: true };
  }

  pause(): void {
    if (this.active) this.active.paused = true;
  }

  cancel(): void {
    if (this.active) this.active.cancelled = true;
  }

  async download(entry: ModelManifestEntry): Promise<ModelDownloadResult> {
    const gate = await this.canStart(entry);
    if (!gate.ok) {
      this.emit(entry.id, 'failed', 0, entry.downloadSize, gate.error.userMessage);
      return { ok: false, error: gate.error };
    }

    const session = new DownloadSession();
    this.active = session;
    this.activeModelId = entry.id;
    const archive = archiveFilePath(entry.id);

    try {
      await ensureModelRoot();
      await removePathRecursive(modelDirPath(entry.id));

      this.emit(entry.id, 'downloading', 0, entry.downloadSize);

      // Step 1: download with real resume support.
      const outcome = await this.downloadArtifact(entry, archive, session);
      if (outcome === 'paused' || outcome === 'cancelled') {
        this.emit(entry.id, outcome === 'paused' ? 'paused' : 'idle', await fileSize(archive), entry.downloadSize);
        return {
          ok: false,
          error: new AppError(
            'DOWNLOAD_FAILED',
            outcome === 'paused' ? 'Download paused.' : 'Download cancelled.',
            outcome,
            true,
          ),
        };
      }

      // Step 2: verify the exact bytes against the manifest.
      const size = await fileSize(archive);
      if (entry.downloadSize > 0 && size !== entry.downloadSize) {
        await removePathRecursive(archive);
        const error = new AppError(
          'MODEL_CORRUPT',
          'The download is incomplete and was discarded. Please try again.',
          `expected ${entry.downloadSize} bytes, got ${size}`,
        );
        this.emit(entry.id, 'failed', 0, entry.downloadSize, error.userMessage);
        return { ok: false, error };
      }

      this.emit(entry.id, 'verifying', size, entry.downloadSize);
      const actual = (await manager().sha256(archive)).toLowerCase();
      if (actual !== entry.sha256.toLowerCase()) {
        await removePathRecursive(archive);
        const error = new AppError(
          'MODEL_CORRUPT',
          'The downloaded file failed its integrity check and was deleted.',
          `expected=${entry.sha256} actual=${actual}`,
        );
        this.emit(entry.id, 'failed', 0, entry.downloadSize, error.userMessage);
        return { ok: false, error };
      }

      // Step 3: install.
      this.emit(entry.id, 'installing', size, entry.downloadSize);
      const installError = await this.install(entry, archive);
      if (installError) {
        this.emit(entry.id, 'failed', 0, entry.downloadSize, installError.userMessage);
        return { ok: false, error: installError };
      }

      await removePathRecursive(archive);
      await removePathRecursive(metaFilePath(entry.id));

      const installedSize = await directorySize(modelDirPath(entry.id));
      const record: InstalledModel = {
        modelUuid: uuidv4(),
        modelId: entry.id,
        modelName: entry.name,
        modelType: entry.type,
        modelVersion: entry.version,
        modelPath: modelDirPath(entry.id),
        modelSize: installedSize,
        installedAt: new Date().toISOString(),
        status: 'installed',
      };
      await upsertModel(record);
      this.emit(entry.id, 'completed', entry.downloadSize, entry.downloadSize);
      log.debug('model installed', entry.id, installedSize);
      return { ok: true };
    } catch (e) {
      const appError =
        e instanceof AppError ? e : new AppError('DOWNLOAD_FAILED', 'The download could not be completed.', String(e));
      this.emit(entry.id, 'failed', 0, entry.downloadSize, appError.userMessage);
      return { ok: false, error: appError };
    } finally {
      this.active = null;
      this.activeModelId = null;
    }
  }

  /**
   * Resumable download. expo-file-system's resumable handle keeps byte offsets
   * across pause/resume and across app restarts when the same file is reused.
   */
  private async downloadArtifact(
    entry: ModelManifestEntry,
    archive: string,
    session: DownloadSession,
  ): Promise<'done' | 'paused' | 'cancelled'> {
    const existing = await fileSize(archive);
    const resumable = FileSystem.createDownloadResumable(
      entry.downloadUrl,
      archive,
      {},
      (progress) => {
        const total = progress.totalBytesExpectedToWrite || entry.downloadSize;
        this.emit(entry.id, 'downloading', progress.totalBytesWritten, total);
      },
      existing > 0 ? existing.toString() : undefined,
    );

    const promise = resumable.downloadAsync();
    // Watch for pause/cancel requests while the transfer is in flight.
    const watchdog = setInterval(() => {
      if (session.cancelled) resumable.cancelAsync().catch(() => undefined);
      else if (session.paused) resumable.pauseAsync().catch(() => undefined);
    }, DOWNLOAD_POLL_MS);

    try {
      const result = await promise;
      if (session.cancelled) return 'cancelled';
      if (session.paused) return 'paused';
      if (!result) return 'cancelled';
      return 'done';
    } catch (error) {
      if (session.cancelled) return 'cancelled';
      if (session.paused) return 'paused';
      throw new AppError('DOWNLOAD_FAILED', 'The download failed. Check your connection and retry.', String(error));
    } finally {
      clearInterval(watchdog);
      await this.writeMeta(entry, await fileSize(archive));
    }
  }

  private async writeMeta(entry: ModelManifestEntry, downloadedBytes: number) {
    try {
      await FileSystem.writeAsStringAsync(
        metaFilePath(entry.id),
        JSON.stringify({
          url: entry.downloadUrl,
          expectedBytes: entry.downloadSize,
          sha256: entry.sha256,
          downloadedBytes,
          updatedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // Metadata is an optimisation only.
    }
  }

  /**
   * Copies the exact manifest files out of the archive into the model
   * directory. Anything else in the archive is ignored; unsafe entries are
   * skipped by the native extractor.
   */
  private async install(entry: ModelManifestEntry, archive: string): Promise<AppError | null> {
    const dir = modelDirPath(entry.id);
    await removePathRecursive(dir);
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });

    try {
      if (entry.format === 'tar.bz2') {
        await manager().extractTarBz2(archive, dir);
      }

      for (const file of entry.files) {
        const source =
          entry.format === 'onnx' || entry.format === 'litertlm'
            ? archive
            : safeJoin(`${dir}${entry.archiveRootDir ?? ''}/`, file.name);
        const target = safeJoin(dir, file.name);
        if (!source || !target) {
          return new AppError('MODEL_CORRUPT', 'The model archive contains an unsafe filename.');
        }
        if (!(await pathExists(source))) {
          return new AppError(
            'MODEL_CORRUPT',
            'The model archive is missing a required file. Please download it again.',
            `missing ${file.name}`,
          );
        }
        if (source !== target) await moveFile(source, target);
        const size = await fileSize(target);
        if (file.size > 0 && size !== file.size) {
          return new AppError(
            'MODEL_CORRUPT',
            'The model files are damaged. Please download it again.',
            `${file.name}: expected ${file.size} got ${size}`,
          );
        }
      }

      if (entry.archiveRootDir) {
        await removePathRecursive(`${dir}${entry.archiveRootDir}/`);
      }
      await this.removeUnexpectedEntries(dir, entry.files.map((f) => f.name));
      return null;
    } catch (e) {
      return new AppError('MODEL_CORRUPT', 'The model could not be installed.', String(e));
    }
  }

  private async removeUnexpectedEntries(dir: string, keep: string[]) {
    try {
      const names = await FileSystem.readDirectoryAsync(dir);
      for (const name of names) {
        if (!keep.includes(name)) await removePathRecursive(`${dir}${name}`);
      }
    } catch (error) {
      log.warn('cleanup failed', error);
    }
  }

  /** Deletes a model, unloading the engine first when it is in use. */
  async deleteModel(modelId: string): Promise<void> {
    if (this.activeModelId === modelId) {
      throw new AppError('DOWNLOAD_FAILED', 'Wait for the download to finish or cancel it first.');
    }
    try {
      await this.unloadHook?.();
    } catch (error) {
      log.warn('unload before delete failed', error);
    }
    await removePathRecursive(modelDirPath(modelId));
    await removePathRecursive(metaFilePath(modelId));
    await removePathRecursive(archiveFilePath(modelId));
    await deleteModelRecord(modelId);
    delete this.state[modelId];
  }

  /** Re-checks an installed model's files (corruption can happen post-install). */
  async verifyInstalled(entry: ModelManifestEntry): Promise<boolean> {
    const record = await getModel(entry.id);
    if (!record) return false;
    for (const file of entry.files) {
      const path = safeJoin(modelDirPath(entry.id), file.name);
      if (!path || !(await pathExists(path))) {
        await updateModelStatus(entry.id, 'corrupt');
        return false;
      }
      if (file.size > 0 && (await fileSize(path)) !== file.size) {
        await updateModelStatus(entry.id, 'corrupt');
        return false;
      }
    }
    await updateModelStatus(entry.id, 'installed');
    return true;
  }

  async installedModels(): Promise<InstalledModel[]> {
    return listModels();
  }

  /** Total bytes currently used by models on disk. */
  async totalInstalledBytes(): Promise<number> {
    return directorySize(ROOT_DIR);
  }

  private emit(
    modelId: string,
    state: DownloadProgress['state'],
    received: number,
    total: number,
    errorMessage?: string,
  ) {
    const progress: DownloadProgress = {
      modelId,
      state,
      bytesReceived: received,
      totalBytes: total,
      fraction: total > 0 ? Math.min(1, Math.max(0, received / total)) : 0,
      resumed: received > 0 && state === 'downloading',
      errorMessage,
    };
    this.state[modelId] = progress;
    for (const listener of this.listeners) {
      try {
        listener(progress);
      } catch (error) {
        log.warn('progress listener failed', error);
      }
    }
  }
}

export const ModelManager = new ModelDownloadManagerService();
