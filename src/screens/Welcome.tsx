import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cloud } from '../cloud';
import type { Group, Provider } from '../cloud-types';
import { done } from '../haptics';
import { Enter } from '../motion';
import { Flake, Scene } from '../Scene';
import * as store from '../store';
import { Avatar, Button, C, Chip, Swatches, u, web } from '../ui';
import { useApp } from './app';
import { cloudFailed, cloudMessage, useFriends } from './trip-cloud';

/** A code from an invitation link, #join-CODE. It is used once and removed from the address. */
function invited() {
  if (!web) return '';
  const m = /^#join-([A-Za-z0-9]{6,16})$/.exec(location.hash);
  if (m) history.replaceState(null, '', location.pathname);
  return m?.[1].toUpperCase() ?? '';
}
const code0 = invited();

/** Joining in three steps: who you are, which trip, and whether friends may see where you are. */
export function Welcome() {
  const f = useFriends();
  const { setTab } = useApp();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(() => store.setting('my-name', ''));
  const [color, setColor] = useState(() => store.setting('my-color', Math.floor(Math.random() * 8)));
  const [joining, setJoining] = useState(true);
  const [code, setCode] = useState(code0);
  const [trip, setTrip] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState<Group | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const { known, user, setWelcome, welcome } = f;
  useEffect(() => {
    if (!welcome || user) return;
    let on = true;
    void cloud.providers().then((p) => { if (on) setProviders(p); });
    return () => { on = false; };
  }, [welcome, user]);
  // Opens by itself once, or whenever an invitation link was followed.
  useEffect(() => {
    if (!cloud.configured || !known) return;
    if (code0 && !store.setting('welcomed', false)) return setWelcome(true);
    if (code0 || (!user && !store.setting('welcomed', false))) setWelcome(true);
  }, [known]);
  useEffect(() => { if (welcome) { setStep(user ? 1 : 0); setError(''); setGroup(null); if (user) { setName(user.name); setColor(user.color); } } }, [welcome]);
  if (!cloud.configured || !welcome) return null;

  const close = () => { store.saveSetting('welcomed', true); setWelcome(false); };
  const next = () => {
    if (!name.trim()) return setError('כתבו שם, כדי שהחברים ידעו שזה אתם.');
    if (name.includes('@')) return setError('כתבו שם ולא כתובת מייל.');
    store.saveSetting('my-name', name.trim());
    store.saveSetting('my-color', color);
    setError('');
    setStep(1);
  };
  const enter = async () => {
    const text = (joining ? code : trip).trim();
    if (!text) return setError(joining ? 'כתבו את הקוד שקיבלתם בהזמנה.' : 'כתבו שם לטיול.');
    setBusy(true);
    setError('');
    try {
      if (!f.user) await cloud.enter(name.trim(), color);
      const g = joining ? await cloud.joinGroup(text) : await cloud.createGroup(text);
      f.choose(g.id);
      await f.reload();
      setGroup(g);
      done();
      setStep(2);
    } catch (e) { setError(cloudMessage(e)); } finally { setBusy(false); }
  };
  const finish = (share: boolean) => { close(); setTab('friends'); if (share) f.startSharing(group!.id); };
  const outside = (p: Provider) => {
    setBusy(true);
    if (web) store.saveSetting('open-tab', 'friends');
    cloud.signIn(p).then((r) => { if (r) setStep(1); }).catch(cloudFailed('הכניסה נכשלה')).finally(() => setBusy(false));
  };
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#A6D0F2' }}>
        <Scene />
        <SafeAreaView style={{ flex: 1 }}>
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
              <View style={s.badge}><Flake size={58} color="#fff" turning /></View>
              <Text accessibilityRole="header" style={s.big}>{['גולשים ביחד', 'איזה טיול?', group ? `ברוכים הבאים ל${group.name}` : ''][step]}</Text>
              <View accessibilityLabel={`שלב ${step + 1} מתוך 3`} style={s.dots}>{[0, 1, 2].map((i) => <View key={i} style={[s.dot, i === step && s.dotOn]} />)}</View>
              <Enter key={step} style={[u.card, { width: '100%' }]}>
                {step === 0 && (
                  <>
                    <View style={s.who}>
                      <Avatar name={name || '?'} color={color} size={62} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.label}>איך קוראים לכם?</Text>
                        <TextInput accessibilityLabel="השם שלכם" placeholder="השם שהחברים יראו" placeholderTextColor={C.soft} value={name} onChangeText={(t) => { setName(t); setError(''); }} maxLength={40} autoComplete="name" onSubmitEditing={next} style={[u.input, !!error && s.wrong]} />
                      </View>
                    </View>
                    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
                    <Swatches value={color} onChange={setColor} />
                    <Button label="המשך" kind="go" onPress={next} />
                    <Text style={u.text}>בלי סיסמה ובלי הרשמה. הכניסה נשמרת במכשיר הזה.</Text>
                    {providers.map((p) => <Button key={p} label={p === 'google' ? 'כניסה עם Google' : 'כניסה עם Facebook'} onPress={() => outside(p)} disabled={busy} />)}
                  </>
                )}
                {step === 1 && (
                  <>
                    <View style={u.row}>
                      <View style={u.half}><Chip label="יש לי קוד" on={joining} onPress={() => { setJoining(true); setError(''); }} /></View>
                      <View style={u.half}><Chip label="טיול חדש" on={!joining} onPress={() => { setJoining(false); setError(''); }} /></View>
                    </View>
                    {joining
                      ? <TextInput key="code" accessibilityLabel="קוד הטיול" placeholder="הקוד מההזמנה" placeholderTextColor={C.soft} value={code} onChangeText={(t) => { setCode(t); setError(''); }} autoCapitalize="characters" autoCorrect={false} onSubmitEditing={() => void enter()} style={[u.input, s.code, !!error && s.wrong]} />
                      : <TextInput key="trip" accessibilityLabel="שם הטיול" placeholder="למשל גודאורי 2026" placeholderTextColor={C.soft} value={trip} onChangeText={(t) => { setTrip(t); setError(''); }} maxLength={60} onSubmitEditing={() => void enter()} style={[u.input, !!error && s.wrong]} />}
                    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
                    <Button label={joining ? 'הצטרפות לטיול' : 'פתיחת הטיול'} kind="go" onPress={() => void enter()} busy={busy} />
                  </>
                )}
                {step === 2 && (
                  <>
                    <Text style={u.h2}>שהחברים יראו איפה אתם?</Text>
                    <Text style={u.text}>המיקום נשלח רק כשהאפליקציה פתוחה, ורק לחברי הטיול. אפשר לכבות בכל רגע בלשונית "חברים", וזה מוחק את המיקום.</Text>
                    <Button label="כן, שיראו אותי במפה" icon="here" kind="go" onPress={() => finish(true)} />
                    <Button label="לא עכשיו" onPress={() => finish(false)} />
                  </>
                )}
              </Enter>
              {step < 2 && <Button label="להמשיך בלי טיול משותף" icon="map" onPress={close} disabled={busy} />}
              {step < 2 && <Text style={[u.text, { textAlign: 'center' }]}>המפה, ההקלטה ומסך החירום עובדים גם בלי כניסה.</Text>}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 18, gap: 14, width: '100%', maxWidth: 480, alignSelf: 'center' },
  badge: { width: 100, height: 100, borderRadius: 50, backgroundColor: C.blue, borderWidth: 5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 26px #1B4F8A59' },
  big: { fontSize: 30, fontWeight: '800', color: C.ink, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 8 }, dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#fff' }, dotOn: { width: 28, backgroundColor: C.blue },
  who: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 }, label: { fontSize: 17, fontWeight: '700', color: C.ink, marginBottom: 6 },
  code: { fontSize: 22, fontWeight: '800', letterSpacing: 2 }, wrong: { borderColor: C.red, borderWidth: 2 }, error: { color: '#A3121F', fontSize: 16, fontWeight: '600' },
});
