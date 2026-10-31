
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from 'react-native';

type Message = {
  id: string;
  text: string;
  sender: 'user' | 'ai';
};

const suggestions = [
  { icon: '✦', title: 'Write anything', subtitle: 'Stories, emails, ideas and more' },
  { icon: '⌘', title: 'Code something', subtitle: 'Build, debug and explain code' },
  { icon: '◎', title: 'Learn something', subtitle: 'Explore topics and new concepts' },
  { icon: '✧', title: 'Think creatively', subtitle: 'Brainstorm and solve problems' },
];

export default function TabOneScreen() {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);

  const sendMessage = () => {
    const trimmed = message.trim();
    if (!trimmed) return;

    setMessages((previous) => [
      ...previous,
      {
        id: Date.now().toString(),
        text: trimmed,
        sender: 'user',
      },
      {
        id: `${Date.now()}-ai`,
        text: 'Your message has been received. Connect the Xedrion AI backend to enable intelligent responses.',
        sender: 'ai',
      },
    ]);

    setMessage('');
  };

  const startSuggestion = (title: string) => {
    setMessage(
      title === 'Write anything'
        ? 'Help me write...'
        : title === 'Code something'
        ? 'Help me build...'
        : title === 'Learn something'
        ? 'Teach me about...'
        : 'Help me brainstorm...'
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor="#090B10" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>X</Text>
          </View>

          <View>
            <Text style={styles.brandName}>XEDRION</Text>
            <Text style={styles.brandSubtitle}>ARTIFICIAL INTELLIGENCE</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.newChatButton}
          onPress={() => setMessages([])}
        >
          <Text style={styles.newChatText}>＋</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.divider} />

      {/* Chat content */}
      <ScrollView
        style={styles.chatArea}
        contentContainerStyle={styles.chatContent}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 ? (
          <View style={styles.welcome}>
            <View style={styles.glow}>
              <Text style={styles.sparkle}>✦</Text>
            </View>

            <Text style={styles.greeting}>Hello, welcome to</Text>
            <Text style={styles.heroTitle}>Xedrion AI</Text>

            <Text style={styles.description}>
              Your intelligence companion
            </Text>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Hi</Text>
            </View>

            <View style={styles.suggestionGrid}>
              {suggestions.map((item) => (
                <TouchableOpacity
                  key={item.title}
                  style={styles.suggestionCard}
                  onPress={() => startSuggestion(item.title)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.suggestionIcon}>{item.icon}</Text>
                  <Text style={styles.suggestionTitle}>{item.title}</Text>
                  <Text style={styles.suggestionSubtitle}>
                    {item.subtitle}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.messageList}>
            {messages.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.messageBubble,
                  item.sender === 'user'
                    ? styles.userBubble
                    : styles.aiBubble,
                ]}
              >
                <Text style={styles.messageSender}>
                  {item.sender === 'user' ? 'YOU' : 'XEDRION AI'}
                </Text>
                <Text style={styles.messageText}>{item.text}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Message composer */}
      <View style={styles.composerContainer}>
        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            placeholder="Message Xedrion AI..."
            placeholderTextColor="#777D8B"
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={5000}
          />

          <TouchableOpacity
            style={[
              styles.sendButton,
              message.trim() ? styles.sendActive : null,
            ]}
            onPress={sendMessage}
            disabled={!message.trim()}
          >
            <Text style={styles.sendIcon}>↑</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.disclaimer}>
          Xedrion AI can make mistakes
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090B10',
  },
  header: {
    height: 76,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  logo: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#7560EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
  },
  brandName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2,
  },
  brandSubtitle: {
    color: '#777D8B',
    fontSize: 8,
    letterSpacing: 1.5,
    marginTop: 3,
  },
  newChatButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#191C27',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#292D3B',
  },
  newChatText: {
    color: '#FFFFFF',
    fontSize: 25,
  },
  divider: {
    height: 1,
    backgroundColor: '#20232D',
  },
  chatArea: {
    flex: 1,
  },
  chatContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 20,
    justifyContent: 'center',
  },
  welcome: {
    alignItems: 'center',
    paddingTop: 25,
    paddingBottom: 25,
  },
  glow: {
    width: 76,
    height: 76,
    borderRadius: 25,
    backgroundColor: '#211C40',
    borderWidth: 1,
    borderColor: '#5949A5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 25,
  },
  sparkle: {
    fontSize: 38,
    color: '#A99AFF',
  },
  greeting: {
    color: '#A0A5B2',
    fontSize: 16,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '800',
    marginTop: 5,
    letterSpacing: -1,
  },
  description: {
    color: '#9298A8',
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'center',
    maxWidth: 290,
    marginTop: 12,
    marginBottom: 42,
  },
  sectionHeader: {
    width: '100%',
    marginBottom: 15,
  },
  sectionTitle: {
    color: '#777D8B',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  suggestionGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  suggestionCard: {
    width: '48%',
    flexGrow: 1,
    minHeight: 112,
    backgroundColor: '#141720',
    borderWidth: 1,
    borderColor: '#272B37',
    borderRadius: 15,
    padding: 15,
  },
  suggestionIcon: {
    color: '#A99AFF',
    fontSize: 22,
    marginBottom: 9,
  },
  suggestionTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  suggestionSubtitle: {
    color: '#858B9A',
    fontSize: 10,
    marginTop: 5,
    lineHeight: 15,
  },
  messageList: {
    gap: 16,
    paddingTop: 20,
  },
  messageBubble: {
    padding: 16,
    borderRadius: 16,
    maxWidth: '90%',
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#30275D',
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#171A24',
    borderWidth: 1,
    borderColor: '#292D3B',
  },
  messageSender: {
    color: '#A99AFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  messageText: {
    color: '#F1F1F5',
    fontSize: 14,
    lineHeight: 22,
  },
  composerContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 18 : 12,
    backgroundColor: '#090B10',
  },
  composer: {
    minHeight: 56,
    backgroundColor: '#171A24',
    borderWidth: 1,
    borderColor: '#303443',
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 7,
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    maxHeight: 110,
    paddingTop: 12,
    paddingBottom: 12,
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#343746',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendActive: {
    backgroundColor: '#7560EA',
  },
  sendIcon: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '700',
  },
  disclaimer: {
    color: '#646A78',
    fontSize: 9,
    textAlign: 'center',
    marginTop: 10,
  },
});
