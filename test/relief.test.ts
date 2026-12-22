import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { project } from '../src/osm.ts';
import { contourLevel, reliefBox, shade } from '../src/relief.ts';
import type { SkiMap } from '../src/types.ts';

test('the mountains cover every run in Gudauri', () => {
  const map = JSON.parse(readFileSync(new URL('../public/maps/gudauri.json', import.meta.url), 'utf8')) as SkiMap;
  const b = reliefBox(map)!;
  for (const w of map.ways) for (const [lat, lng] of w.line) {
    const p = project(map, { lat, lng });
    assert.ok(p.x > b.x + 1000 && p.x < b.x + b.width - 1000 && p.y > b.y + 1000 && p.y < b.y + b.height - 1000, w.name);
  }
  // Another starting point moves the picture, not the mountain.
  const other = { lat: map.lat + 0.01, lng: map.lng };
  assert.ok(Math.abs(reliefBox(other)!.y - b.y - 1105) < 2);
  assert.equal(reliefBox({ lat: 46, lng: 7 }), null);
});
test('light comes from the north-west, and stays light enough to read on', () => {
  const sum = (c: number[]) => c.reduce((a, b) => a + b);
  assert.ok(sum(shade(2500, 0.4, 0.4)) > sum(shade(2500, 0, 0)) && sum(shade(2500, 0, 0)) > sum(shade(2500, -0.4, -0.4)));
  for (const s of [-2, -0.5, 0, 0.5, 2]) for (const v of shade(2000, s, s)) assert.ok(v >= 140 && v <= 255);
});
test('contour lines', () => {
  assert.ok(contourLevel(2400, 2) > contourLevel(2450, 2) && contourLevel(2450, 2) > 0);
  assert.equal(contourLevel(2425, 2), 0);
});
