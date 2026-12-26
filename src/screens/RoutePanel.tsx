import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { COLOR } from '../MapView';
import { route, type MaxLevel, type Route, type Step } from '../route';
import type { Place } from '../types';
import { C, u } from '../ui';
import { ago, graphOf, useApp } from './app';

const LEVELS: [MaxLevel, string][] = [['easy', 'ירוק'], ['blue', 'כחול'], ['red', 'אדום'], ['black', 'שחור']];
const KIND: Record<Step['kind'], string> = { easy: 'מסלול ירוק', blue: 'מסלול כחול', red: 'מסלול אדום', black: 'מסלול שחור', other: 'מסלול בלי צבע', lift: 'רכבל', walk: 'הליכה קצרה' };
const NO: Record<'far-start' | 'far-end' | 'no-way', string> = {
  'far-start': 'אתם במרחק של יותר מ-150 מ׳ ממסלול או מרכבל מתאים. התקרבו אליהם ונסו שוב.',
  'far-end': 'היעד רחוק מכל מסלול או רכבל בצבע שבחרתם.',
  'no-way': 'אין דרך רצופה ליעד במסלולים בצבע שבחרתם.',
};
const mins = (n: number) => `${Math.max(1, Math.round(n))} דק׳`;

export function RoutePanel({ onWay }: { onWay: (line: Place[]) => void }) {
  const { map, goal, level, chooseLevel, setFocus, closed } = useApp();
  const [result, setResult] = useState<Route | keyof typeof NO | null>(null);
  useEffect(() => {
    setResult(null);
    onWay([]);
    if (!map || !goal) return;
    // Lets the panel appear before the first calculation, which takes a moment on a large map.
    const id = setTimeout(() => {
      const r = route(graphOf(map, level, closed), goal.from, goal.to);
      setResult(r);
      if (typeof r !== 'string') onWay(r.line);
      setFocus({ points: typeof r === 'string' ? [goal.from, goal.to] : r.line });
    }, 50);
    return () => clearTimeout(id);
  }, [map, goal, level, closed, onWay, setFocus]);
  useEffect(() => () => onWay([]), [onWay]);
  if (!goal) return null;
  const found = result && typeof result !== 'string' ? result : null;
  return (
    <View style={s.panel}>
      <View style={s.head}><Text numberOfLines={2} style={[u.h2, { flex: 1 }]}>{`אל ${goal.label}${found ? `: כ-${mins(found.minutes)}` : ''}`}</Text><View style={{ width: 48 }} /></View>
      <Text style={u.itemDetail}>{`${goal.t != null ? `לפי מיקום שנשלח ${ago(goal.t)}. ` : ''}הצבע הקשה ביותר:`}</Text>
      <View style={s.levels}>
        {LEVELS.map(([id, name]) => (
          <Pressable key={id} accessibilityRole="button" accessibilityLabel={`עד מסלול ${name}`} accessibilityState={{ selected: id === level }} aria-pressed={id === level} onPress={() => chooseLevel(id)}
            style={[s.level, { borderColor: COLOR[id] }, id === level && { backgroundColor: COLOR[id] }]}>
            <Text style={[s.levelText, { color: id === level ? '#fff' : COLOR[id] }]}>{name}</Text>
          </Pressable>
        ))}
      </View>
      {!result && <Text style={u.text}>מחשב מסלול...</Text>}
      {typeof result === 'string' && (
        <Text style={u.error}>{NO[result]}{result !== 'far-start' && level !== 'black' ? ' אפשר לבדוק צבע קשה יותר, רק אם הוא מתאים לכולם.' : ''}</Text>
      )}
      {found && (
        <ScrollView style={s.steps} nestedScrollEnabled>
          {found.steps.map((x, i) => (
            <View key={i} style={s.step}>
              <View style={[s.bar, { backgroundColor: x.kind === 'walk' ? '#A3AFBD' : COLOR[x.kind] }]} />
              <Text style={s.stepText}>{x.name ? `${KIND[x.kind]}: ${x.name}` : KIND[x.kind]}</Text>
              <Text style={u.itemDetail}>{mins(x.minutes)}</Text>
            </View>
          ))}
        </ScrollView>
      )}
      <Text style={s.warn}>{`החישוב מניח שכל הרכבלים והמסלולים פתוחים${closed.length ? ', חוץ מאלה שסימנתם כסגורים' : ''}. בדקו את השילוט בשטח.`}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  panel: { gap: 5 },
  // The X of the map screen lies over the empty end of this row.
  head: { flexDirection: 'row' },
  levels: { flexDirection: 'row', gap: 8 },
  level: { flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  levelText: { fontSize: 16, fontWeight: '700' },
  steps: { maxHeight: 112, flexGrow: 0 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34, borderBottomWidth: 1, borderColor: C.line },
  bar: { width: 6, height: 22, borderRadius: 3 },
  stepText: { flex: 1, fontSize: 16, fontWeight: '600', color: C.ink },
  warn: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: '#8A0F1B' },
});
