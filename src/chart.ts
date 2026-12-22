import type { Leg } from './analyse.ts';
import { metres } from './track.ts';
import type { Point } from './types.ts';

type High = Point & { alt: number };
/** At most `max` evenly spread points with a usable height and position, always with the first and last. */
export function sample(points: Point[], max = 400): High[] {
  const good = points.filter((p): p is High => p.alt != null && (p.acc == null || p.acc <= 40));
  if (good.length <= max) return good;
  return Array.from({ length: max }, (_, i) => good[Math.round((i * (good.length - 1)) / (max - 1))]);
}

export type Profile = { low: number; high: number; area: string; parts: { kind: Leg['kind'] | 'other'; d: string }[]; x: (t: number) => number; y: (alt: number) => number };
/** The day as heights over time, cut into runs, lifts and the rest. Null when there is nothing to draw. */
export function profile(points: High[], legs: Leg[], width: number, height: number, pad = 10): Profile | null {
  if (points.length < 2 || width <= 0) return null;
  const alts = points.map((p) => p.alt);
  const low = Math.min(...alts), high = Math.max(...alts);
  const t0 = points[0].t, span = Math.max(1, points[points.length - 1].t - t0);
  // A flat walk must not look like a mountain, so the scale covers at least 60 m.
  const range = Math.max(60, high - low), base = low - (range - (high - low)) / 2;
  const x = (t: number) => Math.max(0, Math.min(1, (t - t0) / span)) * width;
  const y = (alt: number) => height - pad - ((alt - base) / range) * (height - 2 * pad);
  const at = (p: High) => `${x(p.t).toFixed(1)} ${y(p.alt).toFixed(1)}`;
  const kindAt = (t: number) => legs.find((l) => t > l.from && t <= l.to)?.kind ?? 'other';
  const parts: Profile['parts'] = [];
  for (let i = 1; i < points.length; i++) {
    const kind = kindAt(points[i].t), last = parts[parts.length - 1];
    if (last?.kind === kind) last.d += `L${at(points[i])}`;
    else parts.push({ kind, d: `M${at(points[i - 1])}L${at(points[i])}` });
  }
  return { low, high, x, y, parts, area: `M${at(points[0])}${points.slice(1).map((p) => `L${at(p)}`).join('')}L${width} ${height}L0 ${height}z` };
}

/** Where the skier was at a share (0 to 1) of the way through the recording, moving smoothly between points. */
export function placeAt(points: High[], share: number): { index: number; point: High } {
  const t0 = points[0].t, t = t0 + Math.max(0, Math.min(1, share)) * (points[points.length - 1].t - t0);
  let a = 0, b = points.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (points[m].t <= t) a = m; else b = m; }
  const p = points[a], q = points[b], k = q.t > p.t ? Math.max(0, Math.min(1, (t - p.t) / (q.t - p.t))) : 0;
  const mix = (u: number, v: number) => u + (v - u) * k;
  return { index: a, point: { t, lat: mix(p.lat, q.lat), lng: mix(p.lng, q.lng), alt: mix(p.alt, q.alt), acc: null } };
}

/** Long breaks would freeze a replay, so each one counts for at most `most` seconds. */
export function squeeze(points: High[], most = 60): High[] {
  let cut = 0, still = 0;
  return points.map((p, i) => {
    if (i) {
      const gap = p.t - points[i - 1].t;
      still = metres(p, points[i - 1]) < 12 ? still + gap : 0;
      if (still > most * 1000) cut += gap;
      else if (gap > most * 1000) cut += gap - most * 1000;
    }
    return { ...p, t: p.t - cut };
  });
}

/** Shares of the whole for simple bars; the largest is 1. */
export const shares = (values: number[]) => { const top = Math.max(...values, 0); return values.map((v) => (top > 0 ? Math.max(0, v) / top : 0)); };
