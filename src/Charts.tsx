import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import type { Leg } from './analyse';
import { placeAt, profile, sample, shares } from './chart';
import { useSweep } from './motion';
import type { Point } from './types';
import { C } from './ui';

const LINE = { run: C.blue, lift: '#5B6675', other: '#8FB0D4' };
const time = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Heights over the day. Touch or drag it to read a moment; `share` marks one from outside. */
export function AltitudeChart({ points, legs, share, onShare, height = 150 }: { points: Point[]; legs: Leg[]; share?: number; onShare?: (share: number) => void; height?: number }) {
  const [width, setWidth] = useState(0);
  const [own, setOwn] = useState<number | null>(null);
  const high = useMemo(() => sample(points), [points]);
  const p = useMemo(() => profile(high, legs, width, height), [high, legs, width, height]);
  const at = share ?? own;
  const latest = useRef({ width, onShare });
  latest.current = { width, onShare };
  const pan = useMemo(() => {
    const read = (e: GestureResponderEvent) => {
      const { width: w, onShare: tell } = latest.current;
      if (!w) return;
      const k = Math.max(0, Math.min(1, e.nativeEvent.locationX / w));
      setOwn(k);
      tell?.(k);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: read, onPanResponderMove: read, onPanResponderTerminationRequest: () => true,
    });
  }, []);
  const spot = at != null && high.length > 1 ? placeAt(high, at).point : null;
  return (
    <View accessible accessibilityLabel={p ? `גרף גובה, מ-${Math.round(p.low)} עד ${Math.round(p.high)} מטר` : 'גרף גובה'} style={{ gap: 4 }}>
      <View testID="altitude" style={{ height, direction: 'ltr' }} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} {...pan.panHandlers}>
        {p && (
          <Svg width={width} height={height} pointerEvents="none">
            <Defs><LinearGradient id="alt" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#7FB6EE" stopOpacity={0.55} /><Stop offset="1" stopColor="#DCEDFA" stopOpacity={0.3} /></LinearGradient></Defs>
            <Path d={p.area} fill="url(#alt)" />
            {p.parts.map((x, i) => <Path key={i} d={x.d} fill="none" stroke={LINE[x.kind]} strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />)}
            {spot && <Line x1={p.x(spot.t)} x2={p.x(spot.t)} y1={0} y2={height} stroke={C.ink} strokeWidth={1.5} strokeDasharray={[4, 4]} />}
            {spot && <Circle cx={p.x(spot.t)} cy={p.y(spot.alt)} r={7} fill={C.red} stroke="#fff" strokeWidth={3} />}
          </Svg>
        )}
      </View>
      {p && (
        <View style={s.under}>
          <Text style={s.small}>{spot && share == null ? `${time(spot.t)}, גובה ${Math.round(spot.alt)} מ׳` : `מ-${Math.round(p.low)} עד ${Math.round(p.high)} מ׳`}</Text>
          <View style={s.key}><View style={[s.dot, { backgroundColor: LINE.run }]} /><Text style={s.small}>גלישה</Text><View style={[s.dot, { backgroundColor: LINE.lift }]} /><Text style={s.small}>רכבל</Text></View>
        </View>
      )}
    </View>
  );
}

/** Counts up to `value` when it is first shown, or when `id` changes. */
export function CountUp({ value, digits = 0, id }: { value: number; digits?: number; id: unknown }) {
  const k = useSweep(id, 700);
  return <>{(value * k).toFixed(digits)}</>;
}

export type Bar = { id: string; name: string; value: number; text: string; color: string };
/** One bar per person, growing from the name. */
export function Bars({ list, id }: { list: Bar[]; id: unknown }) {
  const k = useSweep(id, 650);
  const wide = shares(list.map((b) => b.value));
  return (
    <View style={{ gap: 10 }}>
      {list.map((b, i) => (
        <View key={b.id} style={{ gap: 3 }}>
          <View style={s.under}><Text numberOfLines={1} style={s.name}>{b.name}</Text><Text style={s.value}>{b.text}</Text></View>
          <View style={s.track}><View style={{ height: 14, borderRadius: 7, minWidth: 6, width: `${Math.max(2, wide[i] * k * 100)}%`, backgroundColor: b.color }} /></View>
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  under: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  small: { fontSize: 14, color: C.soft }, key: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 14, height: 5, borderRadius: 3 },
  name: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: C.ink }, value: { fontSize: 16, fontWeight: '800', color: C.ink },
  track: { height: 14, borderRadius: 7, backgroundColor: '#E6EEF7', overflow: 'hidden' },
});
