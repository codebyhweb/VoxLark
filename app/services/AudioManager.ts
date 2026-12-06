import { AppState, type AppStateStatus, PermissionsAndroid, Platform } from 'react-native';
import { SpeechRecognition } from './SpeechRecognition';

/**
 * Microphone permission + app-lifecycle helpers.
 *
 * Audio capture itself happens in the native engine; this module only makes
 * sure the runtime permission exists and tells the app when it must release
 * the microphone (backgrounded, permission revoked).
 */

export type MicPermission = 'granted' | 'denied' | 'blocked' | 'unsupported';

export async function ensureMicrophonePermission(): Promise<MicPermission> {
  if (Platform.OS !== 'android') return 'unsupported';
  try {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone access',
        message: 'LinguaMind needs the microphone to recognise speech on your device.',
        buttonPositive: 'Allow',
        buttonNegative: 'Not now',
      },
    );
    if (result === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
    if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return 'blocked';
    return 'denied';
  } catch {
    return 'denied';
  }
}

export async function hasMicrophonePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
}

/**
 * Observes app state. Calls `onBackground` when the app leaves the foreground
 * so the caller can pause capture instead of holding the mic.
 */
export function observeAppState(onChange: (state: AppStateStatus) => void): () => void {
  const sub = AppState.addEventListener('change', onChange);
  return () => sub.remove();
}

/** Asks the native side to release AudioRecord/mic on shutdown. */
export async function releaseAudioResources(): Promise<void> {
  try {
    await SpeechRecognition.stopListening();
  } catch {
    // engine may already be idle; nothing to release
  }
}
