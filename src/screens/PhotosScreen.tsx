import { memo, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SharedPhoto } from '../cloud-types';
import type { Photo, SkiMap } from '../types';
import { ask, Button, C, Chip, u, web, when } from '../ui';
import { dayOf, useApp, type OpenPhoto } from './app';
import { DayCard } from './DayCard';
import { bringIn, pick, type Imported } from './import';
import { LocalImage, placeText } from './PhotoSheet';
import { useFriends } from './trip-cloud';

const Tile = memo(function Tile({ p, map, open }: { p: Photo; map: SkiMap | null; open: (o: OpenPhoto) => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`תמונה, ${when(p.t)}`} onPress={() => open({ local: p })} style={({ pressed }) => [s.tile, pressed && { opacity: 0.7 }]}>
      <LocalImage uri={p.uri} style={s.image} />
      <Text style={s.when}>{when(p.t)}</Text>
      <Text style={s.caption}>{placeText(map, p)}</Text>
    </Pressable>
  );
}, (a, b) => a.map === b.map && a.p.id === b.p.id && a.p.lat === b.p.lat);

const count = (n: number) => (n === 1 ? 'תמונה אחת' : `${n} תמונות`);

/** Shows photos on their way to the shared album. */
function Uploads() {
  const { uploads, cancelUploads, user } = useFriends();
  if (!uploads.left) return null;
  const done = uploads.all - uploads.left;
  return (
    <View style={u.card} accessibilityLiveRegion="polite">
      <Text style={u.h2}>{`משתף תמונות: ${done} מתוך ${uploads.all}`}</Text>
      <View style={s.track}><View style={[s.fill, { width: `${Math.max(3, (done / uploads.all) * 100)}%` }]} /></View>
      <Text style={u.text}>{!user ? 'השיתוף ימשיך אחרי שתיכנסו שוב.' : uploads.stuck ? 'אין חיבור. השיתוף ימשיך לבד כשהקליטה תחזור.' : 'אפשר להמשיך להשתמש באפליקציה. אם תסגרו אותה, השיתוף ימשיך כשתפתחו אותה שוב.'}</Text>
      <Button label="ביטול" onPress={cancelUploads} />
    </View>
  );
}

