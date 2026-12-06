import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { APP_NAME, APP_TAGLINE } from '../constants/config';
import { palette, radius, spacing, typography } from '../constants/theme';

/**
 * Minimal branded splash. Navigation away from this screen is driven by the
 * root navigator once settings have loaded, so the splash is purely visual.
 */
export function SplashScreen() {
  const scale = useRef(new Animated.Value(0.9)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(scale, { toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [scale, fade]);

  return (
    <View style={styles.root} accessibilityLabel={`${APP_NAME}, ${APP_TAGLINE}`}>
      <Animated.View style={[styles.center, { opacity: fade, transform: [{ scale }] }]}>
        <View style={styles.logo}>
          <Text style={styles.logoGlyph}>◈</Text>
        </View>
        <Text style={styles.name}>{APP_NAME}</Text>
        <Text style={styles.tagline}>{APP_TAGLINE}</Text>
      </Animated.View>
      <View style={styles.footer}>
        <ActivityIndicator color={palette.green} />
        <Text style={styles.loading}>Preparing your offline assistant…</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: spacing.sm },
  logo: {
    width: 96,
    height: 96,
    borderRadius: radius.xl,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  logoGlyph: { fontSize: 44, color: palette.green },
  name: { ...typography.display, color: palette.text },
  tagline: { ...typography.body, color: palette.textMuted },
  footer: { position: 'absolute', bottom: 64, alignItems: 'center', gap: spacing.md },
  loading: { ...typography.caption, color: palette.textMuted },
});
