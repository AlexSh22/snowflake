import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export const C = { blue: '#0A56C4', red: '#C81B2A', ink: '#0D1C30', soft: '#4A5C74', line: '#CFDCEA', tint: '#DCE7F3' };
export const web = Platform.OS === 'web';
const pad = (n: number) => String(n).padStart(2, '0');
export const when = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()}.${d.getMonth() + 1}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

type Kind = 'plain' | 'go' | 'stop';
export function Button({ label, onPress, kind = 'plain', disabled }: { label: string; onPress: () => void; kind?: Kind; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [u.button, u[kind], (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[u.buttonText, kind !== 'plain' && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={u.shade}>
        <Pressable accessibilityLabel="סגירה" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={u.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>{children}</ScrollView>
        </View>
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

export const u = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8 },
  plain: { backgroundColor: C.tint }, go: { backgroundColor: C.blue }, stop: { backgroundColor: C.red },
  buttonText: { fontSize: 17, fontWeight: '700', color: C.ink, textAlign: 'center' },
  shade: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: '#fff', borderRadius: 16, padding: 16, maxHeight: '88%', width: '100%', maxWidth: 480, alignSelf: 'center' },
  title: { fontSize: 21, fontWeight: '700', color: C.ink },
  text: { fontSize: 16, lineHeight: 23, color: C.soft },
  input: { minHeight: 50, borderWidth: 1, borderColor: C.soft, borderRadius: 12, paddingHorizontal: 12, fontSize: 17, color: C.ink, textAlign: 'right' },
});
