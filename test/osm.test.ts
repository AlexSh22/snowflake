import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { download, nearest, parse, project, query, search, unproject } from '../src/osm.ts';
import type { SkiMap } from '../src/types.ts';

const base = { lat: 41.82, lng: 23.48 };
/** Overpass geometry from metres east and south of the base. */
const at = (x: number, y: number) => {
  const p = unproject(base, x, y);
  return { lat: p.lat, lon: p.lng };
};
const way = (id: number, tags: Record<string, string>, ...line: ([number, number] | null)[]) => ({
  type: 'way', id, tags, geometry: line.map((p) => p && at(...p)),
});
const box = (x: number, y: number, half: number) => {
  const a = at(x - half, y + half), b = at(x + half, y - half);
  return { minlat: a.lat, minlon: a.lon, maxlat: b.lat, maxlon: b.lon };
};
const piste = (difficulty?: string) => ({ 'piste:type': 'downhill', ...(difficulty && { 'piste:difficulty': difficulty }) });

const elements = [
  way(1, { ...piste('novice'), name: 'Baby' }, [0, 0], [100, 100]),
  way(2, { ...piste('easy'), name: 'Pista 5', 'name:he': 'מסלול 5' }, [0, 0], [100, 200]),
  way(3, { ...piste('intermediate'), 'piste:name': 'Tomba' }, [500, 0], [500, 1000]),
  way(4, { ...piste('advanced'), 'piste:ref': '9' }, [900, 0], [900, 900]),
  way(5, { ...piste('expert'), ref: '10' }, [1000, 0], [1000, 900]),
  way(6, piste(), [1100, 0], [1100, 900]),
  way(7, { ...piste('easy'), area: 'yes' }, [0, 0], [50, 0], [50, 50], [0, 0]),
  way(8, { aerialway: 'gondola', name: 'Bansko Gondola' }, [-300, -300], [-300, 700]),
  way(9, { railway: 'funicular' }, [-400, 0], [-400, 500]),
  // `null` marks a node outside the requested area.
  way(10, { ...piste('easy'), name: 'Cut' }, null, [0, 300], [0, 400], null),
  way(11, { ...piste('easy'), name: 'One point' }, null, [0, 300]),
  { type: 'way', id: 12, tags: piste('easy') },
  { type: 'node', id: 20, ...at(120, 210), tags: { tourism: 'alpine_hut', name: 'Hut' } },
  { type: 'node', id: 21, ...at(130, 210), tags: { amenity: 'cafe' } },
  { type: 'way', id: 22, bounds: box(550, 500, 40), tags: { amenity: 'parking', name: 'P1' } },
  { type: 'relation', id: 23, bounds: box(-300, 600, 20), tags: { amenity: 'clinic' } },
  { type: 'node', id: 24, ...at(0, 50), tags: { amenity: 'toilets' } },
  { type: 'node', id: 25, ...at(5000, 5000), tags: { amenity: 'restaurant', name: 'Far away' } },
  { type: 'relation', id: 26, tags: { amenity: 'parking', name: 'No position' } },
  { type: 'node', id: 27, ...at(0, 0), tags: { shop: 'ski' } },
];
const map = parse({ elements }, 'בנסקו', base, 123);
const named = (name: string) => map.ways.find((w) => w.name === name)!;

test('runs, lifts and their names', () => {
  assert.deepEqual({ name: map.name, lat: map.lat, lng: map.lng, saved: map.saved }, { name: 'בנסקו', ...base, saved: 123 });
  assert.deepEqual(map.ways.map((w) => [w.name, w.level]), [
    ['Baby', 'easy'], ['מסלול 5', 'blue'], ['Tomba', 'red'], ['9', 'black'], ['10', 'black'], ['', 'other'], ['', 'blue'],
    ['Bansko Gondola', 'lift'], ['', 'lift'], ['Cut', 'blue'],
  ]);
  assert.deepEqual(map.ways.filter((w) => w.area).length, 1);
});
test('missing points are skipped and a line needs two', () => {
  assert.equal(named('Cut').line.length, 2);
  assert.equal(named('One point'), undefined);
});
test('spots near the runs are kept, with a position from bounds when needed', () => {
  assert.deepEqual(map.spots.map((s) => [s.kind, s.name]), [['food', 'Hut'], ['food', ''], ['parking', 'P1'], ['aid', ''], ['toilets', '']]);
  const p = project(base, map.spots[2]);
  assert.ok(Math.hypot(p.x - 550, p.y - 500) < 2, JSON.stringify(p));
});
test('an empty answer gives an empty map', () => {
  for (const json of [{}, null, { elements: [] }, { elements: [{ type: 'node', id: 1 }] }])
    assert.deepEqual(parse(json, 'x', base, 1), { name: 'x', ...base, saved: 1, ways: [], spots: [] });
});

test('project and unproject agree', () => {
  for (const [x, y] of [[0, 0], [1234, -987], [-8000, 8000]]) {
    const p = project(base, unproject(base, x, y));
    assert.ok(Math.hypot(p.x - x, p.y - y) < 1e-6);
  }
  assert.ok(project(base, { lat: base.lat + 0.01, lng: base.lng }).y < 0, 'north is up');
  assert.ok(project(base, { lat: base.lat, lng: base.lng + 0.01 }).x > 0, 'east is right');
});

