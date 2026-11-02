import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import React from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Markdown from './Markdown';
import Theme from '@/constants/Theme';
import type { ChatMessage } from '@/lib/types';

const c = Theme.colors;

function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

type Props = {
  message: ChatMessage;
  onFeedback?: (rating: 'helpful' | 'needs_work', note?: string) => void;
  onRetry?: () => void;
};

export default function MessageBubble({ message, onFeedback, onRetry }: Props) {
  if (message.role === 'user') {
    return (
      <View style={styles.userRow}>
        <View style={styles.userBubble}>
          <Text selectable style={styles.userText}>{message.content}</Text>
        </View>
      </View>
    );
  }

  const reportReasons = () =>
    Alert.alert('What went wrong?', 'Your report helps us improve Xedrion AI.', [
      { text: 'Incorrect answer', onPress: () => onFeedback?.('needs_work', 'incorrect') },
      { text: 'Outdated information', onPress: () => onFeedback?.('needs_work', 'outdated') },
      { text: 'Harmful or offensive', onPress: () => onFeedback?.('needs_work', 'harmful_or_offensive') },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <View style={styles.aiRow}>
      <View style={styles.avatar}><Text style={styles.avatarText}>X</Text></View>
      <View style={styles.aiBody}>
        {message.error ? (
          <View>
            <Text style={styles.errorText}>{message.content}</Text>
            {onRetry && (
              <Pressable onPress={onRetry} style={styles.retry} accessibilityRole="button" accessibilityLabel="Try again">
                <Ionicons name="refresh" size={14} color={c.primary} />
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <>
            <Markdown text={message.content} />
            {message.imageUrl ? <Image source={{ uri: message.imageUrl }} style={styles.image} resizeMode="cover" accessibilityLabel="Generated image" /> : null}
            {message.sources && message.sources.length > 0 && (
              <View style={styles.sources}>
                <Text style={styles.sourcesLabel}>Sources</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {message.sources.slice(0, 8).map((s, i) => (
                    <Pressable key={`${s.url}-${i}`} style={styles.sourceChip} onPress={() => Linking.openURL(s.url)} accessibilityRole="link" accessibilityLabel={`Open source ${s.title}`}>
                      <Text style={styles.sourceNum}>{i + 1}</Text>
                      <View style={{ maxWidth: 170 }}>
                        <Text numberOfLines={1} style={styles.sourceTitle}>{s.title || host(s.url)}</Text>
                        <Text numberOfLines={1} style={styles.sourceHost}>{host(s.url)}</Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
            <View style={styles.actions}>
              <Pressable hitSlop={10} onPress={() => Share.share({ message: message.content })} accessibilityRole="button" accessibilityLabel="Share answer">
                <Ionicons name="share-outline" size={18} color={c.muted} />
              </Pressable>
              {message.feedback ? (
                <Text style={styles.saved}>Feedback saved</Text>
              ) : (
                <>
                  <Pressable hitSlop={10} onPress={() => onFeedback?.('helpful')} accessibilityRole="button" accessibilityLabel="Helpful answer">
                    <Ionicons name="thumbs-up-outline" size={18} color={c.muted} />
                  </Pressable>
                  <Pressable hitSlop={10} onPress={reportReasons} accessibilityRole="button" accessibilityLabel="Report a problem with this answer">
                    <Ionicons name="thumbs-down-outline" size={18} color={c.muted} />
                  </Pressable>
                </>
              )}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

export function TypingIndicator({ label }: { label?: string }) {
  return (
    <View style={styles.aiRow}>
      <View style={styles.avatar}><Text style={styles.avatarText}>X</Text></View>
      <View style={[styles.aiBody, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <ActivityIndicator color={c.primary} size="small" />
        <Text style={{ color: c.secondaryText, fontSize: 14 }}>{label || 'Searching and thinking…'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  userRow: { alignItems: 'flex-end', marginVertical: 6 },
  userBubble: { maxWidth: '84%', backgroundColor: Theme.colors.primaryDark, borderRadius: 18, borderBottomRightRadius: 5, paddingHorizontal: 14, paddingVertical: 10 },
  userText: { color: '#fff', fontSize: 15.5, lineHeight: 22 },
  aiRow: { flexDirection: 'row', gap: 10, marginVertical: 10, alignItems: 'flex-start' },
  avatar: { width: 28, height: 28, borderRadius: 9, backgroundColor: c.surfaceSecondary, borderColor: c.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  avatarText: { color: c.primary, fontWeight: '800', fontSize: 13 },
  aiBody: { flex: 1 },
  image: { width: '100%', aspectRatio: 1, borderRadius: Theme.radius.md, marginTop: 10, backgroundColor: c.surface },
  sources: { marginTop: 12, gap: 6 },
  sourcesLabel: { color: c.muted, fontSize: 12, fontWeight: '600' },
  sourceChip: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.sm, paddingHorizontal: 10, paddingVertical: 8 },
  sourceNum: { color: c.primary, fontWeight: '700', fontSize: 12 },
  sourceTitle: { color: c.text, fontSize: 12.5, fontWeight: '600' },
  sourceHost: { color: c.muted, fontSize: 11 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 12 },
  saved: { color: c.muted, fontSize: 12 },
  errorText: { color: c.danger, fontSize: 15, lineHeight: 22 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'flex-start', paddingVertical: 6 },
  retryText: { color: c.primary, fontSize: 14, fontWeight: '600' },
});
