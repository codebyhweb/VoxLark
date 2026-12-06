import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge } from '../components/Badge';
import { Card } from '../components/Card';
import { ErrorBanner } from '../components/ErrorBanner';
import { PrimaryButton } from '../components/PrimaryButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { Waveform } from '../components/Waveform';
import { palette, radius, spacing, typography } from '../constants/theme';
import { useListening } from '../context/ListeningProvider';
import { LanguageModelService } from '../services/LanguageModelService';
import type { NavigationProp } from '../navigation/types';
import { formatDuration } from '../utils/fileSize';

export function LiveListeningScreen({ navigation }: { navigation: NavigationProp }) {
  const {
    state,
    level,
    lines,
    start,
    pause,
    resume,
    stop,
    understand,
    clearContext,
    processingLineId,
    error,
    clearError,
    elapsedSeconds,
  } = useListening();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [speakingReplyId, setSpeakingReplyId] = useState<string | null>(null);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);

  const listening = state === 'listening';
  const paused = state === 'paused';
  const preparing = state === 'preparing' || state === 'stopping';

  const playReply = async (replyId: string, text: string, language: string) => {
    if (!language) {
      setVoiceMessage('The speaker language is unknown, so a voice cannot be selected.');
      return;
    }
    setVoiceMessage(null);
    setSpeakingReplyId(replyId);
    try {
      if (!(await LanguageModelService.isVoiceAvailable(language))) {
        setVoiceMessage(`No offline ${language.toUpperCase()} voice is installed. Add offline voice data in Android text-to-speech settings.`);
        return;
      }
      await LanguageModelService.speak(text, language);
    } catch (error) {
      setVoiceMessage(error instanceof Error ? error.message : 'Android text-to-speech is unavailable.');
    } finally {
      setSpeakingReplyId(null);
    }
  };

  useEffect(() => {
    if (lines.length > 0) {
      scrollRef.current?.scrollToEnd({ animated: true });
    }
  }, [lines.length]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.headerWrap}>
        <ScreenHeader
          title="Live listening"
          subtitle={
            listening
              ? `Listening · ${formatDuration(elapsedSeconds)}`
              : paused
                ? `Paused · ${formatDuration(elapsedSeconds)}`
                : preparing
                  ? 'Preparing the engine…'
                  : 'Ready when you are'
          }
          right={
            <PrimaryButton label="Close" variant="ghost" fullWidth={false} onPress={() => navigation.goBack()} style={styles.close} />
          }
        />
        <Badge
          label={listening ? 'Microphone active' : paused ? 'Paused' : 'Microphone off'}
          tone={listening ? 'success' : paused ? 'warning' : 'neutral'}
        />
      </View>

      {error ? (
        <View style={styles.errorWrap}>
          <ErrorBanner error={error} onRetry={() => { clearError(); void start(); }} />
        </View>
      ) : null}

      <Card style={styles.waveCard}>
        <Waveform level={level} active={listening} />
        <Text style={styles.waveHint}>
          {listening
            ? 'Speak naturally. Final phrases are recognised on this device.'
            : paused
              ? 'Microphone is off. Pause is required before local understanding to manage memory.'
              : 'Start listening to capture speech.'}
        </Text>
      </Card>

      <View style={styles.controls}>
        {state === 'idle' || state === 'preparing' ? (
          <PrimaryButton label="Start" onPress={() => void start()} loading={preparing} disabled={preparing} style={styles.flex} />
        ) : null}
        {listening ? (
          <>
            <PrimaryButton label="Pause" variant="secondary" onPress={() => void pause()} style={styles.flex} />
            <PrimaryButton label="Stop" variant="danger" onPress={() => void stop()} style={styles.flex} />
          </>
        ) : null}
        {paused ? (
          <>
            <PrimaryButton label="Resume" onPress={() => void resume()} style={styles.flex} />
            <PrimaryButton label="Clear context" variant="secondary" onPress={() => void clearContext()} style={styles.flex} />
            <PrimaryButton label="Stop" variant="danger" onPress={() => void stop()} style={styles.flex} />
          </>
        ) : null}
      </View>

      <View style={styles.transcriptHeader}>
        <Text style={styles.transcriptTitle}>Recognised Speech</Text>
        <Text style={styles.transcriptCount}>{lines.length} phrase{lines.length === 1 ? '' : 's'}</Text>
      </View>

      <ScrollView ref={scrollRef} style={styles.transcript} contentContainerStyle={styles.transcriptContent}>
        {lines.length === 0 ? (
          <Text style={styles.placeholder}>
            Nothing recognised yet. Final phrases will appear here in their original language.
          </Text>
        ) : (
          lines.map((line) => (
            <View key={line.id} style={styles.bubble}>
              {line.language ? <Text style={styles.language}>{line.language.toUpperCase()}</Text> : null}
              <Text style={styles.lineText} selectable>
                {line.text}
              </Text>
              {line.interpretation ? (
                <View style={styles.interpretation}>
                  {line.interpretation.englishMeaning ? (
                    <>
                      <Text style={styles.sectionLabel}>What they mean</Text>
                      <Text style={styles.resultText}>{line.interpretation.englishMeaning}</Text>
                    </>
                  ) : null}
                  {line.interpretation.speakerIntention ? (
                    <Text style={styles.intentText}>{line.interpretation.speakerIntention}</Text>
                  ) : null}
                  {line.interpretation.questionDetected ? (
                    <Badge label="Question detected" tone="info" />
                  ) : null}
                  {line.interpretation.uncertaintyNote ? (
                    <Text style={styles.uncertainty}>{line.interpretation.uncertaintyNote}</Text>
                  ) : null}
                  {line.interpretation.responses.map((response, index) => (
                    <View key={`${line.id}-reply-${index}`} style={styles.reply}>
                      <Text style={styles.resultText}>{response.englishResponse}</Text>
                      <Text style={styles.replyArabic} selectable>{response.translatedResponse}</Text>
                      {response.pronunciation ? <Text style={styles.pronunciation}>{response.pronunciation}</Text> : null}
                      <View style={styles.replyActions}>
                        <PrimaryButton
                          label={speakingReplyId === `${line.id}-${index}` ? 'Speaking…' : 'Play Arabic'}
                          variant="secondary"
                          fullWidth={false}
                          onPress={() => void playReply(`${line.id}-${index}`, response.translatedResponse, line.language)}
                        />
                        {speakingReplyId === `${line.id}-${index}` ? (
                          <PrimaryButton
                            label="Stop"
                            variant="ghost"
                            fullWidth={false}
                            onPress={() => {
                              void LanguageModelService.stopSpeech();
                              setSpeakingReplyId(null);
                            }}
                          />
                        ) : null}
                        <PrimaryButton
                          label="Copy Arabic"
                          variant="ghost"
                          fullWidth={false}
                          onPress={() => {
                            LanguageModelService.copyText(response.translatedResponse)
                              .then(() => setVoiceMessage('Reply copied.'))
                              .catch(() => setVoiceMessage('Could not copy the reply.'));
                          }}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
              <PrimaryButton
                label={processingLineId === line.id ? 'Understanding…' : line.interpretation ? 'Re-understand' : 'Understand'}
                variant="secondary"
                loading={processingLineId === line.id}
                disabled={!paused || (processingLineId !== null && processingLineId !== line.id) || !line.messageId}
                onPress={() => void understand(line.id)}
              />
              {processingLineId === line.id ? (
                <PrimaryButton
                  label="Cancel understanding"
                  variant="ghost"
                  onPress={() => void LanguageModelService.cancel()}
                />
              ) : null}
            </View>
          ))
        )}
        {voiceMessage ? <Text style={styles.voiceMessage}>{voiceMessage}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.bg, paddingHorizontal: spacing.lg },
  headerWrap: { gap: spacing.md, marginBottom: spacing.md },
  close: { paddingHorizontal: spacing.md },
  errorWrap: { marginBottom: spacing.md },
  waveCard: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  waveHint: { ...typography.caption, color: palette.textMuted, textAlign: 'center' },
  controls: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  flex: { flex: 1 },
  transcriptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  transcriptTitle: { ...typography.h3, color: palette.text },
  transcriptCount: { ...typography.tiny, color: palette.textMuted },
  transcript: { flex: 1 },
  transcriptContent: { gap: spacing.md, paddingBottom: spacing.xxxl },
  placeholder: { ...typography.body, color: palette.textMuted, lineHeight: 22 },
  bubble: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    padding: spacing.lg,
    gap: 6,
  },
  language: { ...typography.tiny, color: palette.green },
  lineText: { ...typography.body, color: palette.text, fontSize: 17, lineHeight: 26 },
  interpretation: { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: spacing.md, gap: spacing.sm },
  sectionLabel: { ...typography.tiny, color: palette.green, fontWeight: '700' },
  resultText: { ...typography.body, color: palette.text, lineHeight: 22 },
  intentText: { ...typography.caption, color: palette.textMuted, lineHeight: 19 },
  uncertainty: { ...typography.caption, color: '#FBBF24', lineHeight: 19 },
  reply: { backgroundColor: '#0F1B2C', borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  replyArabic: { ...typography.body, color: palette.text, textAlign: 'right', lineHeight: 25 },
  pronunciation: { ...typography.caption, color: palette.textMuted, fontStyle: 'italic' },
  replyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  voiceMessage: { ...typography.caption, color: palette.textMuted, lineHeight: 18 },
});
