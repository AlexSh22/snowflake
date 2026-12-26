import type { Leg } from './analyse.ts';
import { metres } from './track.ts';
import type { Point } from './types.ts';

export type DayPhoto = { key: string; t: number; by?: string; mine: boolean; uri: string; thumb: string; lat: number | null; lng: number | null; alt: number | null };

/** Photos spread over the day: one from each part of it, never two from the same minute while there are others. */
export function pickPhotos<T extends { t: number; by?: string }>(photos: T[], n: number): T[] {
  const list = [...photos].sort((a, b) => a.t - b.t);
  if (list.length <= n) return list;
  const t0 = list[0].t, span = Math.max(1, list[list.length - 1].t - t0);
  const out: T[] = [];
  for (let i = 0; i < n; i++) {
    const want = t0 + (span * (i + 0.5)) / n;
    const score = (p: T) => Math.abs(p.t - want)
      + (out.some((o) => Math.abs(o.t - p.t) < 60000) ? span : 0)
      // A small push towards showing everyone's pictures.
      + out.filter((o) => o.by === p.by).length * (span / n) * 0.25;
    const rest = list.filter((p) => !out.includes(p));
    out.push(rest.reduce((a, b) => (score(b) < score(a) ? b : a)));
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The longest stay within about 60 m, in minutes. Stops shorter than ten minutes are not a break. */
export function longestBreak(points: Point[]): number {
  let best = 0, from = 0;
  for (let i = 1; i < points.length; i++) {
    if (metres(points[from], points[i]) > 60) from = i;
    else best = Math.max(best, points[i].t - points[from].t);
  }
  return best >= 600000 ? Math.round(best / 60000) : 0;
}

export type Highlights = { top: number | null; favourite: { name: string; times: number } | null; longest: { name: string; km: number } | null; rest: number; firstLift: number | null };
export function highlights(points: Point[], legs: Leg[]): Highlights {
  const alts = points.filter((p) => p.alt != null && (p.acc == null || p.acc <= 40)).map((p) => p.alt!);
  const runs = legs.filter((l) => l.kind === 'run');
  const times = new Map<string, number>();
  for (const l of runs) for (const name of l.names) times.set(name, (times.get(name) ?? 0) + 1);
  const favourite = [...times].sort((a, b) => b[1] - a[1])[0];
  const longest = runs.reduce<Leg | null>((a, b) => (!a || b.km > a.km ? b : a), null);
  const lift = legs.find((l) => l.kind === 'lift');
  const d = lift && new Date(lift.from);
  return {
    top: alts.length ? alts.reduce((a, b) => Math.max(a, b)) : null,
    favourite: favourite ? { name: favourite[0], times: favourite[1] } : null,
    longest: longest ? { name: longest.names[0] ?? '', km: longest.km } : null,
    rest: longestBreak(points),
    firstLift: d ? d.getHours() * 60 + d.getMinutes() : null,
  };
}

export type Friend = { by: string; runs: number; down: number; km: number; firstLift?: number | null; rest?: number | null };
export type Award = { title: string; who: string; what: string };
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Friendly awards, only where at least two people can be compared. There is no award for speed. */
export function awards(friends: Friend[], photos: { by?: string }[]): Award[] {
  const out: Award[] = [];
  const best = <T,>(list: T[], value: (x: T) => number | null | undefined, sign = 1): T | null => {
    const l = list.filter((x) => value(x) != null);
    if (l.length < 2) return null;
    return l.reduce((a, b) => (sign * value(b)! > sign * value(a)! ? b : a));
  };
  const down = best(friends, (f) => f.down);
  if (down && down.down > 0) out.push({ title: 'גביע כוח המשיכה', who: down.by, what: `${Math.round(down.down)} מטר ירידה` });
  const early = best(friends, (f) => f.firstLift, -1);
  if (early) out.push({ title: 'פרס השעון המעורר', who: early.by, what: `על הרכבל כבר ב-${clock(early.firstLift!)}` });
  const count = new Map<string, number>();
  for (const p of photos) if (p.by) count.set(p.by, (count.get(p.by) ?? 0) + 1);
  const snap = best([...count], ([, n]) => n);
  if (snap) out.push({ title: 'פרס הפפראצי', who: snap[0], what: `${snap[1]} תמונות באלבום` });
  const lunch = best(friends, (f) => f.rest);
  if (lunch && lunch.rest! > 0) out.push({ title: 'פרס השוקו החם', who: lunch.by, what: `${lunch.rest} דקות של מנוחה` });
  return out;
}
