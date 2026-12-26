import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { profile, sample } from '../chart';
import { pickPhotos, type DayPhoto } from '../day';
import { tick } from '../haptics';
import { say } from '../phrases';
import { Enter, useLoop, useMotion, useSweep } from '../motion';
import { Flake } from '../Scene';
import { Snow } from '../Snow';
import type { Point } from '../types';
import { Avatar, Button, C, IconButton, web } from '../ui';
import { useApp } from './app';
import { useDay, type DayData } from './day-data';
import { LocalImage, placeText } from './PhotoSheet';
import { useFriends } from './trip-cloud';

const STAY = 5200;
/** The day as a row of full-screen pages: tap the sides to move, hold to stop. */
export function Story() {
  const { story, setStory, setStudio, map } = useApp();
  const { shared } = useFriends();
  const day = useDay(story);
  const { run } = useMotion();
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const bar = useRef(new Animated.Value(0)).current;
  const progress = useRef(0);
  const pages = useMemo<{ id: string; still?: boolean; body: ReactNode }[]>(() => {
    if (!day) return [];
    const list: { id: string; still?: boolean; body: ReactNode }[] = [{ id: 'cover', body: <Cover day={day} /> }];
    if (day.points.length > 1) list.push({ id: 'route', body: <Track day={day} /> });
    for (const p of pickPhotos(day.photos, 4)) list.push({ id: p.key, body: <Photo p={p} place={placeText(map, p)} alone={!shared} /> });
    if (day.runs > 0) list.push({ id: 'best', body: <Best day={day} /> });
    if (day.awards.length) list.push({ id: 'awards', body: <Awards day={day} color={(n) => shared?.members.find((m) => m.name === n)?.color ?? 7} /> });
    list.push({ id: 'end', still: true, body: <End day={day.day} onWall={() => { setStory(null); setStudio(day.day); }} onAgain={() => setAt(0)} /> });
    return list;
  }, [day, map, shared, setStory, setStudio]);
  useEffect(() => { setAt(0); setHeld(false); }, [story]);
  const page = pages[Math.min(at, pages.length - 1)];
  const last = at >= pages.length - 1;
  useEffect(() => { progress.current = 0; bar.setValue(0); }, [at, story]);
  useEffect(() => {
    // Without motion the pages wait for a tap.
    if (!story || held || last || !run) return;
    const left = STAY * (1 - progress.current), t0 = Date.now(), from = progress.current;
    const a = Animated.timing(bar, { toValue: 1, duration: left, easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => { if (finished) setAt((n) => n + 1); });
    return () => { a.stop(); progress.current = Math.min(1, from + (Date.now() - t0) / STAY); };
  }, [at, held, last, run, story]);
  if (!story || !day || !page) return null;
  const move = (n: number) => { tick(); setAt((x) => Math.max(0, Math.min(pages.length - 1, x + n))); };
  const side = (label: string, n: number, place: object) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => move(n)} onLongPress={() => setHeld(true)} delayLongPress={180} onPressOut={() => setHeld(false)} style={[s.side, place]} />
  );
  return (
    <Modal visible animationType="fade" onRequestClose={() => setStory(null)}>
      <View style={s.page}>
        <View key={page.id} style={StyleSheet.absoluteFill}>{page.body}</View>
        {!page.still && <View style={s.sides}>{side('הבא', 1, { left: 0 })}{side('הקודם', -1, { right: 0 })}</View>}
        <SafeAreaView edges={['top']} pointerEvents="box-none">
          <View style={s.bars} accessibilityLabel={`עמוד ${at + 1} מתוך ${pages.length}`}>
            {pages.map((p, i) => (
              <View key={p.id} style={s.bar}>
                <Animated.View style={[s.done, { width: i < at || (i === at && last) ? '100%' : i > at ? '0%' : bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
              </View>
            ))}
          </View>
          <View style={s.top}>
            <View style={s.brand}><Flake size={24} color="#fff" /><Text style={s.name}>{day.date}</Text></View>
            <IconButton name="close" label="סגירת הסיכום" onPress={() => setStory(null)} color="#fff" back="#00000040" size={44} />
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const Blue = ({ children, color = C.blue }: { children: ReactNode; color?: string }) => (
  <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]}>
    <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice" style={StyleSheet.absoluteFill}>
      <Path d="M0 800V690L70 610 112 648 176 548 240 640 292 596 348 660 400 612V800z" fill="#FFFFFF1F" />
      <Path d="M176 548L198 582 185 590 174 578 160 592 153 583z" fill="#FFFFFFB0" />
    </Svg>
    <Snow count={30} />
    <View style={s.body}>{children}</View>
  </View>
);

function Cover({ day }: { day: DayData }) {
  return (
    <Blue>
      <Enter from={30}><Text style={s.huge}>{day.headline}</Text></Enter>
      <Enter from={60}><Text style={s.big}>{day.place}</Text></Enter>
      {!!day.weather && <Text style={s.line}>{day.weather}</Text>}
      {!!day.towers && <Enter from={90}><Text style={[s.line, { textAlign: 'center' }]}>{day.towers}</Text></Enter>}
    </Blue>
  );
}

function Track({ day }: { day: DayData }) {
  const { width } = useWindowDimensions();
  const k = useSweep('track', 3200);
  const size = Math.min(width - 56, 420);
  const pts = useMemo(() => fit(day.points, size, size), [day.points, size]);
  const graph = useMemo(() => profile(sample(day.points, 160), day.legs, size, 90, 6), [day, size]);
  const n = Math.max(2, Math.round(pts.length * k)), head = pts[Math.min(n, pts.length) - 1];
  const d = pts.slice(0, n).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  return (
    <Blue color="#083F92">
      <View style={{ direction: 'ltr', gap: 14 }}>
        <Svg width={size} height={size}>
          <Path d={d} fill="none" stroke="#052B66" strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" />
          <Path d={d} fill="none" stroke="#FFC933" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round" />
          {head && <Circle cx={head.x} cy={head.y} r={7} fill="#fff" />}
        </Svg>
        {graph && (
          <View style={{ width: size * k, overflow: 'hidden' }}>
            <Svg width={size} height={90}><Path d={graph.area} fill="#FFFFFF24" />{graph.parts.map((p, i) => <Path key={i} d={p.d} fill="none" stroke={p.kind === 'run' ? '#FFC933' : '#BFD9FF'} strokeWidth={3} strokeLinejoin="round" />)}</Svg>
          </View>
        )}
      </View>
      <View style={s.numbers}>
        <Number value={day.runs * k} label={day.runs === 1 ? 'ירידה' : 'ירידות'} /><Number value={day.down * k} label="מטר ירידה" /><Number value={day.km * k} digits={1} label="ק״מ" />
      </View>
    </Blue>
  );
}
const Number = ({ value, label, digits = 0 }: { value: number; label: string; digits?: number }) => <View style={{ alignItems: 'center' }}><Text style={s.value}>{value.toFixed(digits)}</Text><Text style={s.small}>{label}</Text></View>;

function Photo({ p, place, alone }: { p: DayPhoto; place: string; alone: boolean }) {
  const { run } = useMotion();
  const v = useLoop(run, STAY + 800);
  const image = p.key[0] === 'm' ? <LocalImage uri={p.uri} style={s.fill} /> : <Image source={{ uri: p.uri }} style={s.fill} resizeMode="cover" />;
  const time = new Date(p.t);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0D1C30', overflow: 'hidden' }]}>
      <Animated.View style={[s.fill, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) }] }]}>{image}</Animated.View>
      <View style={s.caption}>
        <Enter><Text style={s.where}>{place === 'בלי מיקום' || place === 'עם מיקום' ? say('moment', p.key + p.t) : place}</Text></Enter>
        <Text style={s.by}>{[!alone && p.by, `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`].filter(Boolean).join(', ')}</Text>
      </View>
    </View>
  );
}

