import { useMemo, useState } from 'react';
import { Animated, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { legs } from '../analyse';
import * as files from '../files';
import { Press, useLoop, useMotion } from '../motion';
import * as recorder from '../recorder';
import * as store from '../store';
import { gpx, stats } from '../track';
import { TrackLine } from '../TrackLine';
import { ask, Button, C, Chip, u, web, when } from '../ui';
import { dayOf, problem, useApp } from './app';
import { StopCard } from './StopCard';

function Figure({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <View style={s.figure}>
      <Text style={s.value}>{value}<Text style={s.unit}> {unit}</Text></Text>
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

function Ring({ delay }: { delay: number }) {
  const { run } = useMotion();
  const v = useLoop(run, 2600, delay);
  return <Animated.View style={[s.ring, { opacity: v.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }] }]} />;
}
function RecordButton({ live, disabled, onPress }: { live: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <View style={s.hero}>
      {live && <><Ring delay={0} /><Ring delay={1300} /></>}
      <Press accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.round, { backgroundColor: live ? C.red : C.blue }]}>
        <View style={live ? s.stopMark : s.startMark} />
        <Text style={s.roundText}>{live ? 'סיום הקלטה' : 'התחלת הקלטה'}</Text>
      </Press>
    </View>
  );
}

export function RecordScreen() {
  const { tick, trips, live, broken, busy, run, refresh, map, showOnMap, routeTrip, setRouteTrip } = useApp();
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const trip = trips.find((t) => t.id === picked) ?? trips[0];
  const now = !!trip && trip.id === live?.id;
  const points = useMemo(() => (trip ? store.points(trip.id) : []), [trip?.id, now, now ? tick : 0]);
  const sum = useMemo(() => stats(points), [points]);
  // Splitting a long track into runs is slow, so during a recording it happens once a minute.
  const minute = now ? Math.floor(Date.now() / 60000) : 0;
  const parts = useMemo(() => legs(points, map), [trip?.id, now, minute, map]);
  const runs = parts.filter((l) => l.kind === 'run').length;
  const last = points[points.length - 1];
  const listed = [...parts].reverse();

  const toggle = () =>
    run('ההקלטה נכשלה', async () => {
      if (live) return recorder.stop();
      const r = await recorder.start();
      setPicked(null);
      problem(r);
    });
  const share = () => run('השיתוף נכשל', () => files.shareText(`snowflake-${trip.id}.gpx`, gpx(points), 'application/gpx+xml'));
  const remove = () =>
    ask('למחוק את ההקלטה?', 'אי אפשר לשחזר אותה.', [{
      label: 'מחיקה', kind: 'stop', onPress: () => {
        store.deleteTrip(trip.id);
        if (routeTrip === trip.id) setRouteTrip(null);
        setPicked(null);
        refresh();
      },
    }]);

  return (
    <ScrollView contentContainerStyle={u.page}>
      {broken && (
        <Text style={u.error}>
          {web ? 'הדף נסגר או נטען מחדש וההקלטה נעצרה. סיימו אותה והתחילו מחדש.' : 'Android עצר את ההקלטה. סיימו אותה, הגדירו את הסוללה ל"ללא הגבלה" והתחילו מחדש.'}
        </Text>
      )}
      <RecordButton live={!!live} onPress={toggle} disabled={busy} />
      <StopCard />
      {web && <Text style={u.text}>בדפדפן ההקלטה עובדת רק כשהדף הזה פתוח והמסך דולק. להקלטה עם מסך נעול השתמשו באפליקציית Android.</Text>}

      {trips.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {trips.map((t) => <Chip key={t.id} label={when(t.start)} on={t.id === trip?.id} onPress={() => { setPicked(t.id); setAll(false); }} />)}
        </ScrollView>
      )}

      {trip ? (
        <>
          <View style={u.card}>
            <Text style={u.h2}>{now ? 'ההקלטה הנוכחית' : `הקלטה מ-${when(trip.start)}`}</Text>
            {points.length > 1 && <TrackLine points={points} />}
            <View style={s.figures}>
              <Figure value={sum.km.toFixed(2)} unit="ק״מ" label="מרחק" />
              <Figure value={String(Math.round(sum.down))} unit="מ׳" label="ירידה מצטברת" />
              <Figure value={String(Math.round(sum.top))} unit="קמ״ש" label="מהירות שיא" />
              <Figure value={String(Math.round(sum.minutes))} unit="דק׳" label="זמן" />
              <Figure value={String(points.length)} unit="" label="נקודות GPS" />
              <Figure value={String(Math.round(sum.gap))} unit="שנ׳" label="ההפסקה הארוכה" />
            </View>
            <Text style={u.text}>
              {points.length < 2 ? (now ? 'ממתין ל-GPS. צאו למקום פתוח.' : 'לא נקלטו נקודות GPS בהקלטה הזאת.') : sum.gap > 60 ? (web ? 'היו הפסקות בהקלטה.' : 'היו הפסקות בהקלטה. בדקו את הגדרת הסוללה.') : 'ההקלטה רציפה.'}
              {last?.acc != null ? ` דיוק אחרון: ${Math.round(last.acc)} מ׳.` : ''}
            </Text>
            <Button label="הצגה במפה" onPress={() => showOnMap(points, trip.id)} disabled={points.length < 2} />
            {!now && (
              <View style={u.row}>
                <View style={u.half}><Button label="שיתוף GPX" onPress={share} disabled={busy || points.length < 2} /></View>
                <View style={u.half}><Button label="מחיקה" onPress={remove} disabled={busy} /></View>
              </View>
            )}
          </View>

          <View style={u.card}>
            <Text style={u.h2}>{dayOf(trip.start) === dayOf(Date.now()) ? 'המסלולים של היום' : 'המסלולים בהקלטה'}</Text>
            {parts.length ? (
              <>
                <Text style={u.text}>{runs === 1 ? 'ירידה אחת' : `${runs} ירידות`}</Text>
                <View>
                  {listed.slice(0, all ? undefined : 8).map((l) => (
                    <View key={l.from} style={s.leg}>
                      <View style={[s.bar, { backgroundColor: l.kind === 'run' ? C.blue : '#4B5563' }]} />
                      <View style={s.legText}>
                        <Text style={u.itemTitle}>{l.names.join(', ') || (l.kind === 'run' ? 'ירידה' : 'עלייה')}</Text>
                        <Text style={u.itemDetail}>{`${l.kind === 'run' ? 'ירידה' : 'רכבל'} של ${Math.round(l.metres)} מ׳, ${l.km.toFixed(1)} ק״מ, ${when(l.from).split(', ')[1]}`}</Text>
                      </View>
                    </View>
                  ))}
                </View>
                {!all && listed.length > 8 && <Button label={`הצגת כל ה-${listed.length}`} onPress={() => setAll(true)} />}
              </>
            ) : (
              <Text style={u.text}>כאן יופיעו ירידות ורכבלים של 40 מטר גובה לפחות. {now ? 'הרשימה מתעדכנת פעם בדקה.' : ''}</Text>
            )}
          </View>
        </>
      ) : (
        <Text style={u.text}>התחילו הקלטה בתחילת היום. בסופו יופיעו כאן המרחק, הירידה המצטברת והמסלולים.</Text>
      )}

      {!web && (
        <>
          <Button label="הגדרות סוללה והרשאות" onPress={() => void Linking.openSettings()} />
          <Text style={u.text}>בחרו סוללה ואז "ללא הגבלה", כדי ש-Android לא יעצור את ההקלטה.</Text>
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  hero: { height: 236, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 164, height: 164, borderRadius: 82, backgroundColor: C.red },
  round: { width: 164, height: 164, borderRadius: 82, borderWidth: 6, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 8px 26px #1B4F8A59' },
  roundText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  startMark: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff' },
  stopMark: { width: 28, height: 28, borderRadius: 6, backgroundColor: '#fff' },
  figures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  figure: { width: '33.3%', alignItems: 'flex-start' },
  value: { fontSize: 23, fontWeight: '800', color: C.ink },
  unit: { fontSize: 14, fontWeight: '500' },
  label: { fontSize: 14, color: C.soft },
  leg: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line },
  bar: { width: 5, borderRadius: 3 },
  legText: { flex: 1, alignItems: 'flex-start' },
});
