import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Enter, Press } from './motion';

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
export function Button({ label, onPress, kind = 'plain', disabled }: { label: string; onPress: () => void; kind?: Kind; disabled?: boolean }) {
  return (
    <Press accessibilityRole="button" disabled={disabled} onPress={onPress} style={[u.button, u[kind]]}>
      <Text style={[u.buttonText, kind !== 'plain' && { color: '#fff' }]}>{label}</Text>
    </Press>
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

export function Sheet({ open, onClose, children, footer }: { open: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  // While the sheet fades out it keeps what it showed.
  const shown = useRef(children);
  if (open) shown.current = children;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={u.shade}>
        <Pressable accessibilityLabel="סגירה" style={StyleSheet.absoluteFill} onPress={onClose} />
        <Enter from={28} style={u.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>{shown.current}</ScrollView>
          {!!footer && <View style={{ paddingTop: 12 }}>{footer}</View>}
        </Enter>
      </View>
    </Modal>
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
      {[...(q?.choices ?? []), { label: 'סגירה' } as Choice].map((c) => (
        <Button key={c.label} label={c.label} kind={c.kind} onPress={() => { close(); c.onPress?.(); }} />
      ))}
    </Sheet>
  );
}

// Browsers start a text without Hebrew letters, such as a date, on the left.
const start = web ? { textAlign: 'right' as const } : null;
export const u = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  plain: { backgroundColor: C.tint }, go: { backgroundColor: C.blue, boxShadow: '0 3px 10px #0A56C44D' }, stop: { backgroundColor: C.red, boxShadow: '0 3px 10px #C81B2A40' },
  buttonText: { fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'center' },
  item: { minHeight: 52, justifyContent: 'center', alignItems: 'flex-start', borderBottomWidth: 1, borderColor: C.line, paddingVertical: 8 },
  itemTitle: { fontSize: 17, fontWeight: '700', color: C.ink },
  itemDetail: { fontSize: 14, lineHeight: 20, color: C.soft },
  toggle: { minWidth: 64, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  track: { width: 58, height: 34, borderRadius: 17, padding: 3 },
  knob: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff' },
  shade: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: '#fff', borderRadius: 24, padding: 18, maxHeight: '88%', width: '100%', maxWidth: 480, alignSelf: 'center' },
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
