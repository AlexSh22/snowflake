import assert from 'node:assert/strict';
import test from 'node:test';
import { legs } from '../src/analyse.ts';
import { placeAt, profile, sample, shares, squeeze } from '../src/chart.ts';
import type { Point } from '../src/types.ts';

// One lift up, then one run down, a point every 3 s.
export const day: Point[] = Array.from({ length: 201 }, (_, i) => ({ t: 1000 + i * 3000, lat: 42.47 + (i <= 100 ? i : 200 - i) * 0.0002, lng: 44.48 + (i > 100 ? 0.002 : 0), alt: 2000 + (i <= 100 ? i : 200 - i) * 5, acc: 5 }));

test('sampling keeps the ends and drops poor points', () => {
  const s = sample(day, 50);
  assert.equal(s.length, 50);
  assert.deepEqual([s[0].t, s[49].t], [day[0].t, day[200].t]);
  assert.equal(sample([{ ...day[0], alt: null }, { ...day[1], acc: 90 }, day[2]]).length, 1);
});
test('the profile is coloured by lift and run and stays inside its box', () => {
  const p = profile(sample(day), legs(day, null), 300, 120)!;
  assert.deepEqual([p.low, p.high], [2000, 2500]);
  assert.deepEqual(p.parts.map((x) => x.kind).filter((k) => k !== 'other'), ['lift', 'run']);
  const numbers = p.parts.map((x) => x.d).join('').match(/[\d.-]+/g)!.map(Number);
  numbers.forEach((n, i) => assert.ok(n >= 0 && n <= (i % 2 ? 120 : 300), String(n)));
  assert.ok(p.y(2500) < p.y(2000));
});
test('a flat walk stays flat, and too little data draws nothing', () => {
  const flat = profile(sample(day.map((p, i) => ({ ...p, alt: 2000 + (i % 2) }))), [], 300, 120)!;
  assert.ok(Math.abs(flat.y(2000) - flat.y(2001)) < 3);
  assert.equal(profile(sample(day.slice(0, 1)), [], 300, 120), null);
  assert.equal(profile(sample(day), [], 0, 120), null);
});
test('replay position', () => {
  const s = sample(day);
  assert.equal(placeAt(s, 0).point.alt, 2000);
  assert.ok(Math.abs(placeAt(s, 0.5).point.alt - 2500) < 1);
  assert.equal(placeAt(s, 2).point.lat, day[200].lat);
  assert.ok(placeAt(s, 0.251).point.alt! > placeAt(s, 0.25).point.alt!);
});
test('replay shortens breaks and never goes back in time', () => {
  const hour = 3600000;
  const withBreak = sample([...day.slice(0, 100), ...day.slice(100).map((p) => ({ ...p, t: p.t + hour }))]);
  const s = squeeze(withBreak);
  assert.ok(s[s.length - 1].t - s[0].t < 12 * 60000);
  s.forEach((p, i) => assert.ok(!i || p.t >= s[i - 1].t));
  const sitting = sample(Array.from({ length: 300 }, (_, i) => ({ ...day[0], t: i * 3000 })));
  const q = squeeze(sitting);
  assert.ok(q[299].t - q[0].t <= 63000);
});
test('bars', () => {
  assert.deepEqual(shares([5, 10, 0]), [0.5, 1, 0]);
  assert.deepEqual(shares([0, 0]), [0, 0]);
  assert.deepEqual(shares([]), []);
});
