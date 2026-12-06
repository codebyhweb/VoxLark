import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Badge } from '../components/Badge';
import { PrimaryButton } from '../components/PrimaryButton';
import { EmptyState, ScreenHeader } from '../components/ScreenHeader';
import { palette, radius, spacing, typography } from '../constants/theme';
import { getMessages, listConversations } from '../database/conversationsRepository';
import { getInterpretationsForConversation } from '../database/interpretationsRepository';
import type { NavigationProp } from '../navigation/types';
import type { ConversationRow, MessageRow } from '../types';
import { formatDuration } from '../utils/fileSize';

export function ConversationDetailScreen({
  navigation,
  route,
}: {
  navigation: NavigationProp;
  route: { params: { conversationUuid: string } };
}) {
  const uuid = route.params.conversationUuid;
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [meta, setMeta] = useState<ConversationRow | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [msgs, all, interpretations] = await Promise.all([
          getMessages(uuid),
          listConversations(500),
          getInterpretationsForConversation(uuid),
        ]);
        if (cancelled) return;
        const interpretationByMessage = new Map(interpretations.map((item) => [item.messageId, item]));
        setMessages(msgs.map((message) => ({
          ...message,
          interpretation: interpretationByMessage.get(message.id),
        })));
        setMeta(all.find((c) => c.conversationUuid === uuid) ?? null);
      } catch {
        if (!cancelled) setMessages([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uuid]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <ScreenHeader
          title="Conversation"
          subtitle={meta ? new Date(meta.startedAt).toLocaleString() : 'Saved on this device'}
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
        {meta ? (
          <View style={styles.badges}>
            {meta.detectedLanguage ? <Badge label={meta.detectedLanguage.toUpperCase()} tone="info" /> : null}
            <Badge label={`${meta.messageCount} phrases`} />
            <Badge label={formatDuration(meta.durationSeconds)} />
          </View>
        ) : null}
      </View>

      {messages.length === 0 ? (
        <EmptyState icon="📭" title="Nothing recognised" body="This session ended before any speech was recognised." />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {messages.map((message) => (
            <View key={message.id} style={styles.bubble}>
              <View style={styles.bubbleHeader}>
                <Text style={styles.time}>{new Date(message.timestamp).toLocaleTimeString()}</Text>
                {message.language ? <Text style={styles.language}>{message.language.toUpperCase()}</Text> : null}
              </View>
              <Text style={styles.text} selectable>
                {message.recognizedText}
              </Text>
              {message.interpretation ? (
                <View style={styles.interpretation}>
                  {message.interpretation.englishMeaning ? (
                    <>
                      <Text style={styles.sectionLabel}>What they mean</Text>
                      <Text style={styles.meaning}>{message.interpretation.englishMeaning}</Text>
                    </>
                  ) : null}
                  {message.interpretation.speakerIntention ? (
                    <Text style={styles.intent}>{message.interpretation.speakerIntention}</Text>
                  ) : null}
                  {message.interpretation.questionDetected ? <Badge label="Question detected" tone="info" /> : null}
                  {message.interpretation.uncertaintyNote ? (
                    <Text style={styles.uncertainty}>{message.interpretation.uncertaintyNote}</Text>
                  ) : null}
                  {message.interpretation.responses.map((response, index) => (
                    <View key={`${message.id}-reply-${index}`} style={styles.reply}>
                      <Text style={styles.meaning}>{response.englishResponse}</Text>
                      <Text style={styles.arabic}>{response.translatedResponse}</Text>
                      {response.pronunciation ? <Text style={styles.pronunciation}>{response.pronunciation}</Text> : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg },
  header: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  back: { paddingHorizontal: spacing.md },
  badges: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', marginBottom: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md },
  bubble: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    padding: spacing.lg,
    gap: 6,
  },
  bubbleHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { ...typography.tiny, color: palette.textMuted },
  language: { ...typography.tiny, color: palette.green },
  text: { ...typography.body, color: palette.text, fontSize: 17, lineHeight: 26 },
  interpretation: { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: spacing.md, gap: spacing.sm },
  sectionLabel: { ...typography.tiny, color: palette.green, fontWeight: '700' },
  meaning: { ...typography.body, color: palette.text, lineHeight: 22 },
  intent: { ...typography.caption, color: palette.textMuted, lineHeight: 19 },
  uncertainty: { ...typography.caption, color: '#FBBF24', lineHeight: 19 },
  reply: { backgroundColor: '#0F1B2C', borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  arabic: { ...typography.body, color: palette.text, textAlign: 'right', lineHeight: 25 },
  pronunciation: { ...typography.caption, color: palette.textMuted, fontStyle: 'italic' },
});
