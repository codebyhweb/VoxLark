/**
 * LinguaMind design system.
 *
 * Single source of truth for colour, spacing, typography and radii.
 * Everything is a plain React Native style value so it works with
 * StyleSheet, inline styles and the small `ThemeProvider`.
 */

import { useColorScheme } from 'react-native';

export const palette = {
  bg: '#0B1220',
  bgElevated: '#111C2E',
  card: '#17243A',
  green: '#22C55E',
  greenDeep: '#16A34A',
  text: '#FFFFFF',
  textMuted: '#94A3B8',
  border: '#263449',
  danger: '#EF4444',
  dangerDeep: '#991B1B',
  warning: '#F59E0B',
  info: '#38BDF8',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 32, fontWeight: '700' as const, letterSpacing: -0.5 },
  h1: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.4 },
  h2: { fontSize: 20, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, fontWeight: '600' as const },
  caption: { fontSize: 13, fontWeight: '500' as const },
  tiny: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.4 },
} as const;

/** Minimum accessible touch target (dp). */
export const MIN_TOUCH_TARGET = 48;

export type ThemeColors = typeof palette & { scheme: 'dark' | 'light' };

/**
 * Phase 1 ships a dark-first palette that matches the brand exactly.
 * In light mode we keep the brand identity (dark surfaces) but honour the
 * system status-bar style so text remains legible on Android's system chrome.
 * A full light palette is intentionally out of scope for Phase 1 and is
 * documented as a limitation in README.md.
 */
export function useTheme(): ThemeColors {
  const scheme = useColorScheme();
  return { ...palette, scheme: scheme === 'light' ? 'light' : 'dark' };
}

export const staticTheme: ThemeColors = { ...palette, scheme: 'dark' };
