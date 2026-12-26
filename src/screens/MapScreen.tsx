import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { bearing, compass } from '../analyse';
import { cloud } from '../cloud';
import type { Member, SharedPin } from '../cloud-types';
import { MapView, type Mark } from '../MapView';
import { getMap } from '../maps';
import * as osm from '../osm';
import * as recorder from '../recorder';
import { findResorts, resortsNear, type Resort } from '../resorts';
import { Flake } from '../Scene';
import * as store from '../store';
import { metres } from '../track';
import type { Pin, PinKind, Place, Point, Spot } from '../types';
import { Action, Actions, ask, Button, C, Chip, flash, Icon, IconButton, Item, type IconName, Sheet, Toggle, u, when } from '../ui';
import { ago, failed, googleMaps, googlePlace, problem, useApp } from './app';
import { Press } from '../motion';
import { RoutePanel } from './RoutePanel';
import { about, SpotSheet } from './SpotSheet';
import { StopCard } from './StopCard';
import { useFriends } from './trip-cloud';

const KINDS: [PinKind, string][] = [['meet', 'נקודת מפגש'], ['food', 'בקתה או אוכל'], ['run', 'מסלול מומלץ'], ['park', 'חניה או אוטובוס'], ['warn', 'זהירות']];
const kindName = (k: PinKind) => KINDS.find(([id]) => id === k)?.[1] ?? '';
const distance = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} מ׳` : `${(m / 1000).toFixed(1)} ק״מ`);
type Opened = { pin: Pin } | { shared: SharedPin } | { member: Member };

type Site = Place & { name: string };
function SkiMapSheet({ open, start, onClose }: { open: boolean; start: Site | null; onClose: () => void }) {
  const { saveMap, map } = useApp();
  const [text, setText] = useState('');
  const [found, setFound] = useState<osm.Found[] | null>(null);
  const [here, setHere] = useState<{ p: Place; near: Resort[] } | null>(null);
  const [state, setState] = useState('');
  const [error, setError] = useState('');
  const visible = useRef(open);
  visible.current = open;

  const job = async (label: string, f: () => Promise<string | void>) => {
    setState(label);
    setError('');
    let problem: string | void;
    try { problem = await f(); } catch (e) { console.warn(e); problem = 'אין תשובה מהשרת. בדקו את החיבור לאינטרנט ונסו שוב.'; }
    setState('');
    if (!problem) return;
    setError(problem);
    if (!visible.current) ask('הפעולה לא הושלמה', problem);
  };
  const search = () => {
    if (!text.trim()) return;
    void job('מחפש...', async () => { setFound(null); setFound(await osm.search(text.trim())); });
  };
  const download = (site: Site) => void job(`מוריד את המפה: ${site.name}. זה יכול לקחת דקה.`, async () => {
    const kept = map ? ' המפה הקודמת נשארה.' : '';
    let m;
    try { m = await getMap(site.name, { lat: site.lat, lng: site.lng }); } catch (e) {
      console.warn(e);
      return `המפה לא ירדה. בדקו את החיבור לאינטרנט ונסו שוב.${kept}`;
    }
    if (!m.ways.length) return `לא נמצאו מסלולי סקי סביב המקום הזה (${site.name}). נסו אתר אחר או את שם העיירה.${kept}`;
    saveMap(m);
    setFound(null);
    setHere(null);
    setText('');
    onClose();
  });
  useEffect(() => { if (open && start && !state) download(start); }, [open, start]);
  const locate = () => void job('מאתר את המיקום...', async () => {
    const p = await recorder.here();
    if (!p) return 'לא התקבל מיקום. בדקו שהמיקום פועל ומאושר, או בחרו מהרשימה.';
    setHere({ p, near: resortsNear(p).slice(0, 3).map((x) => x.resort) });
  });
  const listed = findResorts(text), countries = [...new Set(listed.map((r) => r.country))];
  return (
    <Sheet open={open} onClose={onClose} middle>
      <Text style={u.title}>בחירת אתר סקי</Text>
      {state ? (
        <View style={s.busy}><ActivityIndicator color={C.blue} /><Text style={[u.text, { flex: 1 }]}>{state}</Text></View>
      ) : (
        <>
          <Text style={u.text}>{`המפה נשמרת במכשיר ועובדת גם בלי קליטה.${map ? ` עכשיו: ${map.name}, מ-${when(map.saved).split(',')[0]}.` : ''}`}</Text>
          {!!error && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
          <TextInput accessibilityLabel="שם אתר הסקי" placeholder="שם האתר או המדינה" placeholderTextColor={C.soft} value={text} onChangeText={(t) => { setText(t); setFound(null); }} onSubmitEditing={search} returnKeyType="search" style={u.input} />
          <View style={u.row}>
            <View style={u.half}><Button label="חיפוש" kind="go" onPress={search} disabled={!text.trim()} /></View>
            <View style={u.half}><Button label="לפי מיקום" onPress={locate} /></View>
          </View>
          {here && (
            <View style={u.card}>
              <Text style={u.h2}>{here.near.length ? `נראה שאתם ב${here.near[0].name}` : 'אין אתר מהרשימה בקרבת מקום'}</Text>
              {here.near.map((r, i) => <Button key={r.en} label={`הורדת המפה: ${r.name}`} kind={i ? 'plain' : 'go'} onPress={() => download(r)} />)}
              <Button label="הורדת המסלולים סביב המיקום שלי" kind={here.near.length ? 'plain' : 'go'} onPress={() => download({ ...here.p, name: 'סביב המיקום שלי' })} />
            </View>
          )}
          {found && (
            <View>
              <Text style={u.h2}>תוצאות החיפוש</Text>
              {found.map((f, i) => <Item key={i} title={f.name} detail={f.detail} onPress={() => download(f)} />)}
              {!found.length && <Text style={u.text}>לא נמצא מקום בשם הזה. נסו לכתוב אותו באנגלית.</Text>}
            </View>
          )}
          {listed.length ? (
            <View>
              {!text.trim() ? countries.map((c) => (
                <View key={c}>
                  <Text accessibilityRole="header" style={u.h2}>{c}</Text>
                  {listed.filter((r) => r.country === c).map((r) => <Item key={r.en} title={r.name} detail={r.en} onPress={() => download(r)} />)}
                </View>
              )) : (
                <>
                  <Text style={u.h2}>אתרים מתאימים</Text>
                  {listed.map((r) => <Item key={r.en} title={r.name} detail={`${r.en}, ${r.country}`} onPress={() => download(r)} />)}
                  {!found && <Text style={u.text}>לא מה שחיפשתם? לחצו על "חיפוש" כדי לחפש בכל העולם.</Text>}
                </>
              )}
            </View>
          ) : !found && <Text style={u.text}>השם לא ברשימה. לחצו על "חיפוש" כדי לחפש בכל העולם.</Text>}
        </>
      )}
    </Sheet>
  );
}

function LiftsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { map, closed, setClosed } = useApp();
  const names = useMemo(() => [...new Set((map?.ways ?? []).filter((w) => w.level === 'lift' && w.name).map((w) => w.name))].sort((a, b) => a.localeCompare(b)), [map]);
  const status = map && resortsNear(map, 12)[0]?.resort.status;
  return (
    <Sheet open={open} onClose={onClose}>
      <Text style={u.title}>רכבלים סגורים</Text>
      <Text style={u.text}>אלה סימונים שלכם, לא מידע חי מהאתר. סמנו רכבל סגור, וחישוב המסלולים ידלג עליו. הסימונים נמחקים למחרת.</Text>
      {status && <Button label="מצב הרכבלים באתר הרשמי" onPress={() => void Linking.openURL(status)} />}
      <View>
        {names.map((n) => (
          <View key={n} style={s.lift}>
            <View style={s.liftName}>
              <Text style={u.itemTitle}>{n}</Text>
              <Text style={[u.itemDetail, closed.includes(n) && { color: C.red, fontWeight: '700' }]}>{closed.includes(n) ? 'סומן כסגור' : 'לא סומן'}</Text>
            </View>
            <Toggle label={`${n} סגור`} on={closed.includes(n)} onChange={(on) => setClosed(n, on)} color={C.red} />
          </View>
        ))}
      </View>
      {!names.length && <Text style={u.text}>אין במפה רכבלים עם שם.</Text>}
    </Sheet>
  );
}

/** A round button on the map, large enough for a glove, with its word inside. */
function Round({ icon, label, word, onPress, main, alert, busy, disabled }: { icon: IconName; label: string; word: string; onPress: () => void; main?: boolean; alert?: boolean; busy?: boolean; disabled?: boolean }) {
  const color = main || alert ? '#fff' : C.ink;
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy: !!busy, disabled: !!disabled }} disabled={busy || disabled} onPress={onPress} style={[s.roundOne, main && { backgroundColor: C.blue }, alert && { backgroundColor: C.red }]}>
      {busy ? <Flake size={26} color={color} turning /> : <Icon name={icon} size={26} color={color} width={2.2} />}
      <Text numberOfLines={1} style={[s.roundWord, { color }]}>{word}</Text>
    </Press>
  );
}

export function MapScreen({ visible }: { visible: boolean }) {
  const app = useApp();
  const { map, pins, photos, tick, routeTrip, focus, setFocus } = app;
  const friends = useFriends();
  const [choosing, setChoosing] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [draft, setDraft] = useState<Place | null>(null);
  const [kind, setKind] = useState<PinKind>('meet');
  const [note, setNote] = useState('');
  const [opened, setOpened] = useState<Opened | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [following, setFollowing] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [me, setMe] = useState<Point | null>(null);
  const centre = useRef(false);
  const [way, setWay] = useState<Place[]>([]);
  const [start, setStart] = useState<Resort | null>(null);
  const [lifts, setLifts] = useState(false);
  const [offered, setOffered] = useState(() => store.setting<string>('offered', ''));
  const [minute, setMinute] = useState(0);
  useEffect(() => { const id = setInterval(() => setMinute((n) => n + 1), 60000); return () => clearInterval(id); }, []);

  useEffect(() => {
    if (!following || !visible) return;
    let off = false, stop = () => {};
    recorder.follow((p) => {
      if (off) return;
      setMe(p);
      setWaiting(false);
      if (centre.current) { centre.current = false; setFocus({ points: [p] }); }
    }).then((r) => {
      if (off) return r.stop();
      stop = r.stop;
      if (r.result !== 'ok') { setFollowing(false); setWaiting(false); problem(r.result); }
    }, (e) => { if (!off) { setFollowing(false); setWaiting(false); failed('לא התקבל מיקום')(e); } });
    return () => { off = true; stop(); setMe(null); };
  }, [following, visible, setFocus]);
  const whereAmI = () => {
    if (me) return setFocus({ points: [me] });
    centre.current = true;
    setWaiting(true);
    setFollowing(true);
  };

  const trip = app.trips.find((t) => t.id === routeTrip);
  const live = trip?.id === app.live?.id;
  const route = useMemo(() => (trip ? store.points(trip.id) : []), [trip?.id, live, live ? tick : 0]);

  const shared = friends.shared;
  const marks = useMemo(() => {
    const out: Mark[] = [];
    for (const p of photos) if (p.lat != null && p.lng != null) out.push({ id: `photo:${p.id}`, kind: 'photo', lat: p.lat, lng: p.lng, label: `תמונה, ${when(p.t)}` });
    // This person's own shared copies are skipped while the original is still on the phone.
    for (const p of shared?.photos ?? [])
      if (p.lat != null && p.lng != null && !(p.mine && photos.some((x) => x.t === p.t))) out.push({ id: `sphoto:${p.id}`, kind: 'photo', lat: p.lat, lng: p.lng, label: `תמונה של ${p.by}, ${when(p.t)}`, caption: p.by });
    for (const p of pins) out.push({ id: `pin:${p.id}`, kind: p.kind, lat: p.lat, lng: p.lng, label: [kindName(p.kind), p.note].filter(Boolean).join(', ') });
    for (const p of shared?.pins ?? [])
      if (!(p.mine && pins.some((x) => x.t === p.t))) out.push({ id: `spin:${p.id}`, kind: p.kind, lat: p.lat, lng: p.lng, label: `${kindName(p.kind)} של ${p.by}`, caption: p.by });
    for (const m of shared?.members ?? [])
      if (!m.me && m.last) out.push({ id: `member:${m.id}`, kind: 'member', lat: m.last.lat, lng: m.last.lng, label: `${m.name}, ${ago(m.last.t)}`, caption: `${m.name}, ${ago(m.last.t)}`, old: Date.now() - m.last.t > 15 * 60000, color: m.color });
    return out;
  }, [photos, pins, shared, minute]);

  const onMark = (id: string) => {
    const [type, key] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    if (type === 'photo') { const p = photos.find((x) => String(x.id) === key); if (p) app.openPhoto({ local: p }); }
    if (type === 'sphoto') { const p = shared?.photos.find((x) => x.id === key); if (p) app.openPhoto({ shared: p }); }
    if (type === 'pin') { const p = pins.find((x) => String(x.id) === key); if (p) setOpened({ pin: p }); }
    if (type === 'spin') { const p = shared?.pins.find((x) => x.id === key); if (p) setOpened({ shared: p }); }
    if (type === 'member') { const m = shared?.members.find((x) => x.id === key); if (m) setOpened({ member: m }); }
  };
  const { locating, setLocating, refresh } = app;
  const onTap = useCallback((p: Place) => {
    if (locating) { store.placePhoto(locating.id, { ...p, alt: null }); setLocating(null); refresh(); flash('המקום נשמר'); return; }
    if (placing) { setPlacing(false); setDraft(p); }
  }, [placing, locating, setLocating, refresh]);
  const startPlacing = () => {
    if (!map && !marks.length && !me && !route.length) return ask('אין עדיין מפה לסמן עליה', 'בחרו אתר סקי, או לחצו על "איפה אני", ואז הוסיפו נקודה.');
    setNote('');
    setKind('meet');
    setPlacing(true);
  };
  const savePin = () => {
    try { store.addPin({ ...draft!, t: Date.now(), kind, note: note.trim() }); } catch (e) { setDraft(null); return failed('הנקודה לא נשמרה')(e); }
    setDraft(null);
    app.refresh();
    flash('הנקודה על המפה');
  };

  const target = opened && ('pin' in opened ? opened.pin : 'shared' in opened ? opened.shared : opened.member.last);
  const pin = opened && 'pin' in opened ? opened.pin : null;
  const theirs = opened && 'shared' in opened ? opened.shared : null;
  const member = opened && 'member' in opened ? opened.member : null;
  const already = !!pin && !!shared?.pins.some((p) => p.mine && p.t === pin.t);
  const removePin = () => {
    setOpened(null);
    ask(pin ? 'למחוק את הנקודה?' : 'להסיר את הנקודה מהקבוצה?', already ? 'ההעתק ששותף בקבוצה יישאר שם.' : undefined, [{
      label: pin ? 'מחיקה' : 'הסרה', kind: 'stop', onPress: () => {
        if (pin) { store.deletePin(pin.id); app.refresh(); } else void friends.act('ההסרה נכשלה', () => cloud.removePin(theirs!.id));
      },
    }]);
  };
  const sharePin = async () => {
    const group = friends.group!;
    const { id: _, ...rest } = pin!;
    setOpened(null);
    if (await friends.act('שיתוף הנקודה נכשל', () => cloud.sharePin(group.id, rest))) flash('הנקודה אצל כל החבורה');
  };

  const count = useMemo(() => {
    const names = (lift: boolean) => new Set((map?.ways ?? []).flatMap((w, i) => ((w.level === 'lift') === lift ? [w.name || `#${i}`] : []))).size;
    return { runs: names(false), lifts: names(true) };
  }, [map]);
  const position = me ?? (app.recording ? store.lastPoint(app.live!.id) : null);
  const far = position && map ? metres(position, map) : 0;
  const near = position && (!map || far > 20000) ? resortsNear(position)[0]?.resort : undefined;
  const offer = near && near.en !== offered ? near : null;
  const answered = () => { setOffered(near!.en); store.saveSetting('offered', near!.en); };
  const away = target && position ? metres(position, target) : null;
  const directions = () => {
    const label = member ? member.name : pin?.note || theirs?.note || kindName((pin ?? theirs)!.kind);
    const to = { lat: target!.lat, lng: target!.lng };
    setOpened(null);
    return leadTo(to, label, member?.last?.t);
  };
  const leadTo = async (to: Place, label: string, t?: number) => {
    setWaiting(true);
    const from = position ?? (await recorder.here().catch(() => null));
    setWaiting(false);
    if (!from) return ask('לא התקבל מיקום', 'כדי לחשב מסלול צריך לדעת איפה אתם. בדקו שהמיקום פועל ומאושר.');
    app.goTo({ to, label, from, t });
  };

  return (
    <View style={s.page}>
      {!app.goal && <View style={s.top}>
        <View style={s.info}>
          <Text numberOfLines={1} style={s.name}>{map ? map.name : 'עוד לא נבחרה מפה'}</Text>
          {map && <Text style={s.small}>{`${count.runs} מסלולים, ${count.lifts} רכבלים`}</Text>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="בחירת אתר סקי" onPress={() => { setStart(null); setChoosing(true); }} style={({ pressed }) => [s.choose, !map && s.chooseFirst, pressed && { opacity: 0.6 }]}>
          <Text style={[s.chooseText, !map && { color: '#fff' }]}>{map ? 'אתר אחר' : 'בחירת אתר סקי'}</Text>
        </Pressable>
      </View>}

      <View style={s.map}>
        <MapView key={map?.saved ?? 0} map={map} marks={marks} route={route} way={way} closed={app.closed} me={me} focus={focus} placing={placing || !!locating} onTap={onTap} onMark={onMark} onSpot={setSpot} />
        {!map && !marks.length && !route.length && !me && (
          <View style={s.empty}>
            <Icon name="map" size={56} color={C.soft} width={1.4} />
            <Text style={[u.text, { textAlign: 'center' }]}>הורידו מפת מסלולים ורכבלים לפני היציאה להר. אחר כך היא עובדת גם בלי קליטה.</Text>
          </View>
        )}
        <View style={s.round}>
          <Round icon="here" label="איפה אני" word="איפה אני" main onPress={whereAmI} busy={waiting} />
          {!app.goal && <Round icon="pin" label="נקודה חדשה" word="נקודה" onPress={startPlacing} disabled={placing} />}
          {count.lifts > 0 && <Round icon="lift" label={`רכבלים סגורים${app.closed.length ? `: ${app.closed.length}` : ''}`} word={app.closed.length ? `${app.closed.length} סגורים` : 'רכבלים'} alert={app.closed.length > 0} onPress={() => setLifts(true)} />}
        </View>
        {(placing || locating || (trip && !app.goal) || far > 20000 || offer || app.stop) && (
          <View style={s.notes}>
            {locating && (
              <View style={s.banner}>
                <Text style={s.bannerText}>{`איפה צולמה התמונה מ-${when(locating.t)}? לחצו על המקום.`}</Text>
                <Pressable accessibilityRole="button" onPress={() => setLocating(null)} style={s.bannerButton}><Text style={s.bannerAction}>ביטול</Text></Pressable>
              </View>
            )}
            {placing && (
              <View style={s.banner}>
                <Text style={s.bannerText}>לחצו על המקום במפה</Text>
                <Pressable accessibilityRole="button" onPress={() => setPlacing(false)} style={s.bannerButton}><Text style={s.bannerAction}>ביטול</Text></Pressable>
              </View>
            )}
            {trip && !placing && !app.goal && (
              <View style={s.banner}>
                <Text style={s.bannerText}>{live ? 'המסלול שמוקלט עכשיו' : `המסלול מ-${when(trip.start)}`}</Text>
                <Pressable accessibilityRole="button" onPress={() => app.setRouteTrip(null)} style={s.bannerButton}><Text style={s.bannerAction}>הסתרה</Text></Pressable>
              </View>
            )}
            {!placing && !app.goal && <StopCard />}
            {offer && !placing && (
              <View style={s.banner}>
                <Text style={s.bannerText}>{`נראה שאתם ב${offer.name}`}</Text>
                <Pressable accessibilityRole="button" onPress={() => { answered(); setStart(offer); setChoosing(true); }} style={s.bannerButton}><Text style={s.bannerAction}>הורדת המפה</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={answered} style={s.bannerButton}><Text style={s.bannerAction}>לא עכשיו</Text></Pressable>
              </View>
            )}
            {far > 20000 && !offer && !placing && <View style={s.banner}><Text style={s.bannerText}>{`המיקום שלכם במרחק ${Math.round(far / 1000)} ק״מ מהאתר שבמפה`}</Text></View>}
          </View>
        )}
      </View>

      <View style={s.bottom}>
        {app.goal && (
          <View>
            <RoutePanel onWay={setWay} />
            <View style={s.clear}><IconButton name="close" label="ניקוי מסלול" onPress={() => app.setGoal(null)} back={C.tint} size={44} /></View>
          </View>
        )}
        <Text style={s.safety}>המפה אינה מיועדת לבטיחות או לניווט מחוץ למסלולים.</Text>
      </View>

      <SkiMapSheet open={choosing} start={start} onClose={() => setChoosing(false)} />
      <LiftsSheet open={lifts} onClose={() => setLifts(false)} />

      <SpotSheet spot={spot} from={position} onClose={() => setSpot(null)}
        onRoute={map ? (p) => { setSpot(null); void leadTo({ lat: p.lat, lng: p.lng }, p.name || about(p)); } : undefined}
        onShare={(p) => { setSpot(null); app.setSharing({ type: 'text', title: 'שליחת המקום', text: `${[p.name, about(p)].filter(Boolean).join(', ')}\n${googlePlace(p)}` }); }} />

      <Sheet open={!!draft} onClose={() => setDraft(null)} middle>
        <Text style={u.title}>נקודה חדשה</Text>
        <View style={u.chips}>{KINDS.map(([id, name]) => <Chip key={id} label={name} on={kind === id} onPress={() => setKind(id)} />)}</View>
        <TextInput accessibilityLabel="הערה" placeholder="הערה, למשל שעת מפגש" placeholderTextColor={C.soft} value={note} onChangeText={setNote} maxLength={200} onSubmitEditing={savePin} style={u.input} />
        <Button label="שמירה" kind="go" onPress={savePin} />
      </Sheet>

      <Sheet open={!!opened} onClose={() => setOpened(null)}>
        <View style={{ gap: 4 }}>
          <Text style={u.title}>{member ? member.name : kindName((pin ?? theirs)?.kind ?? 'meet')}</Text>
          {!!(pin ?? theirs)?.note && <Text style={s.note}>{(pin ?? theirs)!.note}</Text>}
          <Text style={u.text}>
            {member ? `המיקום נשלח ${ago(member.last?.t ?? 0)} (${when(member.last?.t ?? 0)})` : theirs ? `${theirs.by}, ${when(theirs.t)}` : pin ? when(pin.t) : ''}
          </Text>
          <Text style={away == null ? u.text : s.away}>
            {away == null ? 'לחצו על "איפה אני" במפה כדי לראות מרחק וכיוון.' : `${distance(away)} מכם${away > 20 ? `, לכיוון ${compass(bearing(position!, target!))}` : ''}, בקו ישר`}
          </Text>
        </View>
        {target && map && <Button label="קחו אותי לשם" kind="go" onPress={() => void directions()} />}
        <Actions>
          {target && <Action icon="map" label="פתיחה ב-Google Maps" word="Google Maps" onPress={() => void Linking.openURL(googleMaps(target))} />}
          {target && !member && <Action icon="share" label="שליחה לחבר" onPress={() => { const what = pin ?? theirs!; setOpened(null); app.setSharing({ type: 'text', title: 'שליחת הנקודה', text: [`${kindName(what.kind)}${what.note ? `: ${what.note}` : ''}`, googleMaps(target)].join('\n') }); }} />}
          {pin && friends.group && <Action icon={already ? 'check' : 'friends'} label={already ? 'הנקודה כבר בקבוצה' : `שיתוף עם הקבוצה ${friends.group.name}`} word={already ? 'בקבוצה' : 'לקבוצה'} onPress={() => void sharePin()} disabled={already} />}
          {(pin || theirs?.mine) && <Action icon="trash" label={pin ? 'מחיקה' : 'הסרה מהקבוצה'} word={pin ? 'מחיקה' : 'הסרה'} color={C.red} back="#FBE3E5" onPress={removePin} />}
        </Actions>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#fff' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line },
  info: { flex: 1, alignItems: 'flex-start' },
  name: { fontSize: 18, fontWeight: '700', color: C.ink },
  small: { fontSize: 14, lineHeight: 19, color: C.soft },
  choose: { minHeight: 52, maxWidth: 160, justifyContent: 'center', borderRadius: 12, paddingHorizontal: 12, backgroundColor: C.tint },
  chooseFirst: { backgroundColor: C.blue, maxWidth: 180 },
  chooseText: { fontSize: 16, fontWeight: '700', color: C.ink, textAlign: 'center' },
  map: { flex: 1 },
  empty: { ...StyleSheet.absoluteFill as object, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12, pointerEvents: 'none' },
  // Zoom buttons are on the left, so messages stay at the bottom of the map, above the credit line.
  notes: { position: 'absolute', left: 10, right: 10, bottom: 34, gap: 6, pointerEvents: 'box-none' },
  banner: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: C.ink, borderRadius: 12, paddingHorizontal: 14 },
  bannerText: { flex: 1, fontSize: 16, fontWeight: '600', color: '#fff', paddingVertical: 8 },
  bannerButton: { minHeight: 48, minWidth: 60, alignItems: 'center', justifyContent: 'center' },
  bannerAction: { fontSize: 16, fontWeight: '700', color: '#fff', textDecorationLine: 'underline' },
  round: { position: 'absolute', right: 10, top: 10, gap: 10, pointerEvents: 'box-none' },
  roundOne: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 1, boxShadow: '0 1px 6px #0005' },
  roundWord: { fontSize: 12.5, fontWeight: '700' },
  clear: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'flex-end', pointerEvents: 'box-none' },
  lift: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderBottomWidth: 1, borderColor: C.line, paddingHorizontal: 6 },
  liftName: { flex: 1, alignItems: 'flex-start' },
  bottom: { paddingHorizontal: 12, paddingVertical: 6, gap: 6, borderTopWidth: 1, borderColor: C.line },
  safety: { fontSize: 14, color: C.soft, textAlign: 'center' },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  note: { fontSize: 18, lineHeight: 25, color: C.ink },
  away: { fontSize: 18, fontWeight: '700', color: C.ink },
});
