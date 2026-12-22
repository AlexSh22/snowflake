import { metres } from './track.ts';
import type { Level, Place, SkiMap, Spot, Way } from './types.ts';

export type MaxLevel = 'easy' | 'blue' | 'red' | 'black';
export type Step = { kind: Level | 'lift' | 'walk'; name: string; km: number; minutes: number };
export type Route = { minutes: number; steps: Step[]; line: Place[] };

const RANK: Record<Level, number> = { easy: 0, blue: 1, red: 2, black: 3, other: 2 };
/** Cautious averages in metres per second, including short stops. */
const SPEED: Record<Level, number> = { easy: 3, blue: 5, red: 5, black: 4, other: 4 };
const LIFT_SPEED = 3, LIFT_WAIT = 240, WALK = 0.8;
// Lift stations are often drawn well away from the runs that serve them.
const JOIN = 60, JOIN_LIFT = 150, SNAP = 150, SPACING = 40;

type Edge = { to: number; sec: number; way: number };
export type Graph = { map: SkiMap; at: Place[]; out: Edge[][]; ways: Way[]; cells: Map<string, number[]>; size: [number, number] };

const cell = (g: Pick<Graph, 'size'>, p: Place) => [Math.floor(p.lat / g.size[0]), Math.floor(p.lng / g.size[1])];
function around(g: Graph, p: Place, max: number) {
  const [a, b] = cell(g, p);
  const found: { n: number; d: number }[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
    for (const n of g.cells.get(`${a + i},${b + j}`) ?? []) {
      const d = metres(p, g.at[n]);
      if (d <= max) found.push({ n, d });
    }
  return found.sort((x, y) => x.d - y.d);
}

/**
 * Runs and lifts as a one-way network. OpenStreetMap draws runs downhill and lifts in their direction
 * of travel. Lifts are boarded only at the bottom. Runs and lifts named in `closed` are skipped. Runs drawn as areas have no direction and are left out.
 */
export function graph(map: SkiMap, max: MaxLevel, closed: string[] = []): Graph {
  const g: Graph = { map, at: [], out: [], ways: [], cells: new Map(), size: [SNAP / 110540, SNAP / (111320 * Math.cos((map.lat * Math.PI) / 180))] };
  const ids = new Map<string, number>();
  const node = (lat: number, lng: number) => {
    const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    let n = ids.get(key);
    if (n == null) {
      n = g.at.push({ lat, lng }) - 1;
      ids.set(key, n);
      g.out.push([]);
      const c = cell(g, g.at[n]).join(',');
      const list = g.cells.get(c);
      if (list) list.push(n); else g.cells.set(c, [n]);
    }
    return n;
  };
  const ends: { n: number; way: number }[] = [];
  const owner = new Map<number, Set<number>>();
  for (const w of map.ways) {
    if (w.area || (w.name && closed.includes(w.name)) || (w.level !== 'lift' && RANK[w.level] > RANK[max])) continue;
    const way = g.ways.push(w) - 1;
    const own = (n: number) => { const s = owner.get(n); if (s) s.add(way); else owner.set(n, new Set([way])); };
    const first = node(...w.line[0]), last = node(...w.line[w.line.length - 1]);
    if (w.level === 'lift') {
      let m = 0;
      for (let i = 1; i < w.line.length; i++) m += metres({ lat: w.line[i - 1][0], lng: w.line[i - 1][1] }, { lat: w.line[i][0], lng: w.line[i][1] });
      g.out[first].push({ to: last, sec: LIFT_WAIT + m / LIFT_SPEED, way });
      own(first); own(last);
    } else {
      let a = first;
      own(a);
      for (let i = 1; i < w.line.length; i++) {
        const [la, lo] = w.line[i - 1], [lb, lp] = w.line[i];
        const parts = Math.max(1, Math.ceil(metres({ lat: la, lng: lo }, { lat: lb, lng: lp }) / SPACING));
        for (let k = 1; k <= parts; k++) {
          const b = k === parts ? node(lb, lp) : node(la + ((lb - la) * k) / parts, lo + ((lp - lo) * k) / parts);
          if (b !== a) g.out[a].push({ to: b, sec: metres(g.at[a], g.at[b]) / SPEED[w.level], way });
          own(b);
          a = b;
        }
      }
    }
    ends.push({ n: first, way }, { n: last, way });
  }
  // Runs often stop a few metres short of the lift: allow a short walk between them.
  for (const { n, way } of ends) {
    const seen = new Set([way]);
    for (const near of around(g, g.at[n], g.ways[way].level === 'lift' ? JOIN_LIFT : JOIN)) {
      if (near.n === n) continue;
      const fresh = [...(owner.get(near.n) ?? [])].filter((x) => !seen.has(x));
      if (!fresh.length) continue;
      fresh.forEach((x) => seen.add(x));
      g.out[n].push({ to: near.n, sec: near.d / WALK, way: -1 });
      g.out[near.n].push({ to: n, sec: near.d / WALK, way: -1 });
    }
  }
  return g;
}

type Search = { sec: Float64Array; prev: Int32Array; via: Int32Array };
function search(g: Graph, from: Place): Search | null {
  const start = around(g, from, SNAP);
  if (!start.length) return null;
  const sec = new Float64Array(g.at.length).fill(Infinity), prev = new Int32Array(g.at.length).fill(-1), via = new Int32Array(g.at.length).fill(-1);
  const heap: [number, number][] = [];
  const push = (s: number, n: number) => {
    let i = heap.push([s, n]) - 1;
    while (i && heap[(i - 1) >> 1][0] > s) { const p = (i - 1) >> 1; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= heap[i][0]) break;
        [heap[i], heap[c]] = [heap[c], heap[i]];
        i = c;
      }
    }
    return top;
  };
  for (const { n, d } of start) { sec[n] = d / WALK; push(sec[n], n); }
  while (heap.length) {
    const [s, n] = pop();
    if (s > sec[n]) continue;
    for (const e of g.out[n]) if (s + e.sec < sec[e.to]) { sec[e.to] = s + e.sec; prev[e.to] = n; via[e.to] = e.way; push(sec[e.to], e.to); }
  }
  return { sec, prev, via };
}
function best(g: Graph, s: Search, to: Place) {
  let n = -1, sec = Infinity;
  for (const x of around(g, to, SNAP)) if (s.sec[x.n] + x.d / WALK < sec) { sec = s.sec[x.n] + x.d / WALK; n = x.n; }
  return n < 0 ? null : { n, sec };
}

