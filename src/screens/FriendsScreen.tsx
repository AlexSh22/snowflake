import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bars } from '../Charts';
import { cloud } from '../cloud';
import { highlights } from '../day';
import { Flake } from '../Scene';
import { ask, Avatar, avatarColor, Button, C, Chip, Item, Toggle, u, when } from '../ui';
import { ago, dayOf, daySum, useApp } from './app';
import { cloudFailed, cloudMessage, useFriends } from './trip-cloud';

function SignIn() {
  const { setWelcome } = useFriends();
  return (
    <View style={[u.card, { alignItems: 'center' }]}>
      <View style={s.badge}><Flake size={52} color="#fff" turning /></View>
      <Text style={s.big}>גולשים ביחד</Text>
      <Text style={[u.text, { textAlign: 'center' }]}>רואים זה את זה במפה ואוספים את התמונות לאלבום אחד. צריך רק שם וקוד טיול.</Text>
      <View style={{ alignSelf: 'stretch' }}><Button label="הצטרפות או טיול חדש" kind="go" onPress={() => setWelcome(true)} /></View>
    </View>
  );
}

type Measure = 'runs' | 'down' | 'km';
const MEASURES: [Measure, string, (n: number) => string][] = [['runs', 'ירידות', (n) => String(n)], ['down', 'גובה', (n) => `${Math.round(n)} מ׳`], ['km', 'מרחק', (n) => `${n.toFixed(1)} ק״מ`]];
function Days() {
  const { group, shared, act, loading } = useFriends();
  const { map, trips } = useApp();
  const [measure, setMeasure] = useState<Measure>('down');
  const [picked, setPicked] = useState('');
  const days = [...new Set((shared?.days ?? []).map((d) => d.day))].sort().reverse();
  const day = days.includes(picked) ? picked : days[0];
  const share = () => {
    const today = dayOf(Date.now());
    const sum = daySum(trips, today, map);
    if (!sum) return ask('אין הקלטה מהיום', 'הקליטו את היום בלשונית "הקלטה" ואז שתפו אותו.');
    const h = highlights(sum.points, sum.legs);
    void act('שיתוף היום נכשל', () => cloud.shareDay(group!.id, { day: today, km: Math.round(sum.km * 100) / 100, down: Math.round(sum.down), runs: sum.runs, firstLift: h.firstLift, rest: h.rest, top: h.top }));
  };
  const color = (name: string) => avatarColor(shared?.members.find((m) => m.name === name)?.color ?? 7);
  const text = MEASURES.find(([m]) => m === measure)![2];
  return (
    <View style={u.card}>
      <Text style={u.h2}>הימים שלנו</Text>
      {days.length > 0 && (
        <>
          <View style={u.row}>{MEASURES.map(([m, label]) => <View key={m} style={u.half}><Chip label={label} on={m === measure} onPress={() => setMeasure(m)} /></View>)}</View>
          {days.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {days.map((d) => <Chip key={d} label={d === dayOf(Date.now()) ? 'היום' : `${Number(d.slice(8))}.${Number(d.slice(5, 7))}`} on={d === day} onPress={() => setPicked(d)} />)}
            </ScrollView>
          )}
          <Bars id={`${day} ${measure}`} list={shared!.days.filter((x) => x.day === day).sort((a, b) => b[measure] - a[measure]).map((x, i) => ({ id: `${x.by}${i}`, name: x.mine ? `${x.by} (אתם)` : x.by, value: x[measure], text: text(x[measure]), color: color(x.by) }))} />
        </>
      )}
      {!days.length && <Text style={u.text}>עוד לא שותפו ימים.</Text>}
      <Button label="שיתוף היום שלי" onPress={share} busy={loading} />
      <Text style={u.text}>נשלחים מספר הירידות, הגובה, המרחק, שעת הרכבל הראשון ואורך ההפסקה, בשביל הפרסים בסיכום היום. לחיצה נוספת מעדכנת את הסיכום.</Text>
    </View>
  );
}

function GroupCards() {
  const { group, shared, sharing, sendError, setLocation, stopSharing, act, loading } = useFriends();
  const app = useApp();
  if (!group) return null;
  const others = shared?.members.filter((m) => !m.me).map((m) => m.name) ?? [];
  const on = sharing === group.id;
  const invite = () => app.setSharing({
    type: 'text', title: 'הזמנה לטיול',
    text: `הצטרפו לטיול "${group.name}" באפליקציית Snowflake.\nהקוד: ${group.code}\nלאנדרואיד: https://github.com/AlexSh22/snowflake/releases/latest/download/snowflake.apk\nבדפדפן, עם הקוד כבר בפנים: https://alexsh22.github.io/snowflake/#join-${group.code}`,
  });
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
            <View key={m.id} style={s.member}>
              <Avatar name={m.name} color={m.color} />
              <View style={{ flex: 1 }}>
                <Item title={m.me ? `${m.name} (אתם)` : m.name} detail={m.last ? `מיקום אחרון ${ago(m.last.t)}` : 'לא משתפים מיקום'}
                  onPress={m.last && !m.me ? () => app.showOnMap([m.last!]) : undefined} />
              </View>
            </View>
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
            {shared.photos.slice(0, 9).map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`תמונה של ${p.by}, ${when(p.t)}`} onPress={() => app.openPhoto({ shared: p })} style={s.tile}>
                <Image source={{ uri: p.thumb }} style={s.image} resizeMode="cover" />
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
          {!!f.error && (
            <>
              <Text accessibilityRole="alert" style={u.error}>{f.error}</Text>
              <Button label="ניסיון נוסף" onPress={() => void f.reload()} disabled={f.loading} />
            </>
          )}
          {f.groups.length > 1 && <View style={u.chips}>{f.groups.map((g) => <Chip key={g.id} label={g.name} on={g.id === f.group?.id} onPress={() => f.choose(g.id)} />)}</View>}
          <GroupCards />
          {(!!f.group || !f.loading) && <Button label={f.group ? 'טיול נוסף' : 'הצטרפות או טיול חדש'} icon="plus" kind={f.group ? 'plain' : 'go'} onPress={() => f.setWelcome(true)} />}
          {!f.group && f.loading && <ActivityIndicator color={C.blue} />}
          <Button label="יציאה מהחשבון" onPress={() => void signOut()} />
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  member: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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
