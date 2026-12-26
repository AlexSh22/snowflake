import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { pickPhotos, type DayPhoto } from '../day';
import * as files from '../files';
import { done } from '../haptics';
import { LONGEST, phrases } from '../phrases';
import { cardImage, PictureView, type PictureHandle } from '../picture';
import { saveToGallery } from '../save-picture';
import { Button, C, Chip, Icon, IconButton, Toggle, u, web, when } from '../ui';
import { SIZE, wallpaper, type Size, type Style } from '../wallpaper';
import { dayOf, useApp } from './app';
import { shortDay, useDay, usePhotos, useSpan } from './day-data';
import { LocalImage } from './PhotoSheet';

const STYLES: [Style, string][] = [['collage', 'קולאז׳'], ['photo', 'תמונה'], ['route', 'המסלול']];
const MOST = 6;
/** Makes a wallpaper or a story picture from the day's photos and numbers. */
export function Studio() {
  const { studio, setStudio, setSharing } = useApp();
  const day = useDay(studio);
  const { width, height } = useWindowDimensions();
  const [style, setStyle] = useState<Style>('collage');
  const [size, setSize] = useState<Size>('phone');
  const every = usePhotos();
  /** Null until the person chooses. A day with hardly any photos starts with all of them. */
  const [wide, setWide] = useState<boolean | null>(null);
  const [words, setWords] = useState<string | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [ready, setReady] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const card = useRef<PictureHandle>(null);
  useEffect(() => { setChosen(null); if (!studio) setReady({}); setNote(''); setStyle('collage'); setWide(null); setWords(null); }, [studio]);

  const ofDay = day?.photos.length ?? 0, more = every.length > ofDay;
  const all = !!day && more && (wide ?? ofDay < 3);
  const photos = useMemo(() => (all ? every : day?.photos ?? []).filter((p) => !onlyMine || p.mine), [day, every, all, onlyMine]);
  const auto = useMemo(() => pickPhotos(photos, MOST).map((p) => p.key), [photos]);
  const keys = (chosen ?? auto).filter((k) => photos.some((p) => p.key === k));
  const wanted = photos.filter((p) => (style === 'photo' ? keys[0] === p.key : style === 'collage' && keys.includes(p.key)));
  const need = wanted.map((p) => p.key).join();
  // Each photo is prepared once; one that cannot be read is simply left out.
  useEffect(() => {
    let on = true;
    void (async () => {
      for (const p of wanted) {
        if (ready[p.key] != null) continue;
        const href = await source(p).catch((e) => { console.warn('wallpaper photo:', e); return ''; });
        if (!on) return;
        setReady((r) => ({ ...r, [p.key]: href }));
      }
    })();
    return () => { on = false; };
  }, [need]);
  // With photos of several days, the numbers are of those days too.
  const dates = all ? [studio ?? '', ...(style === 'route' ? photos : wanted).map((p) => dayOf(p.t))].filter(Boolean).sort() : [];
  const span = useSpan(dates[0] ?? '', dates[dates.length - 1] ?? ''), several = dates.length > 0 && dates[0] !== dates[dates.length - 1];
  const ideas = !day ? [] : several ? phrases({ ...span, photos: photos.length, days: 2 }) : day.phrases;
  const line = words ?? (several ? ideas[0] : day?.headline) ?? '';
  const lost = wanted.filter((p) => ready[p.key] === '').length;
  const waiting = wanted.some((p) => ready[p.key] == null);
  const picture = useMemo(() => {
    if (!day || waiting) return null;
    return wallpaper({ ...day, ...(several ? { ...span, weather: undefined } : null), headline: line, photos: wanted.map((p) => ready[p.key]).filter(Boolean) }, style, size);
  }, [day, waiting, need, ready, style, size, several, span, line]);
  if (!studio || !day) return null;

  const close = () => setStudio(null);
  const toggle = (k: string) => {
    if (style === 'photo') return setChosen([k, ...keys.filter((x) => x !== k)]);
    if (keys.includes(k)) return setChosen(keys.filter((x) => x !== k));
    setChosen([...keys, k].slice(-MOST));
  };
  const make = async (what: 'save' | 'share') => {
    setBusy(what);
    setNote('');
    try {
      const file = await card.current!.toFile();
      if (what === 'share') { close(); setSharing({ type: 'picture', uri: file, title: 'שיתוף הטפט', message: [line, day.place].filter(Boolean).join(', ') }); return; }
      if (await saveToGallery(file, `snowflake-${day.day}`)) { done(); setNote(web ? 'התמונה הורדה.' : 'נשמר בגלריה. כדי להפוך לטפט: פתחו את התמונה בגלריה ובחרו "הגדרה כטפט".'); }
      else setNote('כדי לשמור צריך לאשר גישה לגלריה.');
    } catch (e) { console.warn('wallpaper:', e); setNote('התמונה לא נוצרה. נסו שוב, או בחרו פחות תמונות.'); } finally { setBusy(''); }
  };
  const shape = SIZE[size], room = Math.min(width - 120, (height * 0.46 * shape.width) / shape.height);
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={s.page}>
        <View style={s.head}><Text style={u.title}>{`הטפט של ${several ? span.date : day.date}`}</Text><IconButton name="close" label="סגירת הטפט" onPress={close} back={C.tint} /></View>
        <ScrollView contentContainerStyle={u.page}>
          <View style={[s.frame, { minHeight: (room * shape.height) / shape.width }]}>
            {picture ? <View style={s.shadow}><PictureView ref={card} picture={picture} width={room} /></View> : <Text style={u.text}>מכין את התמונות...</Text>}
          </View>
          {!!note && <Text accessibilityRole="alert" style={s.note}>{note}</Text>}
          <View style={u.row}>
            <View style={u.half}><Button label={web ? 'הורדה' : 'שמירה לגלריה'} icon="download" kind="go" onPress={() => void make('save')} busy={busy === 'save'} disabled={!picture || !!busy} /></View>
            <View style={u.half}><Button label="שיתוף" onPress={() => void make('share')} busy={busy === 'share'} disabled={!picture || !!busy} /></View>
          </View>
          <View style={u.row}>{STYLES.map(([id, label]) => <View key={id} style={u.half}><Chip label={label} on={style === id} onPress={() => setStyle(id)} /></View>)}</View>
          <View style={u.row}>
            <View style={u.half}><Chip label="טפט לטלפון" on={size === 'phone'} onPress={() => setSize('phone')} /></View>
            <View style={u.half}><Chip label="סטורי" on={size === 'story'} onPress={() => setSize('story')} /></View>
          </View>
          <View style={u.card}>
            <Text style={u.h2}>המשפט על התמונה</Text>
            <TextInput accessibilityLabel="המשפט על התמונה" value={line} onChangeText={setWords} maxLength={LONGEST} style={u.input} placeholder="כתבו משהו משלכם" placeholderTextColor={C.soft} />
            <Button label="משפט אחר" icon="refresh" onPress={() => setWords(ideas[(ideas.indexOf(line) + 1) % ideas.length])} />
          </View>
          {style !== 'route' && every.length > 0 && (
            <View style={u.card}>
              <Text style={u.h2}>{style === 'photo' ? 'איזו תמונה?' : `התמונות (${keys.length} מתוך ${MOST} לכל היותר)`}</Text>
              {more && (
                <View style={u.row}>
                  <View style={u.half}><Chip label={`${studio === dayOf(Date.now()) ? 'מהיום' : `מ-${shortDay(studio)}`} (${ofDay})`} on={!all} onPress={() => { setWide(false); setChosen(null); }} /></View>
                  <View style={u.half}><Chip label={`כל התמונות (${every.length})`} on={all} onPress={() => { setWide(true); setChosen(null); }} /></View>
                </View>
              )}
              {lost > 0 && <Text style={u.text}>{lost === 1 ? 'תמונה אחת לא נטענה ולא תופיע בטפט.' : `${lost} תמונות לא נטענו ולא יופיעו בטפט.`}</Text>}
              {(all ? every : day.photos).some((p) => !p.mine) && (
                <View style={s.option}><Text style={[u.itemTitle, { flex: 1 }]}>רק התמונות שלי</Text><Toggle label="רק התמונות שלי" on={onlyMine} onChange={(v) => { setOnlyMine(v); setChosen(null); }} /></View>
              )}
              <View style={s.tray}>
                {(all ? [...photos].reverse() : photos).map((p) => {
                  const on = style === 'photo' ? keys[0] === p.key : keys.includes(p.key);
                  return (
                    <Pressable key={p.key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`תמונה של ${p.by ?? 'שלי'}, ${when(p.t)}`} onPress={() => toggle(p.key)} style={[s.pick, on && s.picked]}>
                      {p.key[0] === 'm' ? <LocalImage uri={p.thumb} style={s.small} /> : <Image source={{ uri: p.thumb }} style={s.small} />}
                      {on && <View style={s.tick}><Icon name="check" size={16} color="#fff" width={3.4} /></View>}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
const source = async (p: DayPhoto) => cardImage(p.key[0] === 'm' ? await files.showPhoto(p.uri) : p.uri);
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#EAF3FB' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  frame: { alignItems: 'center', justifyContent: 'center' }, shadow: { borderRadius: 18, overflow: 'hidden', boxShadow: '0 8px 26px #1B4F8A59' },
  note: { fontSize: 16, lineHeight: 23, color: C.ink, backgroundColor: '#fff', borderRadius: 14, padding: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: { width: 82, height: 82, borderRadius: 14, borderWidth: 3, borderColor: 'transparent', overflow: 'hidden' }, picked: { borderColor: C.blue },
  small: { width: 76, height: 76, borderRadius: 11, backgroundColor: C.tint },
  tick: { position: 'absolute', right: 4, top: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
});
