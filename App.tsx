import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as recorder from './src/recorder';
import * as store from './src/store';
import { TrackLine } from './src/TrackLine';
import { gpx, stats } from './src/track';

const pad = (n: number) => String(n).padStart(2, '0');
const when = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()}.${d.getMonth() + 1}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const problems = {
  denied: ['אין הרשאת מיקום', 'אשרו גישה למיקום בהגדרות האפליקציה.'],
  approximate: ['המיקום לא מדויק', 'בהגדרות האפליקציה, תחת מיקום, הפעילו "מיקום מדויק".'],
  'gps-off': ['המיקום בטלפון כבוי', 'הפעילו מיקום בטלפון ונסו שוב.'],
} as const;
const failed = (title: string) => (e: unknown) => Alert.alert(title, e instanceof Error ? e.message : String(e));

function Button({ label, onPress, kind = 'plain', disabled }: { label: string; onPress: () => void; kind?: 'plain' | 'go' | 'stop'; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, s[kind], (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[s.buttonText, kind !== 'plain' && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}
function Figure({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <View style={s.figure}>
      <Text style={s.value}>{value}<Text style={s.unit}> {unit}</Text></Text>
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

function Home() {
  const [tick, setTick] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState(false);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  const { trips, photos, live } = useMemo(() => ({ trips: store.trips(), photos: store.photos(), live: store.openTrip() }), [tick]);
  const trip = trips.find((t) => t.id === picked) ?? trips[0];
  const points = useMemo(() => (trip ? store.points(trip.id) : []), [trip?.id, tick]);
  const sum = useMemo(() => stats(points), [points]);
  const last = points[points.length - 1];
  const recording = !!live && !broken;

  const check = useCallback(() => {
    recorder.interrupted().then(setBroken, () => {});
    refresh();
  }, [refresh]);

  const savePhoto = useCallback(async (from: string) => {
    const t = Date.now();
    const dir = new Directory(Paths.document, 'photos');
    dir.create({ idempotent: true, intermediates: true });
    const file = new File(dir, `${t}.jpg`);
    await new File(from).copy(file);
    // Saved before the location is known, so a slow GPS fix never costs the picture.
    const id = store.addPhoto(t, file.uri);
    refresh();
    const p = await recorder.here();
    if (p) store.placePhoto(id, p);
    else Alert.alert('התמונה נשמרה בלי מיקום', 'לא התקבל מיקום מה-GPS.');
    refresh();
  }, [refresh]);

  useEffect(() => {
    check();
    // Android may close the app while the camera is open; this recovers that picture.
    ImagePicker.getPendingResultAsync()
      .then((r) => (r && 'assets' in r && r.assets?.[0] ? savePhoto(r.assets[0].uri) : undefined))
      .catch(failed('שמירת התמונה נכשלה'));
    const sub = AppState.addEventListener('change', (a) => a === 'active' && check());
    return () => sub.remove();
  }, [check, savePhoto]);
  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => AppState.currentState === 'active' && refresh(), 3000);
    return () => clearInterval(id);
  }, [recording, refresh]);

  const run = (title: string, job: () => Promise<unknown>) => {
    setBusy(true);
    job().catch(failed(title)).finally(() => { setBusy(false); check(); });
  };
  const toggle = () =>
    run('ההקלטה נכשלה', async () => {
      if (live) return recorder.stop();
      const r = await recorder.start();
      setPicked(null);
      if (r !== 'ok') Alert.alert(problems[r][0], problems[r][1], [{ text: 'סגירה' }, { text: 'הגדרות', onPress: () => Linking.openSettings() }]);
    });
  const camera = () =>
    run('הצילום נכשל', async () => {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) return Alert.alert('אין הרשאת מצלמה', 'אשרו גישה למצלמה בהגדרות האפליקציה.', [{ text: 'סגירה' }, { text: 'הגדרות', onPress: () => Linking.openSettings() }]);
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!r.canceled) await savePhoto(r.assets[0].uri);
    });
  const share = () =>
    run('השיתוף נכשל', async () => {
      const f = new File(Paths.cache, `snowflake-${trip.id}.gpx`);
      await f.write(gpx(points));
      await Sharing.shareAsync(f.uri, { mimeType: 'application/gpx+xml' });
    });
  const removeTrip = () =>
    Alert.alert('למחוק את ההקלטה?', 'אי אפשר לשחזר אותה.', [{ text: 'ביטול' }, { text: 'מחיקה', style: 'destructive', onPress: () => { store.deleteTrip(trip.id); setPicked(null); refresh(); } }]);
  const photoMenu = (p: store.Photo) =>
    Alert.alert(when(p.t), p.lat == null ? 'אין מיקום לתמונה הזאת.' : p.alt == null ? undefined : `גובה ${Math.round(p.alt)} מ׳`, [
      { text: 'מחיקה', style: 'destructive', onPress: () => { store.deletePhoto(p.id); try { new File(p.uri).delete(); } catch {} refresh(); } },
      ...(p.lat == null ? [] : [{ text: 'גוגל מפות', onPress: () => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`) }]),
      { text: 'סגירה' },
    ], { cancelable: true });

  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="light" />
      <View style={s.head}>
        <Text style={s.title}>Snowflake</Text>
        <Text style={s.sub}>{recording ? 'מקליט. אפשר לנעול את המסך.' : 'אפליקציית בדיקה: GPS ומצלמה'}</Text>
      </View>
      <ScrollView contentContainerStyle={s.body}>
        {broken && <Text style={s.warn}>Android עצר את ההקלטה. סיימו אותה, הגדירו את הסוללה ל"ללא הגבלה" והתחילו מחדש.</Text>}
        <Button label={live ? 'סיום הקלטה' : 'התחלת הקלטה'} kind={live ? 'stop' : 'go'} onPress={toggle} disabled={busy} />
        <Button label="צילום עם מיקום" onPress={camera} disabled={busy} />

        {trip ? (
          <View style={s.card}>
            <Text style={s.h2}>{trip.id === live?.id ? 'ההקלטה הנוכחית' : `הקלטה מ-${when(trip.start)}`}</Text>
            <TrackLine points={points} />
            <View style={s.figures}>
              <Figure value={sum.km.toFixed(2)} unit="ק״מ" label="מרחק" />
              <Figure value={String(Math.round(sum.down))} unit="מ׳" label="ירידה מצטברת" />
              <Figure value={String(Math.round(sum.top))} unit="קמ״ש" label="מהירות שיא" />
              <Figure value={String(Math.round(sum.minutes))} unit="דק׳" label="זמן" />
              <Figure value={String(points.length)} unit="" label="נקודות GPS" />
              <Figure value={String(Math.round(sum.gap))} unit="שנ׳" label="ההפסקה הארוכה" />
            </View>
            <Text style={s.note}>
              {points.length < 2 ? 'ממתין ל-GPS. צאו למקום פתוח.' : sum.gap > 60 ? 'היו הפסקות בהקלטה. בדקו את הגדרת הסוללה.' : 'ההקלטה רציפה.'}
              {last?.acc != null ? ` דיוק אחרון: ${Math.round(last.acc)} מ׳.` : ''}
            </Text>
            {trip.id !== live?.id && (
              <View style={s.row}>
                <View style={s.half}><Button label="שיתוף GPX" onPress={share} disabled={busy || points.length < 2} /></View>
                <View style={s.half}><Button label="מחיקה" onPress={removeTrip} disabled={busy} /></View>
              </View>
            )}
          </View>
        ) : (
          <Text style={s.note}>התחילו הקלטה, נעלו את המסך וצאו להליכה של 20 דקות. אחר כך נראה כאן אם הייתה הפסקה.</Text>
        )}

        {trips.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {trips.map((t) => (
              <Pressable key={t.id} accessibilityRole="button" accessibilityState={{ selected: t.id === trip?.id }} onPress={() => setPicked(t.id)} style={[s.chip, t.id === trip?.id && s.chipOn]}>
                <Text style={[s.chipText, t.id === trip?.id && { color: '#fff' }]}>{when(t.start)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {photos.length > 0 && <Text style={s.h2}>תמונות</Text>}
        <View style={s.grid}>
          {photos.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`תמונה, ${when(p.t)}`} onPress={() => photoMenu(p)} style={s.photo}>
              <Image source={{ uri: p.uri }} style={s.image} resizeMode="cover" />
              <Text style={s.caption}>{p.lat == null ? 'בלי מיקום' : p.alt == null ? 'עם מיקום' : `גובה ${Math.round(p.alt)} מ׳`}</Text>
            </Pressable>
          ))}
        </View>

        <Button label="הגדרות סוללה והרשאות" onPress={() => void Linking.openSettings()} />
        <Text style={s.note}>בחרו סוללה ואז "ללא הגבלה", כדי ש-Android לא יעצור את ההקלטה.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><Home /></SafeAreaProvider>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#0A56C4' },
  head: { paddingHorizontal: 18, paddingVertical: 12 },
  title: { color: '#fff', fontSize: 28, fontWeight: '800' },
  sub: { color: '#fff', fontSize: 16 },
  body: { backgroundColor: '#fff', padding: 16, gap: 14, flexGrow: 1 },
  button: { minHeight: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  plain: { backgroundColor: '#DCE7F3' }, go: { backgroundColor: '#0A56C4' }, stop: { backgroundColor: '#C81B2A' },
  buttonText: { fontSize: 18, fontWeight: '700', color: '#0D1C30' },
  warn: { backgroundColor: '#FFE3E5', color: '#8A0F1B', padding: 12, borderRadius: 10, fontSize: 16 },
  card: { borderWidth: 1, borderColor: '#CFDCEA', borderRadius: 14, padding: 14, gap: 10 },
  h2: { fontSize: 20, fontWeight: '700', color: '#0D1C30' },
  figures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  figure: { width: '33.3%' },
  value: { fontSize: 24, fontWeight: '800', color: '#0D1C30' },
  unit: { fontSize: 14, fontWeight: '500' },
  label: { fontSize: 14, color: '#50627A' },
  note: { fontSize: 15, lineHeight: 21, color: '#3D4F66' },
  row: { flexDirection: 'row', gap: 10 }, half: { flex: 1 },
  chip: { minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: '#CFDCEA', paddingHorizontal: 14 },
  chipOn: { backgroundColor: '#0D1C30' }, chipText: { fontSize: 15, color: '#0D1C30' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photo: { width: '48%' }, image: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: '#DCE7F3' },
  caption: { fontSize: 14, color: '#50627A', marginTop: 4 },
});