function Album() {
  const { map, photos, openPhoto } = useApp();
  const { group, shared, error, loading, upload, uploads } = useFriends();
  const days = useMemo(() => {
    const by = new Map<string, SharedPhoto[]>();
    for (const p of [...(shared?.photos ?? [])].sort((a, b) => b.t - a.t)) by.set(dayOf(p.t), [...(by.get(dayOf(p.t)) ?? []), p]);
    return [...by];
  }, [shared]);
  const today = dayOf(Date.now());
  const share = () => {
    const taken = photos.filter((p) => dayOf(p.t) === today);
    const mine = taken.filter((p) => !shared?.photos.some((x) => x.mine && x.t === p.t));
    if (!mine.length) return ask(taken.length ? 'כל התמונות של היום כבר באלבום' : 'אין תמונות מהיום');
    ask(`לשתף ${count(mine.length)} עם ${group!.name}?`, 'כל חברי הקבוצה יראו את התמונות ואת המקום שבו צולמו.', [{ label: 'שיתוף', kind: 'go', onPress: () => void upload(group!, mine.map((p) => p.id)) }]);
  };
  return (
    <>
      <Button label="שיתוף כל התמונות של היום" kind="go" onPress={share} disabled={uploads.left > 0 || !shared} />
      {!!error && <Text style={u.error}>{error}</Text>}
      {!shared && loading && <ActivityIndicator color={C.blue} />}
      {shared && !days.length && <Text style={u.text}>{`עוד אין תמונות באלבום של ${group?.name}.`}</Text>}
      {days.map(([day, list]) => (
        <View key={day} style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={u.h2}>{day === today ? 'היום' : `${Number(day.slice(8))}.${Number(day.slice(5, 7))}`}</Text>
          <View style={s.grid}>
            {list.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`תמונה של ${p.by}, ${when(p.t)}`} onPress={() => openPhoto({ shared: p })} style={({ pressed }) => [s.tile, pressed && { opacity: 0.7 }]}>
                <Image source={{ uri: p.thumb }} style={s.image} resizeMode="cover" />
                <Text numberOfLines={1} style={s.when}>{`${p.by}, ${when(p.t).split(', ')[1]}`}</Text>
                <Text style={s.caption}>{placeText(map, p)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

export function PhotosScreen() {
  const { photos, map, camera, busy, openPhoto, run, refresh } = useApp();
  const { group, upload } = useFriends();
  const [album, setAlbum] = useState(false);
  const [step, setStep] = useState('');
  const fromGallery = () => void run('הוספת התמונות נכשלה', async () => {
    const chosen = await pick();
    if (!chosen) return;
    let r: Imported;
    try { r = await bringIn(chosen, (done, all) => setStep(`מוסיף תמונות: ${done} מתוך ${all}`)); } finally { setStep(''); }
    refresh();
    const n = r.ids.length, lost = n - r.placed;
    const lines = [
      n > 0 && (lost === 0 ? 'לכולן נמצא מקום על המפה.' : r.placed === 0 ? 'לא נמצא להן מקום על המפה.' : `ל-${r.placed} נמצא מקום על המפה, ל-${lost} לא.`),
      lost > 0 && 'מקום נמצא כשהתמונה כוללת GPS, או כשהקלטתם את המסלול בזמן הצילום. אפשר לפתוח תמונה ולסמן את המקום ידנית.',
      r.again > 0 && `${count(r.again)} כבר נוספו קודם.`,
      r.failed > 0 && `${count(r.failed)} לא נקראו.`,
    ].filter(Boolean).join(' ');
    ask(n ? (n === 1 ? 'נוספה תמונה אחת' : `נוספו ${n} תמונות`) : 'לא נוספו תמונות', lines, group && n ? [{ label: `שיתוף עם ${group.name}`, kind: 'go', onPress: () => { setAlbum(true); void upload(group, r.ids); } }] : []);
  });
  return (
    <ScrollView contentContainerStyle={u.page}>
      {step ? <Button label={step} onPress={fromGallery} busy /> : (
        <View style={u.row}>
          <View style={u.half}><Button label="צילום" kind={album && group ? 'plain' : 'go'} onPress={camera} disabled={busy} /></View>
          <View style={u.half}><Button label="מהגלריה" icon="image" onPress={fromGallery} disabled={busy} /></View>
        </View>
      )}
      <Uploads />
      <DayCard />
      {group && (
        <View style={u.chips}>
          <Chip label="שלי" on={!album} onPress={() => setAlbum(false)} />
          <Chip label="אלבום משותף" on={album} onPress={() => setAlbum(true)} />
        </View>
      )}
      {album && group ? <Album /> : (
        <>
          {!photos.length && <Text style={u.text}>כל תמונה נשמרת עם המקום והגובה שבהם צולמה, ומופיעה גם במפה.</Text>}
          {web && <Text style={u.text}>התמונות נשמרות בדפדפן הזה בלבד. ניקוי נתוני האתר ימחק אותן.</Text>}
          <View style={s.grid}>{photos.map((p) => <Tile key={p.id} p={p} map={map} open={openPhoto} />)}</View>
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  track: { height: 14, borderRadius: 7, backgroundColor: '#E6EEF7', overflow: 'hidden' }, fill: { height: 14, borderRadius: 7, backgroundColor: C.blue },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 },
  tile: { width: '48.5%', alignItems: 'flex-start' },
  image: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: C.tint },
  when: { fontSize: 15, fontWeight: '700', color: C.ink, marginTop: 6 },
  caption: { fontSize: 14, lineHeight: 20, color: C.soft },
});
