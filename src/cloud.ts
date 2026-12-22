import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cleanName, imageType, loginCode, switchedOn, toError } from './cloud-errors';
import { PROJECT } from './cloud-config';
import * as phone from './cloud-platform';
import type { Cloud, Group, Shared, User } from './cloud-types';
import type { PinKind } from './types';

// Expo replaces these two while building, so they have to be written out in full.
const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL || PROJECT.url;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY || PROJECT.key;
const configured = !!URL_ && !!KEY;

const SESSION = 'snowflake-auth';
const BUCKET = 'photos';

let client: SupabaseClient | null = null;
/** Created on first use, so a build without settings never makes one. */
function db(): SupabaseClient {
  if (!configured) throw new Error('not-configured');
  if (client) return client;
  phone.prepare();
  const c = createClient(URL_, KEY, {
    auth: { flowType: 'pkce', storage: phone.storage, storageKey: SESSION, persistSession: true, autoRefreshToken: true, detectSessionInUrl: phone.web },
  });
  client = c;
  if (phone.web) {
    // A refused login comes back as ?error=...; a used one is cleaned by the library.
    void c.auth.initialize().then(() => {
      if (/[?&#]error=/.test(location.search + location.hash)) history.replaceState(null, '', phone.redirect());
    });
  } else {
    phone.onActive((on) => void (on ? c.auth.startAutoRefresh() : c.auth.stopAutoRefresh()));
    void phone.startLink().then(async (url) => {
      if (url?.startsWith(phone.redirect())) await finish(url);
    }).catch(() => {});
  }
  return c;
}

async function finish(url: string) {
  const code = loginCode(url, phone.redirect());
  if (!code) return false;
  check(await db().auth.exchangeCodeForSession(code));
  return true;
}

/** Unwraps a Supabase answer, turning its error into one of our codes. */
function check<R extends { data: unknown; error: unknown }>(r: R): Extract<R, { error: null }>['data'] {
  if (r.error) throw toError(r.error);
  return r.data as Extract<R, { error: null }>['data'];
}
/** Everything the app calls goes through here, so it only ever rejects with a short code. */
const safe = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
  try {
    return await f(...a);
  } catch (e) {
    throw toError(e);
  }
};

type AuthUser = { id: string; is_anonymous?: boolean; user_metadata?: Record<string, unknown> };
const toUser = (u: AuthUser): User => ({ id: u.id, name: cleanName(u.user_metadata), color: Number(u.user_metadata?.color) || 0, guest: !!u.is_anonymous });
/** The saved login. Without a network an old one can't be renewed, but the person is still signed in. */
async function saved(): Promise<User | null> {
  try {
    const s = JSON.parse((await phone.storage.getItem(SESSION)) ?? 'null') as { user?: AuthUser } | null;
    return s?.user?.id ? toUser(s.user) : null;
  } catch {
    return null;
  }
}
async function myId() {
  const { session } = check(await db().auth.getSession());
  if (session) return session.user.id;
  throw new Error((await saved()) ? 'offline' : 'not-signed-in');
}

const HOUR = 3600;
const links = new Map<string, { url: string; until: number }>();
/** Keeps a photo's address while it is valid, so the picture isn't downloaded again on every change. */
async function photoLinks(paths: string[]) {
  const now = Date.now();
  const missing = paths.filter((p) => (links.get(p)?.until ?? 0) < now);
  if (missing.length) {
    for (const r of check(await db().storage.from(BUCKET).createSignedUrls(missing, HOUR)) ?? [])
      if (r.path && r.signedUrl) links.set(r.path, { url: r.signedUrl, until: now + (HOUR - 600) * 1000 });
  }
  return (p: string) => links.get(p)?.url;
}

async function removeFiles(paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) check(await db().storage.from(BUCKET).remove(paths.slice(i, i + 100)));
  for (const p of paths) links.delete(p);
}

/** Position updates run one after another, so "stop sharing" can't be overtaken by an older point. */
let line: Promise<unknown> = Promise.resolve();
const inLine = <T>(f: () => Promise<T>) => {
  const next = line.then(f, f);
  line = next.catch(() => {});
  return next;
};

