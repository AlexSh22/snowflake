import { project } from './osm.ts';
import data from './relief-data.json' with { type: 'json' };
import type { Place } from './types.ts';

/** Where the mountain picture lies, in metres from `base`. Null away from Gudauri, the only resort that has one. */
export function reliefBox(base: Place) {
  const o = project(base, data);
  if (Math.hypot(o.x, o.y) > 15000) return null;
  return { x: o.x + data.x, y: o.y + data.y, width: data.width, height: data.height };
}
/** Colour of the ground at height `z`, with slopes `dx` to the east and `dy` to the south. Light comes from the north-west, as on printed maps. */
export function shade(z: number, dx: number, dy: number): [number, number, number] {
  const n = Math.hypot(dx, dy, 1), light = (dx * 0.5 + dy * 0.5 + 0.7071) / n / 0.7071; // 1 on flat ground
  const side = (-dx * 0.7071 + dy * 0.7071) / n;
  const t = Math.max(0, Math.min(1, (z - 1500) / 1700));
  // Valleys are a little greener, the heights are snow. Always light, so that the runs and names stay readable.
  const base = [222 + 28 * t, 233 + 18 * t, 232 + 22 * t], shadow = [150, 176, 214];
  const k = Math.max(0, Math.min(1, (1 - light) * 0.85)), up = Math.max(0, Math.min(1, (light - 1) * 0.9)) + Math.max(0, side) * 0.08;
  return base.map((b, i) => Math.min(255, b + (shadow[i] - b) * k + (255 - b) * Math.min(1, up))) as [number, number, number];
}
/** How strongly a contour line shows at height `z`, where one pixel climbs `rise` metres. Every 50 m, stronger every 200 m. */
export function contourLevel(z: number, rise: number): number {
  const near = (gap: number) => Math.abs(z - Math.round(z / gap) * gap) / Math.max(rise, 0.05);
  return Math.max(Math.max(0, 1 - near(50) / 0.9) * 0.28, Math.max(0, 1 - near(200) / 1.3) * 0.55);
}
