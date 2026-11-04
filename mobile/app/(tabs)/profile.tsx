import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Theme from '@/constants/Theme';
import { deleteAccount } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useChat } from '@/lib/chat-context';
import { PRIVACY_URL, SUPPORT_EMAIL, TERMS_URL } from '@/lib/config';

const c = Theme.colors;

export default function ProfileScreen() {
  const { user, ready, configured, signInWithGoogle, signInWithEmail, signInWithXedruoId, signUpWithEmail, signOut } = useAuth();
  const { reset } = useChat();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [createMode, setCreateMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const run = async (fn: () => Promise<void | string>) => {
    setBusy(true); setNotice('');
    try { const out = await fn(); if (typeof out === 'string') setNotice(out); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  };

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'Your saved chats stay on your account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', onPress: () => run(async () => { await signOut(); reset(); }) },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account and all saved chats. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account', style: 'destructive',
          onPress: () => run(async () => {
            await deleteAccount();
            await signOut();
            reset();
            return 'Your account has been deleted.';
          }),
        },
      ],
    );

  const signInWithAccount = () => {
    const identifier = email.trim();
    return identifier.includes('@')
      ? signInWithEmail(identifier, password)
      : signInWithXedruoId(identifier, password);
  };

  if (!ready) return <View style={styles.safe}><ActivityIndicator color={c.primary} style={{ marginTop: 80 }} /></View>;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Profile</Text>

          {user ? (
            <View style={styles.card}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{(user.email || '?')[0].toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>{user.email || 'Xedruo account'}</Text>
                <Text style={styles.meta}>Signed in</Text>
              </View>
            </View>
          ) : !configured ? (
            <View style={styles.card}><Text style={styles.meta}>Sign-in isn’t available in this build.</Text></View>
          ) : (
            <View style={{ gap: 12, marginTop: 8 }}>
              <Text style={styles.meta}>Sign in to save chats and use them on every device.</Text>
              <Pressable style={styles.google} onPress={() => run(signInWithGoogle)} disabled={busy} accessibilityRole="button">
                <Text style={styles.googleText}>Continue with Google</Text>
              </Pressable>
              <Text style={[styles.meta, { textAlign: 'center' }]}>or use your Xedruo ID and password</Text>
              <TextInput style={styles.input} placeholder="Xedruo ID or email" placeholderTextColor={c.muted} autoCapitalize="characters" autoComplete="username" value={email} onChangeText={setEmail} />
              <TextInput style={styles.input} placeholder="Password" placeholderTextColor={c.muted} secureTextEntry autoCapitalize="none" autoComplete={createMode ? 'new-password' : 'current-password'} value={password} onChangeText={setPassword} />
              <Pressable
                style={[styles.primary, (busy || !email.trim() || password.length < 6) && { opacity: 0.5 }]}
                disabled={busy || !email.trim() || password.length < 6}
                onPress={() => run(() => (createMode ? signUpWithEmail(email, password) : signInWithAccount()))}
                accessibilityRole="button"
              >
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{createMode ? 'Create account' : 'Sign in'}</Text>}
              </Pressable>
              <Pressable onPress={() => setCreateMode((v) => !v)} accessibilityRole="button">
                <Text style={styles.switch}>{createMode ? 'Already have an account? Sign in' : 'New here? Create an account'}</Text>
              </Pressable>
            </View>
          )}

          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <View style={styles.section}>
            <Row label="Privacy policy" onPress={() => Linking.openURL(PRIVACY_URL)} />
            <Row label="Terms of use" onPress={() => Linking.openURL(TERMS_URL)} />
            <Row label="Contact support" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
          </View>

          {user && (
            <View style={styles.section}>
              <Row label="Sign out" onPress={confirmSignOut} />
              <Row label="Delete account" danger onPress={confirmDelete} />
            </View>
          )}

          <Text style={styles.version}>Xedrion AI {Constants.expoConfig?.version ?? ''}</Text>
          <Text style={styles.disclaimer}>Xedrion AI can make mistakes. Check important information against the sources provided.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
      <Text style={[styles.rowText, danger && { color: c.danger }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  title: { color: c.text, fontSize: 26, fontWeight: '800', marginBottom: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.md, padding: 14 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.primaryDark, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  name: { color: c.text, fontSize: 15.5, fontWeight: '600' },
  meta: { color: c.secondaryText, fontSize: 14, lineHeight: 20 },
  google: { backgroundColor: '#fff', borderRadius: Theme.radius.full, paddingVertical: 13, alignItems: 'center' },
  googleText: { color: '#111', fontWeight: '700', fontSize: 15 },
  input: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.md, color: c.text, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15.5 },
  primary: { backgroundColor: c.primaryDark, borderRadius: Theme.radius.full, paddingVertical: 13, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  switch: { color: c.primary, textAlign: 'center', fontSize: 14, fontWeight: '600', paddingVertical: 4 },
  notice: { color: c.secondaryText, fontSize: 14, marginTop: 14, lineHeight: 20 },
  section: { marginTop: 22, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.md, overflow: 'hidden' },
  row: { paddingHorizontal: 14, paddingVertical: 15, borderBottomColor: c.border, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { color: c.text, fontSize: 15.5 },
  version: { color: c.muted, textAlign: 'center', marginTop: 26, fontSize: 12.5 },
  disclaimer: { color: c.muted, textAlign: 'center', marginTop: 6, fontSize: 12, lineHeight: 17 },
});
