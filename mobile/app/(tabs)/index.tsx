import React, { useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

type Message = { id: string; text: string; sender: "user" | "ai" };
const API_URL = "https://xedrion-ai.vercel.app/api/search";
const suggestions = [
  { icon: "✦", title: "Write anything", prompt: "Help me write " },
  { icon: "⌘", title: "Code something", prompt: "Help me build " },
  { icon: "◎", title: "Learn something", prompt: "Explain " },
  { icon: "✧", title: "Think creatively", prompt: "Help me brainstorm " },
];

export default function ChatScreen() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const sendMessage = async () => {
    const query = message.trim();
    if (!query || loading) return;
    const previous = messages;
    setMessages((items) => [...items, { id: String(Date.now()), text: query, sender: "user" }]);
    setMessage("");
    setLoading(true);
    try {
      const conversation = previous.slice(-12).map((item) => ({
        role: item.sender === "user" ? "user" : "assistant",
        content: item.text,
      }));
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, conversation, responseMode: "normal" }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || "Xedrion could not complete that request.");
      const answer = typeof payload?.answer === "string" && payload.answer.trim()
        ? payload.answer.trim() : "I couldn't generate an answer just now. Please try again.";
      setMessages((items) => [...items, { id: String(Date.now()) + "-ai", text: answer, sender: "ai" }]);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Network connection failed.";
      setMessages((items) => [...items, { id: String(Date.now()) + "-error", text: detail + " Check your internet connection and try again.", sender: "ai" }]);
    } finally {
      setLoading(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.logo}><Text style={styles.logoText}>X</Text></View>
          <View><Text style={styles.brandName}>XEDRION</Text><Text style={styles.brandSubtitle}>AI SEARCH</Text></View>
        </View>
        <TouchableOpacity style={styles.newChat} onPress={() => { if (!loading) setMessages([]); }}><Text style={styles.newChatText}>＋</Text></TouchableOpacity>
      </View>
      <View style={styles.divider} />
      <ScrollView ref={scrollRef} style={styles.chatArea} contentContainerStyle={[styles.chatContent, messages.length === 0 && styles.centerContent]} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
        {messages.length === 0 ? (
          <View style={styles.welcome}>
            <Text style={styles.greeting}>Your world. Your questions.</Text>
            <Text style={styles.heroTitle}>Xedrion AI</Text>
            <Text style={styles.description}>Search, understand and create with one intelligent assistant.</Text>
            <View style={styles.suggestionGrid}>
              {suggestions.map((item) => <TouchableOpacity key={item.title} style={styles.suggestionCard} onPress={() => setMessage(item.prompt)} activeOpacity={0.75}><Text style={styles.suggestionIcon}>{item.icon}</Text><Text style={styles.suggestionTitle}>{item.title}</Text></TouchableOpacity>)}
            </View>
          </View>
        ) : (
          <View style={styles.messageList}>
            {messages.map((item) => <View key={item.id} style={[styles.messageBubble, item.sender === "user" ? styles.userBubble : styles.aiBubble]}><Text style={styles.messageSender}>{item.sender === "user" ? "YOU" : "XEDRION AI"}</Text><Text selectable style={styles.messageText}>{item.text}</Text></View>)}
            {loading && <View style={styles.loadingRow}><ActivityIndicator color="#6750D8" /><Text style={styles.loadingText}>Xedrion is thinking…</Text></View>}
          </View>
        )}
      </ScrollView>
      <View style={styles.composerContainer}>
        <View style={styles.composer}>
          <TextInput style={styles.input} placeholder="Ask Xedrion anything…" placeholderTextColor="#85858F" value={message} onChangeText={setMessage} multiline maxLength={18000} editable={!loading} />
          <TouchableOpacity style={[styles.sendButton, message.trim() && !loading && styles.sendActive]} onPress={sendMessage} disabled={!message.trim() || loading}>{loading ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.sendIcon}>↑</Text>}</TouchableOpacity>
        </View>
        <Text style={styles.disclaimer}>Xedrion AI can make mistakes. Verify important information.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  header: { height: 68, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 38, height: 38, borderRadius: 12, backgroundColor: "#6750D8", alignItems: "center", justifyContent: "center" },
  logoText: { color: "#FFFFFF", fontSize: 23, fontWeight: "900" },
  brandName: { color: "#17171C", fontSize: 15, fontWeight: "800", letterSpacing: 1.8 },
  brandSubtitle: { color: "#777782", fontSize: 9, letterSpacing: 1.5, marginTop: 2 },
  newChat: { width: 38, height: 38, borderRadius: 11, backgroundColor: "#F3F2F8", alignItems: "center", justifyContent: "center" },
  newChatText: { color: "#272433", fontSize: 24 },
  divider: { height: 1, backgroundColor: "#ECEBF0" },
  chatArea: { flex: 1 },
  chatContent: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 18 },
  centerContent: { justifyContent: "center" },
  welcome: { alignItems: "center", paddingVertical: 30 },
  greeting: { color: "#696875", fontSize: 15 },
  heroTitle: { color: "#17171C", fontSize: 34, fontWeight: "800", marginTop: 5, letterSpacing: -1 },
  description: { color: "#777782", fontSize: 13, lineHeight: 20, textAlign: "center", maxWidth: 290, marginTop: 10, marginBottom: 30 },
  suggestionGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", gap: 10 },
  suggestionCard: { width: "48%", flexGrow: 1, minHeight: 82, backgroundColor: "#FAF9FC", borderWidth: 1, borderColor: "#EAE8F0", borderRadius: 14, padding: 13, justifyContent: "center" },
  suggestionIcon: { color: "#6750D8", fontSize: 20, marginBottom: 5 },
  suggestionTitle: { color: "#282632", fontSize: 12, fontWeight: "700" },
  messageList: { gap: 14, paddingTop: 18 },
  messageBubble: { padding: 14, borderRadius: 15, maxWidth: "94%" },
  userBubble: { alignSelf: "flex-end", backgroundColor: "#F0EDFC" },
  aiBubble: { alignSelf: "stretch", backgroundColor: "#FAFAFC", borderWidth: 1, borderColor: "#ECEBF0" },
  messageSender: { color: "#6750D8", fontSize: 9, fontWeight: "800", letterSpacing: 1, marginBottom: 7 },
  messageText: { color: "#25242D", fontSize: 14, lineHeight: 22 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 9, padding: 12 },
  loadingText: { color: "#777782", fontSize: 12 },
  composerContainer: { paddingHorizontal: 13, paddingTop: 10, paddingBottom: Platform.OS === "ios" ? 18 : 12, backgroundColor: "#FFFFFF" },
  composer: { minHeight: 54, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#DCD9E5", borderRadius: 16, flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: 6 },
  input: { flex: 1, color: "#22212A", fontSize: 14, maxHeight: 115, paddingTop: 11, paddingBottom: 11 },
  sendButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#AAA7B5", alignItems: "center", justifyContent: "center" },
  sendActive: { backgroundColor: "#6750D8" },
  sendIcon: { color: "#FFFFFF", fontSize: 24, fontWeight: "700" },
  disclaimer: { color: "#85838E", fontSize: 9, textAlign: "center", marginTop: 8 },
});
