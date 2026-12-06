import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { palette, radius, spacing, typography } from '../constants/theme';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<Tone, { bg: string; fg: string; border: string }> = {
  neutral: { bg: 'rgba(148,163,184,0.12)', fg: palette.textMuted, border: 'rgba(148,163,184,0.25)' },
  success: { bg: 'rgba(34,197,94,0.14)', fg: '#86EFAC', border: 'rgba(34,197,94,0.35)' },
  warning: { bg: 'rgba(245,158,11,0.14)', fg: '#FCD34D', border: 'rgba(245,158,11,0.35)' },
  danger: { bg: 'rgba(239,68,68,0.14)', fg: '#FCA5A5', border: 'rgba(239,68,68,0.35)' },
  info: { bg: 'rgba(56,189,248,0.14)', fg: '#7DD3FC', border: 'rgba(56,189,248,0.35)' },
};

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg, borderColor: t.border }]}>
      <Text style={[styles.text, { color: t.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: { ...typography.tiny, textTransform: 'uppercase' },
});
