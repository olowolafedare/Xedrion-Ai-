import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Theme from '@/constants/Theme';
import { useAuth } from '@/lib/auth';
import { deleteChat, listChats, loadMessages } from '@/lib/chats';
import { useChat } from '@/lib/chat-context';
import type { ChatItem } from '@/lib/types';

const c = Theme.colors;

function when(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString();
}

export default function HistoryScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { setMessages, setActiveChatId, activeChatId, reset } = useChat();
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const refresh = useCallback(async () => {
    if (!user) { setChats([]); return; }
    setLoading(true); setError('');
    try { setChats(await listChats(user.id)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load your chats.'); }
    finally { setLoading(false); }
  }, [user]);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const open = async (chat: ChatItem) => {
    try {
      setMessages(await loadMessages(user!.id, chat.id));
      setActiveChatId(chat.id);
      router.navigate('/');
    } catch (e) {
      Alert.alert('Couldn’t open chat', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const remove = (chat: ChatItem) =>
    Alert.alert('Delete this chat?', `“${chat.title}” will be removed permanently.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          if (!user) return;
          try {
            await deleteChat(user.id, chat.id);
            setChats((l) => l.filter((x) => x.id !== chat.id));
            if (activeChatId === chat.id) reset();
          } catch (e) {
            Alert.alert('Chat not deleted', e instanceof Error ? e.message : 'Please try again.');
          }
        },
      },
    ]);

  const filtered = useMemo(() => chats.filter((x) => x.title.toLowerCase().includes(search.toLowerCase())), [chats, search]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Text style={styles.title}>History</Text>
      {!user ? (
        <View style={styles.center}>
          <Ionicons name="time-outline" size={36} color={c.muted} />
          <Text style={styles.emptyTitle}>Sign in to keep your chats</Text>
          <Text style={styles.emptyText}>Saved chats sync across your devices.</Text>
          <Pressable style={styles.cta} onPress={() => router.navigate('/profile')} accessibilityRole="button">
            <Text style={styles.ctaText}>Go to Profile</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={c.muted} />
            <TextInput style={styles.searchInput} placeholder="Search chats" placeholderTextColor={c.muted} value={search} onChangeText={setSearch} />
          </View>
          {loading && !chats.length ? (
            <View style={styles.center}><ActivityIndicator color={c.primary} /></View>
          ) : error ? (
            <View style={styles.center}>
              <Text style={styles.emptyText}>{error}</Text>
              <Pressable style={styles.cta} onPress={refresh}><Text style={styles.ctaText}>Try again</Text></Pressable>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(x) => x.id}
              refreshing={loading}
              onRefresh={refresh}
              contentContainerStyle={{ padding: 16, gap: 10 }}
              ListEmptyComponent={<Text style={[styles.emptyText, { textAlign: 'center', marginTop: 40 }]}>{search ? 'No chats match your search.' : 'Your saved chats will appear here.'}</Text>}
              renderItem={({ item }) => (
                <Pressable style={styles.row} onPress={() => void open(item)} onLongPress={() => remove(item)} accessibilityRole="button" accessibilityHint="Long press to delete">
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={styles.rowTitle}>{item.title}</Text>
                    <Text style={styles.rowMeta}>{when(item.updated_at)}</Text>
                  </View>
                  <Pressable hitSlop={10} onPress={() => remove(item)} accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`}>
                    <Ionicons name="trash-outline" size={18} color={c.muted} />
                  </Pressable>
                </Pressable>
              )}
            />
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  title: { color: c.text, fontSize: 26, fontWeight: '800', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  emptyTitle: { color: c.text, fontSize: 17, fontWeight: '700', marginTop: 8 },
  emptyText: { color: c.secondaryText, fontSize: 14.5, lineHeight: 21 },
  cta: { marginTop: 12, backgroundColor: c.primaryDark, borderRadius: Theme.radius.full, paddingHorizontal: 20, paddingVertical: 11 },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 14.5 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, paddingHorizontal: 12, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.md },
  searchInput: { flex: 1, color: c.text, fontSize: 15, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.md, padding: 14 },
  rowTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: c.muted, fontSize: 12.5, marginTop: 3 },
});
