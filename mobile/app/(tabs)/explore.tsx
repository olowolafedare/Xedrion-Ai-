import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Theme from '@/constants/Theme';

const c = Theme.colors;

type Item = { title: string; hint: string; prompt: string; mode: string; icon: React.ComponentProps<typeof Ionicons>['name'] };

const ITEMS: Item[] = [
  { title: 'Latest news', hint: 'Sourced summaries of what’s happening', prompt: 'Give me today’s top news with sources', mode: 'normal', icon: 'newspaper-outline' },
  { title: 'Sports results', hint: 'Scores, tables and fixtures', prompt: 'Latest Premier League results and table', mode: 'normal', icon: 'football-outline' },
  { title: 'Write an essay', hint: 'Structured, with intro and conclusion', prompt: 'Write an essay on ', mode: 'essay', icon: 'document-text-outline' },
  { title: 'Business proposal', hint: 'Problem, solution, plan and next steps', prompt: 'Write a business proposal for ', mode: 'business_proposal', icon: 'briefcase-outline' },
  { title: 'Formal letter', hint: 'Applications, complaints, requests', prompt: 'Write a formal letter to ', mode: 'professional_letter', icon: 'mail-outline' },
  { title: 'Report', hint: 'Findings, recommendations, conclusion', prompt: 'Write a report on ', mode: 'report', icon: 'bar-chart-outline' },
  { title: 'Code help', hint: 'Build, debug and explain code', prompt: 'Help me write code that ', mode: 'code', icon: 'code-slash-outline' },
  { title: 'Create an image', hint: 'Describe it and Xedrion draws it', prompt: 'A product photo of ', mode: 'image', icon: 'image-outline' },
];

export default function ExploreScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <Text style={styles.title}>Explore</Text>
        <Text style={styles.sub}>Pick a starting point. You can edit the prompt before sending.</Text>
        <View style={{ gap: 10, marginTop: 18 }}>
          {ITEMS.map((it) => (
            <Pressable
              key={it.title}
              style={styles.card}
              onPress={() => router.navigate({ pathname: '/', params: { prompt: it.prompt, mode: it.mode } })}
              accessibilityRole="button"
            >
              <View style={styles.iconBox}><Ionicons name={it.icon} size={20} color={c.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{it.title}</Text>
                <Text style={styles.cardHint}>{it.hint}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.muted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.background },
  title: { color: c.text, fontSize: 26, fontWeight: '800' },
  sub: { color: c.secondaryText, fontSize: 14.5, marginTop: 6, lineHeight: 21 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.md, padding: 14 },
  iconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { color: c.text, fontSize: 15.5, fontWeight: '700' },
  cardHint: { color: c.muted, fontSize: 13, marginTop: 2 },
});
