import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { dayCard, photoCard, type DayCard, type Picture } from '../card';
import { done } from '../haptics';
import { cardImage, PictureView, type PictureHandle } from '../picture';
import { Button, C, Sheet, Toggle, u } from '../ui';
import { shareMessage } from './share';
import { direct, pictureAnywhere, pictureTo, textTo, type Target } from './share-to';
import { useApp } from './app';

export type Shareable =
  | { type: 'photo'; uri: string; title: string; detail: string }
  | { type: 'day'; card: DayCard }
  | { type: 'picture'; uri: string; title: string; message: string }
  | { type: 'text'; title: string; text: string };
const NAME: Record<Target, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook' };
const COLOR: Record<Target, string> = { whatsapp: '#0B7A43', instagram: '#A3156B', facebook: '#1456B8' };

/** Shows what is about to be sent, then opens the chosen app. Nothing is ever posted from here. */
export function ShareSheet() {
  const { sharing, setSharing } = useApp();
  const { width } = useWindowDimensions();
  const [details, setDetails] = useState(true);
  const [photo, setPhoto] = useState<{ uri: string; href: string; width: number; height: number } | null>(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const card = useRef<PictureHandle>(null);
  const uri = sharing?.type === 'photo' ? sharing.uri : null;
  useEffect(() => { setBusy(''); setNote(''); }, [sharing]);
  useEffect(() => {
    setPhoto(null);
    if (!uri) return;
    let on = true;
    (async () => {
      const href = await cardImage(uri);
      const size = await new Promise<{ width: number; height: number }>((ok, no) => Image.getSize(href, (w, h) => ok({ width: w, height: h }), no));
      if (on) setPhoto({ uri, href, ...size });
    })().catch((e) => { console.warn('photo card:', e); if (on) { setDetails(false); setNote('אי אפשר להוסיף פרטים לתמונה הזאת, אבל אפשר לשתף אותה כמו שהיא.'); } });
    return () => { on = false; };
  }, [uri]);
  const picture = useMemo<Picture | null>(() => {
    if (sharing?.type === 'day') return dayCard(sharing.card);
    if (sharing?.type === 'photo' && photo && details) return photoCard({ ...photo, title: sharing.title, detail: sharing.detail });
    return null;
  }, [sharing, photo, details]);
  if (!sharing) return null;
  const close = () => setSharing(null);
  const plain = sharing.type === 'picture' || (sharing.type === 'photo' && !details);
  const file0 = sharing.type === 'picture' || sharing.type === 'photo' ? sharing.uri : null;
  const ready = sharing.type === 'text' || plain || !!picture;
  const message = sharing.type === 'day' ? `יום הסקי שלנו ב${sharing.card.place} ❄️` : sharing.type === 'photo' ? [sharing.title, sharing.detail].filter(Boolean).join('\n') : sharing.type === 'picture' ? sharing.message : sharing.text;

  const send = async (where: Target | 'more') => {
    setBusy(where);
    setNote('');
    try {
      if (sharing.type === 'text') {
        if (where === 'whatsapp') await textTo('whatsapp', sharing.text);
        else if ((await shareMessage(sharing.text)) === 'copied') { setNote('הטקסט הועתק. הדביקו אותו בהודעה.'); return; }
      } else {
        const file = plain ? file0! : await card.current!.toFile();
        if (where === 'more') await pictureAnywhere(file);
        else if ((await pictureTo(where, file, message)) === 'missing') { setNote(`${NAME[where]} לא מותקנת בטלפון. אפשר לבחור "אפליקציה אחרת".`); return; }
      }
      done();
      close();
    } catch (e) {
      console.warn('share:', e);
      setNote('השיתוף לא הצליח. נסו שוב, או בחרו "אפליקציה אחרת".');
    } finally { setBusy(''); }
  };
  const app = (t: Target) => (
    <View key={t} style={u.half}>
      <Button label={NAME[t]} icon={t === 'whatsapp' ? 'chat' : t === 'instagram' ? 'photo' : 'friends'} kind="go" color={COLOR[t]} onPress={() => void send(t)} busy={busy === t} disabled={!ready || !!busy} />
    </View>
  );
  const room = Math.min(width - 68, 300);
  return (
    <Sheet open onClose={close}>
      <Text style={u.title}>{sharing.type === 'text' || sharing.type === 'picture' ? sharing.title : sharing.type === 'day' ? 'שיתוף היום' : 'שיתוף התמונה'}</Text>
      {sharing.type === 'text' && <Text selectable style={s.text}>{sharing.text}</Text>}
      {picture && <View style={s.frame}><PictureView ref={card} picture={picture} width={Math.min(room, (340 * picture.width) / picture.height)} /></View>}
      {plain && <Image source={{ uri: file0! }} style={s.photo} resizeMode="contain" />}
      {sharing.type === 'photo' && (
        <View style={s.option}><Text style={[u.itemTitle, { flex: 1 }]}>פרטים על התמונה</Text><Toggle label="פרטים על התמונה" on={details} onChange={setDetails} /></View>
      )}
      {!ready && <Text style={u.text}>מכין את התמונה...</Text>}
      {!!note && <Text accessibilityRole="alert" style={u.error}>{note}</Text>}
      {sharing.type === 'text'
        ? app('whatsapp')
        : direct && <View style={{ gap: 10 }}><View style={u.row}>{app('whatsapp')}{app('instagram')}</View><View style={u.row}>{app('facebook')}</View></View>}
      <Button label={sharing.type !== 'text' && !direct ? 'שיתוף או שמירה' : 'אפליקציה אחרת'} icon="share" kind={sharing.type !== 'text' && !direct ? 'go' : 'plain'} onPress={() => void send('more')} busy={busy === 'more'} disabled={!ready || !!busy} />
      {sharing.type !== 'text' && direct && <Text style={u.text}>Instagram ו-Facebook לא מקבלות טקסט יחד עם תמונה, לכן הפרטים כתובים עליה.</Text>}
      <Button label="סגירה" onPress={close} />
    </Sheet>
  );
}
const s = StyleSheet.create({
  frame: { alignItems: 'center' },
  photo: { width: '100%', height: 300, borderRadius: 14, backgroundColor: C.ink },
  text: { fontSize: 16, lineHeight: 24, color: C.ink, backgroundColor: '#EFF5FB', borderRadius: 14, padding: 14, textAlign: 'right' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
