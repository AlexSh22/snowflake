import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { setMotion, useMotion } from '../motion';
import * as recorder from '../recorder';
import * as store from '../store';
import type { Point } from '../types';
import { ask, Button, C, Chip, Icon, Toggle, u, web, when } from '../ui';
import { weather, type Weather } from '../weather';
import { cloud } from '../cloud';
import { STORAGE, useFriends } from './trip-cloud';
import { googleMaps, useApp } from './app';
import { shareMessage } from './share';

const call = (number: string, title: string) =>
  ask(title, undefined, [{
    label: 'חיוג', kind: 'stop',
    onPress: () => { Promise.resolve(Linking.openURL(`tel:${number}`)).catch(() => ask('אי אפשר לחייג מהמכשיר הזה', `חייגו ${number} מטלפון.`)); },
  }]);

/** Keeps "lat, lng" in that order inside Hebrew text, which would otherwise swap the two. */
const pair = (p: Point) => `\u2066${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}\u2069`;

function Emergency() {
  const [here, setHere] = useState<Point | null>(null);
  const [old, setOld] = useState<Point | null>(() => store.setting<Point | null>('last-position', null));
  const [state, setState] = useState<'busy' | 'ok' | 'none'>('busy');
  const [patrol, setPatrol] = useState(() => store.setting('patrol', ''));
  const find = useCallback(async () => {
    setState('busy');
    const p = await recorder.here().catch(() => null);
    setState(p ? 'ok' : 'none');
    if (p) { setHere(p); setOld(p); store.saveSetting('last-position', p); }
  }, []);
  useEffect(() => { void find(); }, [find]);

  const p = here ?? old;
  const number = patrol.replace(/[^\d+]/g, '');
  const share = () => {
    if (!p) return;
    const text = [
      'אנחנו צריכים עזרה. המיקום:', pair(p),
      p.alt != null && `גובה ${Math.round(p.alt)} מ׳`, p.acc != null && `דיוק ${Math.round(p.acc)} מ׳`, `נמדד ב-${when(p.t)}`, googleMaps(p),
    ].filter(Boolean).join('\n');
    shareMessage(text).then((r) => { if (r === 'copied') ask('המיקום הועתק', 'הדביקו אותו בהודעה.'); }).catch(() => ask('השיתוף נכשל', text));
  };
  return (
    <View style={[u.card, { borderColor: C.red, borderWidth: 2 }]}>
      <Text accessibilityRole="header" style={u.title}>חירום</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="חיוג 112" onPress={() => call('112', 'לחייג 112?')} style={({ pressed }) => [s.sos, pressed && { opacity: 0.7 }]}>
        <Text style={s.sosText}>חיוג 112</Text>
      </Pressable>
      <Text style={u.text}>112 הוא מספר החירום ברוב מדינות אירופה. במקומות אחרים בדקו מראש את המספר המקומי ושמרו אותו כאן למטה.</Text>

      <View style={s.position}>
        <Text style={s.label}>{here ? 'המיקום שלכם' : p ? `המיקום האחרון שנשמר, מ-${when(p.t)}` : 'המיקום שלכם'}</Text>
        {p ? (
          <>
            <Text selectable style={s.coords}>{pair(p)}</Text>
            <Text style={s.alt}>{p.alt != null ? `גובה ${Math.round(p.alt)} מ׳` : 'הגובה לא ידוע'}</Text>
            <Text style={u.text}>{`${p.acc != null ? `דיוק ${Math.round(p.acc)} מ׳, ` : ''}נמדד ב-${when(p.t)}`}</Text>
          </>
        ) : state !== 'busy' && <Text style={u.text}>לא התקבל מיקום. צאו למקום פתוח, בדקו שהמיקום פועל ומאושר ונסו שוב.</Text>}
        {state === 'busy' && <View style={s.busy}><ActivityIndicator color={C.blue} /><Text style={u.text}>מאתר מיקום...</Text></View>}
        {state === 'none' && p && <Text style={u.error}>לא התקבל מיקום חדש. זה מיקום ישן.</Text>}
      </View>
      <View style={u.row}>
        <View style={u.half}><Button label="עדכון מיקום" onPress={() => void find()} disabled={state === 'busy'} /></View>
        <View style={u.half}><Button label="שליחת המיקום" kind="go" onPress={share} disabled={!p} /></View>
      </View>

      <Text style={s.label}>טלפון של סיירת הסקי</Text>
      <TextInput accessibilityLabel="טלפון של סיירת הסקי" placeholder="מופיע על מפת האתר ועל הסקי-פס" placeholderTextColor={C.soft} keyboardType="phone-pad" value={patrol}
        onChangeText={(t) => { setPatrol(t); store.saveSetting('patrol', t); }} style={u.input} />
      <Button label="חיוג לסיירת הסקי" kind="stop" onPress={() => call(number, `לחייג לסיירת הסקי? \u2066${number}\u2069`)} disabled={number.length < 3} />
    </View>
  );
}

