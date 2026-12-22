import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, PanResponder, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type HostInstance } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { project, unproject } from './osm';
import { reliefBox } from './relief';
import type { Level, PinKind, Place, Point, SkiMap, Spot } from './types';
import { useSweep } from './motion';
import { avatarColor, C, Icon, ICON, web, type IconName } from './ui';

export type Mark = Place & { id: string; kind: PinKind | 'photo' | 'member'; label: string; caption?: string; old?: boolean; color?: number };
/** A new object moves the map so that all its points are visible. */
export type Focus = { points: Place[] };
type XY = { x: number; y: number };
/** Screen position = metres * s + (x, y). */
type Camera = { s: number; x: number; y: number };

export const COLOR: Record<Level | 'lift', string> = { easy: '#2E8B3D', blue: '#0A56C4', red: '#C81B2A', black: '#17202C', other: '#8A5A00', lift: '#4B5563' };
const ORDER: (Level | 'lift')[] = ['lift', 'other', 'easy', 'blue', 'red', 'black'];
export const MARK_COLOR: Record<Mark['kind'], string> = { meet: '#0A56C4', food: '#8A4B00', run: '#1F7A37', park: '#334155', warn: '#C81B2A', photo: '#6B2FA0', member: '#0B6E75' };
const ROUTE = '#C2006B';
const WAY = '#FFB300';
const MOUNTAINS = require('../assets/relief-gudauri.jpg');
/** The picture is laid out at this width and then only scaled, so moving the map does not draw it again. */
const LAID = 1231;
const MAX = 3;
const NAMES_FROM = 0.07;
const SPOTS_FROM = 0.12;
const SPOT_NAMES_FROM = 0.22;
const brief = (s: string) => ([...s].length > 18 ? `${[...s].slice(0, 17).join('').trimEnd()}…` : s);
const SPOT_COLOR: Record<Spot['kind'], string> = { food: '#A34A00', parking: '#334155', toilets: '#5B6675', aid: '#C81B2A' };

