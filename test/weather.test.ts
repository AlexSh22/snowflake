import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { weather } from '../src/weather.ts';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const answer = (reply: Response) => {
  const urls: URL[] = [];
  globalThis.fetch = (async (url: any) => { urls.push(new URL(String(url))); return reply; }) as typeof fetch;
  return urls;
};
const reply = {
  elevation: 1230,
  current: { temperature_2m: -4.2, wind_speed_10m: 18, weather_code: 73 },
  daily: {
    time: ['2027-01-01', '2027-01-02'], weather_code: [0, 95], temperature_2m_max: [1, 2], temperature_2m_min: [-8, -7],
    snowfall_sum: [0, 12.6], wind_gusts_10m_max: [20, 70],
  },
};

test('reads the forecast', async () => {
  const urls = answer(new Response(JSON.stringify(reply)));
  const { at, ...w } = await weather({ lat: 41.83831, lng: 23.48849 });
  assert.ok(Math.abs(Date.now() - at) < 5000);
  assert.deepEqual(w, {
    temp: -4.2, wind: 18, sky: 'שלג', height: 1230,
    days: [
      { date: '2027-01-01', min: -8, max: 1, snow: 0, gust: 20, sky: 'בהיר' },
      { date: '2027-01-02', min: -7, max: 2, snow: 12.6, gust: 70, sky: 'סופת רעמים' },
    ],
  });
  assert.equal(urls[0].searchParams.get('latitude'), '41.838');
  assert.equal(urls[0].searchParams.get('longitude'), '23.488');
  // Every field that is read must also be requested.
  for (const part of ['current', 'daily'] as const)
    assert.deepEqual(urls[0].searchParams.get(part)!.split(',').sort(), Object.keys(reply[part]).filter((k) => k !== 'time').sort());
});
test('a server error is reported', async () => {
  answer(new Response('', { status: 503 }));
  await assert.rejects(weather({ lat: 1, lng: 2 }), /HTTP 503/);
});
