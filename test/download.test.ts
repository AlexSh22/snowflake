import assert from 'node:assert/strict';
import test from 'node:test';
import { download } from '../src/osm.ts';

test('a busy map server gets a second, smaller request', async (t) => {
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    asked.push(decodeURIComponent(String(init.body)));
    if (asked.length < 3) return new Response('<?xml version="1.0"?>busy');
    return Response.json({ elements: [{ type: 'way', tags: { aerialway: 'gondola', name: 'A' }, geometry: [{ lat: 47, lon: 10 }, { lat: 47.01, lon: 10 }] }] });
  });
  const map = await download('x', { lat: 47, lng: 10 });
  assert.equal(map.ways.length, 1);
  assert.deepEqual(asked.map((q) => q.includes('restaurant')), [true, true, false]);
  assert.ok(asked[2].includes('piste:type') && asked[2].includes('funicular'));
});
