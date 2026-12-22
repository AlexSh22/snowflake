import { metres } from './track.ts';
import type { Point } from './types.ts';

export type Found = { lat: number; lng: number; alt: number | null };
const SHORT = 3 * 60000, LONG = 45 * 60000, STILL = 150;

/** Where the recording was at time `t`. Null when it says nothing reliable about that moment. */
export function placeAtTime(points: Point[], t: number): Found | null {
  if (!points.length) return null;
  let a = 0, b = points.length;
  while (a < b) { const m = (a + b) >> 1; if (points[m].t <= t) a = m + 1; else b = m; }
  const before = points[a - 1], after = points[a];
  const out = (p: Point): Found => ({ lat: p.lat, lng: p.lng, alt: p.alt });
  if (!before || !after) {
    // Just before the start or after the end, for example a photo while putting the skis on.
    const p = before ?? after;
    return p && Math.abs(p.t - t) <= SHORT ? out(p) : null;
  }
  const gap = after.t - before.t, k = gap ? (t - before.t) / gap : 0;
  // A longer hole is fine only when the skier was in the same place on both sides of it, such as a lunch break.
  if (gap > SHORT && !(gap <= LONG && metres(before, after) <= STILL)) {
    const p = t - before.t < after.t - t ? before : after;
    return Math.abs(p.t - t) <= 30000 ? out(p) : null;
  }
  const mix = (x: number, y: number) => x + (y - x) * k;
  return { lat: mix(before.lat, after.lat), lng: mix(before.lng, after.lng), alt: before.alt != null && after.alt != null ? mix(before.alt, after.alt) : before.alt ?? after.alt };
}
/** The next free millisecond, because photos are told apart by their time. */
export function freeTime(t: number, used: Set<number>) {
  let x = Math.round(t);
  while (used.has(x)) x++;
  used.add(x);
  return x;
}
