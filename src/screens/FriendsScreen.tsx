import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { legs } from '../analyse';
import { cloud } from '../cloud';
import type { Provider } from '../cloud-types';
import { Flake } from '../Scene';
import * as store from '../store';
import { stats } from '../track';
import { ask, Button, C, Chip, Item, Toggle, u, web, when } from '../ui';
import { ago, dayOf, useApp } from './app';
import { shareMessage } from './share';
import { cloudFailed, cloudMessage, useFriends } from './trip-cloud';

function SignIn() {
  const { act, choose, loading } = useFriends();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(() => store.setting('my-name', ''));
  const [joining, setJoining] = useState(true);
  const [code, setCode] = useState('');
  const [trip, setTrip] = useState('');
  const start = () => void act(joining ? 'ההצטרפות נכשלה' : 'פתיחת הטיול נכשלה', async () => {
    store.saveSetting('my-name', name.trim());
    await cloud.enter(name.trim(), 0);
    choose((joining ? await cloud.joinGroup(code.trim()) : await cloud.createGroup(trip.trim())).id);
  });
  const go = (p: Provider) => {
    setBusy(true);
    // On the web the page leaves for the login and comes back to this tab.
    if (web) store.saveSetting('open-tab', 'friends');
    cloud.signIn(p).catch(cloudFailed('הכניסה נכשלה')).finally(() => setBusy(false));
  };
  const ready = !!name.trim() && !name.includes('@') && !!(joining ? code : trip).trim();
  return (
    <>
      <View style={s.welcome}>
        <View style={s.badge}><Flake size={64} color="#fff" turning /></View>
        <Text style={s.big}>גולשים ביחד</Text>
        <Text style={[u.text, { textAlign: 'center' }]}>רואים זה את זה במפה ואוספים את התמונות לאלבום אחד.</Text>
      </View>
      <View style={u.card}>
        <Text style={u.h2}>איך קוראים לכם?</Text>
        <TextInput accessibilityLabel="השם שלכם" placeholder="השם שהחברים יראו" placeholderTextColor={C.soft} value={name} onChangeText={setName} maxLength={40} autoComplete="name" style={u.input} />
        <View style={u.row}>
          <View style={u.half}><Chip label="יש לי קוד" on={joining} onPress={() => setJoining(true)} /></View>
          <View style={u.half}><Chip label="טיול חדש" on={!joining} onPress={() => setJoining(false)} /></View>
        </View>
        {joining
          ? <TextInput key="code" accessibilityLabel="קוד הטיול" placeholder="הקוד שקיבלתם מחבר" placeholderTextColor={C.soft} value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} style={u.input} />
          : <TextInput key="trip" accessibilityLabel="שם הטיול" placeholder="למשל גודאורי 2026" placeholderTextColor={C.soft} value={trip} onChangeText={setTrip} maxLength={60} style={u.input} />}
        <Button label={loading ? 'רגע...' : joining ? 'הצטרפות לטיול' : 'פתיחת הטיול'} kind="go" onPress={start} disabled={busy || loading || !ready} />
        <Text style={u.text}>בלי סיסמה ובלי הרשמה. הכניסה נשמרת במכשיר הזה. שום דבר לא משותף עד שבוחרים לשתף אותו.</Text>
      </View>
      {cloud.providers.length > 0 && (
        <View style={u.card}>
          <Text style={u.h2}>או עם חשבון קיים</Text>
          {cloud.providers.map((p) => <Button key={p} label={p === 'google' ? 'כניסה עם Google' : 'כניסה עם Facebook'} onPress={() => go(p)} disabled={busy || loading} />)}
        </View>
      )}
    </>
  );
}

function AddGroup() {
  const { act, choose, loading } = useFriends();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const create = () => void act('פתיחת הקבוצה נכשלה', async () => { choose((await cloud.createGroup(name.trim())).id); setName(''); });
  const join = () => void act('ההצטרפות נכשלה', async () => { choose((await cloud.joinGroup(code.trim())).id); setCode(''); });
  return (
    <View style={u.card}>
      <Text style={u.h2}>הצטרפות לקבוצה</Text>
      <TextInput accessibilityLabel="קוד קבוצה" placeholder="הקוד שקיבלתם" placeholderTextColor={C.soft} value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} style={u.input} />
      <Button label="הצטרפות" kind="go" onPress={join} disabled={loading || !code.trim()} />
      <Text style={u.h2}>קבוצה חדשה</Text>
      <TextInput accessibilityLabel="שם הקבוצה" placeholder="למשל בנסקו 2027" placeholderTextColor={C.soft} value={name} onChangeText={setName} maxLength={60} style={u.input} />
      <Button label="פתיחת קבוצה" onPress={create} disabled={loading || !name.trim()} />
    </View>
  );
}

