import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { done } from './haptics';
import { Enter, Press } from './motion';
import { Flake } from './Scene';

export const C = { blue: '#0A56C4', red: '#C81B2A', ink: '#0D1C30', soft: '#3E4F66', line: '#CFDCEA', tint: '#DCE7F3' };
export const web = Platform.OS === 'web';
const pad = (n: number) => String(n).padStart(2, '0');
export const when = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()}.${d.getMonth() + 1}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Line icons on a 24 by 24 grid. */
export const ICON = {
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  record: 'M12 3a9 9 0 1 0 .01 0M12 8.5a3.5 3.5 0 1 0 .01 0',
  photo: 'M4 8h4l1.5-2.5h5L16 8h4v11H4zM12 10a3.2 3.2 0 1 0 .01 0',
  friends: 'M9 4a3.5 3.5 0 1 0 .01 0M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.6M18 14.6c2.2.8 3.5 2.6 3.5 5.4',
  more: 'M4 6h16M4 12h16M4 18h16',
  meet: 'M7 21V4h11l-2.5 4 2.5 4H7',
  food: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3v3M12.5 3v3',
  eat: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2.5 1.5-4 4.5-4 9h4',
  bar: 'M4 4h16l-8 9zM12 13v7M8 20h8',
  web: 'M12 3a9 9 0 1 0 .01 0M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
  run: 'M15 3C6 7 17 11 10 19M9 13.5L9.5 20l6-2.5',
  park: 'M8.5 20V4H13a4.5 4.5 0 0 1 0 9H8.5',
  parking: 'M8.5 20V4H13a4.5 4.5 0 0 1 0 9H8.5',
  warn: 'M12 4v10M12 19v.2',
  toilets: 'M2.5 7l2 10L7 10l2.5 7 2-10M21.5 8.5a4 4 0 1 0 0 7',
  aid: 'M12 5v14M5 12h14',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  share: 'M12 15V4M8 7.5L12 4l4 3.5M6 11H5v9h14v-9h-1',
  send: 'M21 3L10 14M21 3l-6.5 18L10 14l-7-3.5z',
  search: 'M10.5 4a6.5 6.5 0 1 0 .01 0M15.5 15.5L20 20',
  download: 'M12 4v11M8 11.5l4 3.5 4-3.5M5 20h14',
  pin: 'M12 21c-5-6-7-8.7-7-12a7 7 0 0 1 14 0c0 3.3-2 6-7 12M12 6.5a2.5 2.5 0 1 0 .01 0',
  here: 'M12 7a5 5 0 1 0 .01 0M12 2v3M12 19v3M2 12h3M19 12h3',
  route: 'M6 16.5a2.5 2.5 0 1 0 .01 0M18 2.5a2.5 2.5 0 1 0 .01 0M8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5',
  phone: 'M6 3h3.5l1.5 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 1.5V18a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M20 3v4.5h-4.5',
  weather: 'M7 16a4 4 0 1 1 .8-7.9A5.5 5.5 0 0 1 18.3 9.5 3.3 3.3 0 0 1 18 16M8 19.5v.2M12 18.5v.2M16 19.5v.2M12 21.5v.2',
  bag: 'M8 8V6a4 4 0 0 1 8 0v2M6 8h12a1 1 0 0 1 1 1v11H5V9a1 1 0 0 1 1-1zM9 13h6',
  settings: 'M4 7h9M17 7h3M15 5a2 2 0 1 0 .01 0M4 17h3M11 17h9M9 15a2 2 0 1 0 .01 0',
  exit: 'M14 4H5v16h9M10 12h11M17.5 8.5L21 12l-3.5 3.5',
  play: 'M7 4.5l12 7.5-12 7.5z',
  pause: 'M8 5v14M16 5v14',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 8.2a1.3 1.3 0 1 0 .01 0',
  chat: 'M4 5h16v11H11l-4.5 4v-4H4z',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  lift: 'M3 6l18-3M12 4.5V9M6 9h12v8a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM6 14.5h12',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
} as const;
export type IconName = keyof typeof ICON;
export function Icon({ name, size = 24, color = C.ink, width = 2 }: { name: IconName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
      <Path d={ICON[name]} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

type Kind = 'plain' | 'go' | 'stop';
/** Common actions look the same everywhere, so their icon follows from what they say. */
const USUAL: [RegExp, IconName][] = [
  [/^(ביטול|לא עכשיו)$/, 'close'], [/^הבנתי/, 'check'], [/^(מחיקה|הסרה)/, 'trash'], [/^חיפוש/, 'search'], [/^(הורדת|בחירת אתר)/, 'download'], [/^(הצגה במפה|נקודה חדשה)/, 'pin'],
  [/^(איפה אני|לפי מיקום|עדכון מיקום)/, 'here'], [/^קחו אותי/, 'route'], [/^גוגל מפות/, 'map'], [/^חיוג/, 'phone'], [/^(עדכון|ניסיון)/, 'refresh'], [/^שליחת/, 'send'],
  [/^שיתוף/, 'share'], [/^צילום/, 'photo'], [/^(שמירה|הנקודה כבר|התמונה כבר)/, 'check'], [/^(הוספה|קבוצה נוספת|טיול נוסף|פתיחת)/, 'plus'], [/^הצטרפות/, 'friends'], [/^(יציאה|עזיבת)/, 'exit'],
  [/^הגדרות/, 'settings'], [/^(מצב הרכבלים|כניסה עם)/, 'link'], [/^ניקוי/, 'close'],
];
export function Button({ label, onPress, kind = 'plain', disabled, busy, icon, color: back }: { label: string; onPress: () => void; kind?: Kind; disabled?: boolean; busy?: boolean; icon?: IconName; color?: string }) {
  const name = icon ?? USUAL.find(([r]) => r.test(label))?.[1];
  const color = kind === 'plain' ? C.ink : '#fff';
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }} disabled={disabled || busy} onPress={onPress} style={[u.button, u[kind], !!back && { backgroundColor: back }]}>
      {busy ? <Flake size={22} color={color} turning /> : !!name && <Icon name={name} size={21} color={color} width={2.3} />}
      <Text style={[u.buttonText, { color }]}>{label}</Text>
    </Press>
  );
}
/** A small action: a round icon with a word or two under it. `label` is what is read aloud, `word` what is shown. */
export function Action({ icon, label, word = label, onPress, disabled, busy, color, back = C.tint }: { icon: IconName; label: string; word?: string; onPress: () => void; disabled?: boolean; busy?: boolean; color?: string; back?: string }) {
  return (
    <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }} disabled={disabled || busy} onPress={onPress} style={u.action}>
      <View style={[u.actionIcon, { backgroundColor: back }]}>{busy ? <Flake size={24} color={color ?? C.ink} turning /> : <Icon name={icon} size={25} color={color ?? C.ink} width={2.2} />}</View>
      <Text style={u.actionText}>{word}</Text>
    </Press>
  );
}
/** Small actions side by side. More than four continue on the next line. */
export const Actions = ({ children }: { children: ReactNode }) => <View style={u.actions}>{children}</View>;

