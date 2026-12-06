import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '../components/Badge';
import { Card } from '../components/Card';
import { PrimaryButton } from '../components/PrimaryButton';
import { Segmented, ToggleRow } from '../components/Controls';
import { ScreenHeader, SectionTitle } from '../components/ScreenHeader';
import { ComponentList } from '../components/SettingRow';
import { APP_VERSION } from '../constants/config';
import { palette, spacing, typography } from '../constants/theme';
import { useModels } from '../context/ModelsProvider';
import { useSettings } from '../context/SettingsProvider';
import { deleteAllConversations } from '../database/conversationsRepository';
import type { NavigationProp } from '../navigation/types';
import { deviceSummary } from '../services/EngineConfig';
import { freeDiskBytes, ROOT_DIR, directorySize } from '../services/StorageManager';
import { formatBytes } from '../utils/fileSize';
import { log } from '../utils/log';

export function SettingsScreen({ navigation }: { navigation: NavigationProp }) {
  const { settings, update } = useSettings();
  const { installed } = useModels();
  const [device, setDevice] = useState<{
    appVersion: string;
    engineAvailable: boolean;
    micGranted: boolean;
    abi: string;
    freeDisk: number;
    modelBytes: number;
  } | null>(null);

  const loadDevice = useCallback(async () => {
    const summary = await deviceSummary();
    const freeDisk = await freeDiskBytes();
    const modelBytes = await directorySize(ROOT_DIR);
    setDevice({ ...summary, freeDisk, modelBytes });
  }, []);

  useEffect(() => {
    void loadDevice().catch((e) => log.warn('settings device info failed', e));
  }, [loadDevice]);

  const confirmDeleteHistory = () => {
    Alert.alert('Delete all conversation history?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteAllConversations();
        },
      },
    ]);
  };

  const confirmResetOnboarding = () => {
    Alert.alert('Show the introduction again?', 'The onboarding screens will appear on the next launch.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', onPress: () => update('onboardingComplete', false).catch(() => undefined) },
    ]);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          title="Settings"
          subtitle={`LinguaMind ${APP_VERSION} · all processing stays on this device`}
          right={<PrimaryButton label="Back" variant="ghost" fullWidth={false} onPress={() => navigation.goBack()} style={styles.back} />}
        />

        <SectionTitle>General</SectionTitle>
        <Card style={styles.card}>
          <Text style={styles.label}>Appearance</Text>
          <Segmented
            accessibilityLabel="Application theme"
            options={[
              { value: 'system', label: 'System' },
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            value={settings.theme}
            onChange={(value) => update('theme', value)}
          />
          <Text style={styles.hint}>
            Phase 1 ships the dark brand palette on every setting; light mode arrives with the Phase 2 design pass.
          </Text>
        </Card>

        <SectionTitle>Listening</SectionTitle>
        <Card style={styles.card}>
          <ToggleRow
            label="Automatic language detection"
            description="Whisper detects the spoken language per phrase."
            value={settings.autoLanguageDetection}
            onChange={(value) => update('autoLanguageDetection', value)}
          />
          <View style={styles.divider} />
          <ToggleRow
            label="Voice activity detection"
            description="Uses Silero VAD when installed to find phrase boundaries."
            value={settings.vadEnabled}
            onChange={(value) => update('vadEnabled', value)}
          />
          <View style={styles.divider} />
          <Text style={styles.label}>Recognition threads</Text>
          <Segmented
            accessibilityLabel="Recognition thread count"
            options={[
              { value: '1', label: '1 (battery)' },
              { value: '2', label: '2 (balanced)' },
              { value: '4', label: '4 (fastest)' },
            ]}
            value={String(settings.numThreads)}
            onChange={(value) => update('numThreads', Number(value))}
          />
          <Text style={styles.hint}>More threads recognise faster but use more CPU and battery.</Text>
        </Card>

        <SectionTitle>Privacy</SectionTitle>
        <Card style={styles.card}>
          <ToggleRow
            label="Conversation history"
            description="Save recognised text locally. Audio is never stored."
            value={settings.historyEnabled}
            onChange={(value) => update('historyEnabled', value)}
          />
          <View style={styles.divider} />
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Microphone permission</Text>
            <Badge label={device?.micGranted ? 'Granted' : 'Not granted'} tone={device?.micGranted ? 'success' : 'warning'} />
          </View>
          <Text style={styles.hint}>Change the microphone permission in Android settings.</Text>
          <PrimaryButton label="Delete conversation history" variant="danger" onPress={confirmDeleteHistory} style={styles.spaced} />
        </Card>

        <SectionTitle>Storage</SectionTitle>
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Downloaded models</Text>
            <Text style={styles.value}>{formatBytes(device?.modelBytes ?? 0)}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Free space</Text>
            <Text style={styles.value}>{formatBytes(device?.freeDisk ?? 0)}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Installed models</Text>
            <Text style={styles.value}>{installed.length}</Text>
          </View>
          <PrimaryButton label="Manage models" variant="secondary" onPress={() => navigation.navigate('ModelManager')} style={styles.spaced} />
        </Card>

        <SectionTitle>About</SectionTitle>
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Application version</Text>
            <Text style={styles.value}>{APP_VERSION}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Speech engine</Text>
            <Badge label={device?.engineAvailable ? `sherpa-onnx · ${device.abi}` : 'Unavailable'} tone={device?.engineAvailable ? 'success' : 'danger'} />
          </View>
          {installed.map((model) => (
            <View key={model.modelUuid} style={styles.rowBetween}>
              <Text style={styles.label}>{model.modelName}</Text>
              <Text style={styles.value}>v{model.modelVersion}</Text>
            </View>
          ))}
        </Card>

        <ComponentList
          items={[
            { key: 'licenses', label: 'Open-source licences', description: 'Runtime and model attributions', icon: '📄', onPress: () => navigation.navigate('Licenses') },
            { key: 'onboarding', label: 'Reset introduction', description: 'Show the onboarding screens again', icon: '🔁', onPress: confirmResetOnboarding },
          ]}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  back: { paddingHorizontal: spacing.md },
  card: { gap: spacing.md },
  label: { ...typography.bodyStrong, color: palette.text },
  value: { ...typography.body, color: palette.textMuted },
  hint: { ...typography.caption, color: palette.textMuted, lineHeight: 18 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: palette.border },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  spaced: { marginTop: spacing.sm },
});
