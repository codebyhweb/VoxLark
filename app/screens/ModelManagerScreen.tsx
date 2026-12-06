import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '../components/Badge';
import { Card } from '../components/Card';
import { ErrorBanner } from '../components/ErrorBanner';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { findManifestEntry } from '../constants/models';
import { palette, radius, spacing, typography } from '../constants/theme';
import { useModels } from '../context/ModelsProvider';
import { useSettings } from '../context/SettingsProvider';
import type { NavigationProp } from '../navigation/types';
import { ModelManager } from '../services/ModelManager';
import { AppError } from '../utils/errors';
import { formatBytes } from '../utils/fileSize';

export function ModelManagerScreen({ navigation }: { navigation: NavigationProp }) {
  const { models, download, deleteModel, pause, cancel, installed } = useModels();
  const { settings, update } = useSettings();
  const [error, setError] = useState<AppError | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const confirmDelete = useCallback(
    (modelId: string, name: string) => {
      const inUse = settings.activeModelId === modelId;
      Alert.alert(
        'Remove model?',
        inUse
          ? `${name} is currently selected. It will be unloaded and removed from this device.`
          : `${name} will be removed from this device. You can download it again later.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              setBusyId(modelId);
              try {
                await deleteModel(modelId);
              } catch (e) {
                setError(e instanceof AppError ? e : new AppError('UNKNOWN', 'The model could not be removed.'));
              } finally {
                setBusyId(null);
              }
            },
          },
        ],
      );
    },
    [deleteModel, settings.activeModelId],
  );

  const startDownload = useCallback(
    async (entryId: string) => {
      setBusyId(entryId);
      const result = await download(entryId);
      setBusyId(null);
      if (!result.ok && result.error && !/paused|cancelled/i.test(result.error.userMessage)) {
        setError(result.error);
      }
    },
    [download],
  );

  const totalBytes = installed.reduce((sum, m) => sum + m.modelSize, 0);
  const anyDownloading = models.some(
    ({ progress }) => progress.state === 'downloading' || progress.state === 'verifying' || progress.state === 'installing',
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          title="Models"
          subtitle={`${installed.length} installed · ${formatBytes(totalBytes)} on disk`}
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

        {error ? <ErrorBanner error={error} onRetry={() => setError(null)} /> : null}

        {models.map(({ entryId, installed: record, progress }) => {
          const entry = findManifestEntry(entryId);
          if (!entry) return null;
          const active = settings.activeModelId === entryId;
          const downloading =
            progress.state === 'downloading' || progress.state === 'verifying' || progress.state === 'installing';
          const busy = busyId === entryId;

          return (
            <Card key={entryId} style={styles.modelCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.name}>{entry.name}</Text>
                <Badge
                  label={
                    record
                      ? 'Installed'
                      : progress.state === 'verifying'
                        ? 'Verifying'
                        : progress.state === 'installing'
                          ? 'Installing'
                          : downloading
                            ? 'Downloading'
                            : progress.state === 'failed'
                              ? 'Failed'
                              : 'Available'
                  }
                  tone={
                    record
                      ? 'success'
                      : progress.state === 'failed'
                        ? 'danger'
                        : downloading
                          ? 'info'
                          : 'neutral'
                  }
                />
              </View>
              <Text style={styles.desc}>{entry.description}</Text>

              <View style={styles.metaRow}>
                <Text style={styles.meta}>v{entry.version}</Text>
                <Text style={styles.meta}>{formatBytes(record?.modelSize ?? entry.installedSize)}</Text>
                {entry.quantization ? <Text style={styles.meta}>{entry.quantization}</Text> : null}
                {entry.estimatedRamBytes ? (
                  <Text style={styles.meta}>~{formatBytes(entry.estimatedRamBytes)} RAM estimate</Text>
                ) : null}
                {record ? (
                  <Text style={styles.meta}>Added {new Date(record.installedAt).toLocaleDateString()}</Text>
                ) : null}
                <Text style={styles.meta}>{entry.license.split('(')[0]?.trim()}</Text>
              </View>

              {downloading ? (
                <View style={styles.progressGroup}>
                  <View style={styles.progressTrack}>
                    <View
                      style={[styles.progressFill, { width: `${Math.max(2, Math.round(progress.fraction * 100))}%` }]}
                    />
                  </View>
                  <View style={styles.rowBetween}>
                    <Text style={styles.meta}>
                      {Math.round(progress.fraction * 100)}% · {formatBytes(progress.bytesReceived)}
                    </Text>
                    {progress.state === 'downloading' ? (
                      <Text style={styles.link} onPress={pause} accessibilityRole="button">
                        Pause
                      </Text>
                    ) : null}
                    <Text style={styles.linkDanger} onPress={cancel} accessibilityRole="button">
                      Cancel
                    </Text>
                  </View>
                </View>
              ) : record ? (
                <View style={styles.actions}>
                  {entry.type === 'speech_recognition' ? (
                    <PrimaryButton
                      label={active ? 'Active model' : 'Use this model'}
                      variant={active ? 'secondary' : 'primary'}
                      disabled={active}
                      onPress={() => update('activeModelId', entryId)}
                    />
                  ) : null}
                  <PrimaryButton
                    label={busy ? 'Removing…' : 'Remove'}
                    variant="danger"
                    disabled={busy}
                    onPress={() => confirmDelete(entryId, entry.name)}
                  />
                </View>
              ) : (
                <PrimaryButton
                  label={progress.state === 'failed' ? 'Retry download' : 'Download'}
                  loading={busy}
                  disabled={busy || (anyDownloading && !downloading)}
                  onPress={() => void startDownload(entryId)}
                />
              )}
            </Card>
          );
        })}

        <Text style={styles.footer}>
          Models live in this app's private storage and are never executed as code. Only the exact files listed in
          the manifest are kept after extraction.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

export const isModelDownloading = (): boolean => ModelManager.isBusy();

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  back: { paddingHorizontal: spacing.md },
  modelCard: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { ...typography.h3, color: palette.text, flex: 1 },
  desc: { ...typography.caption, color: palette.textMuted, lineHeight: 19 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  meta: { ...typography.tiny, color: palette.textMuted },
  progressGroup: { gap: spacing.sm },
  progressTrack: { height: 8, borderRadius: radius.pill, backgroundColor: '#0F1B2C', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: palette.green },
  link: { ...typography.caption, color: palette.green, fontWeight: '700' },
  linkDanger: { ...typography.caption, color: '#FCA5A5', fontWeight: '700' },
  actions: { gap: spacing.sm },
  footer: { ...typography.caption, color: palette.textMuted, lineHeight: 18, marginTop: spacing.md },
});
