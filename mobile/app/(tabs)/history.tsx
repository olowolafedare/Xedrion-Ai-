
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export default function HistoryScreen() {
  const router = useRouter();
  const [search, setSearch] = useState('');

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>XEDRION</Text>
          <Text style={styles.title}>Your History</Text>
          <Text style={styles.subtitle}>
            Revisit your conversations and ideas.
          </Text>
        </View>

        <View style={styles.headerIcon}>
          <Ionicons name="time-outline" size={23} color="#A99AFF" />
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={20} color="#777D8B" />

        <TextInput
          style={styles.searchInput}
          placeholder="Search conversations..."
          placeholderTextColor="#777D8B"
          value={search}
          onChangeText={setSearch}
        />

        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={19} color="#777D8B" />
          </TouchableOpacity>
        )}
      </View>

      {/* History content */}
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>RECENT CONVERSATIONS</Text>
          <Text style={styles.count}>0 CHATS</Text>
        </View>

        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}>
            <Ionicons
              name="chatbubbles-outline"
              size={39}
              color="#A99AFF"
            />
          </View>

          <Text style={styles.emptyTitle}>
            {search ? 'No matching conversations' : 'Your story starts here'}
          </Text>

          <Text style={styles.emptyDescription}>
            {search
              ? 'No conversations match your search. Try another keyword.'
              : 'Your conversations with Xedrion AI will appear here. Start exploring ideas and your history will grow.'}
          </Text>

          {!search && (
            <TouchableOpacity
              style={styles.startButton}
              onPress={() => router.push('/')}
              activeOpacity={0.8}
            >
              <Ionicons
                name="add"
                size={19}
                color="#FFFFFF"
              />
              <Text style={styles.startButtonText}>Start a conversation</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <Ionicons name="shield-checkmark-outline" size={14} color="#777D8B" />
        <Text style={styles.footerText}>
          Your chat is Private
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090B10',
  },
  header: {
    paddingHorizontal: 22,
    paddingTop: 25,
    paddingBottom: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    color: '#A99AFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2.5,
    marginBottom: 9,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  subtitle: {
    color: '#858B9A',
    fontSize: 13,
    marginTop: 7,
  },
  headerIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    backgroundColor: '#211C40',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#40366E',
  },
  searchContainer: {
    height: 53,
    marginHorizontal: 20,
    paddingHorizontal: 15,
    backgroundColor: '#171A24',
    borderWidth: 1,
    borderColor: '#292D3B',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
  },
  content: {
    flex: 1,
  },
  contentInner: {
    flexGrow: 1,
    paddingHorizontal: 21,
    paddingTop: 30,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: '#858B9A',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  count: {
    color: '#777D8B',
    fontSize: 9,
    fontWeight: '700',
  },
  emptyState: {
    flex: 1,
    minHeight: 390,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
  },
  emptyIcon: {
    width: 85,
    height: 85,
    borderRadius: 27,
    backgroundColor: '#211C40',
    borderWidth: 1,
    borderColor: '#40366E',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 25,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyDescription: {
    color: '#858B9A',
    fontSize: 13,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 285,
    marginTop: 12,
  },
  startButton: {
    marginTop: 25,
    height: 49,
    paddingHorizontal: 20,
    borderRadius: 13,
    backgroundColor: '#7560EA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    height: 52,
    borderTopWidth: 1,
    borderTopColor: '#20232D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  footerText: {
    color: '#777D8B',
    fontSize: 10,
  },
});
