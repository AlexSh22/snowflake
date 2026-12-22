// Draws the mountains under the ski map: light and shadow, bands of height, and contour lines.
// Usage: npm run relief. Reads scripts/terrain/ID.png (see fetch-terrain.ts) and writes assets/relief-ID.jpg and src/relief-data.json.
import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { contourLevel, shade } from '../src/relief.ts';
import { project } from '../src/osm.ts';
import type { SkiMap } from '../src/types.ts';

const id = process.argv[2] ?? 'gudauri', LONGEST = 2400;
const file = `public/maps/${id}.json`, map = JSON.parse(readFileSync(file, 'utf8')) as SkiMap;
const box = JSON.parse(readFileSync(`scripts/terrain/${id}.json`, 'utf8')) as { x0: number; y0: number; step: number; width: number; height: number };
const png = PNG.sync.read(readFileSync(`scripts/terrain/${id}.png`));
const W = box.width, H = box.height;
let h = Float32Array.from({ length: W * H }, (_, i) => png.data[i * 4] * 256 + png.data[i * 4 + 1] + png.data[i * 4 + 2] / 256 - 32768);
// The satellite heights are a little noisy; four light passes take the grain out without moving the ridges.
for (let pass = 0; pass < 4; pass++) for (const [a, b] of [[1, 0], [0, 1]]) {
  const from = h; h = new Float32Array(from.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sum = 0, all = 0;
    [1, 4, 6, 4, 1].forEach((w, k) => { const i = Math.min(W - 1, Math.max(0, x + a * (k - 2))), j = Math.min(H - 1, Math.max(0, y + b * (k - 2))); sum += w * from[j * W + i]; all += w; });
    h[y * W + x] = sum / all;
  }
}
const at = (x: number, y: number) => {
  const cx = Math.min(W - 1.001, Math.max(0, x)), cy = Math.min(H - 1.001, Math.max(0, y)), i = Math.floor(cx), j = Math.floor(cy), u = cx - i, v = cy - j;
  return (h[j * W + i] * (1 - u) + h[j * W + i + 1] * u) * (1 - v) + (h[(j + 1) * W + i] * (1 - u) + h[(j + 1) * W + i + 1] * u) * v;
};
const k = LONGEST / Math.max(W, H), w2 = Math.round(W * k), h2 = Math.round(H * k), rgb = Buffer.alloc(w2 * h2 * 4);
for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
  const gx = (x + 0.5) / k - 0.5, gy = (y + 0.5) / k - 0.5, z = at(gx, gy);
  const dx = (at(gx + 1, gy) - at(gx - 1, gy)) / (2 * box.step), dy = (at(gx, gy + 1) - at(gx, gy - 1)) / (2 * box.step);
  const line = contourLevel(z, Math.hypot(dx, dy) * (box.step / k));
  const c = shade(z, dx, dy).map((v) => v * (1 - line)).map((v, i) => v + [96, 122, 156][i] * line);
  // The edges fade into the empty map around them.
  const edge = Math.min(1, Math.min(x, y, w2 - 1 - x, h2 - 1 - y) / 110), f = edge * edge * (3 - 2 * edge);
  rgb.set([...c.map((v, i) => Math.round(v * f + [244, 247, 250][i] * (1 - f))), 255], (y * w2 + x) * 4);
}
writeFileSync(`assets/relief-${id}.jpg`, jpeg.encode({ data: rgb, width: w2, height: h2 }, 80).data);
writeFileSync('src/relief-data.json', JSON.stringify({ lat: map.lat, lng: map.lng, x: box.x0, y: box.y0, width: W * box.step, height: H * box.step }) + '\n');

// With good heights at hand: runs must go down and lifts up.
const height = (p: number[]) => { const q = project(map, { lat: p[0], lng: p[1] }); return at((q.x - box.x0) / box.step - 0.5, (q.y - box.y0) / box.step - 0.5); };
let turned = 0;
for (const way of map.ways) {
  if (way.area) continue;
  const climb = height(way.line[way.line.length - 1]) - height(way.line[0]);
  if (way.level === 'lift' ? climb < -20 : climb > 20) { console.log('turned', way.level, way.name || '?', Math.round(climb)); way.line.reverse(); turned++; }
}
if (turned) writeFileSync(file, JSON.stringify(map));
console.log(`${w2} x ${h2}, ${Math.round(Math.min(...[h.reduce((a, b) => Math.min(a, b), 9e9)]))}-${Math.round(h.reduce((a, b) => Math.max(a, b), 0))} m, ${turned} ways turned`);
