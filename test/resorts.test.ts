import assert from 'node:assert/strict';
import test from 'node:test';
import { findResorts, resortsNear, RESORTS } from '../src/resorts.ts';

test('recognises the resort you are in', () => {
  assert.equal(resortsNear({ lat: 42.4775, lng: 44.48 })[0].resort.en, 'Gudauri');
  assert.equal(resortsNear({ lat: 32.06, lng: 34.85 }).length, 0);
});
test('search', () => {
  assert.equal(findResorts('gudauri')[0].en, 'Gudauri');
  assert.equal(findResorts('גודאורי')[0].en, 'Gudauri');
  assert.equal(findResorts('val disere')[0].en, "Val d'Isère");
  assert.equal(findResorts('').length, RESORTS.length);
  assert.equal(new Set(RESORTS.map((r) => r.en)).size, RESORTS.length);
});
test('Hebrew spellings people really type', () => {
  for (const [typed, en] of [['ישגל', 'Ischgl'], ['סולדן', 'Sölden'], ['זרמט', 'Zermatt'], ['וולטורנס', 'Val Thorens'], ['גודוורי', 'Gudauri'], ['סאלבאך', 'Saalbach'], ['סן אנטון', 'St. Anton'], ['ואל דיזר', "Val d'Isère"], ['לביניו', 'Livigno'], ['ischgel', 'Ischgl'], ['גודאורי ', 'Gudauri'], ['הר חרמון', 'Mount Hermon']])
    assert.equal(findResorts(typed)[0]?.en, en, typed);
});
test('countries and areas', () => {
  assert.ok(findResorts('אוסטריה').every((r) => r.country === 'אוסטריה') && findResorts('אוסטריה').length > 15);
  assert.ok(findResorts('דולומיטים').some((r) => r.en === 'Alta Badia'));
  assert.deepEqual(findResorts('תל אביב'), []);
});
test('no two resorts share a position, so each finds its own map', () => assert.equal(new Set(RESORTS.map((r) => `${r.lat},${r.lng}`)).size, RESORTS.length));