const DAYS = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
type Saved = { map: number; w: Weather };
const degrees = (n: number) => `\u2066${Math.round(n)}°\u2069`;
function Forecast() {
  const { map, setTab } = useApp();
  const [saved, setSaved] = useState<Saved | null>(() => store.setting<Saved | null>('weather', null));
  const [state, setState] = useState<'' | 'busy' | 'failed'>('');
  const w = map && saved?.map === map.saved ? saved.w : null;
  const get = useCallback(async () => {
    if (!map) return;
    setState('busy');
    try {
      const next = { map: map.saved, w: await weather(map) };
      setSaved(next);
      store.saveSetting('weather', next);
      setState('');
    } catch (e) {
      console.warn('weather:', e);
      setState('failed');
    }
  }, [map]);
  useEffect(() => { if (!w || Date.now() - w.at > 30 * 60000) void get(); }, [get]);
  return (
    <View style={u.card}>
      <Text accessibilityRole="header" style={u.title}>מזג אוויר</Text>
      {!map && (
        <>
          <Text style={u.text}>התחזית מוצגת לאתר הסקי שבמפה.</Text>
          <Button label="בחירת אתר סקי במפה" onPress={() => setTab('map')} />
        </>
      )}
      {map && <Text style={u.h2}>{map.name}</Text>}
      {state === 'failed' && <Text style={u.error}>{w ? `אין חיבור לשירות התחזית. מוצגת התחזית מ-${when(w.at)}.` : 'אין חיבור לשירות התחזית. בדקו את האינטרנט ונסו שוב.'}</Text>}
      {w && (
        <>
          <View style={s.now}>
            <Text style={s.temp}>{degrees(w.temp)}</Text>
            <View style={{ flex: 1, alignItems: 'flex-start' }}>
              <Text style={u.h2}>{w.sky}</Text>
              <Text style={u.text}>{`רוח ${Math.round(w.wind)} קמ״ש`}</Text>
            </View>
          </View>
          <View>
            <View style={s.day}>
              {['', 'מעלות', 'שלג, ס״מ', 'רוח, קמ״ש'].map((t, i) => <View key={i} style={i ? s.col : s.date}><Text style={s.head}>{t}</Text></View>)}
            </View>
            {w.days.map((d) => (
              <View key={d.date} style={s.day}>
                <View style={s.date}>
                  <Text style={s.cell}>{`${DAYS[new Date(`${d.date}T12:00:00`).getDay()]} ${Number(d.date.slice(8))}.${Number(d.date.slice(5, 7))}`}</Text>
                  <Text style={u.itemDetail}>{d.sky}</Text>
                </View>
                <View style={s.col}><Text style={s.cell}>{`${degrees(d.max)} ${degrees(d.min)}`}</Text></View>
                <View style={s.col}><Text style={[s.cell, d.snow >= 5 && { color: C.blue }]}>{d.snow ? (d.snow < 10 ? d.snow.toFixed(1) : Math.round(d.snow)) : '0'}</Text></View>
                <View style={s.col}><Text style={[s.cell, d.gust >= 60 && { color: C.red }]}>{Math.round(d.gust)}</Text></View>
              </View>
            ))}
          </View>
          <Text style={u.text}>{`התחזית היא לגובה ${Math.round(w.height)} מ׳. למעלה קר יותר והרוח חזקה יותר. הרוח בטבלה היא המשבים החזקים ביום.`}</Text>
          <Text style={u.text}>{`עודכן ב-${when(w.at)}`}</Text>
        </>
      )}
      {map && <Button label={state === 'busy' ? 'טוען תחזית...' : 'עדכון התחזית'} onPress={() => void get()} disabled={state === 'busy'} />}
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://open-meteo.com/')} style={s.link}><Text style={s.linkText}>Open-Meteo.com</Text></Pressable>
    </View>
  );
}

