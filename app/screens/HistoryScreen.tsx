import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '../components/Badge';
import { PrimaryButton } from '../components/PrimaryButton';
import { EmptyState, ScreenHeader } from '../components/ScreenHeader';
import { palette, radius, spacing, typography } from '../constants/theme';
import { deleteAllConversations, deleteConversation, listConversations } from '../database/conversationsRepository';
import type { NavigationProp } from '../navigation/types';
import type { ConversationRow } from '../types';
import { formatDuration } from '../utils/fileSize';
import { log } from '../utils/log';

export function HistoryScreen({ navigation }: { navigation: NavigationProp }) {
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listConversations());
    } catch (e) {
      log.warn('history load failed', e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const unsub = navigation.addListener('focus', () => {
      void load();
    });
    return unsub;
  }, [load, navigation]);

  const removeOne = (row: ConversationRow) => {
    Alert.alert('Delete conversation?', 'This permanently removes the recognised text from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteConversation(row.conversationUuid);
          await load();
        },
      },
    ]);
  };

  const removeAll = () => {
    Alert.alert('Delete all history?', 'Every saved conversation on this device will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete all',
        style: 'destructive',
        onPress: async () => {
          await deleteAllConversations();
          await load();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <ScreenHeader
          title="History"
          subtitle="Recognised speech, stored only on this device"
          right={<PrimaryButton label="Back" variant="ghost" fullWidth={false} onPress={() => navigation.goBack()} style={styles.back} />}
        />
      </View>

      {rows.length === 0 && !loading ? (
        <EmptyState
          icon="🕘"
          title="No conversations yet"
          body="Start listening from the home screen. Each recognised phrase is saved here when history is enabled."
          action={<PrimaryButton label="Start listening" onPress={() => navigation.navigate('LiveListening')} />}
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.conversationUuid}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Conversation from ${new Date(item.startedAt).toLocaleString()}, ${item.messageCount} phrases`}
              onPress={() => navigation.navigate('ConversationDetail', { conversationUuid: item.conversationUuid })}
              onLongPress={() => removeOne(item)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.rowHeader}>
                <Text style={styles.date}>{new Date(item.startedAt).toLocaleString()}</Text>
                <Badge label={item.status === 'active' ? 'Interrupted' : 'Completed'} tone={item.status === 'active' ? 'warning' : 'neutral'} />
              </View>
              <Text style={styles.preview} numberOfLines={2}>
                {item.preview || 'No recognised text'}
              </Text>
              <View style={styles.metaRow}>
                {item.detectedLanguage ? <Text style={styles.meta}>{item.detectedLanguage.toUpperCase()}</Text> : null}
                <Text style={styles.meta}>{item.messageCount} phrases</Text>
                <Text style={styles.meta}>{formatDuration(item.durationSeconds)}</Text>
              </View>
            </Pressable>
          )}
          ListFooterComponent={
            <View style={styles.footer}>
              <PrimaryButton label="Delete all history" variant="danger" onPress={removeAll} />
              <Text style={styles.hint}>Raw audio is never stored. Long-press a row to delete just that session.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  header: { paddingHorizontal: spacing.lg },
  back: { paddingHorizontal: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  separator: { height: spacing.md },
  row: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowPressed: { backgroundColor: palette.bgElevated },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  date: { ...typography.caption, color: palette.text, flex: 1 },
  preview: { ...typography.body, color: palette.textMuted, lineHeight: 21 },
  metaRow: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  meta: { ...typography.tiny, color: palette.textMuted },
  footer: { marginTop: spacing.xl, gap: spacing.sm },
  hint: { ...typography.caption, color: palette.textMuted, textAlign: 'center' },
});
