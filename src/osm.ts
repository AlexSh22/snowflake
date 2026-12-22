import type { SpotInfo, Level, Place, SkiMap, Spot, Way } from './types.ts';

/** Metres east and south of a base point. Exact enough across one ski area. */
export const project = (base: Place, p: Place) => ({
  x: (p.lng - base.lng) * 111320 * Math.cos((base.lat * Math.PI) / 180),
  y: (base.lat - p.lat) * 110540,
});
export const unproject = (base: Place, x: number, y: number): Place => ({
  lat: base.lat - y / 110540,
  lng: base.lng + x / (111320 * Math.cos((base.lat * Math.PI) / 180)),
});

const LEVEL: Record<string, Level> = { novice: 'easy', easy: 'blue', intermediate: 'red', advanced: 'black', expert: 'black' };
const LIFTS = 'cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet';

/** `small` leaves out restaurants, parking and the like, which busy servers can refuse. */
export const query = (p: Place, metres = 8000, small = false) => {
  const near = `(around:${metres},${p.lat.toFixed(5)},${p.lng.toFixed(5)})`;
  return `[out:json][timeout:60];(
way["piste:type"="downhill"]${near};
way["aerialway"~"^(${LIFTS})$"]${near};
way["railway"="funicular"]${near};${small ? '' : `
nwr["tourism"="alpine_hut"]${near};
nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|toilets|parking|clinic|hospital)$"]["access"!="private"]${near};
nwr["emergency"="ses_station"]${near};`}
);out geom tags;`;
};

type XY = { x: number; y: number };
/** Metres from a point to the closest place on a line, also between its points: a lift may have only two. */
function away(p: XY, line: XY[]) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], dx = line[i].x - a.x, dy = line[i].y - a.y;
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(a.x + k * dx - p.x, a.y + k * dy - p.y));
  }
  return d;
}

/** Names in letters that a traveller can read come first; the name on the sign is kept beside it. */
function details(t: Record<string, string>, kind: Spot['kind']): SpotInfo & { name: string } {
  const sign = t.name || '', readable = !sign || /[A-Za-z\u05d0-\u05ea]/.test(sign);
  const name = t['name:he'] || (readable ? sign : '') || t['name:en'] || t.int_name || sign;
  const site = t.website || t['contact:website'] || t.url || '';
  const type = t.tourism === 'alpine_hut' ? 'hut' : t.amenity === 'pub' ? 'bar' : t.amenity === 'fast_food' ? 'fast' : (t.amenity as SpotInfo['type']);
  const info: SpotInfo = {
    type: kind === 'food' ? type : undefined,
    local: sign !== name ? sign : undefined,
    cuisine: t.cuisine, hours: t.opening_hours, phone: t.phone || t['contact:phone'],
    // Anyone can edit these, so only ordinary web addresses are kept.
    web: /^https?:\/\/[^\s"'<>]+$/i.test(site) ? site : /^www\.[^\s"'<>]+$/i.test(site) ? `https://${site}` : undefined,
    about: t['description:he'] || t['description:en'] || t.description,
  };
  const kept = Object.entries(info).filter(([, v]) => v).map(([k, v]) => [k, String(v).slice(0, 240)]);
  return { name, ...Object.fromEntries(kept) };
}

const round = (n: number) => Math.round(n * 1e5) / 1e5;

export function parse(json: any, name: string, base: Place, saved: number): SkiMap {
  const ways: Way[] = [];
  const spots: Spot[] = [];
  for (const e of json?.elements ?? []) {
    const t = e.tags ?? {};
    const label: string = t['name:he'] || t.name || t['piste:name'] || t.ref || t['piste:ref'] || '';
    const lift = t.aerialway || t.railway === 'funicular';
    if (e.type === 'way' && (lift || t['piste:type'])) {
      const line = (e.geometry ?? []).filter(Boolean).map((g: any) => [round(g.lat), round(g.lon)] as [number, number]);
      if (line.length > 1)
        ways.push({ name: label, level: lift ? 'lift' : (LEVEL[t['piste:difficulty']] ?? 'other'), area: !lift && t.area === 'yes', line });
      continue;
    }
    const kind: Spot['kind'] | null =
      t.tourism === 'alpine_hut' || /^(restaurant|cafe|bar|pub|fast_food)$/.test(t.amenity) ? 'food'
      : t.amenity === 'parking' ? 'parking'
      : t.amenity === 'toilets' ? 'toilets'
      : /^(clinic|hospital)$/.test(t.amenity) || t.emergency ? 'aid'
      : null;
    const b = e.bounds;
    const lat = e.lat ?? (b && (b.minlat + b.maxlat) / 2);
    const lng = e.lon ?? (b && (b.minlon + b.maxlon) / 2);
    if (kind && lat != null && lng != null) spots.push({ kind, ...details(t, kind), lat: round(lat), lng: round(lng) });
  }
  // Towns have hundreds of car parks and cafes; keep those that a skier can reach.
  const lines = ways.map((w) => w.line.map(([lat, lng]) => project(base, { lat, lng })));
  const kept = spots.filter((s) => {
    const p = project(base, s);
    return lines.some((line) => away(p, line) < 500);
  });
  return { name, lat: base.lat, lng: base.lng, saved, ways, spots: kept };
}

const boxes = new WeakMap<Way, [number, number, number, number]>();
function bounds(w: Way) {
  let b = boxes.get(w);
  if (!b) {
    b = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [lat, lng] of w.line) b = [Math.min(b[0], lat), Math.max(b[1], lat), Math.min(b[2], lng), Math.max(b[3], lng)];
    boxes.set(w, b);
  }
  return b;
}