function Best({ day }: { day: DayData }) {
  const h = Math.floor(day.rest / 60), m = day.rest % 60;
  const rows: [string, string][] = [
    day.favourite && day.favourite.times > 1 && ['המסלול של היום', `${day.favourite.name}, ${day.favourite.times} פעמים`],
    day.longest && ['הגלישה הארוכה', `${day.longest.km.toFixed(1)} ק״מ${day.longest.name ? ` ב-${day.longest.name}` : ''}`],
    day.top != null && ['הנקודה הגבוהה', `${Math.round(day.top)} מטר`],
    day.rest > 0 && ['ההפסקה הארוכה', h ? `${h}:${String(m).padStart(2, '0')} שעות` : `${m} דקות`],
  ].filter(Boolean) as [string, string][];
  return (
    <Blue>
      <Text style={s.huge}>{say('best', day.day)}</Text>
      <View style={{ gap: 18, alignSelf: 'stretch' }}>{rows.map(([a, b], i) => <Enter key={a} from={30 + i * 26}><Text style={s.small}>{a}</Text><Text style={s.big}>{b}</Text></Enter>)}</View>
    </Blue>
  );
}

function Awards({ day, color }: { day: DayData; color: (name: string) => number }) {
  return (
    <Blue color="#7A1B57">
      <Text style={s.huge}>{say('awards', day.day)}</Text>
      <View style={{ gap: 12, alignSelf: 'stretch' }}>
        {day.awards.map((a, i) => (
          <Enter key={a.title} from={24 + i * 26} style={s.award}>
            <Avatar name={a.who} color={color(a.who)} size={54} />
            <View style={{ flex: 1, alignItems: 'flex-start' }}><Text style={s.small}>{a.title}</Text><Text style={s.who}>{a.who}</Text><Text style={s.small}>{a.what}</Text></View>
          </Enter>
        ))}
      </View>
    </Blue>
  );
}

