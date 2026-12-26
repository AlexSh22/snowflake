import assert from 'node:assert/strict';
import test from 'node:test';
import { legs } from '../src/analyse.ts';
import { awards, highlights, longestBreak, pickPhotos } from '../src/day.ts';
import { compare, LONGEST, phrase, phrases } from '../src/phrases.ts';
import { SIZE, tiles, wallpaper, type Wall } from '../src/wallpaper.ts';
import type { Point } from '../src/types.ts';

const MIN = 60000;
const at = (min: number, by = 'a') => ({ t: min * MIN, by });
test('photos are spread over the day', () => {
  const morning = Array.from({ length: 30 }, (_, i) => at(i / 10));
  const all = [...morning, at(200), at(400)];
  const p = pickPhotos(all, 3);
  assert.deepEqual(p.map((x) => x.t / MIN > 100), [false, true, true]);
  assert.equal(new Set(pickPhotos(all, 6)).size, 6);
  assert.equal(pickPhotos(all.slice(0, 2), 6).length, 2);
  assert.deepEqual(pickPhotos([], 4), []);
});
test("everyone's photos get a chance", () => {
  const list = Array.from({ length: 40 }, (_, i) => at(i * 10, i % 10 === 5 ? 'b' : 'a'));
  assert.ok(pickPhotos(list, 6).some((p) => p.by === 'b'));
});

const base = new Date(2026, 11, 23, 9, 0).getTime();
const day: Point[] = [];
for (let k = 0, t = base; k < 2; k++) for (let i = 0; i <= 200; i++) { t += 3000; day.push({ t, lat: 42.47 + (i <= 100 ? i : 200 - i) * 0.0002, lng: 44.48, alt: 2000 + (i <= 100 ? i : 200 - i) * 5, acc: 5 }); }
const lunch: Point[] = [...day, ...Array.from({ length: 45 }, (_, i) => ({ ...day[day.length - 1], t: day[day.length - 1].t + (i + 1) * MIN }))];
test('highlights', () => {
  const h = highlights(lunch, legs(day, null).map((l) => (l.kind === 'run' ? { ...l, names: ['Soliko 1'] } : l)));
  assert.equal(h.top, 2500);
  assert.deepEqual(h.favourite, { name: 'Soliko 1', times: 2 });
  assert.ok(h.rest >= 45 && h.rest <= 47, String(h.rest));
  assert.equal(h.firstLift, 9 * 60);
  assert.deepEqual(highlights([], []), { top: null, favourite: null, longest: null, rest: 0, firstLift: null });
});
test('a short stop is not a break', () => assert.equal(longestBreak(day), 0));
test('awards need someone to compare with, and never mention speed', () => {
  const two = [{ by: 'אלכס', runs: 9, down: 3000, km: 18, firstLift: 545, rest: 30 }, { by: 'דנה', runs: 12, down: 2500, km: 20, firstLift: 530, rest: 70 }];
  const list = awards(two, [{ by: 'דנה' }, { by: 'דנה' }, { by: 'אלכס' }]);
  assert.deepEqual(list.map((a) => a.who), ['אלכס', 'דנה', 'דנה', 'דנה']);
  assert.ok(list[1].what.includes('08:50'));
  assert.ok(!/מהיר/.test(JSON.stringify(list)));
  assert.deepEqual(awards(two.slice(0, 1), [{ by: 'אלכס' }]), []);
  assert.deepEqual(awards([{ by: 'a', runs: 1, down: 5, km: 1 }, { by: 'b', runs: 1, down: 4, km: 1 }], []).map((a) => a.title), ['גביע כוח המשיכה']);
});
test('phrases fit the day, fit the picture, and stay the same', () => {
  const plain = { runs: 8, down: 2000, km: 12, photos: 5 };
  const days = [plain, { ...plain, runs: 0 }, { ...plain, runs: 0, photos: 0 }, { ...plain, runs: 20, down: 9000, snow: 20, cold: -15, top: 3200, rest: 80, firstLift: 530, friends: 3, favourite: { name: 'Soliko 1', times: 4 } }, { ...plain, days: 4 }];
  for (const d of days) {
    const list = phrases(d);
    assert.ok(list.length >= 2 && list.every((x) => x.length > 5 && [...x].length <= LONGEST), JSON.stringify(list));
    assert.equal(new Set(list).size, list.length);
    assert.equal(phrase(d, '2026-12-23'), phrase(d, '2026-12-23'));
  }
  assert.ok(!phrases(plain).some((x) => x.includes('שלג טרי')) && phrases(days[3]).some((x) => x.includes('Soliko 1')));
  assert.ok(new Set(Array.from({ length: 10 }, (_, i) => phrase(plain, `2026-12-${i + 10}`))).size > 2);
  assert.ok(!phrases({ ...plain, favourite: { name: 'x'.repeat(40), times: 9 } }).some((x) => x.includes('xxx')));
});
test('towers', () => {
  assert.equal(compare(300), null);
  assert.equal(compare(700), 'ירדתם פעמיים את הגובה של מגדל אייפל');
  assert.equal(compare(4200), 'ירדתם 5 פעמים את הגובה של בורג׳ ח׳ליפה');
});

test('collage boxes fill the space without touching', () => {
  const area = { x: 40, y: 600, w: 1000, h: 1200 };
  for (let n = 1; n <= 6; n++) {
    const b = tiles(n, area);
    assert.equal(b.length, n);
    for (const x of b) assert.ok(x.x >= 39.9 && x.y >= 599.9 && x.x + x.w <= 1040.1 && x.y + x.h <= 1800.1 && x.w > 200 && x.h > 200, JSON.stringify(x));
    b.forEach((p, i) => b.slice(i + 1).forEach((q) => assert.ok(p.x + p.w < q.x || q.x + q.w < p.x || p.y + p.h < q.y || q.y + q.h < p.y)));
  }
  assert.deepEqual(tiles(0, area), []);
});
const wall: Wall = { place: 'גודאורי', date: '23.12.2026', headline: 'יום יפה', weather: '‎-4°, שלג', runs: 2, down: 1000, km: 8.8, top: 2500, photos: ['a.jpg', 'b.jpg', 'c.jpg'], points: day, legs: legs(day, null) };
test('every style and size draws', () => {
  for (const style of ['collage', 'photo', 'route'] as const) for (const size of ['phone', 'story'] as const) {
    const p = wallpaper(wall, style, size);
    assert.deepEqual([p.width, p.height], [SIZE[size].width, SIZE[size].height]);
    assert.ok(!/NaN|undefined|Infinity/.test(p.xml), `${style} ${size}`);
    assert.equal((p.xml.match(/<image /g) ?? []).length, style === 'collage' ? 3 : style === 'photo' ? 1 : 0);
    assert.ok(p.xml.includes('גודאורי') && p.xml.includes('>1000<') && !p.xml.includes('42.47'));
    const ids = [...p.xml.matchAll(/ id="(\w+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length);
  }
});
test('a day without a recording or without photos still works', () => {
  const none = { ...wall, runs: 0, down: 0, km: 0, top: null, points: [], legs: [] };
  assert.ok(!/NaN|undefined/.test(wallpaper(none, 'collage', 'phone').xml));
  assert.ok(!wallpaper({ ...none, photos: [] }, 'collage', 'phone').xml.includes('<image'));
  assert.ok(!/<script/.test(wallpaper({ ...wall, place: '<script>', photos: ['"><script>'] }, 'photo', 'story').xml));
});
