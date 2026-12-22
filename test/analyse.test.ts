import assert from 'node:assert/strict';
import test from 'node:test';
import { bearing, compass, legs } from '../src/analyse.ts';
import type { Point, SkiMap } from '../src/types.ts';

// Up a lift going north, then down a run going south beside it, twice.
const day = (noise = 0) => {
  const p: Point[] = [];
  let t = 0;
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i <= 100; i++) p.push({ t: (t += 3000), lat: 46 + i * 0.0002, lng: 7, alt: 1500 + i * 5 + (i % 2) * noise, acc: 5 });
    for (let i = 0; i <= 100; i++) p.push({ t: (t += 3000), lat: 46.02 - i * 0.0002, lng: 7.002, alt: 2000 - i * 5 + (i % 2) * noise, acc: 5 });
  }
  return p;
};
const map: SkiMap = { name: 'x', lat: 46, lng: 7, saved: 0, spots: [], ways: [
  { name: 'Lift A', level: 'lift', area: false, line: [[46, 7], [46.02, 7]] },
  { name: 'Run B', level: 'red', area: false, line: [[46.02, 7.002], [46, 7.002]] },
] };

test('counts and names runs and lifts', () => {
  for (const noise of [0, 9]) {
    const l = legs(day(noise), map);
    assert.deepEqual(l.map((x) => x.kind), ['lift', 'run', 'lift', 'run']);
    assert.deepEqual(l.map((x) => x.names[0]), ['Lift A', 'Run B', 'Lift A', 'Run B']);
    assert.ok(l.every((x) => Math.abs(x.metres - 500) < 15));
  }
});
test('flat ground has no runs', () => {
  assert.deepEqual(legs(day().map((p, i) => ({ ...p, alt: 1500 + (i % 7) })), map), []);
  assert.deepEqual(legs([], null), []);
});
test('direction', () => {
  assert.equal(compass(bearing({ lat: 46, lng: 7 }, { lat: 46, lng: 7.1 })), 'מזרח');
  assert.equal(compass(bearing({ lat: 46, lng: 7 }, { lat: 46.1, lng: 6.999 })), 'צפון');
});
