import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing, typography } from '../constants/theme';
import type { AppError } from '../utils/errors';

/**
 * Inline, dismissible-looking error banner. Copy is always the user-safe
 * message from AppError; technical detail stays in the developer log.
 */
export function ErrorBanner({ error, onRetry }: { error: AppError; onRetry?: () => void }) {
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.icon}>⚠️</Text>
      <View style={styles.body}>
        <Text style={styles.message}>{error.userMessage}</Text>
        {onRetry ? (
          <Text style={styles.retry} onPress={onRetry} accessibilityRole="button">
            Try again
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(239,68,68,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.35)',
    alignItems: 'flex-start',
  },
  icon: { fontSize: 16 },
  body: { flex: 1, gap: 4 },
  message: { ...typography.body, color: '#FECACA', lineHeight: 21 },
  retry: { ...typography.caption, color: '#FCA5A5', fontWeight: '700' },
});
