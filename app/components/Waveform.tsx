import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { palette, radius } from '../constants/theme';

/**
 * Live audio level meter. Animated, allocation-free while idle, and it
 * never renders more than `bars` views regardless of the sample rate.
 */
export function Waveform({ level, active, bars = 7 }: { level: number; active: boolean; bars?: number }) {
  const values = useRef(Array.from({ length: bars }, () => new Animated.Value(0.2))).current;
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      values.forEach((v, i) => {
        Animated.timing(v, {
          toValue: 0.18 + (i % 3) * 0.04,
          duration: 220,
          useNativeDriver: false,
        }).start();
      });
      return;
    }
    // Map RMS (typically 0..0.15 for speech) onto a readable bar height.
    const normalised = Math.min(1, Math.max(0, level / 0.12));
    values.forEach((v, i) => {
      const weight = 1 - Math.abs(i - (bars - 1) / 2) / bars;
      const target = 0.25 + normalised * weight * 0.75;
      Animated.timing(v, {
        toValue: Math.max(0.15, target),
        duration: 110,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }).start();
    });
  }, [level, active, bars, values]);

  useEffect(() => {
    if (!active) {
      progress.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1600,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: false,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, progress]);

  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {values.map((v, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            {
              height: v.interpolate({ inputRange: [0, 1], outputRange: ['10%', '100%'] }),
              opacity: active ? 0.95 : 0.35,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 64 },
  bar: { width: 6, borderRadius: radius.pill, backgroundColor: palette.green },
});
