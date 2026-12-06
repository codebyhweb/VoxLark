import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '../components/Card';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { palette, spacing, typography } from '../constants/theme';
import type { NavigationProp } from '../navigation/types';

const LICENSES = [
  {
    name: 'sherpa-onnx',
    license: 'Apache-2.0',
    note: 'On-device inference runtime (k2-fsa). Native libraries are linked into the Android build.',
    url: 'https://github.com/k2-fsa/sherpa-onnx',
  },
  {
    name: 'OpenAI Whisper (tiny, multilingual)',
    license: 'MIT',
    note: 'Speech recognition weights, quantised to int8 and distributed by the sherpa-onnx model repository.',
    url: 'https://github.com/openai/whisper',
  },
  {
    name: 'Silero VAD',
    license: 'MIT',
    note: 'Voice activity detection model used to find phrase boundaries.',
    url: 'https://github.com/snakers4/silero-vad',
  },
  {
    name: 'React Native / Expo',
    license: 'MIT',
    note: 'Application framework and native module tooling.',
    url: 'https://github.com/expo/expo',
  },
  {
    name: 'React Navigation',
    license: 'MIT',
    note: 'Screen navigation.',
    url: 'https://reactnavigation.org',
  },
];

export function LicensesScreen({ navigation }: { navigation: NavigationProp }) {
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          title="Licences"
          subtitle="Third-party components bundled with LinguaMind"
          right={<PrimaryButton label="Back" variant="ghost" fullWidth={false} onPress={() => navigation.goBack()} style={styles.back} />}
        />
        {LICENSES.map((item) => (
          <Card key={item.name} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.license}>{item.license}</Text>
            </View>
            <Text style={styles.note}>{item.note}</Text>
            <Text style={styles.url} selectable>
              {item.url}
            </Text>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  back: { paddingHorizontal: spacing.md },
  card: { gap: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.bodyStrong, color: palette.text, flex: 1 },
  license: { ...typography.tiny, color: palette.green },
  note: { ...typography.caption, color: palette.textMuted, lineHeight: 18 },
  url: { ...typography.caption, color: '#7DD3FC' },
});