/** 'far-start' and 'far-end': more than 150 m from any suitable run or lift. 'no-way': not connected at this level. */
export function route(g: Graph, from: Place, to: Place): Route | 'far-start' | 'far-end' | 'no-way' {
  const direct = metres(from, to);
  if (direct <= SNAP) return { minutes: direct / WALK / 60, steps: [{ kind: 'walk', name: '', km: direct / 1000, minutes: direct / WALK / 60 }], line: [from, to] };
  const s = search(g, from);
  if (!s) return 'far-start';
  if (!around(g, to, SNAP).length) return 'far-end';
  const end = best(g, s, to);
  if (!end) return 'no-way';
  const nodes: number[] = [];
  for (let n = end.n; n >= 0; n = s.prev[n]) nodes.unshift(n);
  const steps: Step[] = [];
  let lastWay = -2;
  const add = (way: number, km: number, sec: number) => {
    const w = way < 0 ? null : g.ways[way];
    const kind = w ? w.level : 'walk', name = w?.name ?? '';
    const p = steps[steps.length - 1];
    // Long runs are stored in several pieces; the same name and colour is one step.
    if (p && p.kind === kind && (way === lastWay || (kind !== 'lift' && p.name === name))) { p.km += km; p.minutes += sec / 60; }
    else steps.push({ kind, name, km, minutes: sec / 60 });
    lastWay = way;
  };
  const d0 = metres(from, g.at[nodes[0]]);
  add(-1, d0 / 1000, d0 / WALK);
  for (let i = 1; i < nodes.length; i++) add(s.via[nodes[i]], metres(g.at[nodes[i - 1]], g.at[nodes[i]]) / 1000, s.sec[nodes[i]] - s.sec[nodes[i - 1]]);
  const d1 = metres(g.at[end.n], to);
  add(-1, d1 / 1000, d1 / WALK);
  return { minutes: end.sec / 60, steps: steps.filter((x) => x.kind !== 'walk' || x.km > 0.03), line: [from, ...nodes.map((n) => g.at[n]), to] };
}

export type Ideas = { huts: (Spot & { minutes: number })[]; runs: { way: Way; minutes: number }[] };
/** Nearby huts and runs not skied yet, ordered by the time it takes to ski there. */
export function ideas(g: Graph, from: Place, done: string[]): Ideas {
  const s = search(g, from);
  if (!s) {
    const huts = g.map.spots.filter((x) => x.kind === 'food').map((x) => ({ ...x, minutes: metres(from, x) / WALK / 60 }));
    return { huts: huts.filter((x) => x.minutes < 15).sort((a, b) => a.minutes - b.minutes).slice(0, 3), runs: [] };
  }
  const huts = g.map.spots.filter((x) => x.kind === 'food')
    .map((x) => ({ ...x, minutes: Math.min((best(g, s, x)?.sec ?? Infinity) / 60, metres(from, x) <= SNAP ? metres(from, x) / WALK / 60 : Infinity) }))
    .filter((x) => x.minutes <= 30).sort((a, b) => a.minutes - b.minutes).slice(0, 3);
  const seen = new Set(done);
  const runs = g.ways.filter((w) => w.level !== 'lift' && w.name)
    .map((way) => ({ way, minutes: (best(g, s, { lat: way.line[0][0], lng: way.line[0][1] })?.sec ?? Infinity) / 60 }))
    .filter((x) => x.minutes <= 45).sort((a, b) => a.minutes - b.minutes)
    .filter((x) => !seen.has(x.way.name) && seen.add(x.way.name)).slice(0, 3);
  return { huts, runs };
}

/** True after `minutes` within about 40 m, from the end of a recording. */
export function stopped(points: { t: number; lat: number; lng: number; acc: number | null }[], minutes = 3) {
  const last = points[points.length - 1];
  if (!last) return false;
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i];
    if (p.acc != null && p.acc > 40) continue;
    if (metres(p, last) > 40) return false;
    if (last.t - p.t >= minutes * 60000) return true;
  }
  return false;
}
