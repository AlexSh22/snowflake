import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { cloud } from '../cloud';
import * as recorder from '../recorder';
import { Avatar, ask, Button, C, Icon, Sheet, Swatches, u, web, type IconName } from '../ui';
import { TextInput } from 'react-native';
import { googleMaps, useApp, type Tab } from './app';
import { useLastDay } from './day-data';
import { useFriends } from './trip-cloud';

const WIDTH = 312;
/** The side panel. It opens from the right, where a Hebrew page starts. */
export function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const app = useApp();
  const f = useFriends();
  const last = useLastDay();
  const x = useRef(new Animated.Value(WIDTH)).current;
  const [there, setThere] = useState(open);
  const [editing, setEditing] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (open) setThere(true);
    const a = Animated.timing(x, { toValue: open ? 0 : WIDTH, duration: open ? 260 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: !web });
    a.start(({ finished }) => { if (finished && !open) setThere(false); });
    if (!open) return () => a.stop();
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close.current(); return true; });
    return () => { a.stop(); back.remove(); };
  }, [open, x]);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dx > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderMove: (_, g) => x.setValue(Math.max(0, g.dx)),
    onPanResponderRelease: (_, g) => { if (g.dx > 70 || g.vx > 0.5) close.current(); else Animated.spring(x, { toValue: 0, useNativeDriver: !web, bounciness: 0 }).start(); },
  }), [x]);
  if (!there) return null;
  const go = (t: Tab) => { onClose(); app.setTab(t); };
  const row = (label: string, icon: IconName, onPress: () => void, on = false) => (
    <Pressable key={label} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.item, (on || pressed) && { backgroundColor: C.tint }]}>
      <View style={[s.bubble, on && { backgroundColor: C.blue }]}><Icon name={icon} size={22} color={on ? '#fff' : C.blue} /></View>
      <Text style={s.label}>{label}</Text>
    </Pressable>
  );
  const sendPlace = () => {
    onClose();
    void app.run('לא התקבל מיקום', async () => {
      const p = await recorder.here();
      if (!p) return ask('לא התקבל מיקום', 'צאו למקום פתוח, בדקו שהמיקום פועל ומאושר ונסו שוב.');
      app.setSharing({ type: 'text', title: 'שליחת המיקום שלי', text: ['אני כאן:', p.alt != null && `גובה ${Math.round(p.alt)} מ׳`, googleMaps(p)].filter(Boolean).join('\n') });
    });
  };
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 10 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#04142E', opacity: x.interpolate({ inputRange: [0, WIDTH], outputRange: [0.55, 0], extrapolate: 'clamp' }) }]}>
        <Pressable accessibilityLabel="סגירת התפריט" style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <View style={s.side} pointerEvents="box-none">
        <Animated.View testID="drawer" style={[s.panel, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
          <ScrollView contentContainerStyle={{ paddingBottom: 24 }} style={{ direction: 'rtl' }}>
            <View style={s.top}>
              <Avatar name={f.user?.name ?? '?'} color={f.user?.color ?? 7} size={60} />
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <Text numberOfLines={1} style={s.name}>{f.user?.name ?? 'אורחים'}</Text>
                <Text numberOfLines={1} style={s.sub}>{f.group?.name ?? (f.user ? 'עוד לא בטיול משותף' : 'לא מחוברים')}</Text>
              </View>
            </View>
            {cloud.configured && (f.user
              ? <View style={s.pad}><Button label="עריכת הפרופיל" icon="settings" onPress={() => setEditing(true)} /></View>
              : <View style={s.pad}><Button label="הצטרפות לטיול" kind="go" onPress={() => { onClose(); f.setWelcome(true); }} /></View>)}
            {f.groups.length > 1 && (
              <View style={s.section}>
                <Text style={s.title}>הטיולים שלי</Text>
                {f.groups.map((g) => row(g.name, 'friends', () => { f.choose(g.id); go('friends'); }, g.id === f.group?.id))}
              </View>
            )}
            <View style={s.section}>
              <Text style={s.title}>על ההר</Text>
              {row('מזג אוויר', 'weather', () => go('weather'), app.tab === 'weather')}
              {row('שליחת המיקום שלי', 'send', sendPlace)}
              {row('חירום', 'warn', () => go('emergency'), app.tab === 'emergency')}
            </View>
            <View style={s.section}>
              <Text style={s.title}>הטיול</Text>
              {last && row('סיכום היום', 'play', () => { onClose(); app.setStory(last); })}
              {row('רשימת ציוד', 'bag', () => go('packing'), app.tab === 'packing')}
              {row('הגדרות', 'settings', () => go('settings'), app.tab === 'settings')}
            </View>
          </ScrollView>
        </Animated.View>
      </View>
      {editing && f.user && <Profile onClose={() => setEditing(false)} />}
    </View>
  );
}

function Profile({ onClose }: { onClose: () => void }) {
  const f = useFriends();
  const [name, setName] = useState(f.user!.name);
  const [color, setColor] = useState(f.user!.color);
  const ok = !!name.trim() && !name.includes('@');
  const save = async () => { if (await f.act('הפרופיל לא נשמר', () => cloud.setProfile(name.trim(), color))) onClose(); };
  return (
    <Sheet open onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Avatar name={name || '?'} color={color} size={56} /><Text style={u.title}>הפרופיל שלי</Text></View>
      <TextInput accessibilityLabel="השם שלי" value={name} onChangeText={setName} maxLength={40} style={u.input} />
      <Swatches value={color} onChange={setColor} />
      <Button label="שמירה" kind="go" onPress={() => void save()} disabled={!ok} busy={f.loading} />
      <Button label="ביטול" onPress={onClose} />
    </Sheet>
  );
}
const s = StyleSheet.create({
  // Left to right here, so that "from the right" means the same on Android and on the web.
  side: { ...(StyleSheet.absoluteFill as object), direction: 'ltr', alignItems: 'flex-end', overflow: 'hidden' },
  panel: { width: WIDTH, maxWidth: '86%', height: '100%', backgroundColor: '#fff', borderTopLeftRadius: 26, borderBottomLeftRadius: 26, overflow: 'hidden', boxShadow: '-6px 0 26px #0004' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.blue, padding: 18, paddingVertical: 24 },
  name: { fontSize: 21, fontWeight: '800', color: '#fff' }, sub: { fontSize: 15, color: '#DCE9FB' },
  pad: { padding: 14, paddingBottom: 0 }, section: { paddingHorizontal: 10, paddingTop: 16 },
  title: { fontSize: 15, fontWeight: '700', color: C.soft, paddingHorizontal: 8, paddingBottom: 4, alignSelf: 'flex-start' },
  item: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 8 },
  bubble: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#E6F0FB', alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 18, fontWeight: '600', color: C.ink, flexShrink: 1 },
});