/** The closest run or lift within `max` metres, by name. */
export function nearest(map: SkiMap | null, p: Place, max = 60): Way | null {
  if (!map) return null;
  let best: Way | null = null;
  let d = max;
  // Most runs are far away; skipping them by their bounds keeps long recordings fast.
  const dLat = max / 110540, dLng = max / (111320 * Math.cos((p.lat * Math.PI) / 180));
  for (const w of map.ways) {
    if (!w.name) continue;
    const b = bounds(w);
    if (p.lat < b[0] - dLat || p.lat > b[1] + dLat || p.lng < b[2] - dLng || p.lng > b[3] + dLng) continue;
    const m = away({ x: 0, y: 0 }, w.line.map(([lat, lng]) => project(p, { lat, lng })));
    if (m < d) { d = m; best = w; }
  }
  return best;
}

// Public services ask apps to say who they are. Browsers send the page address instead.
// There, a custom User-Agent would only add a CORS preflight that the services may refuse.
const headers: Record<string, string> = { Accept: 'application/json' };
if (typeof document === 'undefined') headers['User-Agent'] = 'Snowflake ski trip app (github.com/AlexSh22/snowflake)';
async function get(url: string, init: RequestInit = {}, seconds = 75) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), seconds * 1000);
  try {
    const r = await fetch(url, { ...init, headers: { ...headers, ...init.headers }, signal: stop.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

export type Found = Place & { name: string; detail: string };
/** Places anywhere in the world. Hebrew names are often missing from OpenStreetMap, so for them the Hebrew Wikipedia is asked too. */
export async function search(text: string): Promise<Found[]> {
  const hebrew = /[\u05d0-\u05ea]/.test(text);
  const [a, b] = await Promise.allSettled([places(text), hebrew ? articles(text) : Promise.resolve([])]);
  if (a.status === 'rejected' && (b.status === 'rejected' || !b.value.length)) throw a.reason;
  const out: Found[] = [];
  for (const f of [...(b.status === 'fulfilled' ? b.value : []), ...(a.status === 'fulfilled' ? a.value : [])])
    if (!out.some((o) => Math.hypot(o.lat - f.lat, o.lng - f.lng) < 0.03)) out.push(f);
  return out.slice(0, 8);
}
/** Its search copes with spelling, and `description` says what and where the place is. */
async function articles(text: string): Promise<Found[]> {
  const j = await get(`https://he.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrlimit=8&gsrsearch=${encodeURIComponent(text)}&prop=coordinates%7Cdescription&colimit=8`, {}, 15);
  return ((j.query?.pages ?? []) as any[]).filter((p) => p.coordinates?.length).sort((x, y) => x.index - y.index).slice(0, 4)
    .map((p) => ({ name: String(p.title), detail: String(p.description ?? 'מוויקיפדיה'), lat: Number(p.coordinates[0].lat), lng: Number(p.coordinates[0].lon) }));
}
async function places(text: string): Promise<Found[]> {
  const list = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=he,en&q=${encodeURIComponent(text)}`, {}, 20);
  return list.map((r: any) => {
    const [first, ...rest] = String(r.display_name).split(',');
    return { name: r.name || first, detail: rest.slice(-3).join(',').trim(), lat: Number(r.lat), lng: Number(r.lon) };
  });
}

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
export async function download(name: string, base: Place): Promise<SkiMap> {
  let error: unknown;
  for (const [i, url] of [...SERVERS, ...SERVERS].entries()) {
    try {
      if (i === SERVERS.length) await new Promise((ok) => setTimeout(ok, 4000));
      const json = await get(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query(base, 8000, i >= SERVERS.length))}`,
      });
      // The server can answer 200 and still have run out of time; `remark` says so.
      if (json.remark && /error|timed out/i.test(json.remark)) throw new Error(json.remark);
      const map = parse(json, name, base, Date.now());
      return i < SERVERS.length ? { ...map, v: 2 } : map;
    } catch (e) {
      error = e;
    }
  }
  throw error;
}
