import * as ImagePicker from 'expo-image-picker';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking } from 'react-native';
import type { SharedPhoto } from '../cloud-types';
import { legs } from '../analyse';
import * as files from '../files';
import type { Focus } from '../MapView';
import * as recorder from '../recorder';
import { newer } from '../maps';
import * as store from '../store';
import { graph, ideas, stopped, type Graph, type Ideas, type MaxLevel } from '../route';
import type { Photo, Place, Point, SkiMap, Trip } from '../types';
import { ask, web } from '../ui';
import type { DayCard } from '../card';
import { stats } from '../track';
import type { Shareable } from './ShareSheet';

export type Tab = 'map' | 'record' | 'photos' | 'friends' | 'weather' | 'packing' | 'settings' | 'emergency';
export type OpenPhoto = { local: Photo } | { shared: SharedPhoto };

const settings = web ? [] : [{ label: 'הגדרות', kind: 'go' as const, onPress: () => void Linking.openSettings() }];
const problems = {
  denied: ['אין הרשאת מיקום', web ? 'אשרו לאתר גישה למיקום בהגדרות הדפדפן.' : 'אשרו גישה למיקום בהגדרות האפליקציה.'],
  approximate: ['המיקום לא מדויק', 'בהגדרות האפליקציה, תחת מיקום, הפעילו "מיקום מדויק".'],
  'gps-off': web ? ['לא התקבל מיקום', 'הפעילו מיקום במכשיר, צאו למקום פתוח ונסו שוב.'] : ['המיקום בטלפון כבוי', 'הפעילו מיקום בטלפון ונסו שוב.'],
} as const;
export const problem = (r: recorder.StartResult) => { if (r !== 'ok') ask(problems[r][0], problems[r][1], r === 'gps-off' ? [] : settings); };
export const failed = (title: string) => (e: unknown) => ask(title, e instanceof Error ? e.message : String(e));

const pad = (n: number) => String(n).padStart(2, '0');
/** The local date, YYYY-MM-DD. */
export const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'לפני שעה' : `לפני ${h} שעות`;
  const d = Math.round(h / 24);
  return d === 1 ? 'לפני יום' : `לפני ${d} ימים`;
}
export const googleMaps = (p: Place) => `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** A place by name, so that Google shows its photos, reviews and hours. */
export const googlePlace = (p: Place & { name: string }) => (p.name ? `https://www.google.com/maps/search/${encodeURIComponent(p.name)}/@${p.lat.toFixed(6)},${p.lng.toFixed(6)},18z` : googleMaps(p));

/** Everything recorded on one local day, across its recordings. Null when there is nothing to show. */
export function daySum(trips: Trip[], day: string, map: SkiMap | null): Pick<DayCard, 'points' | 'legs' | 'km' | 'down' | 'runs'> | null {
  const tracks = trips.filter((t) => dayOf(t.start) === day).sort((a, b) => a.start - b.start).map((t) => store.points(t.id)).filter((p) => p.length > 1);
  if (!tracks.length) return null;
  const sums = tracks.map(stats), parts = tracks.flatMap((p) => legs(p, map));
  return { points: tracks.flat(), legs: parts, km: sums.reduce((n, s) => n + s.km, 0), down: sums.reduce((n, s) => n + s.down, 0), runs: parts.filter((l) => l.kind === 'run').length };
}

/** Where to ski. `t` is set when the place is a person's last position. */
export type Goal = { to: Place; label: string; from: Place; t?: number };
let kept: { map: SkiMap; closed: string[]; graphs: Partial<Record<MaxLevel, Graph>> } | null = null;
/** Building the network takes a moment, so it is kept until the map or the closed lifts change. */
export function graphOf(map: SkiMap, level: MaxLevel, closed: string[]) {
  if (kept?.map !== map || kept.closed !== closed) kept = { map, closed, graphs: {} };
  return (kept.graphs[level] ??= graph(map, level, closed));
}
type Stop = Ideas & { from: Point };
type Closed = { day: string; names: string[] };
const NONE: string[] = [];

