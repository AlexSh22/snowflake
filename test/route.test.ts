import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { graph, ideas, route, stopped, type Route } from '../src/route.ts';
import type { SkiMap, Way } from '../src/types.ts';

const w = (name: string, level: Way['level'], line: [number, number][]): Way => ({ name, level, area: false, line });
// Valley at 46.00, top at 46.02. A blue and a black run down, and a side run from half way down the blue.
const map: SkiMap = { name: 'x', lat: 46, lng: 7, saved: 0,
  ways: [
    w('Gondola', 'lift', [[46, 7], [46.02, 7]]),
    w('Blue', 'blue', [[46.0202, 7], [46.01, 7.005]]), w('Blue', 'blue', [[46.01, 7.005], [46.0002, 7]]),
    w('Black', 'black', [[46.02, 7], [46.0002, 7]]),
    w('Side', 'red', [[46.01, 7.005], [46.005, 7.015]]),
  ],
  spots: [{ kind: 'food', name: 'Hut', lat: 46.0101, lng: 7.0052 }] };
const ok = (r: ReturnType<typeof route>) => { assert.equal(typeof r, 'object', String(r)); return r as Route; };
const names = (r: Route) => r.steps.map((s) => s.name);

test('uses the lift to go up and respects the hardest level', () => {
  const g = graph(map, 'blue');
  const r = ok(route(g, { lat: 46, lng: 7 }, { lat: 46.01, lng: 7.005 }));
  assert.deepEqual(names(r), ['Gondola', 'Blue']);
  assert.ok(r.minutes > 10 && r.minutes < 30, String(r.minutes));
  assert.equal(route(g, { lat: 46, lng: 7 }, { lat: 46.005, lng: 7.015 }), 'far-end');
  assert.deepEqual(names(ok(route(graph(map, 'red'), { lat: 46, lng: 7 }, { lat: 46.005, lng: 7.015 }))), ['Gondola', 'Blue', 'Side']);
});
test('never skis up a run', () => {
  const g = graph({ ...map, ways: map.ways.filter((x) => x.level !== 'lift') }, 'black');
  assert.equal(route(g, { lat: 46.0002, lng: 7 }, { lat: 46.02, lng: 7 }), 'no-way');
});
test('two pieces of one run are one step', () => {
  assert.deepEqual(names(ok(route(graph(map, 'blue'), { lat: 46.02, lng: 7 }, { lat: 46, lng: 7 }))), ['Blue']);
});
test('far from the runs', () => {
  const g = graph(map, 'black');
  assert.equal(route(g, { lat: 46.05, lng: 7.1 }, { lat: 46, lng: 7 }), 'far-start');
  assert.equal(route(g, { lat: 46, lng: 7 }, { lat: 46.05, lng: 7.1 }), 'far-end');
  assert.equal(ok(route(g, { lat: 46.05, lng: 7.1 }, { lat: 46.0505, lng: 7.1 })).steps[0].kind, 'walk');
});
test('ideas', () => {
  const i = ideas(graph(map, 'red'), { lat: 46.02, lng: 7 }, ['Blue']);
  assert.equal(i.huts[0].name, 'Hut');
  assert.ok(i.huts[0].minutes > 2 && i.huts[0].minutes < 10);
  assert.deepEqual(i.runs.map((r) => r.way.name), ['Side']);
});
test('stopped', () => {
  const still = Array.from({ length: 80 }, (_, i) => ({ t: i * 3000, lat: 46 + (i % 2) * 0.00005, lng: 7, acc: 5 }));
  assert.equal(stopped(still), true);
  assert.equal(stopped(still.slice(0, 30)), false);
  assert.equal(stopped(still.map((p, i) => ({ ...p, lat: 46 + i * 0.0001 }))), false);
});
test('a large resort is fast enough', () => {
  const ways: Way[] = [];
  for (let k = 0; k < 400; k++) { const x = 7 + (k % 40) * 0.002, y = 46 + Math.floor(k / 40) * 0.01; ways.push(k % 4 ? w('R' + k, 'blue', Array.from({ length: 25 }, (_, i) => [y + 0.01 - i * 0.0004, x + (i % 2) * 0.0003] as [number, number])) : w('L' + k, 'lift', [[y, x], [y + 0.01, x]])); }
  const t = performance.now();
  const g = graph({ ...map, ways }, 'black');
  route(g, { lat: 46, lng: 7 }, { lat: 46.095, lng: 7.05 });
  assert.ok(performance.now() - t < 1500, String(performance.now() - t));
});
test('closed lifts are avoided', () => {
  assert.equal(route(graph(map, 'black', ['Gondola']), { lat: 46, lng: 7 }, { lat: 46.02, lng: 7 }), 'no-way');
});
test('the real Gudauri map connects', () => {
  const real: SkiMap = JSON.parse(readFileSync(new URL('../public/maps/gudauri.json', import.meta.url), 'utf8'));
  const at = (name: string, end: number) => { const [lat, lng] = real.ways.find((x) => x.level === 'lift' && x.name === name)!.line.at(end)!; return { lat, lng }; };
  for (const top of ['Sadzele', 'Kudebi', 'Khada', 'Firni', 'Kobi 1', 'Kobi 2']) {
    ok(route(graph(real, 'red'), at('Pirveli', 0), at(top, -1)));
    assert.ok(typeof route(graph(real, 'black'), at(top, -1), at('Pirveli', 0)) === 'object', `down from ${top}`);
  }
});
