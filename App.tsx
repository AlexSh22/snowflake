import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, BackHandler, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Enter, Pop, useLoop, useMotion } from './src/motion';
import { Flake, HeaderScene, Scene } from './src/Scene';
import { AppProvider, useApp, type Tab } from './src/screens/app';
import { FriendsScreen } from './src/screens/FriendsScreen';
import { MapScreen } from './src/screens/MapScreen';
import { Drawer } from './src/screens/Drawer';
import { EmergencyScreen, PackingScreen, SettingsScreen, WeatherScreen } from './src/screens/MoreScreen';
import { Replay } from './src/screens/Replay';
import { Story } from './src/screens/Story';
import { Studio } from './src/screens/Studio';
import { ShareSheet } from './src/screens/ShareSheet';
import { Welcome } from './src/screens/Welcome';
import { PhotoSheet } from './src/screens/PhotoSheet';
import { PhotosScreen } from './src/screens/PhotosScreen';
import { RecordScreen } from './src/screens/RecordScreen';
import { FriendsProvider } from './src/screens/trip-cloud';
import * as store from './src/store';
import { ask, Button, C, Dialogs, Flash, Icon, IconButton, u, web, type IconName } from './src/ui';

if (web) {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'he';
}

const TABS: [Tab, string, IconName][] = [['map', 'מפה', 'map'], ['record', 'הקלטה', 'record'], ['photos', 'תמונות', 'photo'], ['friends', 'חברים', 'friends']];

function LiveDot() {
  const { run } = useMotion();
  const v = useLoop(run, 1600);
  return <Animated.View style={[s.liveDot, { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.35, 1] }) }]} />;
}

function Main() {
  const { tab, setTab, recording } = useApp();
  const [menu, setMenu] = useState(false);
  // Android's back button returns to the map before it closes the app.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { if (tab === 'map') return false; setTab('map'); return true; });
    return () => back.remove();
  }, [tab, setTab]);
  const swipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dx < -18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderGrant: () => setMenu(true),
  }), []);
  useEffect(() => {
    if (store.setting<string>('open-tab', '') === 'friends') { store.saveSetting('open-tab', ''); setTab('friends'); }
  }, [setTab]);
  return (
    <>
      <View style={s.head} {...swipe.panHandlers}>
        <HeaderScene />
        <View style={s.brand}>
          <IconButton name="more" label="תפריט" onPress={() => setMenu(true)} color="#fff" back="#FFFFFF26" />
          <Flake size={28} color="#fff" turning={recording} />
          <Text accessibilityRole="header" style={s.title}>Snowflake</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="חירום" onPress={() => setTab('emergency')} style={({ pressed }) => [s.sos, pressed && { opacity: 0.8 }]}>
          <Icon name="aid" size={18} color="#fff" width={3.4} /><Text style={s.sosText}>חירום</Text>
        </Pressable>
        {recording && (
          <View style={s.live}>
            <LiveDot />
            <Text style={s.liveText}>{web ? 'מקליט. השאירו את הדף פתוח.' : 'מקליט. אפשר לנעול את המסך.'}</Text>
          </View>
        )}
      </View>
      <View style={s.body}>
        {/* The map stays loaded so that it keeps its position between tabs. */}
        <View style={[s.fill, tab !== 'map' && { display: 'none' }]}><MapScreen visible={tab === 'map'} /></View>
        {tab !== 'map' && (
          <>
            <Scene />
            <Enter key={tab} style={s.fill}>
              {tab === 'record' && <RecordScreen />}
              {tab === 'photos' && <PhotosScreen />}
              {tab === 'friends' && <FriendsScreen />}
              {tab === 'weather' && <WeatherScreen />}
              {tab === 'packing' && <PackingScreen />}
              {tab === 'settings' && <SettingsScreen />}
              {tab === 'emergency' && <EmergencyScreen />}
            </Enter>
          </>
        )}
      </View>
      <View accessibilityRole="tablist" style={s.tabs}>
        {TABS.map(([id, label, icon]) => {
          const on = tab === id;
          return (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} onPress={() => setTab(id)} style={s.tab}>
              <Pop on={on}><View style={[s.tabIcon, on && s.tabIconOn]}><Icon name={icon} color={on ? '#fff' : C.soft} /></View></Pop>
              <Text numberOfLines={1} style={[s.tabText, on && { color: C.blue }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <PhotoSheet />
      <Story />
      <Studio />
      <ShareSheet />
      <Replay />
      <Drawer open={menu} onClose={() => setMenu(false)} />
      <Welcome />
    </>
  );
}

function Start() {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const load = useCallback(() => {
    setState('loading');
    store.ready().then(() => setState('ready'), (e) => { console.warn('storage:', e); setState('failed'); });
  }, []);
  useEffect(() => {
    load();
    // Only the web version saves in the background, so only it reports failures this way.
    (store as { onSaveError?: (f: () => void) => void }).onSaveError?.(() =>
      ask('השמירה בדפדפן נכשלה', 'ייתכן שנגמר המקום הפנוי. השינוי האחרון עלול להיעלם כשהדף ייסגר.'));
  }, [load]);
  if (state === 'ready') return <AppProvider><FriendsProvider><Main /></FriendsProvider></AppProvider>;
  return (
    <View style={s.start}>
      {state === 'loading' ? <View style={{ alignItems: 'center' }}><Flake size={72} color={C.blue} turning /></View> : (
        <>
          <Text style={u.title}>הנתונים לא נפתחו</Text>
          <Text style={u.text}>{web ? 'הדפדפן לא מאפשר לאתר לשמור נתונים. זה קורה בדרך כלל בחלון פרטי. פתחו את הדף בחלון רגיל ונסו שוב.' : 'סגרו את האפליקציה ופתחו אותה שוב.'}</Text>
          <Button label="ניסיון נוסף" kind="go" onPress={load} />
        </>
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView edges={['top', 'left', 'right']} style={s.page}>
        <StatusBar style="light" />
        <SafeAreaView edges={['bottom']} style={s.inner}><Start /></SafeAreaView>
      </SafeAreaView>
      <Dialogs />
      <Flash />
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.blue },
  inner: { flex: 1, backgroundColor: '#fff' },
  fill: { flex: 1 },
  head: { minHeight: 64, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, backgroundColor: C.blue, paddingHorizontal: 16, paddingVertical: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sos: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.red, borderRadius: 22, paddingHorizontal: 14, borderWidth: 2, borderColor: '#fff' },
  sosText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  title: { color: '#fff', fontSize: 24, fontWeight: '800' },
  live: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: C.red, borderWidth: 1.5, borderColor: '#fff' },
  liveText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  body: { flex: 1, backgroundColor: '#fff' },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', boxShadow: '0 -3px 14px #1B4F8A26' },
  tab: { flex: 1, minHeight: 66, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabIcon: { width: 52, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tabIconOn: { backgroundColor: C.blue },
  tabText: { fontSize: 14, fontWeight: '700', color: C.soft },
  start: { flex: 1, justifyContent: 'center', padding: 24, gap: 14 },
});
