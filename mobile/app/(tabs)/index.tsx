import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MessageBubble, { TypingIndicator } from '@/components/MessageBubble';
import Theme from '@/constants/Theme';
import { askXedrion, generateImage, sendFeedback } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { createChat, saveMessage } from '@/lib/chats';
import { useChat } from '@/lib/chat-context';
import type { ChatMessage, ResponseMode } from '@/lib/types';

const c = Theme.colors;

const MODES: { id: ResponseMode | 'image'; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { id: 'normal', label: 'Answer', icon: 'sparkles-outline' },
  { id: 'image', label: 'Image', icon: 'image-outline' },
  { id: 'essay', label: 'Essay', icon: 'document-text-outline' },
  { id: 'report', label: 'Report', icon: 'bar-chart-outline' },
  { id: 'code', label: 'Code', icon: 'code-slash-outline' },
  { id: 'business_proposal', label: 'Proposal', icon: 'briefcase-outline' },
  { id: 'professional_letter', label: 'Letter', icon: 'mail-outline' },
  { id: 'article', label: 'Article', icon: 'newspaper-outline' },
];

const STARTERS = [
  'What are today’s top world news stories?',
  'Explain how interest rates affect the economy',
  'Write a Python function to merge two sorted lists',
  'Summarise the latest Premier League results',
];

let counter = 0;
const uid = () => `${Date.now()}-${counter++}`;