/** A round button with only an icon. Its label is read aloud. */
export function IconButton({ name, label, onPress, color = C.ink, back = '#fff', size = 48 }: { name: IconName; label: string; onPress: () => void; color?: string; back?: string; size?: number }) {
  return <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: back }}><Icon name={name} size={size * 0.52} color={color} width={2.3} /></Press>;
}

export const AVATAR = ['#0A56C4', '#0B6E75', '#1F7A37', '#8A4B00', '#B3261E', '#A3156B', '#6B2FA0', '#334155'];
export const avatarColor = (i: number) => AVATAR[i] ?? AVATAR[0];
export function Avatar({ name, color, size = 44, old }: { name: string; color: number; size?: number; old?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: old ? '#6B7684' : avatarColor(color), borderWidth: 2.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 5px #0004' }}>
      <Text style={{ color: '#fff', fontSize: size * 0.44, fontWeight: '800' }}>{[...name.trim()][0]?.toUpperCase() ?? '?'}</Text>
    </View>
  );
}
export function Swatches({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {AVATAR.map((c, i) => (
        <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`צבע ${i + 1}`} accessibilityState={{ checked: i === value }} aria-checked={i === value} onPress={() => onChange(i)}
          style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: i === value ? C.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>{i === value && <Icon name="check" size={20} color="#fff" width={3} />}</View>
        </Pressable>
      ))}
    </View>
  );
}

