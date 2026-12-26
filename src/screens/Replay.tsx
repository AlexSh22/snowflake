import { useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { legs } from '../analyse';
import { placeAt, sample, squeeze } from '../chart';
import { AltitudeChart } from '../Charts';
import { MapView, type Mark } from '../MapView';
import * as store from '../store';
import { Button, C, IconButton, u, when } from '../ui';
import { useApp } from './app';
import { LocalImage } from './PhotoSheet';

const SECONDS = 24;
/** Plays a recorded day on the map: the line grows, and photos appear where they were taken. */
export function Replay() {
  const { replay, setReplay, map, photos } = useApp();
  const [share, setShare] = useState(0);
  const [playing, setPlaying] = useState(true);
  const points = useMemo(() => (replay == null ? [] : store.points(replay)), [replay]);
  const real = useMemo(() => sample(points, 360), [points]);
  const played = useMemo(() => squeeze(real), [real]);
  const parts = useMemo(() => legs(points, map).map((l) => ({ ...l, from: shift(real, played, l.from), to: shift(real, played, l.to) })), [points, map, real, played]);
  const taken = useMemo(() => (real.length ? photos.filter((p) => p.lat != null && p.t >= real[0].t && p.t <= real[real.length - 1].t + 60000).map((p) => ({ ...p, at: shift(real, played, p.t) })).sort((a, b) => a.at - b.at) : []), [photos, real, played]);
  const focus = useMemo(() => (real.length ? { points: real } : null), [real]);
  useEffect(() => { setShare(0); setPlaying(true); }, [replay]);
  useEffect(() => {
    if (!playing || replay == null) return;
    let last = Date.now(), id = 0;
    const step = () => {
      const now = Date.now();
      // About 25 drawings a second look smooth and keep the phone cool.
      if (now - last >= 40) {
        const d = (now - last) / 1000 / SECONDS;
        last = now;
        setShare((s) => Math.min(1, s + d));
      }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, replay]);
  useEffect(() => { if (share >= 1) setPlaying(false); }, [share]);
  const now = played.length > 1 ? placeAt(played, share) : null;
  const line = useMemo(() => (now ? [...played.slice(0, now.index + 1), now.point] : []), [now?.index, share, played]);
  const seen = now ? taken.filter((p) => p.at <= now.point.t) : [];
  const marks = useMemo<Mark[]>(() => seen.map((p) => ({ id: String(p.id), kind: 'photo', lat: p.lat!, lng: p.lng!, label: `תמונה, ${when(p.t)}` })), [seen.length, taken]);
  const latest = seen[seen.length - 1];
  const length = played.length ? played[played.length - 1].t - played[0].t : 1;
  const fresh = latest && now && (now.point.t - latest.at) / length < 0.1 ? latest : null;
  if (replay == null) return null;
  const leg = now && parts.find((l) => now.point.t > l.from && now.point.t <= l.to);
  const close = () => setReplay(null);
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={s.page}>
        <View style={s.head}>
          <Text style={u.title}>{`שידור חוזר, ${when(real[0]?.t ?? Date.now()).split(',')[0]}`}</Text>
          <IconButton name="close" label="סגירת ההדמיה" onPress={close} back={C.tint} />
        </View>
        {!now ? <Text style={[u.text, { padding: 16 }]}>אין בהקלטה הזאת מספיק נקודות עם גובה.</Text> : (
          <>
            <View style={{ flex: 1 }}>
              <MapView map={map} marks={marks} route={line} way={NONE} closed={NAMES} me={null} focus={focus} placing={false} still onTap={() => {}} onMark={() => {}} />
              {fresh && <View style={s.photo}><LocalImage uri={fresh.uri} style={s.image} /></View>}
            </View>
            <View style={s.foot}>
              <View style={s.now}>
                <Text testID="replay-height" style={s.alt}>{`${Math.round(now.point.alt)} מ׳`}</Text>
                <Text numberOfLines={1} style={[u.itemTitle, { flex: 1 }]}>{leg ? `${leg.kind === 'run' ? 'גלישה' : 'רכבל'}${leg.names[0] ? `: ${leg.names[0]}` : ''}` : ''}</Text>
              </View>
              <AltitudeChart points={played} legs={parts} share={share} onShare={(k) => { setPlaying(false); setShare(k); }} height={110} />
              <Button label={playing ? 'השהיה' : share >= 1 ? 'מהתחלה' : 'המשך'} icon={playing ? 'pause' : 'play'} kind="go" onPress={() => { if (share >= 1) setShare(0); setPlaying(!playing); }} />
            </View>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}
const NONE: [] = [];
const NAMES: string[] = [];
/** The shortened time that belongs to a real one. */
function shift(real: { t: number }[], played: { t: number }[], t: number) {
  let i = 0;
  while (i < real.length - 1 && real[i + 1].t <= t) i++;
  return real.length ? Math.min(played[i].t + Math.max(0, t - real[i].t), played[Math.min(i + 1, played.length - 1)].t) : t;
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#fff' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  foot: { padding: 14, gap: 10, boxShadow: '0 -3px 14px #1B4F8A26' },
  now: { flexDirection: 'row', alignItems: 'center', gap: 12 }, alt: { fontSize: 26, fontWeight: '800', color: C.blue },
  photo: { position: 'absolute', right: 12, top: 12, borderRadius: 16, borderWidth: 4, borderColor: '#fff', boxShadow: '0 4px 16px #0005', overflow: 'hidden' },
  image: { width: 150, height: 112 },
});
