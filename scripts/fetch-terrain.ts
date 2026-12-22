// Fetches the heights around a resort once, as a picture where each pixel is one height on a 10 m grid.
// Usage: node --experimental-strip-types scripts/fetch-terrain.ts gudauri
// Source: Terrain Tiles on AWS (Mapzen/Tilezen), here from NASA's SRTM. No key is needed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { project, unproject } from '../src/osm.ts';
import type { SkiMap } from '../src/types.ts';

const Z = 13, STEP = 10, AROUND = 3000;
const id = process.argv[2] ?? 'gudauri';
const map = JSON.parse(readFileSync(`public/maps/${id}.json`, 'utf8')) as SkiMap;
const all = map.ways.flatMap((w) => w.line.map(([lat, lng]) => project(map, { lat, lng })));
const x0 = Math.floor((Math.min(...all.map((p) => p.x)) - AROUND) / 100) * 100, y0 = Math.floor((Math.min(...all.map((p) => p.y)) - AROUND) / 100) * 100;
const width = Math.ceil((Math.max(...all.map((p) => p.x)) + AROUND - x0) / STEP), height = Math.ceil((Math.max(...all.map((p) => p.y)) + AROUND - y0) / STEP);

const tiles = new Map<string, PNG>();
async function tile(x: number, y: number) {
  const key = `${x}/${y}`;
  if (!tiles.has(key)) {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${key}.png`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`${key}: HTTP ${r.status}`);
    tiles.set(key, PNG.sync.read(Buffer.from(await r.arrayBuffer())));
  }
  return tiles.get(key)!;
}
async function pixel(px: number, py: number) {
  const t = await tile(Math.floor(px / 256), Math.floor(py / 256)), i = ((py % 256) * 256 + (px % 256)) * 4;
  return t.data[i] * 256 + t.data[i + 1] + t.data[i + 2] / 256 - 32768;
}
const n = 256 * 2 ** Z, out = new PNG({ width, height });
for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
  const p = unproject(map, x0 + (i + 0.5) * STEP, y0 + (j + 0.5) * STEP), r = (p.lat * Math.PI) / 180;
  const fx = ((p.lng + 180) / 360) * n - 0.5, fy = ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n - 0.5;
  const ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, w = fy - iy;
  const h = (await pixel(ix, iy)) * (1 - u) * (1 - w) + (await pixel(ix + 1, iy)) * u * (1 - w) + (await pixel(ix, iy + 1)) * (1 - u) * w + (await pixel(ix + 1, iy + 1)) * u * w;
  const v = Math.round((h + 32768) * 256), k = (j * width + i) * 4;
  out.data[k] = v >> 16; out.data[k + 1] = (v >> 8) & 255; out.data[k + 2] = v & 255; out.data[k + 3] = 255;
}
mkdirSync('scripts/terrain', { recursive: true });
writeFileSync(`scripts/terrain/${id}.png`, PNG.sync.write(out, { colorType: 2 }));
writeFileSync(`scripts/terrain/${id}.json`, JSON.stringify({ x0, y0, step: STEP, width, height }) + '\n');
console.log(`${id}: ${width} x ${height}, ${tiles.size} tiles`);