function Days() {
  const { group, shared, act, loading } = useFriends();
  const { map, trips } = useApp();
  const days = [...new Set((shared?.days ?? []).map((d) => d.day))].sort().reverse();
  const share = () => {
    const today = dayOf(Date.now());
    const mine = trips.filter((t) => dayOf(t.start) === today).map((t) => store.points(t.id)).filter((p) => p.length > 1);
    if (!mine.length) return ask('אין הקלטה מהיום', 'הקליטו את היום בלשונית "הקלטה" ואז שתפו אותו.');
    const sum = { day: today, km: 0, down: 0, runs: 0 };
    for (const p of mine) {
      const s = stats(p);
      sum.km += s.km;
      sum.down += s.down;
      sum.runs += legs(p, map).filter((l) => l.kind === 'run').length;
    }
    sum.km = Math.round(sum.km * 100) / 100;
    sum.down = Math.round(sum.down);
    void act('שיתוף היום נכשל', () => cloud.shareDay(group!.id, sum));
  };
  const row = (cells: string[], head?: boolean) => (
    <View key={cells.join()} style={s.tr}>
      {cells.map((c, i) => <View key={i} style={i ? s.td : s.who}><Text numberOfLines={1} style={head ? s.th : s.cell}>{c}</Text></View>)}
    </View>
  );
  return (
    <View style={u.card}>
      <Text style={u.h2}>הימים שלנו</Text>
      {days.map((d) => (
        <View key={d}>
          {row([d === dayOf(Date.now()) ? 'היום' : `${Number(d.slice(8))}.${Number(d.slice(5, 7))}`, 'ירידות', 'גובה, מ׳', 'ק״מ'], true)}
          {shared!.days.filter((x) => x.day === d).sort((a, b) => b.down - a.down).map((x) => row([x.by, String(x.runs), String(Math.round(x.down)), x.km.toFixed(1)]))}
        </View>
      ))}
      {!days.length && <Text style={u.text}>עוד לא שותפו ימים.</Text>}
      <Button label="שיתוף היום שלי" onPress={share} disabled={loading} />
      <Text style={u.text}>נשלחים רק מספר הירידות, הגובה והמרחק. לחיצה נוספת מעדכנת את הסיכום.</Text>
    </View>
  );
}

