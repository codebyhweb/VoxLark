import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '../components/Badge';
import { Card } from '../components/Card';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { ErrorBanner } from '../components/ErrorBanner';
import { VAD_MANIFEST, USER_DOWNLOADABLE_MODELS } from '../constants/models';
import { palette, radius, spacing, typography } from '../constants/theme';
import { useModels } from '../context/ModelsProvider';
import type { NavigationProp } from '../navigation/types';
import { ModelManager } from '../services/ModelManager';
import type { ModelManifestEntry } from '../types';
import { AppError } from '../utils/errors';
import { formatBytes } from '../utils/fileSize';

export function ModelSetupScreen({ navigation }: { navigation: NavigationProp }) {
  const { models, download, cancel, installed } = useModels();
  const [pending, setPending] = useState<ModelManifestEntry | null>(null);
  const [actionError, setActionError] = useState<AppError | null>(null);

  const speechEntry = USER_DOWNLOADABLE_MODELS[0];
  const speech = models.find((m) => m.entryId === speechEntry?.id);
  const vad = models.find((m) => m.entryId === VAD_MANIFEST.id);
  const modelInstalled = installed.some((m) => m.modelType === 'speech_recognition');

  useEffect(() => {
    if (!modelInstalled) return;
    const id = setTimeout(() => navigation.navigate('Home'), 700);
    return () => clearTimeout(id);
  }, [modelInstalled, navigation]);

  const beginDownload = useCallback(
    async (entry: ModelManifestEntry) => {
      setPending(null);
      setActionError(null);
      const result = await download(entry.id);
      if (!result.ok && result.error && !/paused|cancelled/i.test(result.error.userMessage)) {
        setActionError(result.error);
      }
    },
    [download],
  );

  const requestDownload = useCallback(
    async (entry: ModelManifestEntry) => {
      const gate = await ModelManager.canStart(entry);
      if (!gate.ok) {
        setActionError(gate.error);
        return;
      }
      if (ModelManager.isLargeDownload(entry)) {
        setPending(entry);
        return;
      }
      await beginDownload(entry);
    },
    [beginDownload],
  );

  if (!speechEntry) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.content}>
          <ErrorBanner
            error={new AppError('UNSUPPORTED_MODEL', 'No speech model is bundled with this build.')}
          />
        </View>
      </SafeAreaView>
    );
  }

  const progress = speech?.progress;
  const busy =
    progress?.state === 'downloading' || progress?.state === 'verifying' || progress?.state === 'installing';
  const percent = Math.round((progress?.fraction ?? 0) * 100);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          title="Model setup"
          subtitle="One download. Everything works offline afterwards."
          right={
            <PrimaryButton
              label="Back"
              variant="ghost"
              fullWidth={false}
              onPress={() => navigation.goBack()}
              style={styles.back}
            />
          }
        />

        {actionError ? <ErrorBanner error={actionError} onRetry={() => setActionError(null)} /> : null}

        <Card elevated style={styles.modelCard}>
          <View style={styles.modelHeader}>
            <Text style={styles.modelIcon}>🎧</Text>
            <View style={styles.modelTexts}>
              <Text style={styles.modelName}>{speechEntry.name}</Text>
              <Text style={styles.modelDesc}>{speechEntry.description}</Text>
            </View>
          </View>

          <View style={styles.metaGrid}>
            <Meta label="Languages" value={`${speechEntry.languages[0]?.toUpperCase()} · ${speechEntry.languages.length - 1} more`} />
            <Meta label="Download" value={formatBytes(speechEntry.downloadSize)} />
            <Meta label="On disk" value={formatBytes(speechEntry.installedSize)} />
            <Meta label="Format" value={speechEntry.format.toUpperCase()} />
          </View>

          <Badge
            label={
              modelInstalled
                ? 'Installed'
                : progress?.state === 'verifying'
                  ? 'Verifying checksum'
                  : progress?.state === 'installing'
                    ? 'Installing'
                    : busy
                      ? `Downloading ${percent}%`
                      : progress?.state === 'paused'
                        ? 'Paused'
                        : progress?.state === 'failed'
                          ? 'Download failed'
                          : 'Not installed'
            }
            tone={
              modelInstalled
                ? 'success'
                : progress?.state === 'failed'
                  ? 'danger'
                  : busy || progress?.state === 'paused'
                    ? 'info'
                    : 'warning'
            }
          />

          {busy ? (
            <>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.max(2, percent)}%` }]} />
              </View>
              <Text style={styles.progressText}>
                {formatBytes(progress?.bytesReceived ?? 0)} of {formatBytes(speechEntry.downloadSize)}
              </Text>
              <PrimaryButton label="Cancel download" variant="danger" onPress={cancel} />
            </>
          ) : modelInstalled ? (
            <PrimaryButton label="Continue to Home" onPress={() => navigation.navigate('Home')} />
          ) : (
            <>
              <PrimaryButton
                label={
                  progress?.state === 'paused'
                    ? 'Resume download'
                    : progress?.state === 'failed'
                      ? 'Retry download'
                      : 'Download model'
                }
                onPress={() => void requestDownload(speechEntry)}
              />
              <Text style={styles.hint}>
                Internet is only needed for this download. Every file is verified with SHA-256 before it is used,
                and nothing is executed from the archive.
              </Text>
            </>
          )}
        </Card>

        <Text style={styles.sectionTitle}>Optional</Text>
        <Card style={styles.vadCard}>
          <View style={styles.modelHeader}>
            <Text style={styles.modelIcon}>📈</Text>
            <View style={styles.modelTexts}>
              <Text style={styles.modelName}>{VAD_MANIFEST.name}</Text>
              <Text style={styles.modelDesc}>
                Detects phrase boundaries in noisy rooms ({formatBytes(VAD_MANIFEST.downloadSize)}). Without it,
                LinguaMind uses a built-in energy detector.
              </Text>
            </View>
          </View>
          {vad?.installed ? (
            <Badge label="Installed" tone="success" />
          ) : (
            <PrimaryButton
              label="Download voice detector"
              variant="secondary"
              onPress={() => void requestDownload(VAD_MANIFEST)}
            />
          )}
        </Card>

        <Text style={styles.verifyNote}>
          Models are stored in this app's private storage. Corrupted or incomplete downloads are rejected and never
          installed.
        </Text>
      </ScrollView>

      {pending ? (
        <View style={styles.backdrop}>
          <View style={styles.dialog} accessibilityViewIsModal accessibilityRole="alert">
            <Text style={styles.dialogTitle}>Start download?</Text>
            <Text style={styles.dialogBody}>
              {pending.name} is {formatBytes(pending.downloadSize)}. Mobile data charges may apply.
            </Text>
            <PrimaryButton label="Download" onPress={() => void beginDownload(pending)} />
            <PrimaryButton label="Not now" variant="ghost" onPress={() => setPending(null)} />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaCell}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  back: { paddingHorizontal: spacing.md },
  modelCard: { gap: spacing.md },
  vadCard: { gap: spacing.md },
  modelHeader: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  modelIcon: { fontSize: 30 },
  modelTexts: { flex: 1, gap: 4 },
  modelName: { ...typography.h3, color: palette.text },
  modelDesc: { ...typography.caption, color: palette.textMuted, lineHeight: 19 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  metaCell: { minWidth: 130, flexGrow: 1, gap: 2 },
  metaLabel: { ...typography.tiny, color: palette.textMuted, textTransform: 'uppercase' },
  metaValue: { ...typography.bodyStrong, color: palette.text },
  progressTrack: { height: 8, borderRadius: radius.pill, backgroundColor: '#0F1B2C', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: palette.green },
  progressText: { ...typography.caption, color: palette.textMuted },
  hint: { ...typography.caption, color: palette.textMuted, lineHeight: 18 },
  sectionTitle: { ...typography.tiny, color: palette.textMuted, textTransform: 'uppercase', marginTop: spacing.md },
  verifyNote: { ...typography.caption, color: palette.textMuted, textAlign: 'center', lineHeight: 18 },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(2,6,23,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  dialog: { backgroundColor: palette.card, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, width: '100%' },
  dialogTitle: { ...typography.h3, color: palette.text },
  dialogBody: { ...typography.body, color: palette.textMuted, lineHeight: 21 },
});
