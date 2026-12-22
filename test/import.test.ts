import assert from 'node:assert/strict';
import test from 'node:test';
import { cameraTime, nameTime, readExif } from '../src/exif.ts';
import { freeTime, placeAtTime } from '../src/match.ts';
import type { Point } from '../src/types.ts';
import { jpeg } from './exif-maker.ts';

test('reads time and place, in both byte orders', () => {
  for (const le of [true, false]) {
    const r = readExif(jpeg({ time: '2026:12:23 10:15:30', offset: '+04:00', lat: [42.4775, 'N'], lng: [44.4803, 'E'], alt: 2196, le }));
    assert.equal(r.t, Date.UTC(2026, 11, 23, 6, 15, 30));
    assert.ok(Math.abs(r.place!.lat - 42.4775) < 1e-4 && Math.abs(r.place!.lng - 44.4803) < 1e-4);
    assert.equal(r.place!.alt, 2196);
  }
  const south = readExif(jpeg({ lat: [33.9, 'S'], lng: [70.1, 'W'] }));
  assert.ok(south.place!.lat < 0 && south.place!.lng < 0 && south.t === null && south.place!.alt === null);
});
test('a hidden position is no position', () => assert.equal(readExif(jpeg({ time: '2026:12:23 10:15:30', lat: [0, 'N'], lng: [0, 'E'] })).place, null));
test('broken files are only unknown', () => {
  const good = jpeg({ time: '2026:12:23 10:15:30', lat: [42, 'N'], lng: [44, 'E'], alt: 1 });
  for (let n = 0; n < good.length; n += 3) readExif(good.slice(0, n));
  for (let i = 0; i < 400; i++) { const b = good.slice(); b[(i * 37) % b.length] = (i * 91) & 255; const r = readExif(b); if (r.place) assert.ok(Math.abs(r.place.lat) <= 90); }
  assert.deepEqual(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), { t: null, place: null });
});
test('times from text and from file names', () => {
  assert.equal(cameraTime('2026:12:23 10:15:00', '-05:30'), Date.UTC(2026, 11, 23, 15, 45));
  assert.equal(cameraTime('2026:12:23 10:15:00'), new Date(2026, 11, 23, 10, 15).getTime());
  for (const bad of ['0000:00:00 00:00:00', '', undefined, 'yesterday']) assert.equal(cameraTime(bad), null);
  assert.equal(nameTime('IMG_20261223_101500.jpg'), new Date(2026, 11, 23, 10, 15).getTime());
  assert.equal(nameTime('PXL_20261223_061500123.jpg'), Date.UTC(2026, 11, 23, 6, 15));
  assert.equal(nameTime('Screenshot_2026-12-23-10-15-00.png'), new Date(2026, 11, 23, 10, 15).getTime());
  for (const bad of ['IMG-20261223-WA0004.jpg', 'photo.jpg', 'IMG_20261399_101500.jpg', null]) assert.equal(nameTime(bad), null);
});

const p = (min: number, lat: number, alt: number | null = 2000): Point => ({ t: min * 60000, lat, lng: 44.5, alt, acc: 5 });
test('finds the place on the recorded route', () => {
  const track = [p(0, 42.40), p(1, 42.41, 2100), p(2, 42.42)];
  const m = placeAtTime(track, 30000)!;
  assert.ok(Math.abs(m.lat - 42.405) < 1e-9 && m.alt === 2050);
  assert.equal(placeAtTime(track, 60000)!.lat, 42.41);
  assert.equal(placeAtTime(track, -2 * 60000)!.lat, 42.40);
  assert.equal(placeAtTime(track, 4 * 60000)!.lat, 42.42);
  assert.equal(placeAtTime(track, 30 * 60000), null);
  assert.equal(placeAtTime([], 0), null);
});
test('does not guess across a hole in the recording', () => {
  const moved = [p(0, 42.40), p(20, 42.50)];
  assert.equal(placeAtTime(moved, 10 * 60000), null);
  assert.equal(placeAtTime(moved, 20000)!.lat, 42.40);
  const lunch = [p(0, 42.40), p(20, 42.4005)];
  assert.ok(placeAtTime(lunch, 10 * 60000));
  assert.equal(placeAtTime([p(0, 42.4), p(300, 42.4)], 150 * 60000), null);
});
test('photos from the same second stay apart', () => {
  const used = new Set([1000]);
  assert.deepEqual([freeTime(1000, used), freeTime(1000, used), freeTime(5000.4, used)], [1001, 1002, 5000]);
});