function GroupCards() {
  const { group, shared, sharing, sendError, setLocation, stopSharing, act, loading } = useFriends();
  const app = useApp();
  if (!group) return null;
  const others = shared?.members.filter((m) => !m.me).map((m) => m.name) ?? [];
  const on = sharing === group.id;
  const invite = () =>
    shareMessage(`הצטרפו לטיול "${group.name}" באפליקציית Snowflake.\nהקוד: ${group.code}\nלאנדרואיד: https://github.com/AlexSh22/snowflake/releases/latest/download/snowflake.apk\nבדפדפן: https://alexsh22.github.io/snowflake/`)
      .then((r) => { if (r === 'copied') ask('ההזמנה הועתקה', 'הדביקו אותה בהודעה לחברים.'); })
      .catch(() => ask('השיתוף נכשל', `שלחו לחברים את הקוד ${group.code}`));
  const leave = () =>
    ask(`לעזוב את ${group.name}?`, 'לא תראו יותר את מה ששותף בקבוצה. מה ששמור במכשיר יישאר.', [{
      label: 'עזיבת הקבוצה', kind: 'stop', onPress: () => void act('העזיבה נכשלה', async () => { if (on) await stopSharing(); await cloud.leaveGroup(group.id); }),
    }]);
  return (
    <>
      <View style={u.card}>
        <Text style={u.h2}>{group.name}</Text>
        <Text style={u.text}>קוד ההצטרפות לקבוצה</Text>
        <Text selectable style={s.code}>{group.code}</Text>
        <Button label="שליחת הזמנה" kind="go" onPress={invite} />
      </View>

      <View style={u.card}>
        <View style={s.switchRow}>
          <Text style={[u.h2, { flex: 1 }]}>שיתוף המיקום שלי</Text>
          <Toggle label="שיתוף המיקום שלי" on={on} onChange={setLocation} />
        </View>
        <Text style={u.text}>
          {on
            ? `המיקום נשלח כל עוד האפליקציה פתוחה. רואים אותו: ${others.join(', ') || 'רק מי שיצטרף לקבוצה'}.`
            : `כבוי. אם תפעילו, כל חברי הקבוצה יראו במפה איפה אתם${others.length ? `: ${others.join(', ')}` : ''}. כיבוי מוחק את המיקום מהקבוצה.`}
        </Text>
        {sharing && !on && <Text style={u.text}>המיקום משותף כרגע עם קבוצה אחרת. הפעלה כאן תעביר אותו לקבוצה הזאת.</Text>}
        {!!sendError && <Text style={u.error}>{sendError}</Text>}
      </View>

      <View style={u.card}>
        <Text style={u.h2}>חברים בקבוצה</Text>
        <View>
          {shared?.members.map((m) => (
            <Item key={m.id} title={m.me ? `${m.name} (אתם)` : m.name} detail={m.last ? `מיקום אחרון ${ago(m.last.t)}` : 'לא משתפים מיקום'}
              onPress={m.last && !m.me ? () => app.showOnMap([m.last!]) : undefined} />
          ))}
        </View>
        {!shared && loading && <ActivityIndicator color={C.blue} />}
      </View>

      <Days />

      <View style={u.card}>
        <Text style={u.h2}>תמונות ונקודות משותפות</Text>
        <Text style={u.text}>כדי לשתף, פתחו תמונה בלשונית "תמונות" או נקודה במפה ולחצו על שיתוף עם הקבוצה.</Text>
        {!!shared?.photos.length && (
          <View style={s.grid}>
            {shared.photos.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`תמונה של ${p.by}, ${when(p.t)}`} onPress={() => app.openPhoto({ shared: p })} style={s.tile}>
                <Image source={{ uri: p.url }} style={s.image} resizeMode="cover" />
                <Text numberOfLines={1} style={u.itemDetail}>{p.by}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {!!shared?.pins.length && <View>{shared.pins.map((p) => <Item key={p.id} title={p.note || 'נקודה במפה'} detail={`${p.by}, ${when(p.t)}`} onPress={() => app.showOnMap([p])} />)}</View>}
      </View>

      <Button label="עזיבת הקבוצה" onPress={leave} disabled={loading} />
    </>
  );
}

export function FriendsScreen() {
  const f = useFriends();
  const [adding, setAdding] = useState(false);
  if (!cloud.configured)
    return (
      <ScrollView contentContainerStyle={u.page}>
        <Text style={u.title}>השיתוף עדיין לא מופעל</Text>
        <Text style={u.text}>כאן אפשר יהיה להיכנס עם שם וקוד טיול, ולראות חברים, נקודות ותמונות באותה מפה.</Text>
        <Text style={u.text}>המפה, ההקלטה, התמונות ומסך החירום עובדים כבר עכשיו, בלי כניסה.</Text>
      </ScrollView>
    );
  const signOut = async () => {
    const leave = () => void cloud.signOut().catch(cloudFailed('היציאה נכשלה'));
    try { if (f.sharing) await f.stopSharing(); } catch (e) {
      return ask('המיקום האחרון עדיין שמור בקבוצה', `${cloudMessage(e)} אם תצאו עכשיו הוא יישאר שם עד הכניסה הבאה.`, [{ label: 'יציאה בכל זאת', kind: 'stop', onPress: leave }]);
    }
    if (f.user?.guest)
      return ask('לצאת מהחשבון?', 'נכנסתם עם שם בלבד, ולכן אי אפשר לחזור לאותו משתמש. אפשר להצטרף שוב עם הקוד, אבל לא למחוק את מה ששיתפתם קודם.', [{ label: 'יציאה', kind: 'stop', onPress: leave }]);
    leave();
  };
  return (
    <ScrollView contentContainerStyle={u.page} keyboardShouldPersistTaps="handled">
      {!f.user ? <SignIn /> : (
        <>
          <Text style={u.text}>{`מחוברים בשם ${f.user.name}`}</Text>
          {!!f.error && (
            <>
              <Text accessibilityRole="alert" style={u.error}>{f.error}</Text>
              <Button label="ניסיון נוסף" onPress={() => void f.reload()} disabled={f.loading} />
            </>
          )}
          {f.groups.length > 1 && <View style={u.chips}>{f.groups.map((g) => <Chip key={g.id} label={g.name} on={g.id === f.group?.id} onPress={() => f.choose(g.id)} />)}</View>}
          <GroupCards />
          {f.group && !adding ? <Button label="קבוצה נוספת" onPress={() => setAdding(true)} /> : (!f.loading || f.groups.length > 0 || adding) && <AddGroup />}
          {!f.group && f.loading && <ActivityIndicator color={C.blue} />}
          <Button label="יציאה מהחשבון" onPress={() => void signOut()} />
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  welcome: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  badge: { width: 104, height: 104, borderRadius: 52, backgroundColor: C.blue, borderWidth: 5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 26px #1B4F8A59' },
  big: { fontSize: 30, fontWeight: '800', color: C.ink },
  code: { fontSize: 34, fontWeight: '800', letterSpacing: 4, color: C.ink, textAlign: 'center', backgroundColor: C.tint, borderRadius: 12, paddingVertical: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31%', alignItems: 'flex-start' },
  image: { width: '100%', aspectRatio: 1, borderRadius: 8, backgroundColor: C.tint },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 40, borderBottomWidth: 1, borderColor: C.line, gap: 6 },
  who: { flex: 1.6, alignItems: 'flex-start' },
  td: { flex: 1, alignItems: 'flex-start' },
  th: { fontSize: 14, fontWeight: '700', color: C.soft },
  cell: { fontSize: 16, color: C.ink },
});
