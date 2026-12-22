import assert from 'node:assert/strict';
import test from 'node:test';
import { legs } from '../src/analyse.ts';
import { dayCard, photoCard } from '../src/card.ts';
import type { Point } from '../src/types.ts';

const day: Point[] = Array.from({ length: 201 }, (_, i) => ({ t: 1000 + i * 3000, lat: 42.47654 + (i <= 100 ? i : 200 - i) * 0.0002, lng: 44.48321, alt: 2000 + (i <= 100 ? i : 200 - i) * 5, acc: 5 }));
const card = { place: 'גודאורי', date: '23.12.2026', name: 'אלכס', runs: 1, down: 500.4, km: 4.44, points: day, legs: legs(day, null) };

test('day card shows the totals', () => {
  const { xml, width, height } = dayCard(card);
  assert.deepEqual([width, height], [1080, 1350]);
  for (const t of ['גודאורי', 'אלכס, 23.12.2026', '>1<', '>ירידה<', '>500<', '>4.4<']) assert.ok(xml.includes(t), t);
  assert.ok(!/NaN|undefined|Infinity/.test(xml));
});
test('a shared picture does not give the exact location away', () => {
  const { xml } = dayCard(card);
  assert.ok(!xml.includes('42.47') && !xml.includes('44.48'));
});
test('works without a track or a name', () => {
  const { xml } = dayCard({ ...card, name: undefined, points: [], legs: [], runs: 0, down: 0, km: 0 });
  assert.ok(xml.includes('>23.12.2026<') && !/NaN|undefined/.test(xml));
});
test('names from other people cannot break out of the picture', () => {
  for (const xml of [dayCard({ ...card, place: '<script>"&\'', name: '</text><image href="http://x"/>' }).xml, photoCard({ href: 'a"b<c', width: 100, height: 100, title: '<b>', detail: '&' }).xml]) {
    assert.ok(!/<script|<b>|<image href="http|a"b/.test(xml));
    assert.equal((xml.match(/<svg/g) ?? []).length, 1);
  }
});
test('photo card keeps the shape within limits', () => {
  const size = (width: number, height: number) => { const c = photoCard({ href: 'x', width, height, title: 'a', detail: 'b' }); return c.width / c.height; };
  assert.ok(Math.abs(size(4000, 3000) - 4 / 3) < 0.01);
  assert.ok(Math.abs(size(3000, 4000) - 0.8) < 0.01);
  assert.ok(Math.abs(size(9000, 1000) - 1.91) < 0.01);
  assert.ok(size(0, 0) > 0);
});
test('long texts are cut', () => {
  assert.ok(dayCard({ ...card, place: 'א'.repeat(80) }).xml.includes('…'));
});
