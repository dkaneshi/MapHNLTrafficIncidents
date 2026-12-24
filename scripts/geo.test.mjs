import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, keyOf, within, geocode } from '../geo.js';

test('normalize Hawaii addresses', () => {
  assert.equal(normalize('590560 Pupukea Rd'), '59-560 Pupukea Rd');
  assert.equal(normalize('460336 Kam Hwy'), '46-336 Kamehameha Hwy');
  assert.equal(normalize('4380 Lawehana St'), '4380 Lawehana St');
});

test('keyOf handles missing fields', () => {
  assert.equal(keyOf({ address: 'A St' }), 'A St|');
});

test('within reads feed times as Hawaii time', () => {
  const now = Date.parse('2026-12-24T10:30:00Z'); // 12:30 AM in Hawaii
  const r = { date: '12/23/2026', time: '11:45:00 PM' };
  assert.equal(within(r, 1, now), true);
  assert.equal(within({ ...r, time: '11:15:00 PM' }, 1, now), false);
  assert.equal(within({ ...r, time: '04:45:00 PM' }, 8, now), true);
  assert.equal(within({ ...r, time: '04:15:00 PM' }, 8, now), false);
  assert.equal(within({ date: '12/24/2026', time: '12:05:00 AM' }, 1, now), true);
  assert.equal(within({ ...r, time: '04:15:00 PM' }, 0, now), true);
  assert.equal(within({}, 1, now), true);
});

test('geocode searches near the area and flags road-only matches', async () => {
  const calls = [];
  globalThis.fetch = async url => {
    const q = new URL(url).searchParams;
    calls.push([q.get('q'), q.get('viewbox')]);
    const hit = { Kahuku: { lat: 21.68, lon: -157.95, class: 'place' },
                  '57-419 Kamehameha Hwy': { lat: 21.69, lon: -157.96, class: 'highway' },
                  'Far Rd': { lat: 21.55, lon: -157.95, class: 'highway' } }[q.get('q')];
    return { ok: true, json: async () => (hit ? [hit] : []) };
  };
  assert.deepEqual(await geocode({ address: '570419 Kam Hwy', area: 'Kahuku' }),
                   { ll: [21.69, -157.96], approx: true });
  assert.equal(calls[1][1], '-158.03,21.76,-157.87,21.6'); // ±0.08° around Kahuku, not all of Oahu
  assert.deepEqual(await geocode({ address: 'Nowhere St', area: 'Kahuku' }), { ll: [21.68, -157.95], approx: true });
  // a road match far from the area's center falls back to the center, without a second search for the same road
  const before = calls.length;
  assert.deepEqual(await geocode({ address: 'Far Rd', area: 'Kahuku' }), { ll: [21.68, -157.95], approx: true });
  assert.equal(calls.length - before, 1);
});
