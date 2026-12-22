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