type Packing = { board: boolean; own: string[]; done: string[] };
const BASE = ['דרכון', 'ביטוח נסיעות שמכסה סקי', 'סקי-פס', 'קסדה', 'משקפי סקי', 'כפפות', 'מעיל', 'מכנסי סקי', 'שכבה תרמית', 'גרבי סקי', 'חם צוואר', 'קרם הגנה ושפתון', 'מטען נייד', 'מים וחטיף'];
const SKI = ['מגלשי סקי', 'מקלות', 'נעלי סקי'];
const BOARD = ['סנובורד', 'נעלי סנובורד', 'מגיני פרקי ידיים'];
function PackingList() {
  const [list, setList] = useState<Packing>(() => store.setting<Packing>('packing', { board: false, own: [], done: [] }));
  const [text, setText] = useState('');
  const save = (p: Partial<Packing>) => { const next = { ...list, ...p }; setList(next); store.saveSetting('packing', next); };
  const items = [...(list.board ? BOARD : SKI), ...BASE, ...list.own];
  const done = items.filter((i) => list.done.includes(i)).length;
  const add = () => {
    const name = text.trim();
    if (!name) return;
    setText('');
    if (![...SKI, ...BOARD, ...BASE, ...list.own].includes(name)) save({ own: [...list.own, name] });
  };
  return (
    <View style={u.card}>
      <Text accessibilityRole="header" style={u.title}>רשימת ציוד</Text>
      <View style={u.chips}>
        <Chip label="סקי" on={!list.board} onPress={() => save({ board: false })} />
        <Chip label="סנובורד" on={list.board} onPress={() => save({ board: true })} />
      </View>
      <Text style={u.text}>{`${done} מתוך ${items.length} מוכנים`}</Text>
      <View>
        {items.map((name) => {
          const on = list.done.includes(name);
          return (
            <View key={name} style={s.item}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={name} accessibilityState={{ checked: on }} aria-checked={on} style={s.check}
                onPress={() => save({ done: on ? list.done.filter((d) => d !== name) : [...list.done, name] })}>
                <View style={[s.box, on && s.boxOn]}>{on && <Icon name="check" size={20} color="#fff" width={3} />}</View>
                <Text style={[s.itemText, on && { color: C.soft, textDecorationLine: 'line-through' }]}>{name}</Text>
              </Pressable>
              {list.own.includes(name) && (
                <Pressable accessibilityRole="button" accessibilityLabel={`הסרת ${name}`} onPress={() => save({ own: list.own.filter((o) => o !== name), done: list.done.filter((d) => d !== name) })} style={s.remove}>
                  <Text style={s.removeText}>הסרה</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
      <TextInput accessibilityLabel="פריט חדש" placeholder="פריט חדש" placeholderTextColor={C.soft} value={text} onChangeText={setText} onSubmitEditing={add} maxLength={60} style={u.input} />
      <Button label="הוספה לרשימה" onPress={add} disabled={!text.trim()} />
      {done > 0 && <Button label="ניקוי הסימונים" onPress={() => ask('לנקות את כל הסימונים?', undefined, [{ label: 'ניקוי', kind: 'stop', onPress: () => save({ done: [] }) }])} />}
    </View>
  );
}

function Look() {
  const { on } = useMotion();
  return (
    <View style={[u.card, u.row, { alignItems: 'center' }]}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <Text style={u.h2}>שלג ואנימציות</Text>
        <Text style={u.text}>כיבוי חוסך מעט סוללה.</Text>
      </View>
      <Toggle label="שלג ואנימציות" on={on} onChange={setMotion} />
    </View>
  );
}

const page = (name: string, body: ReactNode) => <ScrollView key={name} contentContainerStyle={u.page} keyboardShouldPersistTaps="handled">{body}</ScrollView>;
/** How full the shared album is. */
function Storage() {
  const { user } = useFriends();
  const [used, setUsed] = useState<number | null>(null);
  useEffect(() => {
    if (!user) return;
    let on = true;
    cloud.storageUsed().then((n) => { if (on) setUsed(n); }, () => {});
    return () => { on = false; };
  }, [user]);
  if (!user || used == null) return null;
  const share = Math.min(1, used / STORAGE), full = share >= 0.8;
  return (
    <View style={u.card}>
      <Text style={u.h2}>האחסון של האלבום המשותף</Text>
      <View style={s.track}><View style={[s.fill, { width: `${Math.max(1, share * 100)}%` }, full && { backgroundColor: C.red }]} /></View>
      <Text style={u.text}>{`${used < 1e8 ? (used / 1048576).toFixed(1) : Math.round(used / 1048576)} מתוך 1,024 מגה-בייט, לכל הטיולים יחד. יש מקום לעוד כ-${Math.max(0, Math.floor((STORAGE - used) / 629146))} תמונות.`}</Text>
      {full && <Text style={u.error}>האחסון מתמלא. מחקו תמונות מהאלבום או עזבו טיולים ישנים.</Text>}
    </View>
  );
}

export const WeatherScreen = () => page('weather', <Forecast />);
export const PackingScreen = () => page('packing', <PackingList />);
export const EmergencyScreen = () => page('emergency', <Emergency />);
export const SettingsScreen = () => page('settings', (
  <>
    <Storage />
    <Look />
    {!web && (
      <View style={u.card}>
        <Text style={u.h2}>הקלטה עם מסך נעול</Text>
        <Text style={u.text}>בהגדרות הטלפון בחרו סוללה ואז "ללא הגבלה", כדי ש-Android לא יעצור את ההקלטה.</Text>
        <Button label="הגדרות סוללה והרשאות" onPress={() => void Linking.openSettings()} />
      </View>
    )}
    <View style={u.card}>
      <Text style={u.h2}>על האפליקציה</Text>
      <Text style={u.text}>אפליקציה פרטית לטיולי סקי עם חברים. המפה מגיעה מ-OpenStreetMap, גובה ההרים מ-NASA SRTM והתחזית מ-Open-Meteo. האפליקציה לא מיועדת לבטיחות או לניווט מחוץ למסלולים.</Text>
      <Button label="הגרסה האחרונה" icon="download" onPress={() => void Linking.openURL('https://github.com/AlexSh22/snowflake/releases/latest')} />
    </View>
  </>
));

const s = StyleSheet.create({
  track: { height: 14, borderRadius: 7, backgroundColor: '#E6EEF7', overflow: 'hidden' }, fill: { height: 14, borderRadius: 7, backgroundColor: C.blue },
  sos: { minHeight: 76, borderRadius: 14, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  sosText: { fontSize: 28, fontWeight: '800', color: '#fff' },
  position: { backgroundColor: '#F4F7FA', borderRadius: 12, padding: 12, gap: 4 },
  label: { fontSize: 16, fontWeight: '700', color: C.ink },
  coords: { fontSize: 24, letterSpacing: -0.3, fontWeight: '800', color: C.ink, textAlign: 'center' },
  alt: { fontSize: 22, fontWeight: '700', color: C.ink, textAlign: 'center' },
  busy: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  now: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  temp: { fontSize: 46, fontWeight: '800', color: C.ink },
  day: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line },
  date: { flex: 1.5, alignItems: 'flex-start' },
  col: { flex: 1, alignItems: 'flex-start' },
  head: { fontSize: 14, fontWeight: '700', color: C.soft },
  cell: { fontSize: 16, fontWeight: '700', color: C.ink },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 15, color: C.blue, textDecorationLine: 'underline' },
  item: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: C.line },
  check: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 28, height: 28, borderRadius: 7, borderWidth: 2, borderColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.blue, borderColor: C.blue },
  itemText: { flex: 1, fontSize: 17, color: C.ink },
  remove: { minHeight: 52, minWidth: 60, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 15, fontWeight: '700', color: C.red },
});