const End = ({ day, onWall, onAgain }: { day: string; onWall: () => void; onAgain: () => void }) => (
  <Blue>
    <Flake size={96} color="#fff" turning />
    <Text style={s.huge}>{say('end', day)}</Text>
    <View style={{ alignSelf: 'stretch', gap: 12 }}><Button label="הטפט של היום" icon="image" kind="go" color="#063B8C" onPress={onWall} /><Button label="לראות שוב" icon="play" onPress={onAgain} /></View>
  </Blue>
);

function fit(points: Point[], w: number, h: number) {
  const p = sample(points, 420).length > 1 ? sample(points, 420) : points.slice(0, 420);
  const c = Math.cos((p[0].lat * Math.PI) / 180), xs = p.map((q) => q.lng * c), ys = p.map((q) => -q.lat);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
  const k = Math.min((w - 24) / Math.max(dx, 1e-4), (h - 24) / Math.max(dy, 1e-4));
  return p.map((_, i) => ({ x: (w - dx * k) / 2 + (xs[i] - x0) * k, y: (h - dy * k) / 2 + (ys[i] - y0) * k }));
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.blue, ...(web ? { userSelect: 'none' as const } : null) },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 22, padding: 28, paddingTop: 90, maxWidth: 560, width: '100%', alignSelf: 'center' },
  // Measured from the left on both platforms: forward is on the left, as in a Hebrew book.
  sides: { ...(StyleSheet.absoluteFill as object), direction: 'ltr' }, side: { position: 'absolute', top: 100, bottom: 0, width: '50%' },
  bars: { flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingTop: 10 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF55', overflow: 'hidden' }, done: { height: 4, backgroundColor: '#fff' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingTop: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 }, name: { color: '#fff', fontSize: 17, fontWeight: '700', textShadowColor: '#0009', textShadowRadius: 5 },
  huge: { color: '#fff', fontSize: 36, lineHeight: 43, fontWeight: '900', textAlign: 'center' }, big: { color: '#fff', fontSize: 25, fontWeight: '800', textAlign: web ? 'right' : 'auto' },
  line: { color: '#DCE9FB', fontSize: 19, fontWeight: '600' }, small: { color: '#DCE9FB', fontSize: 16, fontWeight: '600', textAlign: web ? 'right' : 'auto' },
  numbers: { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' }, value: { color: '#fff', fontSize: 36, fontWeight: '900' },
  fill: { width: '100%', height: '100%' },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 24, paddingBottom: 54, gap: 4, backgroundColor: '#04142EB0', alignItems: 'flex-start' },
  where: { color: '#fff', fontSize: 25, fontWeight: '800' }, by: { color: '#E4EEFB', fontSize: 17, fontWeight: '600' },
  award: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#FFFFFF1F', borderRadius: 20, padding: 14 }, who: { color: '#fff', fontSize: 21, fontWeight: '800' },
});
