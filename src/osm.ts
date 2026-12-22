import type { Level, Place, SkiMap, Spot, Way } from './types.ts';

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

export const query = (p: Place, metres = 8000) => {
  const near = `(around:${metres},${p.lat.toFixed(5)},${p.lng.toFixed(5)})`;
  return `[out:json][timeout:60];(
way["piste:type"="downhill"]${near};
way["aerialway"~"^(${LIFTS})$"]${near};
way["railway"="funicular"]${near};
nwr["tourism"="alpine_hut"]${near};
nwr["amenity"~"^(restaurant|cafe|bar|toilets|parking|clinic|hospital)$"]["access"!="private"]${near};
nwr["emergency"="ses_station"]${near};
);out geom tags;`;
};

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
      t.tourism === 'alpine_hut' || /^(restaurant|cafe|bar)$/.test(t.amenity) ? 'food'
      : t.amenity === 'parking' ? 'parking'
      : t.amenity === 'toilets' ? 'toilets'
      : /^(clinic|hospital)$/.test(t.amenity) || t.emergency ? 'aid'
      : null;
    const b = e.bounds;
    const lat = e.lat ?? (b && (b.minlat + b.maxlat) / 2);
    const lng = e.lon ?? (b && (b.minlon + b.maxlon) / 2);
    if (kind && lat != null && lng != null) spots.push({ kind, name: label, lat: round(lat), lng: round(lng) });
  }
  // Towns have hundreds of car parks and cafes; keep those that a skier can reach.
  const near = ways.flatMap((w) => w.line.filter((_, i) => i % 4 === 0 || i === w.line.length - 1).map(([lat, lng]) => project(base, { lat, lng })));
  const kept = spots.filter((s) => {
    const p = project(base, s);
    return near.some((q) => Math.abs(q.x - p.x) < 400 && Math.abs(q.y - p.y) < 400);
  });
  return { name, lat: base.lat, lng: base.lng, saved, ways, spots: kept };
}

/** The closest run or lift within `max` metres, by name. */
export function nearest(map: SkiMap | null, p: Place, max = 60): Way | null {
  if (!map) return null;
  let best: Way | null = null;
  let d = max;
  for (const w of map.ways) {
    if (!w.name) continue;
    let a = project(p, { lat: w.line[0][0], lng: w.line[0][1] });
    for (let i = 1; i < w.line.length; i++) {
      const b = project(p, { lat: w.line[i][0], lng: w.line[i][1] });
      const dx = b.x - a.x, dy = b.y - a.y;
      const k = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
      const m = Math.hypot(a.x + k * dx, a.y + k * dy);
      if (m < d) { d = m; best = w; }
      a = b;
    }
  }
  return best;
}

// Public services ask apps to say who they are. Browsers send the page address instead.
const headers = { Accept: 'application/json', 'User-Agent': 'Snowflake ski trip app (github.com/AlexSh22/snowflake)' };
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
export async function search(text: string): Promise<Found[]> {
  const list = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=he,en&q=${encodeURIComponent(text)}`, {}, 20);
  return list.map((r: any) => {
    const [first, ...rest] = String(r.display_name).split(',');
    return { name: r.name || first, detail: rest.slice(-3).join(',').trim(), lat: Number(r.lat), lng: Number(r.lon) };
  });
}

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
export async function download(name: string, base: Place): Promise<SkiMap> {
  let error: unknown;
  for (const url of SERVERS) {
    try {
      const json = await get(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query(base))}`,
      });
      // The server can answer 200 and still have run out of time; `remark` says so.
      if (json.remark && /error|timed out/i.test(json.remark)) throw new Error(json.remark);
      return parse(json, name, base, Date.now());
    } catch (e) {
      error = e;
    }
  }
  throw error;
}
