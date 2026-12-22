import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { cloud } from '../cloud';
import type { Group, Shared, User } from '../cloud-types';
import * as recorder from '../recorder';
import * as store from '../store';
import type { Point } from '../types';
import { ask } from '../ui';
import { problem } from './app';

const SEND_EVERY = 30000;
/** What Supabase's free plan stores, for all trips together. */
export const STORAGE = 1024 ** 3;
/** A shared photo with its preview takes about this much. */
const PHOTO = 0.6 * 1024 ** 2;
type Upload = { group: string; id: number };

export function cloudMessage(e: unknown) {
  const m = e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e);
  console.warn('cloud:', m);
  if (m === 'bad-code') return 'לא נמצאה קבוצה עם הקוד הזה. בדקו את הקוד ונסו שוב.';
  const known: Record<string, string> = {
    'not-signed-in': 'הכניסה לחשבון פגה. צאו מהחשבון והיכנסו שוב. המידע במכשיר נשמר.',
    'no-access': 'אין לכם גישה לקבוצה הזאת. ייתכן שיצאתם ממנה ממכשיר אחר.',
    'too-many': 'הגעתם למספר המרבי, או שהיו יותר מדי ניסיונות. נסו שוב מאוחר יותר.',
    'too-big': 'התמונה גדולה מדי לשיתוף. היא נשמרה במכשיר.',
    'no-photo': 'קובץ התמונה לא נמצא במכשיר.',
    'login-failed': 'הכניסה לא הושלמה. נסו שוב.',
  };
  if (known[m]) return known[m];
  if (/^offline$|fetch|network|timeout|timed out|abort/i.test(m)) return 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב. המידע במכשיר נשמר.';
  return 'הפעולה לא הצליחה. נסו שוב. המידע במכשיר נשמר.';
}
export const cloudFailed = (title: string) => (e: unknown) => ask(title, cloudMessage(e));