test('nearest measures to the line between points, up to the limit', () => {
  // 500 m from both ends of Tomba, and 30 m beside it.
  assert.equal(nearest(map, unproject(base, 530, 500))?.name, 'Tomba');
  assert.equal(nearest(map, unproject(base, 590, 500)), null);
  assert.equal(nearest(map, unproject(base, 590, 500), 100)?.name, 'Tomba');
  // Past the end of the line, the distance is to its last point.
  assert.equal(nearest(map, unproject(base, 500, 1050))?.name, 'Tomba');
  assert.equal(nearest(map, unproject(base, 500, 1070)), null);
  // The closer of two; an unnamed run is not an answer.
  assert.equal(nearest(map, unproject(base, 960, 500))?.name, '10');
  assert.equal(nearest(map, unproject(base, 1100, 500)), null);
  assert.equal(nearest(null, base), null);
});

test('query text', () => {
  const q = query({ lat: 41.8234567, lng: 23.4 }, 5000);
  assert.match(q, /^\[out:json\]\[timeout:60\];/);
  assert.match(q, /way\["piste:type"="downhill"\]\(around:5000,41\.82346,23\.40000\);/);
  assert.match(q, /out geom tags;$/);
  assert.equal(q.match(/around:/g)?.length, 6);
});

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
type Call = { url: string; init: RequestInit };
function answer(...replies: (() => Response)[]) {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), init });
    return replies[calls.length - 1]();
  }) as typeof fetch;
  return calls;
}
const ok = (json: unknown) => () => new Response(JSON.stringify(json));

test('download posts the query', async () => {
  const calls = answer(ok({ elements }));
  const m: SkiMap = await download('Bansko', base);
  assert.equal(m.ways.length, map.ways.length);
  assert.ok(Date.now() - m.saved < 5000);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(new URLSearchParams(String(calls[0].init.body)).get('data'), query(base));
});
test('download turns to the second server', async () => {
  const bad: [string, () => Response][] = [
    ['an error inside HTTP 200', ok({ elements: [], remark: 'runtime error: Query timed out in "query" at line 3 after 61 seconds.' })],
    ['a busy server', () => new Response('busy', { status: 429 })],
    ['an answer that is not JSON', () => new Response('<html>')],
  ];
  for (const [what, first] of bad) {
    const calls = answer(first, ok({ elements }));
    assert.equal((await download('x', base)).ways.length, map.ways.length, what);
    assert.notEqual(new URL(calls[0].url).host, new URL(calls[1].url).host);
  }
});
test('download fails when both servers fail', async () => {
  const busy = () => new Response('', { status: 504 });
  answer(busy, busy, busy, busy);
  await assert.rejects(download('x', base), /HTTP 504/);
});
test('search', async () => {
  const calls = answer(ok([
    { name: 'בנסקו', display_name: 'בנסקו, Bansko, Blagoevgrad, 2770, Bulgaria', lat: '41.8383', lon: '23.4885' },
    { name: '', display_name: 'Bansko Ski, Bulgaria', lat: '1', lon: '2' },
  ]));
  assert.deepEqual(await search('בנסקו & co'), [
    { name: 'בנסקו', detail: 'Blagoevgrad, 2770, Bulgaria', lat: 41.8383, lng: 23.4885 },
    { name: 'Bansko Ski', detail: 'Bulgaria', lat: 1, lng: 2 },
  ]);
  assert.equal(new URL(calls[0].url).searchParams.get('q'), 'בנסקו & co');
  assert.ok(new Headers(calls[0].init.headers).get('user-agent')?.includes('Snowflake'));
});
test('details of a place', () => {
  const run = way(1, { ...piste('easy') }, [0, 0], [0, 500]);
  const spot = (tags: Record<string, string>) => parse({ elements: [run, { type: 'node', id: 2, ...at(5, 50), tags }] }, 'x', base, 1).spots[0];
  assert.deepEqual({ ...spot({ amenity: 'restaurant', name: 'დრუნკ ჩერი', 'name:en': 'Drunk Cherry', cuisine: 'georgian', opening_hours: 'Mo-Su 10:00-22:00', website: 'www.a.ge', phone: '+995 1' }), lat: 0, lng: 0 },
    { kind: 'food', name: 'Drunk Cherry', type: 'restaurant', local: 'დრუნკ ჩერი', cuisine: 'georgian', hours: 'Mo-Su 10:00-22:00', web: 'https://www.a.ge', phone: '+995 1', lat: 0, lng: 0 });
  assert.equal(spot({ amenity: 'pub', name: 'P' }).type, 'bar');
  assert.equal(spot({ amenity: 'cafe', website: 'javascript:alert(1)' }).web, undefined);
});
test('a Hebrew search also asks the Hebrew Wikipedia', async () => {
  const seen: string[] = [];
  globalThis.fetch = (async (url: any) => {
    seen.push(new URL(String(url)).host);
    return Response.json(String(url).includes('wikipedia')
      ? { query: { pages: [{ title: 'בלי מקום', index: 1 }, { title: 'אינסברוק', index: 2, description: 'עיר באוסטריה', coordinates: [{ lat: 47.26, lon: 11.39 }] }] } }
      : [{ name: 'Innsbruck', display_name: 'Innsbruck, Tirol, Austria', lat: '47.265', lon: '11.393' }]);
  }) as typeof fetch;
  assert.deepEqual(await search('אינסברוק'), [{ name: 'אינסברוק', detail: 'עיר באוסטריה', lat: 47.26, lng: 11.39 }]);
  assert.equal(seen.length, 2);
  await search('Innsbruck');
  assert.equal(seen.length, 3);
});
