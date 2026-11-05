import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Theme from '@/constants/Theme';
import { useAuth } from '@/lib/auth';
import { saveXedruoIdentity } from '@/lib/identity';
import { COUNTRIES, DIAL_CODES, type Country } from '@/data/countries';

const c = Theme.colors;

export default function IdentityOnboardingScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [country, setCountry] = useState('');
  const [countrySearch, setCountrySearch] = useState('');
  const [phone, setPhone] = useState('');
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [issuedId, setIssuedId] = useState('');

  const selected = COUNTRIES.find((item) => item.code === country);
  const dialCode = DIAL_CODES[country] || '';
  const filteredCountries = useMemo(() => {
    const query = countrySearch.trim().toLowerCase();
    return query
      ? COUNTRIES.filter((item) => item.name.toLowerCase().includes(query) || item.code.toLowerCase() === query)
      : COUNTRIES;
  }, [countrySearch]);

  const chooseCountry = (item: Country) => {
    setCountry(item.code);
    setPhone('');
    setCountrySearch('');
    setCountryPickerOpen(false);
  };

  const save = async () => {
    if (!user?.id) {
      setError('Your Xedruo sign-in session is not ready. Please sign in again.');
      return;
    }
    if (!country || !dialCode) {
      setError('Select your issuing country.');
      return;
    }
    const localNumber = phone.replace(/\D/g, '').replace(/^0/, '');
    if (localNumber.length < 6 || localNumber.length > 13) {
      setError(`Enter a valid phone number for ${selected?.name || 'your country'}.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const identity = await saveXedruoIdentity({
        userId: user.id,
        countryCode: country,
        phoneE164: dialCode + localNumber,
      });
      setIssuedId(identity.xedruo_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your Xedruo identity.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brandRow}>
            <View style={styles.brandMark}><Ionicons name="sparkles" size={22} color="#fff" /></View>
            <Text style={styles.brand}>Xedrion AI</Text>
          </View>
          <Text style={styles.eyebrow}>ONE XEDRUO ACCOUNT</Text>
          <Text style={styles.title}>Complete your Xedruo identity</Text>
          <Text style={styles.subtitle}>Choose your issuing country and add your phone number. Your shared Xedruo ID will work across connected Xedruo companies.</Text>

          {issuedId ? (
            <View style={styles.successCard}>
              <Ionicons name="checkmark-circle" size={30} color={c.primary} />
              <Text style={styles.successTitle}>Your Xedruo identity is ready</Text>
              <Text style={styles.idValue}>{issuedId}</Text>
              <Text style={styles.helper}>Your phone number has been saved. SMS verification is not required to continue.</Text>
              <Pressable style={styles.primaryButton} onPress={() => router.replace('/(tabs)')}>
                <Text style={styles.primaryText}>Continue to Xedrion AI</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.form}>
              <Text style={styles.label}>Issuing country</Text>
              <Pressable style={styles.select} onPress={() => setCountryPickerOpen(true)} accessibilityRole="button">
                <Text style={[styles.selectText, !selected && { color: c.muted }]}>
                  {selected ? `${selected.name} (${selected.code})` : 'Select your country'}
                </Text>
                <Ionicons name="chevron-down" size={18} color={c.muted} />
              </Pressable>

              <Text style={styles.label}>Country calling code</Text>
              <View style={styles.dialCode}><Text style={styles.dialCodeText}>{dialCode || 'Select a country first'}</Text></View>

              <Text style={styles.label}>Phone number</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={(value) => setPhone(value.replace(/\D/g, '').replace(/^0/, ''))}
                placeholder="Enter your number without country code"
                placeholderTextColor={c.muted}
                keyboardType="phone-pad"
                autoComplete="tel-national"
              />

              {error ? <Text style={styles.error}>{error}</Text> : null}
              <View style={styles.note}>
                <Ionicons name="shield-checkmark-outline" size={18} color={c.primary} />
                <Text style={styles.noteText}>Google is your account authentication. Your country determines your Xedruo ID prefix. We save your phone number without requiring an SMS code.</Text>
              </View>
              <Pressable
                style={[styles.primaryButton, (busy || !country || !phone.trim()) && { opacity: 0.55 }]}
                disabled={busy || !country || !phone.trim()}
                onPress={() => void save()}
                accessibilityRole="button"
              >
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Save phone & continue</Text>}
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={countryPickerOpen} animationType="slide" onRequestClose={() => setCountryPickerOpen(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Choose your country</Text>
            <Pressable onPress={() => setCountryPickerOpen(false)} hitSlop={12}>
              <Ionicons name="close" size={24} color={c.text} />
            </Pressable>
          </View>
          <TextInput
            style={styles.search}
            value={countrySearch}
            onChangeText={setCountrySearch}
            placeholder="Search countries"
            placeholderTextColor={c.muted}
            autoCorrect={false}
          />
          <FlatList
            data={filteredCountries}
            keyExtractor={(item) => item.code}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable style={styles.countryRow} onPress={() => chooseCountry(item)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.countryName}>{item.name}</Text>
                  <Text style={styles.countryCode}>{item.code}</Text>
                </View>
                <Text style={styles.countryDial}>{DIAL_CODES[item.code] || '—'}</Text>
                {country === item.code ? <Ionicons name="checkmark" size={18} color={c.primary} /> : null}
              </Pressable>
            )}
            ListEmptyComponent={<Text style={styles.helper}>No countries found.</Text>}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, padding: 22, paddingBottom: 42, justifyContent: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 30 },
  brandMark: { width: 38, height: 38, borderRadius: 12, backgroundColor: c.primaryDark, alignItems: 'center', justifyContent: 'center' },
  brand: { color: c.text, fontSize: 18, fontWeight: '800' },
  eyebrow: { color: c.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.8, marginBottom: 10 },
  title: { color: c.text, fontSize: 27, lineHeight: 33, fontWeight: '800' },
  subtitle: { color: c.secondaryText, fontSize: 14.5, lineHeight: 22, marginTop: 10 },
  form: { marginTop: 26, gap: 10 },
  label: { color: c.text, fontSize: 13, fontWeight: '700', marginTop: 8 },
  select: { minHeight: 50, borderRadius: Theme.radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { color: c.text, fontSize: 15 },
  dialCode: { minHeight: 48, borderRadius: Theme.radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceSecondary, paddingHorizontal: 14, justifyContent: 'center' },
  dialCodeText: { color: c.text, fontSize: 15, fontWeight: '700' },
  input: { minHeight: 50, borderRadius: Theme.radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingHorizontal: 14, color: c.text, fontSize: 15 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: Theme.radius.md, padding: 13, marginTop: 12 },
  noteText: { flex: 1, color: c.secondaryText, fontSize: 13, lineHeight: 19 },
  error: { color: c.danger, fontSize: 13, lineHeight: 18, marginTop: 4 },
  primaryButton: { minHeight: 50, borderRadius: Theme.radius.full, backgroundColor: c.primaryDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 12 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  successCard: { marginTop: 26, padding: 20, borderRadius: Theme.radius.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', gap: 12 },
  successTitle: { color: c.text, fontSize: 18, fontWeight: '800' },
  idValue: { color: c.text, fontSize: 22, fontWeight: '900', letterSpacing: 1.3 },
  helper: { color: c.secondaryText, fontSize: 13.5, lineHeight: 20, textAlign: 'center', padding: 12 },
  modalSafe: { flex: 1, backgroundColor: c.background },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.border },
  modalTitle: { color: c.text, fontSize: 18, fontWeight: '800' },
  search: { margin: 16, minHeight: 48, borderWidth: 1, borderColor: c.border, borderRadius: Theme.radius.md, backgroundColor: c.surface, paddingHorizontal: 14, color: c.text },
  countryRow: { minHeight: 58, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12 },
  countryName: { color: c.text, fontSize: 15, fontWeight: '600' },
  countryCode: { color: c.muted, fontSize: 12, marginTop: 2 },
  countryDial: { color: c.secondaryText, fontSize: 14, fontWeight: '700', width: 54, textAlign: 'right' },
});
