import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '../components/Badge';
import { Card } from '../components/Card';
import { ErrorBanner } from '../components/ErrorBanner';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader, SectionTitle } from '../components/ScreenHeader';
import { ComponentList } from '../components/SettingRow';
import { APP_NAME, APP_TAGLINE } from '../constants/config';
import { palette, radius, spacing, typography } from '../constants/theme';
import { useListening } from '../context/ListeningProvider';
import { useModels } from '../context/ModelsProvider';
import { useSettings } from '../context/SettingsProvider';
import type { NavigationProp } from '../navigation/types';
import { formatDuration } from '../utils/fileSize';

export function HomeScreen({ navigation }: { navigation: NavigationProp }) {
  const { settings } = useSettings();
  const { installed, isEmpty } = useModels();
  const { state, start, stop, error, clearError, elapsedSeconds, lines } = useListening();

  const activeModel = installed.find((m) => m.modelId === settings.activeModelId);
  const listening = state === 'listening';
  const preparing = state === 'preparing' || state === 'stopping';

  const statusLabel = listening ? 'Listening' : state === 'paused' ? 'Paused' : 'Idle';
  const statusTone = listening ? 'success' : state === 'paused' ? 'warning' : 'neutral';

  const onPrimaryAction = () => {
    if (isEmpty || !settings.activeModelId) {
      navigation.navigate('ModelSetup');
      return;
    }
    if (listening) {
      navigation.navigate('LiveListening');
      return;
    }
    navigation.navigate('LiveListening');
    // Starting is owned by LiveListening so the UI can show preparation first.
    void start();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title={APP_NAME}
          subtitle={APP_TAGLINE}
          right={
            <View style={styles.headerRight}>
              <PrimaryButton
                label="⚙"
                variant="ghost"
                fullWidth={false}
                onPress={() => navigation.navigate('Settings')}
                accessibilityHint="Open settings"
                style={styles.iconButton}
              />
            </View>
          }
        />

        <View style={styles.statusRow}>
          <Badge label={statusLabel} tone={statusTone} />
          <Badge
            label={
              activeModel
                ? `Model ready · ${Math.round((activeModel.modelSize / (1024 * 1024)) || 0)} MB`
                : 'No model installed'
            }
            tone={activeModel ? 'info' : 'danger'}
          />
        </View>

        {error ? <ErrorBanner error={error} onRetry={() => { clearError(); onPrimaryAction(); }} /> : null}

        <Card elevated style={styles.listenCard}>
          <View style={styles.micWrap}>
            <Text style={styles.mic}>🎙️</Text>
          </View>
          <Text style={styles.listenTitle}>Start listening</Text>
          <Text style={styles.listenSubtitle}>
            {isEmpty
              ? 'Download the offline speech model to begin. Everything runs on your device.'
              : listening
                ? `Recognising speech · ${formatDuration(elapsedSeconds)}`
                : 'Tap to capture the conversation around you.'}
          </Text>
          <PrimaryButton
            label={isEmpty ? 'Set up speech model' : listening ? 'Open live view' : 'Start Listening'}
            onPress={onPrimaryAction}
            loading={preparing}
            disabled={preparing}
            style={styles.listenButton}
          />
          {lines.length > 0 ? (
            <Text style={styles.lastLine} numberOfLines={2}>
              “{lines[lines.length - 1]?.text}”
            </Text>
          ) : null}
          {state === 'paused' || listening ? (
            <PrimaryButton label="Stop" variant="danger" onPress={() => void stop()} style={styles.stopButton} />
          ) : null}
        </Card>

        <SectionTitle>Languages</SectionTitle>
        <Card>
          <View style={styles.langRow}>
            <View style={styles.langCol}>
              <Text style={styles.langLabel}>Input language</Text>
              <Text style={styles.langValue}>Automatic</Text>
            </View>
            <Text style={styles.arrow}>→</Text>
            <View style={styles.langCol}>
              <Text style={styles.langLabel}>Output language</Text>
              <Text style={styles.langValue}>English</Text>
            </View>
          </View>
          <Text style={styles.langNote}>
            English output is a future AI feature. Phase 1 shows the recognised speech exactly as heard.
          </Text>
        </Card>

        <SectionTitle>Quick actions</SectionTitle>
        <ComponentList
          items={[
            {
              key: 'conversation',
              label: 'Start Conversation',
              description: 'Open the live listening workspace',
              icon: '💬',
              onPress: () => {
                navigation.navigate('LiveListening');
                if (!listening && !isEmpty) void start();
              },
            },
            {
              key: 'history',
              label: 'Conversation History',
              description: 'Review recognised speech stored on this device',
              icon: '🕘',
              onPress: () => navigation.navigate('History'),
            },
            {
              key: 'models',
              label: 'Manage Models',
              description: 'Download, verify or remove offline models',
              icon: '🧩',
              onPress: () => navigation.navigate('ModelManager'),
            },
            {
              key: 'settings',
              label: 'Settings',
              description: 'Privacy, listening and storage options',
              icon: '⚙️',
              onPress: () => navigation.navigate('Settings'),
            },
          ]}
        />

        <Text style={styles.footnote}>
          LinguaMind works entirely on your device. No audio is uploaded and no accounts are required.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { paddingHorizontal: spacing.md, minWidth: 44 },
  statusRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', marginBottom: spacing.md },
  listenCard: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  micWrap: {
    width: 84,
    height: 84,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(34,197,94,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mic: { fontSize: 36 },
  listenTitle: { ...typography.h2, color: palette.text },
  listenSubtitle: { ...typography.body, color: palette.textMuted, textAlign: 'center', lineHeight: 21 },
  listenButton: { marginTop: spacing.sm },
  stopButton: { alignSelf: 'stretch' },
  lastLine: { ...typography.body, color: '#D1FAE5', fontStyle: 'italic', textAlign: 'center' },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  langCol: { flex: 1, gap: 2 },
  langLabel: { ...typography.tiny, color: palette.textMuted, textTransform: 'uppercase' },
  langValue: { ...typography.h3, color: palette.text },
  arrow: { ...typography.h3, color: palette.green },
  langNote: { ...typography.caption, color: palette.textMuted, marginTop: spacing.md, lineHeight: 19 },
  footnote: { ...typography.caption, color: palette.textMuted, textAlign: 'center', marginTop: spacing.xl },
});