/** A tappable row. Its texts take their own width, so Latin names also start on the right. */
export function Item({ title, detail, onPress, disabled }: { title: string; detail?: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={disabled || !onPress} onPress={onPress} style={({ pressed }) => [u.item, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={u.itemTitle}>{title}</Text>
      {!!detail && <Text style={u.itemDetail}>{detail}</Text>}
    </Pressable>
  );
}
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on} onPress={onPress} style={[u.chip, on && u.chipOn]}>
      <Text style={[u.chipText, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

/** React Native Web's own switch draws its knob outside the track in a right-to-left page. */
export function Toggle({ label, on, onChange, color = C.blue }: { label: string; on: boolean; onChange: (on: boolean) => void; color?: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(!on)} style={u.toggle}>
      <View style={[u.track, { backgroundColor: on ? color : '#7B899C', alignItems: on ? 'flex-end' : 'flex-start' }]}><View style={u.knob} /></View>
    </Pressable>
  );
}

/**
 * A window that rises from the bottom. The X, a tap outside, or a swipe down on its top closes it.
 * `middle` is for windows with a text field: the keyboard would cover them at the bottom.
 */
export function Sheet({ open, onClose, children, footer, middle }: { open: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode; middle?: boolean }) {
  // While the sheet fades out it keeps what it showed.
  const shown = useRef(children);
  if (open) shown.current = children;
  const insets = useSafeAreaInsets();
  const drop = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => { if (open) drop.setValue(0); }, [open, drop]);
  const pan = useMemo(() => PanResponder.create({
    // The X is a button of its own and keeps its taps.
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => drop.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => { if (g.dy > 90 || g.vy > 0.8) close.current(); else Animated.spring(drop, { toValue: 0, useNativeDriver: false }).start(); },
    onPanResponderTerminate: () => Animated.spring(drop, { toValue: 0, useNativeDriver: false }).start(),
  }), [drop]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[u.shade, middle ? u.shadeMiddle : { paddingTop: insets.top + 24 }]}>
        <Pressable accessibilityLabel="רקע" accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <Enter from={60} style={[u.sheet, !middle && u.sheetLow]}>
          <Animated.View style={[{ flexShrink: 1 }, !middle && { transform: [{ translateY: drop }] }]}>
            <View style={[u.sheetBody, middle ? { borderRadius: 24 } : { paddingBottom: 18 + insets.bottom }]}>
              <View {...(middle ? null : pan.panHandlers)} style={[u.sheetTop, web && !middle && ({ touchAction: 'none' } as object)]}>
                {!middle && <View style={u.gripRow}><View style={u.grip} /></View>}
                <View style={u.sheetClose}><IconButton name="close" label="סגירה" onPress={onClose} back={C.tint} size={44} /></View>
              </View>
              <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>{shown.current}</ScrollView>
              {!!footer && <View style={{ paddingTop: 12 }}>{footer}</View>}
            </View>
          </Animated.View>
        </Enter>
      </View>
    </Modal>
  );
}

let tell: ((text: string) => void) | null = null;
/** A short sign that something worked. It goes away by itself. */
export const flash = (text: string) => { done(); tell?.(text); };
export function Flash() {
  const [m, setM] = useState<{ text: string; n: number } | null>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => { tell = (text) => setM((x) => ({ text, n: (x?.n ?? 0) + 1 })); return () => { tell = null; }; }, []);
  useEffect(() => { if (!m) return; const id = setTimeout(() => setM(null), 2600); return () => clearTimeout(id); }, [m]);
  return (
    <View accessibilityLiveRegion="polite" style={[u.flashAt, { bottom: insets.bottom + 92 }]}>
      {m && <Enter key={m.n} style={u.flash}><View style={u.flashTick}><Icon name="check" size={18} color="#fff" width={3.2} /></View><Text style={u.flashText}>{m.text}</Text></Enter>}
    </View>
  );
}

type Choice = { label: string; kind?: Kind; onPress?: () => void };
type Question = { title: string; body?: string; choices: Choice[]; extra?: ReactNode };
let show: ((q: Question) => void) | null = null;
/** A dialog that works the same on Android and on the web, where React Native's Alert does nothing. */
export const ask = (title: string, body?: string, choices: Choice[] = [], extra?: ReactNode) => show?.({ title, body, choices, extra });

