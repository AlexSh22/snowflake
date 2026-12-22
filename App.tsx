import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Enter, Pop, useLoop, useMotion } from './src/motion';
import { Flake, HeaderScene, Scene } from './src/Scene';
import { AppProvider, useApp, type Tab } from './src/screens/app';
import { FriendsScreen } from './src/screens/FriendsScreen';
import { MapScreen } from './src/screens/MapScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { PhotoSheet } from './src/screens/PhotoSheet';
import { PhotosScreen } from './src/screens/PhotosScreen';
import { RecordScreen } from './src/screens/RecordScreen';
import { FriendsProvider } from './src/screens/trip-cloud';
import * as store from './src/store';
import { ask, Button, C, Dialogs, Icon, u, web, type IconName } from './src/ui';

if (web) {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'he';
}

const TABS: [Tab, string, IconName][] = [['map', 'מפה', 'map'], ['record', 'הקלטה', 'record'], ['photos', 'תמונות', 'photo'], ['friends', 'חברים', 'friends'], ['more', 'עוד', 'more']];

function LiveDot() {
  const { run } = useMotion();
  const v = useLoop(run, 1600);
  return <Animated.View style={[s.liveDot, { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.35, 1] }) }]} />;
}

function Main() {
  const { tab, setTab, recording } = useApp();
  useEffect(() => {
    if (store.setting<string>('open-tab', '') === 'friends') { store.saveSetting('open-tab', ''); setTab('friends'); }
  }, [setTab]);
  return (
    <>
      <View style={s.head}>
        <HeaderScene />
        <View style={s.brand}>
          <Flake size={28} color="#fff" turning={recording} />
          <Text accessibilityRole="header" style={s.title}>Snowflake</Text>
        </View>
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
              {tab === 'more' && <MoreScreen />}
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
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.blue },
  inner: { flex: 1, backgroundColor: '#fff' },
  fill: { flex: 1 },
  head: { minHeight: 64, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, backgroundColor: C.blue, paddingHorizontal: 16, paddingVertical: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 7 },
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
