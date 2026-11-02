import * as Linking from 'expo-linking';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Theme from '@/constants/Theme';

const c = Theme.colors;

// Small dependency-free renderer for the subset of Markdown the assistant produces.
function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const t = m[0];
    const key = `${keyPrefix}-${i++}`;
    if (t.startsWith('**')) nodes.push(<Text key={key} style={styles.bold}>{t.slice(2, -2)}</Text>);
    else if (t.startsWith('`')) nodes.push(<Text key={key} style={styles.inlineCode}>{t.slice(1, -1)}</Text>);
    else if (t.startsWith('[')) {
      const label = t.slice(1, t.indexOf(']'));
      const url = t.slice(t.indexOf('](') + 2, -1);
      nodes.push(<Text key={key} style={styles.link} onPress={() => Linking.openURL(url)}>{label}</Text>);
    } else nodes.push(<Text key={key} style={styles.italic}>{t.slice(1, -1)}</Text>);
    last = m.index + t.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(
        <View key={k++} style={styles.codeBlock}>
          <Text selectable style={styles.codeText}>{code.join('\n')}</Text>
        </View>,
      );
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(<Text key={k++} selectable style={[styles.p, heading[1].length <= 2 ? styles.h1 : styles.h2]}>{inline(heading[2], `h${k}`)}</Text>);
      i++; continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      blocks.push(
        <View key={k++} style={styles.listRow}>
          <Text style={styles.marker}>{bullet ? '•' : `${numbered![1]}.`}</Text>
          <Text selectable style={[styles.p, styles.listText]}>{inline((bullet ? bullet[1] : numbered![2]), `l${k}`)}</Text>
        </View>,
      );
      i++; continue;
    }
    if (/^\s*>\s?/.test(line)) {
      blocks.push(<View key={k++} style={styles.quote}><Text selectable style={styles.p}>{inline(line.replace(/^\s*>\s?/, ''), `q${k}`)}</Text></View>);
      i++; continue;
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { blocks.push(<View key={k++} style={styles.hr} />); i++; continue; }
    if (!line.trim()) { i++; continue; }
    blocks.push(<Text key={k++} selectable style={styles.p}>{inline(line, `p${k}`)}</Text>);
    i++;
  }
  return <View style={styles.wrap}>{blocks}</View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  p: { color: c.text, fontSize: 15.5, lineHeight: 23 },
  h1: { fontSize: 19, fontWeight: '700', marginTop: 6 },
  h2: { fontSize: 16.5, fontWeight: '700', marginTop: 4 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  link: { color: c.link, textDecorationLine: 'underline' },
  inlineCode: { fontFamily: 'SpaceMono', fontSize: 13.5, backgroundColor: c.surfaceSecondary, color: c.primary },
  codeBlock: { backgroundColor: '#0D0D12', borderColor: c.border, borderWidth: 1, borderRadius: Theme.radius.sm, padding: 12 },
  codeText: { fontFamily: 'SpaceMono', fontSize: 12.5, lineHeight: 19, color: '#E4E4E7' },
  listRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  listText: { flex: 1 },
  marker: { color: c.secondaryText, fontSize: 15.5, lineHeight: 23, minWidth: 18 },
  quote: { borderLeftWidth: 3, borderLeftColor: c.primaryDark, paddingLeft: 10 },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginVertical: 4 },
});