export default function ChatScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ prompt?: string; mode?: string }>();
  const { messages, setMessages, activeChatId, setActiveChatId, reset } = useChat();
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<ResponseMode | 'image'>('normal');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const lastQuery = useRef<{ text: string; mode: ResponseMode | 'image' } | null>(null);

  // Prefill from Explore.
  useEffect(() => {
    if (params.prompt) {
      setInput(String(params.prompt));
      if (params.mode && MODES.some((m) => m.id === params.mode)) setMode(params.mode as ResponseMode | 'image');
      router.setParams({ prompt: undefined, mode: undefined });
    }
  }, [params.prompt, params.mode, router]);

  useEffect(() => {
    if (messages.length) setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  }, [messages.length, busy]);

  const persist = useCallback(async (chatId: string | null, text: string, reply: Omit<ChatMessage, 'id' | 'role'>) => {
    if (!user) return;
    try {
      let id = chatId;
      if (!id) {
        const chat = await createChat(user.id, text);
        id = chat.id;
        setActiveChatId(id);
      }
      await saveMessage(user.id, id, { role: 'user', content: text });
      await saveMessage(user.id, id, { role: 'assistant', content: reply.content, sources: reply.sources, imageUrl: reply.imageUrl });
    } catch (e) {
      console.warn('Could not save chat', e);
    }
  }, [user, setActiveChatId]);

  const run = useCallback(async (text: string, runMode: ResponseMode | 'image', history: ChatMessage[], addUser: boolean) => {
    setBusy(true);
    lastQuery.current = { text, mode: runMode };
    if (addUser) setMessages((m) => [...m, { id: uid(), role: 'user', content: text }]);
    try {
      if (runMode === 'image') {
        const out = await generateImage(text);
        const reply = { content: 'Here is the image I generated for your prompt.', imageUrl: out.image, sources: [] };
        setMessages((m) => [...m, { id: uid(), role: 'assistant', ...reply }]);
        await persist(activeChatId, text, reply);
      } else {
        const out = await askXedrion(text, history, runMode);
        const reply = { content: out.answer, sources: out.sources || [], responseMode: runMode };
        setMessages((m) => [...m, { id: uid(), role: 'assistant', ...reply }]);
        await persist(activeChatId, text, reply);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      setMessages((m) => [...m, { id: uid(), role: 'assistant', content: msg, error: true }]);
    } finally {
      setBusy(false);
    }
  }, [activeChatId, persist, setMessages]);

  const send = useCallback((override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy) return;
    setInput('');
    void run(text, mode, messages, true);
  }, [input, busy, mode, messages, run]);

  const retry = useCallback(() => {
    const last = lastQuery.current;
    if (!last || busy) return;
    const history = messages.filter((m) => !m.error);
    setMessages((m) => m.filter((x) => !x.error));
    // The user message is already shown; history excludes it to avoid duplicating it in context.
    const priorHistory = history.slice(0, -1);
    void run(last.text, last.mode, priorHistory, false);
  }, [busy, messages, run, setMessages]);

  const feedback = useCallback(async (index: number, rating: 'helpful' | 'needs_work', note?: string) => {
    const answer = messages[index];
    const question = [...messages.slice(0, index)].reverse().find((m) => m.role === 'user')?.content || '';
    setMessages((m) => m.map((x, i) => (i === index ? { ...x, feedback: rating } : x)));
    try {
      await sendFeedback({ query: question, answer: answer.content, rating, note });
    } catch {
      setMessages((m) => m.map((x, i) => (i === index ? { ...x, feedback: undefined } : x)));
    }
  }, [messages, setMessages]);

  const empty = messages.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.brand}>Xedrion</Text>
        {!empty && (
          <Pressable onPress={() => { reset(); setMode('normal'); }} style={styles.newChat} accessibilityRole="button" accessibilityLabel="Start a new chat">
            <Ionicons name="create-outline" size={20} color={c.text} />
          </Pressable>
        )}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}>
        {empty ? (
          <ScrollView contentContainerStyle={styles.emptyWrap} keyboardShouldPersistTaps="handled">
            <Text style={styles.headline}>Search beyond limits</Text>
            <Text style={styles.sub}>Ask anything. Answers come with sources you can open.</Text>
            <View style={{ gap: 10, marginTop: 24 }}>
              {STARTERS.map((s) => (
                <Pressable key={s} style={styles.starter} onPress={() => send(s)} accessibilityRole="button">
                  <Text style={styles.starterText}>{s}</Text>
                </Pressable>
              ))}
            </View>
            {!user && <Text style={styles.guest}>You’re chatting as a guest. Sign in from the Profile tab to save your chats.</Text>}
          </ScrollView>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item, index }) => (
              <MessageBubble
                message={item}
                onFeedback={(r, n) => void feedback(index, r, n)}
                onRetry={item.error ? retry : undefined}
              />
            )}
            ListFooterComponent={busy ? <TypingIndicator label={mode === 'image' ? 'Creating your image…' : undefined} /> : undefined}
          />
        )}

        <View style={styles.composerWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modes} keyboardShouldPersistTaps="handled">
            {MODES.map((m) => {
              const on = mode === m.id;
              return (
                <Pressable key={m.id} onPress={() => setMode(m.id)} style={[styles.mode, on && styles.modeOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Ionicons name={m.icon} size={14} color={on ? '#fff' : c.secondaryText} />
                  <Text style={[styles.modeText, on && { color: '#fff' }]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder={mode === 'image' ? 'Describe the image you want' : 'Ask anything'}
              placeholderTextColor={c.muted}
              multiline
              maxLength={18000}
              accessibilityLabel="Message"
            />
            <Pressable
              onPress={() => send()}
              disabled={busy || !input.trim()}
              style={[styles.send, (busy || !input.trim()) && { opacity: 0.4 }]}
              accessibilityRole="button"
              accessibilityLabel="Send"
            >
              <Ionicons name="arrow-up" size={20} color="#fff" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  brand: { color: c.text, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  newChat: { position: 'absolute', right: 16, padding: 6 },
  emptyWrap: { padding: 20, paddingTop: 48 },
  headline: { color: c.text, fontSize: 30, fontWeight: '800', lineHeight: 36 },
  sub: { color: c.secondaryText, fontSize: 15.5, marginTop: 8, lineHeight: 22 },
  starter: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.md, padding: 14 },
  starterText: { color: c.text, fontSize: 14.5, lineHeight: 20 },
  guest: { color: c.muted, fontSize: 13, marginTop: 24, lineHeight: 19 },
  list: { padding: 16, paddingBottom: 8 },
  composerWrap: { paddingHorizontal: 12, paddingBottom: 8, paddingTop: 4, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth, backgroundColor: c.background },
  modes: { gap: 8, paddingVertical: 8, paddingHorizontal: 2 },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: Theme.radius.full, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
  modeOn: { backgroundColor: c.primaryDark, borderColor: c.primaryDark },
  modeText: { color: c.secondaryText, fontSize: 13, fontWeight: '600' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 24, paddingLeft: 16, paddingRight: 6, paddingVertical: 6 },
  input: { flex: 1, color: c.text, fontSize: 16, maxHeight: 130, paddingTop: Platform.OS === 'ios' ? 8 : 6, paddingBottom: Platform.OS === 'ios' ? 8 : 6 },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.primaryDark, alignItems: 'center', justifyContent: 'center' },
});
