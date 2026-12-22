import { memo, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { cloud } from '../cloud';
import type { SharedPhoto } from '../cloud-types';
import type { Photo, SkiMap } from '../types';
import { ask, Button, C, Chip, u, web, when } from '../ui';
import { dayOf, useApp, type OpenPhoto } from './app';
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

function Album() {
  const { map, photos, openPhoto } = useApp();
  const { group, shared, error, loading, act, reload } = useFriends();
  const [progress, setProgress] = useState('');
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
    ask(`לשתף ${mine.length === 1 ? 'תמונה אחת' : `${mine.length} תמונות`} עם ${group!.name}?`, 'כל חברי הקבוצה יראו את התמונות ואת המקום שבו צולמו.', [{
      label: 'שיתוף', kind: 'go', onPress: () => void (async () => {
        await act('לא כל התמונות שותפו', async () => {
          let sent = 0;
          try {
            for (const { uri, t, lat, lng, alt } of mine) {
              setProgress(`משתף תמונה ${sent + 1} מתוך ${mine.length}...`);
              await cloud.sharePhoto(group!.id, { uri, t, lat, lng, alt });
              sent++;
            }
          } catch (e) {
            if (sent) void reload();
            throw e;
          }
        });
        setProgress('');
      })(),
    }]);
  };
  return (
    <>
      <Button label={progress || 'שיתוף כל התמונות של היום'} kind="go" onPress={share} disabled={!!progress || !shared} />
      {!!error && <Text style={u.error}>{error}</Text>}
      {!shared && loading && <ActivityIndicator color={C.blue} />}
      {shared && !days.length && <Text style={u.text}>{`עוד אין תמונות באלבום של ${group?.name}.`}</Text>}
      {days.map(([day, list]) => (
        <View key={day} style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={u.h2}>{day === today ? 'היום' : `${Number(day.slice(8))}.${Number(day.slice(5, 7))}`}</Text>
          <View style={s.grid}>
            {list.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`תמונה של ${p.by}, ${when(p.t)}`} onPress={() => openPhoto({ shared: p })} style={({ pressed }) => [s.tile, pressed && { opacity: 0.7 }]}>
                <Image source={{ uri: p.url }} style={s.image} resizeMode="cover" />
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
  const { photos, map, camera, busy, openPhoto } = useApp();
  const { group } = useFriends();
  const [album, setAlbum] = useState(false);
  return (
    <ScrollView contentContainerStyle={u.page}>
      <Button label="צילום עם מיקום" kind={album && group ? 'plain' : 'go'} onPress={camera} disabled={busy} />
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 },
  tile: { width: '48.5%', alignItems: 'flex-start' },
  image: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: C.tint },
  when: { fontSize: 15, fontWeight: '700', color: C.ink, marginTop: 6 },
  caption: { fontSize: 14, lineHeight: 20, color: C.soft },
});
