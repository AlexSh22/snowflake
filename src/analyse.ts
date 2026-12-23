import { nearest } from './osm.ts';
import { metres, smooth } from './track.ts';
import type { Point, SkiMap } from './types.ts';

export type Leg = { kind: 'run' | 'lift'; from: number; to: number; metres: number; km: number; names: string[] };

/** A change of direction counts only after this many metres, so bumps and GPS noise don't split a run. */
const TURN = 25;
/** Shorter climbs and descents are not runs or lifts. */
const MIN = 40;

/** Splits a recording into descents and climbs, naming the runs and lifts it passed along. */
export function legs(points: Point[], map: SkiMap | null): Leg[] {
  const p = smooth(points.filter((x) => x.alt != null && (x.acc == null || x.acc <= 40))) as (Point & { alt: number })[];
  if (p.length < 2) return [];
  const turns = [0];
  let hi = 0, lo = 0, dir = 0;
  for (let i = 1; i < p.length; i++) {
    if (p[i].alt >= p[hi].alt) hi = i;
    if (p[i].alt <= p[lo].alt) lo = i;
    if (dir >= 0 && p[hi].alt - p[i].alt >= TURN) { if (hi > turns[turns.length - 1]) turns.push(hi); dir = -1; lo = i; hi = i; }
    else if (dir <= 0 && p[i].alt - p[lo].alt >= TURN) { if (lo > turns[turns.length - 1]) turns.push(lo); dir = 1; hi = i; lo = i; }
  }
  const end = dir < 0 ? lo : hi;
  if (end > turns[turns.length - 1]) turns.push(end);

  const out: Leg[] = [];
  for (let k = 1; k < turns.length; k++) {
    const a = turns[k - 1], b = turns[k];
    const change = p[b].alt - p[a].alt;
    if (Math.abs(change) < MIN) continue;
    const kind = change < 0 ? 'run' : 'lift';
    let km = 0;
    for (let i = a + 1; i <= b; i++) km += metres(p[i - 1], p[i]) / 1000;
    const seen = new Map<string, number>();
    const ways = map && { ...map, ways: map.ways.filter((w) => (w.level === 'lift') === (kind === 'lift')) };
    const step = Math.max(1, Math.floor((b - a) / 40));
    for (let i = a; i <= b; i += step) {
      const w = nearest(ways, p[i], 40);
      if (w) seen.set(w.name, (seen.get(w.name) ?? 0) + 1);
    }
    const names = [...seen].filter(([, n]) => n >= 3).map(([name]) => name);
    out.push({ kind, from: p[a].t, to: p[b].t, metres: Math.abs(change), km, names });
  }
  return out;
}

/** Compass direction from a to b: 0 is north, 90 is east. */
export function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
const WIND = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];
export const compass = (deg: number) => WIND[Math.round(deg / 45) % 8];
