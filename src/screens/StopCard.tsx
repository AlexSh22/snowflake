import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { say } from '../phrases';
import { C, u } from '../ui';
import { useApp, type Goal } from './app';

/** Ideas for a break in the recording: huts, and runs that were not skied today. */
export function StopCard() {
  const { stop, setStop, goTo } = useApp();
  if (!stop) return null;
  const row = (title: string, items: { name: string; minutes: number; goal: Omit<Goal, 'from'> }[]) => items.length > 0 && (
    <View style={{ gap: 4 }}>
      <Text style={u.itemDetail}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {items.map((x, i) => (
          <Pressable key={i} accessibilityRole="button" onPress={() => goTo({ ...x.goal, from: stop.from })} style={({ pressed }) => [s.idea, pressed && { opacity: 0.6 }]}>
            <Text numberOfLines={1} style={s.name}>{x.name}</Text>
            <Text style={u.itemDetail}>{`כ-${Math.max(1, Math.round(x.minutes))} דק׳`}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
  const hut = (name: string) => name || 'בקתה או מסעדה';
  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text style={u.h2}>{say('stop', String(Math.floor(Date.now() / 3600000)))}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="סגירת ההצעות" onPress={() => setStop(null)} style={s.close}><Text style={s.closeText}>סגירה</Text></Pressable>
      </View>
      {row('בקתות ומסעדות', stop.huts.map((h) => ({ name: hut(h.name), minutes: h.minutes, goal: { to: { lat: h.lat, lng: h.lng }, label: hut(h.name) } })))}
      {row('מסלולים שעוד לא גלשתם היום', stop.runs.map(({ way, minutes }) => ({ name: way.name, minutes, goal: { to: { lat: way.line[0][0], lng: way.line[0][1] }, label: `תחילת ${way.name}` } })))}
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 12, gap: 8, boxShadow: '0 1px 6px #0003' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { minHeight: 44, minWidth: 56, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, fontWeight: '700', color: C.blue },
  idea: { minHeight: 52, maxWidth: 200, justifyContent: 'center', alignItems: 'flex-start', backgroundColor: C.tint, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 },
  name: { fontSize: 16, fontWeight: '700', color: C.ink },
});