function useValue() {
  const [user, setUser] = useState<User | null>(null);
  /** False until the saved login has been read. */
  const [known, setKnown] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]);
  const [chosen, setChosen] = useState<string>(() => store.setting('group', ''));
  const [data, setData] = useState<{ group: string; shared: Shared } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  /** The group that sees this phone's position. Never saved, so it is off whenever the app starts. */
  const [sharing, setSharing] = useState<string | null>(null);
  const [sendError, setSendError] = useState('');
  const sharingNow = useRef<string | null>(null);
  sharingNow.current = sharing;

  const group = groups.find((g) => g.id === chosen) ?? groups[0] ?? null;
  const groupId = group?.id ?? null;
  const current = useRef(groupId);
  current.current = groupId;
  const shared = data && data.group === groupId ? data.shared : null;
  const choose = (id: string) => { setChosen(id); store.saveSetting('group', id); };

  // Positions are sent one after another, so "stop sharing" is always the last word.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inOrder = useCallback((job: () => Promise<void>) => {
    const next = queue.current.then(job);
    queue.current = next.catch(() => {});
    return next;
  }, []);

  useEffect(() => {
    if (!cloud.configured) return;
    return cloud.onUser((u) => {
      setUser((old) => (old?.id === u?.id && old?.name === u?.name && old?.color === u?.color ? old : u));
      setKnown(true);
      if (!u) { setGroups([]); setData(null); setSharing(null); setError(''); }
    });
  }, []);

  const loadShared = useCallback(async (id: string) => {
    const s = await cloud.load(id);
    if (current.current !== id) return;
    setData({ group: id, shared: s });
    setError('');
    // Sharing is off on this phone but an old position is still stored, for example after the app was closed.
    if (sharingNow.current !== id && s.members.some((m) => m.me && m.last))
      inOrder(async () => { if (sharingNow.current !== id) await cloud.shareLocation(id, null); }).catch((e) => cloudMessage(e));
  }, [inOrder]);
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setGroups(await cloud.groups());
      if (current.current) await loadShared(current.current);
      setError('');
    } catch (e) {
      setError(cloudMessage(e));
    } finally {
      setLoading(false);
    }
  }, [loadShared]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    void reload();
    const sub = AppState.addEventListener('change', (a) => { if (a === 'active') void reload(); });
    return () => sub.remove();
  }, [userId, reload]);
  useEffect(() => {
    if (!userId || !groupId) return;
    const get = () => { loadShared(groupId).catch((e) => setError(cloudMessage(e))); };
    get();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = cloud.watch(groupId, () => { clearTimeout(timer); timer = setTimeout(get, 800); });
    // Live updates can stop without a word on a weak mountain connection, so look once a minute as well.
    const often = setInterval(() => { if (AppState.currentState === 'active') loadShared(groupId).catch((e) => setError(cloudMessage(e))); }, 60000);
    return () => { clearTimeout(timer); clearInterval(often); stop(); };
  }, [userId, groupId, loadShared]);

  useEffect(() => {
    if (!sharing) return;
    let off = false, stop = () => {}, latest: Point | null = null, sent: Point | null = null, tried = 0;
    const send = () => {
      if (off || !latest || latest === sent || Date.now() - tried < SEND_EVERY) return;
      const p = latest;
      tried = Date.now();
      inOrder(async () => { if (!off) await cloud.shareLocation(sharing, p); })
        .then(() => { sent = p; if (!off) setSendError(''); }, (e) => { if (!off) setSendError(cloudMessage(e)); });
    };
    recorder.follow((p) => { latest = p; send(); }).then((r) => {
      if (off) return r.stop();
      stop = r.stop;
      if (r.result !== 'ok') { setSharing(null); problem(r.result); }
    }, () => { if (!off) { setSharing(null); problem('gps-off'); } });
    const timer = setInterval(send, 5000);
    return () => { off = true; clearInterval(timer); stop(); setSendError(''); };
  }, [sharing, inOrder]);

  /** Stops at once on this phone; the promise is about erasing the stored position. */
  const stopSharing = (id = sharing) => {
    setSharing(null);
    sharingNow.current = null;
    return id ? inOrder(() => cloud.shareLocation(id, null)).then(() => { void reload(); }) : Promise.resolve();
  };
  const setLocation = (on: boolean) => {
    if (on) { setSharing(groupId); return; }
    stopSharing().catch((e) => ask('השיתוף הופסק', `המכשיר כבר לא שולח מיקום, אבל המיקום האחרון עדיין שמור בקבוצה. הוא יימחק כשיהיה חיבור. ${cloudMessage(e)}`));
  };
  // Photos waiting to be shared. The list is saved, so it goes on after a lost connection or a closed app.
  const [toSend, setToSend] = useState<Upload[]>(() => store.setting<Upload[]>('uploads', []));
  const [batch, setBatch] = useState(toSend.length);
  const [stuck, setStuck] = useState(false);
  const [retry, setRetry] = useState(0);
  const waiting = useRef(toSend);
  const working = useRef(false);
  const newest = useRef(data);
  newest.current = data;
  const keep = (list: Upload[]) => { waiting.current = list; setToSend(list); store.saveSetting('uploads', list); };
  useEffect(() => {
    if (!userId || !toSend.length || working.current) return;
    working.current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      let lost = 0;
      try {
        // The last try may have arrived even though the answer did not.
        const done = async (u: Upload, t: number) => {
          if (!retry) return false;
          return (await cloud.load(u.group)).photos.some((p) => p.mine && p.t === t);
        };
        for (let next = waiting.current[0], first = true; next; next = waiting.current[0], first = false) {
          const p = store.photos().find((x) => x.id === next.id);
          try {
            if (p && !(first && (await done(next, p.t)))) await cloud.sharePhoto(next.group, p);
          } catch (e) {
            const m = e instanceof Error ? e.message : '';
            if (m === 'offline' || m === 'not-signed-in') throw e;
            console.warn('upload:', m);
            lost++;
          }
          setStuck(false);
          keep(waiting.current.slice(1));
        }
        setBatch(0);
        if (lost) ask(lost === 1 ? 'תמונה אחת לא שותפה' : `${lost} תמונות לא שותפו`, 'הן נשארו במכשיר. אפשר לפתוח אותן ולנסות לשתף שוב.');
        void reload();
      } catch {
        setStuck(true);
        timer = setTimeout(() => setRetry((n) => n + 1), 20000);
      } finally { working.current = false; }
    })();
    return () => { if (!working.current) clearTimeout(timer); };
  }, [userId, toSend.length > 0, retry, reload]);
  /** Queues photos of this phone for a trip, skipping those that are already there. Returns how many were added. */
  const upload = async (to: Group, ids: number[]) => {
    const there = newest.current?.group === to.id ? newest.current.shared.photos : [];
    const all = store.photos();
    const fresh = ids.filter((id) => {
      const p = all.find((x) => x.id === id);
      return p && !there.some((x) => x.mine && x.t === p.t) && !waiting.current.some((u) => u.id === id && u.group === to.id);
    });
    if (!fresh.length) return 0;
    const used = await cloud.storageUsed().catch(() => 0);
    if (used + fresh.length * PHOTO > STORAGE * 0.98) { ask('אין מספיק מקום באלבום', 'האחסון המשותף כמעט מלא. מחקו תמונות מהאלבום או מטיולים ישנים ונסו שוב. התמונות נשארו במכשיר.'); return 0; }
    keep([...waiting.current, ...fresh.map((id) => ({ group: to.id, id }))]);
    setBatch(waiting.current.length);
    return fresh.length;
  };
  const cancelUploads = () => { keep([]); setBatch(0); setStuck(false); };

  const startSharing = (id: string) => setSharing(id);
  /** Runs a change in the cloud, then loads the result. */
  const act = async (title: string, job: () => Promise<unknown>) => {
    setLoading(true);
    try { await job(); await reload(); return true; } catch (e) { cloudFailed(title)(e); return false; } finally { setLoading(false); }
  };

  return { user, known, welcome, setWelcome, startSharing, upload, cancelUploads, uploads: { left: toSend.length, all: Math.max(batch, toSend.length), stuck }, groups, group, choose, shared, error, loading, sharing, sendError, setLocation, stopSharing, reload, act };
}
const Context = createContext<ReturnType<typeof useValue> | null>(null);
export const useFriends = () => useContext(Context)!;
export function FriendsProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useValue()}>{children}</Context.Provider>;
}