/** Drops points that lie within `tolerance` metres of the simplified line. */
function simplify(p: XY[], tolerance: number): XY[] {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, len = dx * dx + dy * dy;
    let far = tolerance, at = 0;
    for (let i = a + 1; i < b; i++) {
      const ex = p[i].x - p[a].x, ey = p[i].y - p[a].y;
      const k = len ? Math.max(0, Math.min(1, (ex * dx + ey * dy) / len)) : 0;
      const d = Math.hypot(ex - k * dx, ey - k * dy);
      if (d > far) { far = d; at = i; }
    }
    if (at) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const draw = (p: XY[]) => p.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('');
const lengthOf = (p: XY[]) => p.reduce((n, q, i) => (i ? n + Math.hypot(q.x - p[i - 1].x, q.y - p[i - 1].y) : 0), 0);
function boxOf(p: XY[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return { x0, y0, x1, y1 };
}

function firstPart(p: XY[], share: number): XY[] {
  let left = lengthOf(p) * share;
  const out = p.slice(0, 1);
  for (let i = 1; i < p.length && left > 0; i++) {
    const a = p[i - 1], b = p[i], len = Math.hypot(b.x - a.x, b.y - a.y), k = len ? Math.min(1, left / len) : 1;
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    left -= len;
  }
  return out;
}
/** Friends slide to a new position instead of jumping there. */
function useGlide<T extends XY & { id: string; kind: string }>(goal: T[]): T[] {
  const from = useRef(new Map<string, XY>());
  const to = useRef(new Map<string, XY>());
  const key = goal.filter((m) => m.kind === 'member').map((m) => `${m.id} ${m.x.toFixed(0)} ${m.y.toFixed(0)}`).join();
  const before = useRef(key);
  if (before.current !== key) {
    before.current = key;
    from.current = to.current;
    to.current = new Map(goal.filter((m) => m.kind === 'member').map((m) => [m.id, { x: m.x, y: m.y }]));
  }
  const k = useSweep(key || null, 900);
  return useMemo(() => (k >= 1 ? goal : goal.map((m) => {
    const a = m.kind === 'member' && from.current.get(m.id);
    return a ? { ...m, x: a.x + (m.x - a.x) * k, y: a.y + (m.y - a.y) * k } : m;
  })), [goal, k]);
}

function build(map: SkiMap | null, closed: string[]) {
  const ways = (map?.ways ?? []).map((w) => {
    const line = simplify(w.line.map(([lat, lng]) => project(map!, { lat, lng })), 2);
    return { ...w, line, size: lengthOf(line) };
  });
  const shut = (w: { level: string; name: string }) => w.level === 'lift' && closed.includes(w.name);
  const paths = ORDER.map((level) => ({
    level,
    lines: ways.filter((w) => w.level === level && !w.area && !shut(w)).map((w) => draw(w.line)).join(''),
    areas: ways.filter((w) => w.level === level && w.area).map((w) => draw(w.line) + 'Z').join(''),
  }));
  const names = new Map<string, (typeof ways)[number]>();
  for (const w of ways) if (w.name && w.size > (names.get(w.name)?.size ?? 0)) names.set(w.name, w);
  const labels = [...names.values()].sort((a, b) => b.size - a.size).map((w) => {
    const b = boxOf(w.line), n = w.line.length, half = Math.floor(n / 2);
    // With two points the middle one is the end of the line, so use the half-way point.
    const at = w.area ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
      : n === 2 ? { x: (w.line[0].x + w.line[1].x) / 2, y: (w.line[0].y + w.line[1].y) / 2 } : w.line[half];
    return { name: w.name, size: w.size, color: shut(w) ? COLOR.red : COLOR[w.level], x: at.x, y: at.y };
  });
  const spots = (map?.spots ?? []).map((s) => ({ ...s, ...project(map!, s) }));
  return { ways, paths, labels, spots, shut: ways.filter(shut).map((w) => draw(w.line)).join('') };
}
type Built = ReturnType<typeof build>;

/** Chevrons that point downhill: OpenStreetMap draws runs from top to bottom. */
function arrows(ways: Built['ways'], s: number) {
  const out: Partial<Record<Level | 'lift', string>> = {};
  const gap = 130 / s, r = 6 / s;
  for (const w of ways) {
    if (w.area || w.level === 'lift' || w.size * s < 45) continue;
    let next = w.size < gap ? w.size / 2 : gap / 2, done = 0, d = '';
    for (let i = 1; i < w.line.length; i++) {
      const a = w.line[i - 1], b = w.line[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      const ux = (b.x - a.x) / (len || 1), uy = (b.y - a.y) / (len || 1);
      while (next <= done + len) {
        const x = a.x + ux * (next - done + r / 2), y = a.y + uy * (next - done + r / 2);
        const n = (k: number) => k.toFixed(1);
        d += `M${n(x - ux * r - uy * r)} ${n(y - uy * r + ux * r)}L${n(x)} ${n(y)}L${n(x - ux * r + uy * r)} ${n(y - uy * r - ux * r)}`;
        next += gap;
      }
      done += len;
    }
    out[w.level] = (out[w.level] ?? '') + d;
  }
  return out;
}

const Runs = memo(function Runs({ built, s, step }: { built: Built; s: number; step: number }) {
  const marks = useMemo(() => (2 ** (step / 2) >= NAMES_FROM * 0.8 ? arrows(built.ways, 2 ** (step / 2)) : {}), [built, step]);
  const w = (px: number) => px / s;
  const thick = s < 0.06 ? 2.5 : 4;
  return (
    <>
      {built.paths.map((p) => !!p.areas && (
        <Path key={`a${p.level}`} d={p.areas} fill={COLOR[p.level]} fillOpacity={0.14} stroke={COLOR[p.level]} strokeOpacity={0.5} strokeWidth={w(1.5)} />
      ))}
      {built.paths.map((p) => !!p.lines && (
        <Path key={p.level} d={p.lines} fill="none" stroke={COLOR[p.level]} strokeLinejoin="round"
          strokeLinecap={p.level === 'lift' ? 'butt' : 'round'} strokeWidth={w(p.level === 'lift' ? 1.8 : thick)}
          strokeDasharray={p.level === 'lift' ? [w(7), w(4)] : undefined} />
      ))}
      {!!built.shut && <Path d={built.shut} fill="none" stroke={COLOR.red} strokeWidth={w(3)} strokeDasharray={[w(4), w(6)]} />}
      {ORDER.map((l) => !!marks[l] && <Path key={`m${l}`} d={marks[l]} fill="none" stroke={COLOR[l]} strokeWidth={w(2.5)} strokeLinecap="round" strokeLinejoin="round" />)}
    </>
  );
});

type Box = { x0: number; y0: number; x1: number; y1: number };
const Names = memo(function Names({ built, s, step, near }: { built: Built; s: number; step: number; near: Box }) {
  // Chosen once per zoom step, so names do not flicker while the map moves.
  const chosen = useMemo(() => {
    const z = 2 ** (step / 2);
    if (z < NAMES_FROM) return [];
    const used: { x: number; y: number; w: number }[] = [];
    return built.labels.filter((l) => {
      const w = l.name.length * 8.4 + 14;
      if (l.size * z < w * 0.6) return false;
      const x = l.x * z, y = l.y * z;
      if (used.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 * 1.19 && Math.abs(q.y - y) < 25)) return false;
      used.push({ x, y, w });
      return true;
    });
  }, [built, step]);
  // Places get a short name under their icon, where it does not cover another icon or name.
  const called = useMemo(() => {
    const z = 2 ** (step / 2);
    if (z < SPOT_NAMES_FROM) return new Map<number, string>();
    const taken = chosen.map((l) => ({ x: l.x * z, y: l.y * z - 13, w: l.name.length * 8.4 + 8, h: 18 }));
    built.spots.forEach((p) => taken.push({ x: p.x * z, y: p.y * z, w: 23, h: 23 }));
    const out = new Map<number, string>();
    built.spots.forEach((p, i) => {
      if (!p.name) return;
      const name = brief(p.name), b = { x: p.x * z, y: p.y * z + 21, w: name.length * 6.8 + 8, h: 15 };
      if (taken.some((q) => Math.abs(q.x - b.x) < (q.w + b.w) / 2 && Math.abs(q.y - b.y) < (q.h + b.h) / 2)) return;
      taken.push(b);
      out.set(i, name);
    });
    return out;
  }, [built, step, chosen]);
  const inside = (p: XY) => p.x > near.x0 && p.x < near.x1 && p.y > near.y0 && p.y < near.y1;
  const text = { fontSize: 14, fontWeight: '700' as const, textAnchor: 'middle' as const, ...(web && { fontFamily: 'system-ui, sans-serif' }) };
  return (
    <>
      {s >= SPOTS_FROM && built.spots.map((p, i) => inside(p) && (
        <G key={i} transform={`translate(${p.x * s} ${p.y * s})`}>
          <Circle r={11.5} fill="#fff" stroke={SPOT_COLOR[p.kind]} strokeWidth={1.5} />
          <G transform="translate(-7.2 -7.2) scale(0.6)"><Path d={ICON[p.kind === 'food' ? (p.type === 'bar' ? 'bar' : p.type === 'cafe' ? 'food' : 'eat') : p.kind]} fill="none" stroke={SPOT_COLOR[p.kind]} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></G>
          {called.has(i) && <SvgText {...text} fontSize={12.5} y={26} fill="#fff" stroke="#fff" strokeWidth={3.5} strokeLinejoin="round">{called.get(i)}</SvgText>}
          {called.has(i) && <SvgText {...text} fontSize={12.5} y={26} fill={SPOT_COLOR[p.kind]}>{called.get(i)}</SvgText>}
        </G>
      ))}
      {chosen.filter(inside).map((l) => (
        <G key={l.name} transform={`translate(${l.x * s} ${l.y * s - 8})`}>
          <SvgText {...text} fill="#fff" stroke="#fff" strokeWidth={4} strokeLinejoin="round">{l.name}</SvgText>
          <SvgText {...text} fill={l.color}>{l.name}</SvgText>
        </G>
      ))}
    </>
  );
});

type Shown = Mark & XY & { more: number };
const Marks = memo(function Marks({ marks, s, onPress }: { marks: Shown[]; s: number; onPress: (m: Shown) => void }) {
  return marks.map((m) => (
    <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={m.label} onPress={() => onPress(m)}
      style={[v.mark, { transform: [{ translateX: m.x * s - 22 }, { translateY: m.y * s - 22 }] }]}>
      <View style={[v.dot, { backgroundColor: m.old ? '#6B7684' : m.kind === 'member' ? avatarColor(m.color ?? 0) : MARK_COLOR[m.kind] }]}>
        {m.kind === 'member' ? <Text style={v.initial}>{[...(m.caption ?? '')][0] ?? ''}</Text>
          : m.more ? <Text style={v.initial}>{m.more + 1}</Text>
          : <Icon name={m.kind as IconName} size={19} color="#fff" width={2.4} />}
      </View>
      {!!m.caption && <Text numberOfLines={1} style={[v.caption, m.old && { color: '#4B5563' }]}>{m.caption}</Text>}
    </Pressable>
  ));
});

type Props = {
  map: SkiMap | null; marks: Mark[]; route: Point[]; way: Place[]; closed: string[]; me: Point | null; focus: Focus | null;
  /** For the replay: the marks don't react, and there are no tools over the map. */
  still?: boolean;
  placing: boolean; onTap: (p: Place) => void; onMark: (id: string) => void; onSpot?: (s: Spot) => void;
};
/** Draws the saved map with no network. Give it a new `key` when the ski map changes. */
export function MapView({ map, marks, route, way, closed, me, focus, placing, still, onTap, onMark, onSpot }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [camera, setCamera] = useState<Camera | null>(null);
  const [base, setBase] = useState<Place | null>(map);
  const first = focus?.points[0] ?? route[0] ?? marks[0] ?? me;
  if (!base && first) setBase({ lat: first.lat, lng: first.lng });

  const built = useMemo(() => build(map, closed), [map, closed]);
  const ground = useMemo(() => (base ? reliefBox(base) : null), [base]);
  const line = useMemo(() => {
    if (!base) return [];
    return simplify(route.filter((p) => p.acc == null || p.acc <= 30).map((p) => project(base, p)), 3);
  }, [base, route]);
  const routePath = useMemo(() => draw(line), [line]);
  // A new route draws itself from the start to the goal.
  const drawn = useSweep(way.length ? way : null, 1100);
  const wayLine = useMemo(() => (base ? simplify(way.map((p) => project(base, p)), 1) : []), [base, way]);
  const wayPath = useMemo(() => draw(drawn < 1 ? firstPart(wayLine, drawn) : wayLine), [wayLine, drawn]);
  const goal = useMemo(() => (base ? marks.map((m) => ({ ...m, ...project(base, m) })) : []), [base, marks]);
  const placed = useGlide(goal);

  const fitted = (points: XY[]): Camera | null => {
    if (!points.length || !size.w) return null;
    const b = boxOf(points), pad = 44;
    const s = Math.min(0.4, (size.w - pad * 2) / Math.max(b.x1 - b.x0, 1), (size.h - pad * 2) / Math.max(b.y1 - b.y0, 1));
    return { s, x: size.w / 2 - ((b.x0 + b.x1) / 2) * s, y: size.h / 2 - ((b.y0 + b.y1) / 2) * s };
  };
  const everything = () => {
    const runs = built.ways.flatMap((w) => w.line);
    // Pins at home would shrink the ski area to a dot, so they count only when there is no map.
    return fitted(runs.length ? runs : [...line, ...placed, ...(me && base ? [project(base, me)] : [])]);
  };

  // Gestures read and write this ref; the screen follows once per frame.
  const live = useRef<Camera | null>(null);
  const frame = useRef(0);
  const smallest = useRef(0.005);
  const move = (c: Camera) => {
    live.current = c;
    frame.current ||= requestAnimationFrame(() => { frame.current = 0; setCamera(live.current); });
  };
  const zoom = (from: Camera, k: number, x: number, y: number): Camera => {
    const s = Math.max(Math.min(smallest.current, from.s), Math.min(MAX, from.s * k));
    return { s, x: x - ((x - from.x) * s) / from.s, y: y - ((y - from.y) * s) / from.s };
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const hasSize = size.w > 0;
  useEffect(() => {
    if (live.current || !hasSize) return;
    const c = everything();
    if (c) { smallest.current = Math.min(0.02, c.s * 0.5); move(c); }
  });
  useEffect(() => {
    if (!focus?.points.length || !base || !hasSize) return;
    const points = focus.points.map((p) => project(base, p));
    if (points.length > 1) { const c = fitted(points); if (c) move(c); return; }
    const s = Math.max(live.current?.s ?? 0, 0.15);
    move({ s, x: size.w / 2 - points[0].x * s, y: size.h / 2 - points[0].y * s });
  }, [focus, base, hasSize]);

  const host = useRef<HostInstance>(null);
  const origin = useRef({ x: 0, y: 0 });
  const measure = () => host.current?.measure((_x, _y, _w, _h, x, y) => { origin.current = { x: x ?? 0, y: y ?? 0 }; });
  /** The restaurant, car park or other small icon under a finger, if they are shown at this zoom. */
  const spotAt = (x: number, y: number) => {
    const c = live.current;
    if (!c || c.s < SPOTS_FROM || placing || still) return null;
    let best: Spot | null = null, d = 26;
    for (const p of built.spots) {
      const m = Math.hypot(p.x * c.s + c.x - x, p.y * c.s + c.y - y);
      if (m < d) { d = m; best = p; }
    }
    return best;
  };
  const latest = useRef({ onTap, onSpot, spotAt, base, zoom, move, measure });
  latest.current = { onTap, onSpot, spotAt, base, zoom, move, measure };

  const pan = useMemo(() => {
    let from: Camera | null = null, count = 0, start = { x: 0, y: 0, d: 0 }, moved = false, down = { x: 0, y: 0 };
    const read = (e: GestureResponderEvent) => {
      const all = e.nativeEvent.touches?.length ? e.nativeEvent.touches : [e.nativeEvent];
      const a = all[0], b = all[1] ?? a;
      return {
        n: Math.min(all.length, 2),
        x: (a.pageX + b.pageX) / 2 - origin.current.x,
        y: (a.pageY + b.pageY) / 2 - origin.current.y,
        d: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
      };
    };
    const begin = (t: ReturnType<typeof read>) => { from = live.current; count = t.n; start = t; };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // A drag or pinch that starts on a pin moves the map.
      onMoveShouldSetPanResponderCapture: (e, g) => e.nativeEvent.touches?.length > 1 || Math.hypot(g.dx, g.dy) > 7,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e, g) => {
        latest.current.measure();
        const t = read(e);
        moved = t.n > 1 || Math.hypot(g.dx, g.dy) > 7;
        down = t;
        begin(t);
      },
      onPanResponderMove: (e) => {
        const t = read(e);
        if (t.n !== count) { moved = true; begin(t); return; }
        if (!moved && Math.hypot(t.x - down.x, t.y - down.y) < 7) return;
        moved = true;
        if (!from) return;
        const z = t.n > 1 && start.d > 0 ? latest.current.zoom(from, t.d / start.d, start.x, start.y) : from;
        latest.current.move({ s: z.s, x: z.x + t.x - start.x, y: z.y + t.y - start.y });
      },
      onPanResponderRelease: () => {
        const c = live.current, b = latest.current.base;
        if (moved || !c || !b) return;
        const spot = latest.current.onSpot && latest.current.spotAt(down.x, down.y);
        if (spot) latest.current.onSpot!(spot);
        else latest.current.onTap(unproject(b, (down.x - c.x) / c.s, (down.y - c.y) / c.s));
      },
    });
  }, []);

  useEffect(() => {
    if (!web) return;
    const el = host.current as unknown as HTMLElement | null;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!live.current) return;
      const r = el!.getBoundingClientRect();
      latest.current.move(latest.current.zoom(live.current, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top));
    };
    el?.addEventListener('wheel', wheel, { passive: false });
    return () => el?.removeEventListener('wheel', wheel);
  }, []);

  const c = camera;
  const step = c ? Math.round(Math.log2(c.s) * 2) : 0;
  // Names are drawn a little beyond the screen, in steps, so panning rarely redraws them.
  const cellX = c ? Math.round(c.x / 300) : 0, cellY = c ? Math.round(c.y / 300) : 0;
  const near = useMemo(() => {
    const s = c?.s ?? 1;
    return { x0: (-cellX * 300 - 350) / s, y0: (-cellY * 300 - 350) / s, x1: (size.w - cellX * 300 + 350) / s, y1: (size.h - cellY * 300 + 350) / s };
  }, [cellX, cellY, c?.s, size]);

  // Photos taken close together share one mark until the map is zoomed in.
  const shown = useMemo(() => {
    const z = 2 ** (step / 2), out: Shown[] = [];
    for (const m of placed) {
      const twin = m.kind === 'photo' && out.find((o) => o.kind === 'photo' && Math.hypot(o.x - m.x, o.y - m.y) * z < 34);
      if (twin) { twin.more++; twin.label = `${twin.more + 1} תמונות`; twin.caption = undefined; } else out.push({ ...m, more: 0 });
    }
    return out;
  }, [placed, step]);
  const press = useRef<(m: Shown) => void>(() => {});
  press.current = (m) => {
    const now = live.current;
    if (m.more && now && now.s < MAX * 0.95) {
      const s = Math.min(MAX, now.s * 3);
      return move({ s, x: size.w / 2 - m.x * s, y: size.h / 2 - m.y * s });
    }
    onMark(m.id);
  };
  const onPress = useMemo(() => (m: Shown) => press.current(m), []);

  const dot = me && base && c ? project(base, me) : null;
  const end = line[line.length - 1];
  const by = (k: number) => { if (live.current) move(zoom(live.current, k, size.w / 2, size.h / 2)); };
  const tool = (label: string, name: IconName, onPressTool: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPressTool} style={({ pressed }) => [v.tool, pressed && { opacity: 0.6 }]}>
      <Icon name={name} />
    </Pressable>
  );

  return (
    <View style={v.box}>
      <View ref={host} collapsable={false} testID="map" style={v.fill} {...pan.panHandlers}
        onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (w && h) { setSize({ w, h }); measure(); } }}>
        {!!c && hasSize && (
          <>
            {!!ground && (
              <Image source={MOUNTAINS} fadeDuration={0} resizeMode="stretch" testID="mountains" accessible={false}
                style={[v.ground, { height: (LAID * ground.height) / ground.width, transform: [{ translateX: ground.x * c.s + c.x }, { translateY: ground.y * c.s + c.y }, { scale: (ground.width * c.s) / LAID }] }]} />
            )}
            <Svg width={size.w} height={size.h} style={v.canvas} pointerEvents="none">
              <G transform={`translate(${c.x} ${c.y}) scale(${c.s})`}>
                <Runs built={built} s={c.s} step={step} />
                {!!wayPath && <Path d={wayPath} fill="none" stroke={C.ink} strokeWidth={12 / c.s} strokeLinejoin="round" strokeLinecap="round" />}
                {!!wayPath && <Path testID="way" d={wayPath} fill="none" stroke={WAY} strokeWidth={8 / c.s} strokeLinejoin="round" strokeLinecap="round" />}
                {line.length > 1 && <Path d={routePath} fill="none" stroke="#fff" strokeWidth={8 / c.s} strokeLinejoin="round" strokeLinecap="round" />}
                {line.length > 1 && <Path d={routePath} fill="none" stroke={ROUTE} strokeWidth={4.5 / c.s} strokeLinejoin="round" strokeLinecap="round" />}
              </G>
              <G transform={`translate(${c.x} ${c.y})`}>
                <Names built={built} s={c.s} step={step} near={near} />
              </G>
              {!!end && <Circle cx={end.x * c.s + c.x} cy={end.y * c.s + c.y} r={7} fill={ROUTE} stroke="#fff" strokeWidth={3} />}
              {!!dot && <Circle cx={dot.x * c.s + c.x} cy={dot.y * c.s + c.y} r={Math.min(400, Math.max(16, (me!.acc ?? 0) * c.s))} fill={C.blue} fillOpacity={0.16} />}
            </Svg>
            <View style={[v.layer, placing || still ? v.still : v.through, { transform: [{ translateX: c.x }, { translateY: c.y }] }]}>
              <Marks marks={shown} s={c.s} onPress={onPress} />
            </View>
            {!!dot && <View accessibilityLabel="המיקום שלכם" style={[v.me, { transform: [{ translateX: dot.x * c.s + c.x - 11 }, { translateY: dot.y * c.s + c.y - 11 }] }]} />}
          </>
        )}
      </View>
      {!!c && !still && (
        <View style={v.tools}>
          {tool('הגדלה', 'plus', () => by(1.8))}
          {tool('הקטנה', 'minus', () => by(1 / 1.8))}
          {tool('הצגת כל המפה', 'fit', () => { const all = everything(); if (all) move(all); })}
        </View>
      )}
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} hitSlop={10} style={v.credit}>
        <Text style={v.creditText}>© OpenStreetMap contributors</Text>
      </Pressable>
    </View>
  );
}