function useValue() {
  const [tab, setTab] = useState<Tab>('map');
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState(false);
  const [map, setMap] = useState<SkiMap | null>(() => {
    const m = store.skiMap(), fresh = newer(m);
    if (fresh) store.saveSkiMap(fresh);
    return fresh ?? m;
  });
  const [routeTrip, setRouteTrip] = useState<number | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [photo, openPhoto] = useState<OpenPhoto | null>(null);
  const [sharing, setSharing] = useState<Shareable | null>(null);
  /** The day, YYYY-MM-DD, whose summary or wallpaper is open. */
  const [story, setStory] = useState<string | null>(null);
  const [studio, setStudio] = useState<string | null>(null);
  /** A photo waiting for a tap on the map. */
  const [locating, setLocating] = useState<Photo | null>(null);
  const [replay, setReplay] = useState<number | null>(null);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  const { trips, photos, pins, live } = useMemo(
    () => ({ trips: store.trips(), photos: store.photos(), pins: store.pins(), live: store.openTrip() as Trip | null }), [tick]);
  const recording = !!live && !broken;

  const check = useCallback(() => {
    recorder.interrupted().then(setBroken, () => {});
    refresh();
  }, [refresh]);

  const savePhoto = useCallback(async (from: string) => {
    const t = Date.now();
    const uri = await files.keepPhoto(from, t);
    // Saved before the location is known, so a slow GPS fix never costs the picture.
    const id = store.addPhoto(t, uri);
    refresh();
    const p = await recorder.here().catch(() => null);
    if (p) store.placePhoto(id, p);
    else ask('התמונה נשמרה בלי מיקום', 'לא התקבל מיקום מה-GPS.');
    refresh();
  }, [refresh]);

  useEffect(() => {
    check();
    // Android may close the app while the camera is open; this recovers that picture.
    if (!web)
      ImagePicker.getPendingResultAsync()
        .then((r) => (r && 'assets' in r && r.assets?.[0] ? savePhoto(r.assets[0].uri) : undefined))
        .catch(failed('שמירת התמונה נכשלה'));
    const sub = AppState.addEventListener('change', (a) => { if (a === 'active') check(); });
    return () => sub.remove();
  }, [check, savePhoto]);

  const points = live && recording ? store.lastPoint(live.id) : null;
  const long = !!live && !!points && points.t - live.start > 3 * 3600000;
  useEffect(() => {
    if (!recording) return;
    // A long track takes time to read, so it refreshes less often.
    const id = setInterval(() => AppState.currentState === 'active' && refresh(), long ? 15000 : 3000);
    return () => clearInterval(id);
  }, [recording, refresh, long]);

  const [level, setLevel] = useState<MaxLevel>(() => store.setting<MaxLevel>('level', 'blue'));
  const chooseLevel = (l: MaxLevel) => { setLevel(l); store.saveSetting('level', l); };
  const [goal, setGoal] = useState<Goal | null>(null);
  const goTo = (g: Goal) => { setGoal(g); setTab('map'); };

  // Marks for closed lifts hold for one local day.
  const [marked, setMarked] = useState<Closed>(() => store.setting<Closed>('closed', { day: '', names: NONE }));
  const [today, setToday] = useState(() => dayOf(Date.now()));
  useEffect(() => {
    const id = setInterval(() => setToday(dayOf(Date.now())), 30000);
    return () => clearInterval(id);
  }, []);
  const closed = marked.day === today ? marked.names : NONE;
  const setClosed = (name: string, on: boolean) => {
    const day = dayOf(Date.now());
    const names = marked.day === day ? marked.names.filter((n) => n !== name) : [];
    const next = { day, names: on ? [...names, name] : names };
    setToday(day);
    setMarked(next);
    store.saveSetting('closed', next);
  };

  // Looks for a break in the recording, and suggests something once per break.
  const [stop, setStop] = useState<Stop | null>(null);
  const liveId = recording ? live.id : null;
  const chosen = useRef({ level, closed });
  chosen.current = { level, closed };
  useEffect(() => {
    setStop(null);
    if (liveId == null || !map) return;
    let handled = false;
    const look = () => {
      if (AppState.currentState !== 'active') return;
      const last = store.lastPoint(liveId);
      if (!last) return;
      const track = store.points(liveId);
      if (!stopped(track.slice(-600))) { handled = false; setStop(null); return; }
      if (handled) return;
      handled = true;
      const before = store.trips().filter((t) => t.id !== liveId && dayOf(t.start) === dayOf(Date.now())).map((t) => store.points(t.id));
      const done = [...before, track].flatMap((p) => legs(p, map)).filter((l) => l.kind === 'run').flatMap((l) => l.names);
      const found = ideas(graphOf(map, chosen.current.level, chosen.current.closed), last, done);
      if (found.huts.length || found.runs.length) setStop({ ...found, from: last });
    };
    const id = setInterval(look, 20000);
    return () => clearInterval(id);
  }, [liveId, map]);

  const run = (title: string, job: () => Promise<unknown>) => {
    setBusy(true);
    job().catch(failed(title)).finally(() => { setBusy(false); check(); });
  };
  const camera = () =>
    run('הצילום נכשל', async () => {
      if (!web && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
        return ask('אין הרשאת מצלמה', 'אשרו גישה למצלמה בהגדרות האפליקציה.', settings);
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!r.canceled) await savePhoto(r.assets[0].uri);
    });
  const showOnMap = (points: Place[], trip?: number) => {
    if (trip != null) setRouteTrip(trip);
    if (points.length) setFocus({ points });
    setTab('map');
  };
  const saveMap = (m: SkiMap) => { store.saveSkiMap(m); setFocus(null); setGoal(null); setMap(m); };

  return {
    tab, setTab, tick, refresh, busy, run, broken, recording, trips, photos, pins, live, map, saveMap,
    routeTrip, setRouteTrip, focus, setFocus, photo, openPhoto, camera, showOnMap,
    level, chooseLevel, goal, setGoal, goTo, story, setStory, studio, setStudio, sharing, setSharing, locating, setLocating, replay, setReplay, stop, setStop, closed, setClosed,
  };
}
const Context = createContext<ReturnType<typeof useValue> | null>(null);
export const useApp = () => useContext(Context)!;
export function AppProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useValue()}>{children}</Context.Provider>;
}