export function Dialogs() {
  const [q, setQ] = useState<Question | null>(null);
  useEffect(() => { show = setQ; return () => { show = null; }; }, []);
  const close = () => setQ(null);
  return (
    <Sheet open={!!q} onClose={close}>
      {q?.extra}
      <Text style={u.title}>{q?.title}</Text>
      {!!q?.body && <Text style={u.text}>{q.body}</Text>}
      {(q?.choices.length ? q.choices : [{ label: 'הבנתי', kind: 'go' } as Choice]).map((c) => (
        <Button key={c.label} label={c.label} kind={c.kind} onPress={() => { close(); c.onPress?.(); }} />
      ))}
      {!!q?.choices.length && <Button label={q.choices.some((c) => c.kind === 'stop') ? 'ביטול' : 'לא עכשיו'} onPress={close} />}
    </Sheet>
  );
}

// Browsers start a text without Hebrew letters, such as a date, on the left.
const start = web ? { textAlign: 'right' as const } : null;
export const u = StyleSheet.create({
  button: { minHeight: 56, flexDirection: 'row', gap: 9, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  plain: { backgroundColor: C.tint }, go: { backgroundColor: C.blue }, stop: { backgroundColor: C.red },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', rowGap: 10 },
  action: { width: 78, minHeight: 80, alignItems: 'center', gap: 6 },
  actionIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 14, lineHeight: 18, fontWeight: '600', color: C.ink, textAlign: 'center' },
  buttonText: { fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'center', flexShrink: 1 },
  item: { minHeight: 52, justifyContent: 'center', alignItems: 'flex-start', borderBottomWidth: 1, borderColor: C.line, paddingVertical: 8 },
  itemTitle: { fontSize: 17, fontWeight: '700', color: C.ink },
  itemDetail: { fontSize: 14, lineHeight: 20, color: C.soft },
  toggle: { minWidth: 64, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  track: { width: 58, height: 34, borderRadius: 17, padding: 3 },
  knob: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff' },
  shade: { flex: 1, backgroundColor: '#0009', justifyContent: 'flex-end' }, shadeMiddle: { justifyContent: 'center', padding: 16 },
  sheet: { maxHeight: '88%', width: '100%', maxWidth: 480, alignSelf: 'center' }, sheetLow: { maxHeight: '100%', maxWidth: 560 },
  sheetBody: { flexShrink: 1, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingBottom: 18 },
  sheetTop: { height: 56 }, gripRow: { position: 'absolute', left: 0, right: 0, top: 9, alignItems: 'center' }, grip: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#B4C3D4' },
  // The X is on the left, where a Hebrew line ends.
  sheetClose: { alignSelf: 'flex-end', paddingTop: 10 },
  flashAt: { position: 'absolute', left: 16, right: 16, alignItems: 'center', pointerEvents: 'none' },
  flash: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.ink, borderRadius: 28, paddingVertical: 10, paddingHorizontal: 16 },
  flashTick: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#1F7A37', alignItems: 'center', justifyContent: 'center' },
  flashText: { color: '#fff', fontSize: 16, fontWeight: '700', flexShrink: 1 },
  title: { fontSize: 21, fontWeight: '700', color: C.ink, ...start },
  h2: { fontSize: 19, fontWeight: '700', color: C.ink, ...start },
  error: { backgroundColor: '#FFE3E5', color: '#8A0F1B', padding: 12, borderRadius: 10, fontSize: 16, lineHeight: 23 },
  page: { padding: 16, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 16, gap: 12, boxShadow: '0 4px 18px #1B4F8A26' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: '#fff', alignItems: 'center', minHeight: 48, justifyContent: 'center', borderRadius: 24, borderWidth: 1, borderColor: C.soft, paddingHorizontal: 16 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 16, fontWeight: '600', color: C.ink },
  text: { fontSize: 16, lineHeight: 23, color: C.soft, ...start },
  input: { minHeight: 50, borderWidth: 1, borderColor: C.soft, borderRadius: 12, paddingHorizontal: 12, fontSize: 17, color: C.ink, textAlign: 'right' },
});