const v = StyleSheet.create({
  // The app is right to left; map positions are always measured from the left.
  box: { flex: 1, direction: 'ltr', overflow: 'hidden', backgroundColor: '#F4F7FA' },
  fill: { flex: 1, overflow: 'hidden', ...(web ? ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object) : null) },
  ground: { position: 'absolute', left: 0, top: 0, width: LAID, transformOrigin: '0 0', pointerEvents: 'none' },
  canvas: { position: 'absolute', left: 0, top: 0 },
  layer: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, overflow: 'visible' },
  // On the web 'box-none' works only from a style sheet.
  through: { pointerEvents: 'box-none' },
  still: { pointerEvents: 'none' },
  mark: { position: 'absolute', left: 0, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 2.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 4px #0006' },
  initial: { color: '#fff', fontSize: 15, fontWeight: '800' },
  caption: { position: 'absolute', top: 40, left: -53, width: 150, maxWidth: 150, textAlign: 'center', fontSize: 14, fontWeight: '700', color: C.ink, textShadowColor: '#fff', textShadowRadius: 4, textShadowOffset: { width: 0, height: 0 }, pointerEvents: 'none' },
  me: { position: 'absolute', left: 0, top: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: C.blue, borderWidth: 3, borderColor: '#fff', boxShadow: '0 1px 5px #0007', pointerEvents: 'none' },
  tools: { position: 'absolute', left: 10, top: 10, borderRadius: 18, backgroundColor: '#fff', boxShadow: '0 1px 5px #0004' },
  tool: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  credit: { position: 'absolute', left: 0, bottom: 0, backgroundColor: '#FFFFFFE0', paddingHorizontal: 8, paddingVertical: 3, borderTopRightRadius: 8 },
  creditText: { fontSize: 14, color: '#22303F', textDecorationLine: 'underline' },
});
