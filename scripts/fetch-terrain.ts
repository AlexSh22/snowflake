// Fetches the heights around a resort once, as a picture where each pixel is one height on a 10 m grid.
// Usage: node --experimental-strip-types scripts/fetch-terrain.ts gudauri
// Source: Terrain Tiles on AWS (Mapzen/Tilezen), here from NASA's SRTM. No key is needed.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { project, unproject } from '../src/osm.ts';
import { heightAt } from './heights.ts';
import type { SkiMap } from '../src/types.ts';

const STEP = 10, AROUND = 3000;
const id = process.argv[2] ?? 'gudauri';
const map = JSON.parse(readFileSync(`public/maps/${id}.json`, 'utf8')) as SkiMap;
const all = map.ways.flatMap((w) => w.line.map(([lat, lng]) => project(map, { lat, lng })));
const x0 = Math.floor((Math.min(...all.map((p) => p.x)) - AROUND) / 100) * 100, y0 = Math.floor((Math.min(...all.map((p) => p.y)) - AROUND) / 100) * 100;
const width = Math.ceil((Math.max(...all.map((p) => p.x)) + AROUND - x0) / STEP), height = Math.ceil((Math.max(...all.map((p) => p.y)) + AROUND - y0) / STEP);

const out = new PNG({ width, height });
for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
  const p = unproject(map, x0 + (i + 0.5) * STEP, y0 + (j + 0.5) * STEP), h = await heightAt(p.lat, p.lng);
  const v = Math.round((h + 32768) * 256), k = (j * width + i) * 4;
  out.data[k] = v >> 16; out.data[k + 1] = (v >> 8) & 255; out.data[k + 2] = v & 255; out.data[k + 3] = 255;
}
mkdirSync('scripts/terrain', { recursive: true });
writeFileSync(`scripts/terrain/${id}.png`, PNG.sync.write(out, { colorType: 2 }));
writeFileSync(`scripts/terrain/${id}.json`, JSON.stringify({ x0, y0, step: STEP, width, height }) + '\n');
console.log(`${id}: ${width} x ${height}`);
