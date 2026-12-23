import assert from 'node:assert/strict';
import test from 'node:test';
import { gpx, stats } from '../src/track.ts';
import type { Point } from '../src/types.ts';

const run = (n: number, f: (i: number) => Partial<Point>): Point[] =>
  Array.from({ length: n }, (_, i) => ({ t: i * 3000, lat: 46, lng: 7, alt: 2000, acc: 5, ...f(i) }));

test('steady descent', () => {
  // 0.0003 degrees of latitude is about 33 m, every 3 s: about 40 km/h
  const s = stats(run(101, (i) => ({ lat: 46 - i * 0.0003, alt: 2000 - i * 5 })));
  assert.ok(Math.abs(s.km - 3.336) < 0.02, String(s.km));
  assert.ok(Math.abs(s.top - 40) < 1, String(s.top));
  assert.ok(s.down >= 490 && s.down <= 500, String(s.down));
  assert.equal(s.minutes, 5);
  assert.equal(s.gap, 3);
});
test('standing still adds nothing', () => {
  const s = stats(run(400, (i) => ({ lat: 46 + (i % 2) * 0.00003, alt: 2000 + (i % 3) * 2 })));
  assert.equal(s.km, 0);
  assert.equal(s.down, 0);
});
test('a GPS jump is ignored and a pause is reported', () => {
  const p = run(10, () => ({}));
  p[5].lat = 46.1;
  p[9].t += 90000;
  const s = stats(p);
  assert.equal(s.km, 0);
  assert.equal(s.gap, 93);
});
test('gpx', () => {
  const x = gpx(run(2, () => ({})));
  assert.match(x, /<trkpt lat="46" lon="7"><ele>2000.0<\/ele><time>1970-01-01T00:00:03.000Z/);
});

test('GPS jumps do not add distance or speed', () => {
  // Fifteen minutes of walking north at 4.3 km/h, a point every 6 s, with single leaps of 100 m.
  const walk = Array.from({ length: 150 }, (_, i) => ({ t: i * 6000, lat: 42 + i * 7.2 / 111195, lng: 44, alt: 2000, acc: 10 }));
  const jumpy = walk.map((p, i) => (i % 25 === 12 ? { ...p, lat: p.lat + 0.0009, lng: p.lng - 0.0009 } : p));
  for (const list of [walk, jumpy]) {
    const s = stats(list);
    assert.ok(Math.abs(s.km - 1.07) < 0.06, String(s.km));
    assert.ok(s.top > 3.5 && s.top < 7, String(s.top));
  }
});
test('real skiing keeps its speed', () => {
  const run = Array.from({ length: 40 }, (_, i) => ({ t: i * 3000, lat: 42 + i * 45 / 111195, lng: 44, alt: 3000 - i * 12, acc: 6 }));
  assert.ok(Math.abs(stats(run).top - 54) < 1);
});
