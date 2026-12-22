// Asks the real map and weather services about one resort and prints what came back.
// Run rarely: these are free public servers.
import { download, search } from '../src/osm.ts';
import { findResorts } from '../src/resorts.ts';
import { graph, route } from '../src/route.ts';
import { metres } from '../src/track.ts';
import type { Way } from '../src/types.ts';
import { weather } from '../src/weather.ts';

const resort = findResorts('Gudauri')[0];
const count = (keys: string[]) => {
  const n: Record<string, number> = {};
  for (const k of keys) n[k] = (n[k] ?? 0) + 1;
  return n;
};
let failed = false;
const part = async (name: string, f: () => Promise<void>) => {
  try { await f(); } catch (e) { failed = true; console.log(`FAILED ${name}:`, e); }
};

await part('search', async () => {
  const found = await search(resort.en);
  for (const f of found) console.log(`search: ${f.name} (${f.detail}), ${(metres(f, resort) / 1000).toFixed(1)} km from the position in the list`);
  if (!found.length) throw new Error('nothing found');
  for (const text of ['סן מרטן דה בלוויל', 'ולדיזוטו', 'אתר סקי שימבולק', 'אינסברוק']) console.log(`search ${text}:`, (await search(text)).map((f) => `${f.name} (${f.detail}) ${f.lat.toFixed(2)},${f.lng.toFixed(2)}`));
});
await part('weather', async () => console.log('weather:', await weather(resort)));
await part('map', async () => {
  const map = await download(resort.name, resort);
  const lifts = map.ways.filter((w) => w.level === 'lift');
  console.log('ways per level:', count(map.ways.map((w) => w.level)));
  console.log('areas:', map.ways.filter((w) => w.area).length, 'unnamed:', map.ways.filter((w) => !w.name).length);
  console.log('lifts:', lifts.map((w) => w.name || '?').join(', '));
  console.log('spots:', count(map.spots.map((s) => s.kind)));
  console.log('size in KB:', Math.round(JSON.stringify(map).length / 1024));
  if (!lifts.length || lifts.length === map.ways.length) throw new Error('no runs or no lifts');

  const g = graph(map, 'red');
  console.log('route nodes:', g.at.length, 'edges:', g.out.reduce((n, e) => n + e.length, 0));

  // The map has no heights, so ask for those of the lift ends: up to 100 places in one request.
  const some = lifts.slice(0, 50);
  const place = ([lat, lng]: [number, number]) => ({ lat, lng });
  const ends = some.flatMap((w) => [place(w.line[0]), place(w.line[w.line.length - 1])]);
  const heights = () => fetch(`https://api.open-meteo.com/v1/elevation?latitude=${ends.map((p) => p.lat)}&longitude=${ends.map((p) => p.lng)}`, { signal: AbortSignal.timeout(20000) });
  // The free server sometimes drops a connection, so one more try after a pause.
  const r = await heights().catch(async () => { await new Promise((ok) => setTimeout(ok, 15000)); return heights(); });
  if (!r.ok) throw new Error(`heights: HTTP ${r.status}`);
  const { elevation } = (await r.json()) as { elevation: number[] };
  const height = (w: Way, end: 0 | 1) => elevation[some.indexOf(w) * 2 + end];
  const down = some.filter((w) => height(w, 0) > height(w, 1) + 10);
  console.log('lifts drawn from top to bottom, which routing would use the wrong way:', down.map((w) => w.name || '?'));
  const low = some.reduce((a, b) => (height(b, 0) < height(a, 0) ? b : a));
  const high = some.reduce((a, b) => (height(b, 1) > height(a, 1) ? b : a));
  const way = route(g, place(low.line[0]), place(high.line[high.line.length - 1]));
  console.log(`route at red from the bottom of ${low.name || '?'} (${height(low, 0)} m) to the top of ${high.name || '?'} (${height(high, 1)} m):`,
    typeof way === 'string' ? way : `${Math.round(way.minutes)} minutes: ${way.steps.map((s) => `${s.kind} ${s.name}`.trim()).join(' > ')}`);
});
process.exitCode = failed ? 1 : 0;