type Named = { user_id: string; profiles: { name: string; color: number } | null };
type Row<T> = T & Named;
const NAME = 'user_id, profiles(name, color)';

export const cloud: Cloud = {
  configured,

  onUser(f) {
    if (!configured) {
      f(null);
      return () => {};
    }
    let turn = 0;
    let last: string | undefined;
    const tell = (u: User | null) => {
      const key = JSON.stringify(u);
      if (key !== last) f(u);
      last = key;
    };
    const { data } = db().auth.onAuthStateChange((event, session) => {
      const mine = ++turn;
      if (session) tell(toUser(session.user));
      else if (event === 'INITIAL_SESSION') void saved().then((u) => { if (mine === turn) tell(u); });
      else tell(null);
    });
    return () => {
      turn = -1;
      data.subscription.unsubscribe();
    };
  },

  async providers() {
    if (!configured) return [];
    try {
      const r = await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } });
      return r.ok ? switchedOn(await r.json()) : [];
    } catch {
      return [];
    }
  },
  enter: safe(async (name, color) => {
    check(await db().auth.signInAnonymously({ options: { data: { name, color } } }));
  }),
  setProfile: safe(async (name, color) => {
    await myId();
    check(await db().rpc('set_profile', { new_name: name, new_color: color }));
    // The login keeps a copy, so the name is known without a network. An outside account's own name comes first there.
    check(await db().auth.updateUser({ data: { name, full_name: name, color } }));
  }),

  signIn: safe(async (provider) => {
    const back = phone.redirect();
    const { url } = check(await db().auth.signInWithOAuth({ provider, options: { redirectTo: back, skipBrowserRedirect: !phone.web } }));
    if (phone.web) return true;
    if (!url?.startsWith('https://')) throw new Error('login-failed');
    const answer = await phone.openLogin(url, back);
    return answer ? finish(answer) : false;
  }),

  signOut: safe(async () => {
    // Don't leave a position behind on the friends' maps.
    await inLine(async () => db().from('positions').delete().eq('user_id', await myId())).catch(() => {});
    links.clear();
    const { error } = await db().auth.signOut({ scope: 'local' });
    if (error) throw error;
  }),

  groups: safe(async () => {
    await myId();
    return check(await db().from('groups').select('id, name, code').order('created_at', { ascending: false })) as Group[];
  }),
  createGroup: safe(async (name) => {
    await myId();
    return check(await db().rpc('create_group', { group_name: name })) as Group;
  }),
  joinGroup: safe(async (code) => {
    await myId();
    return check(await db().rpc('join_group', { group_code: code })) as Group;
  }),
  leaveGroup: safe(async (id) => {
    const me = await myId();
    const others = check(await db().from('group_members').select('user_id').eq('group_id', id).neq('user_id', me).limit(1));
    if (!others?.length) {
      // The trip disappears with its last member, so its files have to go first.
      for (let i = 0; ; i += 100) {
        const rows = check(await db().from('photos').select('path').eq('group_id', id).order('id').range(i, i + 99));
        await removeFiles(rows.map((r) => r.path as string));
        if (rows.length < 100) break;
      }
    }
    await inLine(async () => check(await db().rpc('leave_group', { target: id })));
  }),

  load: safe(async (group): Promise<Shared> => {
    const me = await myId();
    const from = (table: string, columns: string) => db().from(table).select(columns).eq('group_id', group);
    const [m, pos, pi, ph, da] = await Promise.all([
      from('group_members', NAME).order('joined_at'),
      from('positions', 'user_id, lat, lng, t'),
      from('pins', `id, t, kind, note, lat, lng, ${NAME}`).order('t', { ascending: false }).limit(500),
      from('photos', `id, t, path, lat, lng, alt, ${NAME}`).order('t', { ascending: false }).limit(500),
      from('day_stats', 'user_id, day, km, down, runs').order('day', { ascending: false }).limit(1000),
    ]);
    const members = check(m) as unknown as Named[];
    if (!members.some((x) => x.user_id === me)) throw new Error('no-access');
    const last = new Map((check(pos) as unknown as { user_id: string; lat: number; lng: number; t: number }[]).map((p) => [p.user_id, { lat: p.lat, lng: p.lng, t: p.t }]));
    const names = new Map(members.map((x) => [x.user_id, x.profiles?.name ?? cleanName(undefined)]));
    const who = (x: { user_id: string; profiles?: { name: string } | null }) => ({
      by: names.get(x.user_id) ?? x.profiles?.name ?? cleanName(undefined),
      mine: x.user_id === me,
    });
    const pins = check(pi) as unknown as Row<{ id: string; t: number; kind: PinKind; note: string; lat: number; lng: number }>[];
    const photos = check(ph) as unknown as Row<{ id: string; t: number; path: string; lat: number | null; lng: number | null; alt: number | null }>[];
    const days = check(da) as unknown as { user_id: string; day: string; km: number; down: number; runs: number }[];
    const link = await photoLinks(photos.map((p) => p.path));
    return {
      members: members.map((x) => ({ id: x.user_id, name: names.get(x.user_id)!, color: x.profiles?.color ?? 0, me: x.user_id === me, last: last.get(x.user_id) ?? null })),
      pins: pins.map((p) => ({ id: p.id, t: p.t, kind: p.kind, note: p.note, lat: p.lat, lng: p.lng, ...who(p) })),
      photos: photos.flatMap((p) => {
        const url = link(p.path);
        return url ? [{ id: p.id, t: p.t, url, lat: p.lat, lng: p.lng, alt: p.alt, ...who(p) }] : [];
      }),
      days: days.map((d) => ({ day: d.day, km: d.km, down: d.down, runs: d.runs, ...who(d) })),
    };
  }),

  watch(group, onChange) {
    if (!configured) return () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    let joined = false;
    let live = true;
    // Several changes in a row become one call.
    const soon = () => {
      if (live) timer ??= setTimeout(() => { timer = undefined; onChange(); }, 700);
    };
    const channel = db()
      .channel(`trip-${phone.uuid()}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${group}` }, soon)
      // After a quiet spell the database side starts later than the connection. Changes made in between are fetched here.
      .on('system', {}, (m: { extension?: string; status?: string }) => { if (m.extension === 'postgres_changes' && m.status === 'ok') soon(); })
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        // Back after a lost connection: changes may have been missed.
        if (joined) soon();
        joined = true;
      });
    return () => {
      live = false;
      clearTimeout(timer);
      void db().removeChannel(channel);
    };
  },

  sharePin: safe(async (group, p) => {
    await myId();
    check(await db().from('pins').insert({ group_id: group, t: Math.round(p.t), kind: p.kind, note: p.note.trim(), lat: p.lat, lng: p.lng }));
  }),
  removePin: safe(async (id) => {
    await myId();
    check(await db().from('pins').delete().eq('id', id));
  }),

  sharePhoto: safe(async (group, p) => {
    const path = `${group}/${await myId()}/${phone.uuid()}`;
    const bytes = await phone.photoBytes(p.uri);
    check(await db().storage.from(BUCKET).upload(path, bytes, { contentType: imageType(new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength))), cacheControl: '31536000' }));
    const r = await db().from('photos').insert({ group_id: group, t: Math.round(p.t), path, lat: p.lat, lng: p.lng, alt: p.alt });
    if (r.error) {
      await removeFiles([path]).catch(() => {});
      throw r.error;
    }
  }),
  removePhoto: safe(async (id) => {
    const me = await myId();
    const row = check(await db().from('photos').select('path').eq('id', id).eq('user_id', me).maybeSingle());
    if (!row) return;
    // The file goes first: if this fails, the row is still there to try again.
    await removeFiles([row.path as string]);
    check(await db().from('photos').delete().eq('id', id));
  }),

  shareDay: safe(async (group, d) => {
    await myId();
    check(await db().from('day_stats').upsert(
      { group_id: group, day: d.day, km: d.km, down: d.down, runs: Math.round(d.runs) },
      { onConflict: 'group_id,user_id,day' },
    ));
  }),

  shareLocation: safe((group, p) => inLine(async () => {
    const me = await myId();
    const t = db().from('positions');
    check(p
      ? await t.upsert({ group_id: group, t: Math.round(p.t), lat: p.lat, lng: p.lng }, { onConflict: 'group_id,user_id' })
      : await t.delete().eq('group_id', group).eq('user_id', me));
  })),
};
