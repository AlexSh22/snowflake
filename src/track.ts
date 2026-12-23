import type { Point } from './types.ts';
export type Stats = { km: number; down: number; top: number; minutes: number; gap: number };

const rad = Math.PI / 180;
export function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** GPS altitude jitters, so descent only counts once it passes this many metres. */
const ALT_STEP = 8;
/** GPS drifts while you stand still, so shorter moves are ignored. */
const MOVE_STEP = 8;

/**
 * Takes out GPS jumps: each position becomes the middle one of itself and up to two neighbours on each side.
 * Steady movement stays as it was, while a point that leaps away and back disappears. Heights and times are kept.
 */
export function smooth(points: Point[]): Point[] {
  const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
  return points.map((p, i) => {
    let n = 0;
    while (n < 2 && points[i - n - 1] && points[i + n + 1] && p.t - points[i - n - 1].t <= 20000 && points[i + n + 1].t - p.t <= 20000) n++;
    if (!n) return p;
    const near = points.slice(i - n, i + n + 1);
    return { ...p, lat: middle(near.map((q) => q.lat)), lng: middle(near.map((q) => q.lng)) };
  });
}

/** Top speed counts only when it lasts this long, because one wrong point looks like a very fast second. */
const TOP_SECONDS = 9;

export function stats(points: Point[]): Stats {
  const s: Stats = { km: 0, down: 0, top: 0, minutes: 0, gap: 0 };
  if (points.length < 2) return s;
  s.minutes = (points[points.length - 1].t - points[0].t) / 60000;
  for (let i = 1; i < points.length; i++) s.gap = Math.max(s.gap, (points[i].t - points[i - 1].t) / 1000);

  const good = smooth(points.filter((p) => p.acc == null || p.acc <= 30));
  let last = good[0];
  let alt: number | null = null;
  for (const p of good) {
    const d = metres(last, p);
    const sec = (p.t - last.t) / 1000;
    if (d >= MOVE_STEP && sec > 0) {
      const kmh = (d / sec) * 3.6;
      // Faster than any skier: a GPS jump, not movement.
      if (kmh < 150) s.km += d / 1000;
      last = p;
    }
    if (p.alt != null) {
      if (alt == null) alt = p.alt;
      else if (Math.abs(p.alt - alt) >= ALT_STEP) {
        if (p.alt < alt) s.down += alt - p.alt;
        alt = p.alt;
      }
    }
  }
  for (let i = 0, j = 0; j < good.length; j++) {
    while (i + 1 < j && good[j].t - good[i + 1].t >= TOP_SECONDS * 1000) i++;
    const sec = (good[j].t - good[i].t) / 1000, d = metres(good[i], good[j]);
    // A long silence says nothing about speed.
    if (sec >= TOP_SECONDS && sec <= 30 && d >= MOVE_STEP && (d / sec) * 3.6 < 150) s.top = Math.max(s.top, (d / sec) * 3.6);
  }
  return s;
}

export function gpx(points: Point[]) {
  const rows = points.map(
    (p) =>
      `<trkpt lat="${p.lat}" lon="${p.lng}">${p.alt == null ? '' : `<ele>${p.alt.toFixed(1)}</ele>`}<time>${new Date(p.t).toISOString()}</time>${p.acc == null ? '' : `<extensions><accuracy>${Math.round(p.acc)}</accuracy></extensions>`}</trkpt>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Snowflake" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>\n${rows.join('\n')}\n</trkseg></trk></gpx>\n`;
}
