import React, { useRef, useState } from 'react';
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '../components/PrimaryButton';
import { APP_NAME, APP_TAGLINE } from '../constants/config';
import { palette, radius, spacing, typography } from '../constants/theme';

const SLIDES = [
  {
    icon: '🗣️',
    title: 'Understand conversations',
    body: 'Follow what people are saying, even when they speak a language you do not.',
  },
  {
    icon: '🔒',
    title: 'Offline intelligence',
    body: 'Your conversations are processed locally on your device. No audio leaves your phone.',
  },
  {
    icon: '💬',
    title: 'Suggested responses',
    body: 'In a future update you will get intelligent suggestions for how to reply.',
  },
];

export function OnboardingScreen({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const [index, setIndex] = useState(0);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { width } = Dimensions.get('window');
  const last = index === SLIDES.length - 1;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(event.nativeEvent.contentOffset.x / width);
    if (page !== index) setIndex(Math.max(0, Math.min(SLIDES.length - 1, page)));
  };

  const next = () => {
    if (last) {
      onDone();
      return;
    }
    scrollRef.current?.scrollTo({ x: width * (index + 1), animated: true });
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Text style={styles.brand}>{APP_NAME}</Text>
        <Text style={styles.tagline}>{APP_TAGLINE}</Text>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        accessibilityRole="adjustable"
      >
        {SLIDES.map((slide) => (
          <View key={slide.title} style={[styles.slide, { width }]}>
            <View style={styles.iconWrap}>
              <Text style={styles.icon}>{slide.icon}</Text>
            </View>
            <Text style={styles.title}>{slide.title}</Text>
            <Text style={styles.body}>{slide.body}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots} accessibilityLabel={`Step ${index + 1} of ${SLIDES.length}`}>
        {SLIDES.map((slide, i) => (
          <View key={slide.title} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      <View style={styles.actions}>
        <PrimaryButton label={last ? 'Get Started' : 'Continue'} onPress={next} />
        <PrimaryButton label="Skip" variant="ghost" onPress={onSkip} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  top: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: 2 },
  brand: { ...typography.h2, color: palette.text },
  tagline: { ...typography.caption, color: palette.textMuted },
  slide: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    justifyContent: 'center',
    gap: spacing.lg,
  },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: radius.xl,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 38 },
  title: { ...typography.h1, color: palette.text },
  body: { ...typography.body, color: palette.textMuted, lineHeight: 23, maxWidth: 340 },
  dots: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center', paddingVertical: spacing.lg },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#334155' },
  dotActive: { backgroundColor: palette.green, width: 22 },
  actions: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.sm },
});
