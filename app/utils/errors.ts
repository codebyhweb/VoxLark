/**
 * Maps technical failures to short, actionable, non-technical messages.
 * Raw detail is only ever logged for developers.
 */
export type AppErrorCode =
  | 'MIC_PERMISSION'
  | 'MODEL_MISSING'
  | 'MODEL_CORRUPT'
  | 'DOWNLOAD_FAILED'
  | 'INSUFFICIENT_STORAGE'
  | 'INSUFFICIENT_MEMORY'
  | 'UNSUPPORTED_MODEL'
  | 'AUDIO_FAILED'
  | 'ENGINE_INIT_FAILED'
  | 'DATABASE_FAILED'
  | 'INTERRUPTED'
  | 'NETWORK'
  | 'UNKNOWN';

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    public readonly userMessage: string,
    public readonly technical?: string,
    public readonly recoverable = true,
  ) {
    super(technical ?? userMessage);
    this.name = 'AppError';
  }
}

const MESSAGES: Record<AppErrorCode, string> = {
  MIC_PERMISSION: 'Microphone access is off. Allow it in Android settings to start listening.',
  MODEL_MISSING: 'No speech model is installed yet. Download one to start listening.',
  MODEL_CORRUPT: 'This model is damaged. Delete it and download it again.',
  DOWNLOAD_FAILED: 'The download stopped unexpectedly. Check your connection and retry.',
  INSUFFICIENT_STORAGE: 'There is not enough free storage for this model.',
  INSUFFICIENT_MEMORY: 'The device is low on memory. Close other apps and try again.',
  UNSUPPORTED_MODEL: 'This model is not supported by the installed speech engine.',
  AUDIO_FAILED: 'The microphone could not be started. Another app may be recording.',
  ENGINE_INIT_FAILED: 'The speech engine failed to start. Restarting the app usually fixes this.',
  DATABASE_FAILED: 'Your local data could not be saved.',
  INTERRUPTED: 'Listening stopped because the app was interrupted.',
  NETWORK: 'You are offline. Connect to the internet and try again.',
  UNKNOWN: 'Something went wrong. Please try again.',
};

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: unknown }).code ?? '');
    switch (code) {
      case 'E_MODEL_MISSING':
        return new AppError('MODEL_MISSING', MESSAGES.MODEL_MISSING, errorToString(error));
      case 'E_MODEL_INVALID':
        return new AppError('MODEL_CORRUPT', MESSAGES.MODEL_CORRUPT, errorToString(error));
      case 'E_LOW_MEMORY':
        return new AppError('INSUFFICIENT_MEMORY', MESSAGES.INSUFFICIENT_MEMORY, errorToString(error));
      case 'E_MIC_PERMISSION':
        return new AppError(
          'MIC_PERMISSION',
          MESSAGES.MIC_PERMISSION,
          errorToString(error),
          true,
        );
      case 'E_MIC_BUSY':
      case 'E_AUDIO':
        return new AppError('AUDIO_FAILED', MESSAGES.AUDIO_FAILED, errorToString(error));
      case 'E_ENGINE_INIT':
        return new AppError('ENGINE_INIT_FAILED', MESSAGES.ENGINE_INIT_FAILED, errorToString(error));
      case 'E_UNSUPPORTED_ABI':
        return new AppError('UNSUPPORTED_MODEL', MESSAGES.UNSUPPORTED_MODEL, errorToString(error));
      case 'E_DB':
      case 'E_DB_FULL':
      case 'E_DB_OPEN':
      case 'E_DB_UNAVAILABLE':
        return new AppError('DATABASE_FAILED', MESSAGES.DATABASE_FAILED, errorToString(error));
      default:
        return new AppError('UNKNOWN', MESSAGES.UNKNOWN, errorToString(error));
    }
  }
  return new AppError('UNKNOWN', MESSAGES.UNKNOWN, errorToString(error));
}

export function messageFor(code: AppErrorCode): string {
  return MESSAGES[code];
}

function errorToString(error: unknown): string {
  if (error instanceof Error) return error.message;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}
