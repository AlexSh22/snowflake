export type Point = { t: number; lat: number; lng: number; alt: number | null; acc: number | null };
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

export function stats(points: Point[]): Stats {
  const s: Stats = { km: 0, down: 0, top: 0, minutes: 0, gap: 0 };
  if (points.length < 2) return s;
  s.minutes = (points[points.length - 1].t - points[0].t) / 60000;
  for (let i = 1; i < points.length; i++) s.gap = Math.max(s.gap, (points[i].t - points[i - 1].t) / 1000);

  const good = points.filter((p) => p.acc == null || p.acc <= 30);
  let last = good[0];
  let alt: number | null = null;
  for (const p of good) {
    const d = metres(last, p);
    const sec = (p.t - last.t) / 1000;
    if (d >= MOVE_STEP && sec > 0) {
      const kmh = (d / sec) * 3.6;
      // Faster than any skier: a GPS jump, not movement.
      if (kmh < 150) {
        s.km += d / 1000;
        s.top = Math.max(s.top, kmh);
      }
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
  return s;
}

export function gpx(points: Point[]) {
  const rows = points.map(
    (p) =>
      `<trkpt lat="${p.lat}" lon="${p.lng}">${p.alt == null ? '' : `<ele>${p.alt.toFixed(1)}</ele>`}<time>${new Date(p.t).toISOString()}</time></trkpt>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Snowflake" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>\n${rows.join('\n')}\n</trkseg></trk></gpx>\n`;
}
