// Drives the exported web app (npm run build:web) in Chromium. The map and weather services are mocked.
// CHROMIUM_PATH picks another browser. Screenshots go to e2e/out.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { jpeg } from '../test/exif-maker.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const out = join(root, 'e2e/out');
assert.ok(existsSync(join(dist, 'index.html')), 'Run "npm run build:web" first');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// --- The site, served the way GitHub Pages does.
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.startsWith('/snowflake/') ? join(dist, normalize(path.slice('/snowflake'.length))) : '';
  if (file.endsWith('/')) file += 'index.html';
  const found = file.startsWith(dist) && existsSync(file) && statSync(file).isFile();
  if (!found) file = join(dist, '404.html');
  if (!existsSync(file)) return res.writeHead(404).end();
  res.writeHead(found ? 200 : 404, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const home = `http://localhost:${server.address().port}/snowflake/`;

// --- A small resort.
const base = { lat: 42.49, lng: 44.49 }; // Gudauri
const at = (x, y) => ({ lat: base.lat - y / 110540, lon: base.lng + x / (111320 * Math.cos((base.lat * Math.PI) / 180)) });
const line = (id, tags, ...points) => ({ type: 'way', id, tags, geometry: points.map(([x, y]) => at(x, y)) });
const run = (difficulty, name) => ({ 'piste:type': 'downhill', 'piste:difficulty': difficulty, name });
const resort = {
  elements: [
    line(1, run('easy', 'Blue One'), [-800, -900], [-500, -300], [-200, 0], [0, 600]),
    line(2, run('intermediate', 'Red Two'), [700, -900], [500, 0], [100, 600]),
    line(3, run('advanced', 'Black Three'), [900, -900], [800, 0], [200, 700]),
    line(4, { aerialway: 'gondola', name: 'Main Gondola' }, [0, 700], [0, -1000]),
    { type: 'node', id: 5, ...at(-200, 60), tags: { amenity: 'restaurant', name: 'დრუნკ ჩერი', 'name:en': 'Drunk Cherry', cuisine: 'georgian;pizza', opening_hours: 'Mo-Fr 10:00-22:00; Sa,Su 09:00-23:00', website: 'https://example.com', phone: '+995 555 123' } },
  ],
};
const forecast = {
  elevation: 1234,
  current: { temperature_2m: -7.4, wind_speed_10m: 21, weather_code: 73 },
  daily: {
    time: [0, 1, 2, 3, 4].map((d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)),
    weather_code: [73, 3, 0, 45, 86], temperature_2m_max: [-3, -2, 1, 0, -5], temperature_2m_min: [-11, -9, -6, -8, -13],
    snowfall_sum: [12.5, 0, 0, 1.4, 20], wind_gusts_10m_max: [45, 30, 20, 25, 60],
  },
};

// --- The browser.
const fromPlaywright = chromium.executablePath();
const installed = ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
// Without the full browser, Playwright itself finds its headless one.
const executablePath = process.env.CHROMIUM_PATH || (process.env.CI || existsSync(fromPlaywright) ? undefined : installed);
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({
  viewport: { width: 390, height: 800 }, locale: 'he-IL', timezoneId: 'Asia/Tbilisi', hasTouch: true, isMobile: true,
  permissions: ['geolocation'], geolocation: { latitude: base.lat, longitude: base.lng, accuracy: 5 },
});
const page = await context.newPage();
page.setDefaultTimeout(10000);
// Browsers in tests have no height, so it follows the position: 200 m south is 100 m down.
await page.addInitScript(() => Object.defineProperty(GeolocationCoordinates.prototype, 'altitude', { get() { return 2300 + (this.latitude - 42.49) * 55000; } }));

const errors = [];
const asked = [];
page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
// A pretend Supabase with one trip, for builds that have a backend. No real one is ever contacted.
const me = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', is_anonymous: true, user_metadata: {} };
const trip = { id: '00000000-0000-4000-8000-0000000000aa', name: 'גודאורי 2026', code: 'ABCD234567' };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tbilisi' }).format(new Date());
let joined = false, erased = false;
const positions = [], rows = [], files = new Map();
let offline = false;
function supabase(route) {
  const request = route.request();
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const answer = (json, status = 200) => route.fulfill({ status, headers, json });
  const path = new URL(request.url()).pathname;
  if (request.method() === 'OPTIONS') return answer({});
  if (path.endsWith('/auth/v1/settings')) return answer({ external: { google: true, facebook: false, anonymous_users: true } });
  if (path.endsWith('/auth/v1/signup')) {
    me.user_metadata = request.postDataJSON().data;
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return answer({ access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: me.id, exp })}.x`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user: me });
  }
  if (path.endsWith('/rpc/join_group')) {
    if (request.postDataJSON().group_code !== trip.code) return answer({ code: 'P0001', message: 'bad-code' }, 400);
    joined = true;
    return answer(trip);
  }
  if (path.endsWith('/rpc/storage_used')) return answer(files.size * 300000);
  if (path.endsWith('/groups')) {
    // One trip is asked for as a single row.
    if (/items_at/.test(request.url())) return answer({ items_at: `v${rows.length}` });
    return answer(joined ? [trip] : []);
  }
  if (path.includes('/storage/v1/object/sign/') && request.method() === 'GET') return route.fulfill({ headers, contentType: 'image/jpeg', body: files.get(path.split('/photos/')[1]) ?? Buffer.alloc(0) });
  if (path.includes('/storage/v1/object/sign/')) return answer(request.postDataJSON().paths.map((p) => ({ path: p, signedURL: `/object/sign/photos/${p}?token=x`, error: null })));
  if (path.includes('/storage/v1/object/photos')) {
    if (request.method() !== 'POST') return answer([]);
    if (offline) return route.abort();
    files.set(path.split('/photos/')[1], request.postDataBuffer());
    return answer({ Key: path, Id: 'x' });
  }
  if (path.endsWith('/rest/v1/photos')) {
    if (request.method() === 'POST') { rows.push({ id: `p${rows.length}`, user_id: me.id, profiles: { name: 'אלכס', color: 2 }, ...request.postDataJSON() }); return answer(null, 201); }
    return answer([...rows].sort((a, b) => b.t - a.t));
  }
  if (path.endsWith('/positions')) {
    if (request.method() === 'POST') positions.push(request.postDataJSON());
    if (request.method() === 'DELETE') erased = true;
    return answer(request.method() === 'GET' ? [{ user_id: 'other', lat: base.lat + 0.004, lng: base.lng + 0.004, t: Date.now() - 120000 }] : []);
  }
  if (path.endsWith('/day_stats')) return answer([{ user_id: me.id, day: today, km: 18.4, down: 3120, runs: 9, first_lift: 545, rest: 35, top: 3200 }, { user_id: 'other', day: today, km: 22.1, down: 2750, runs: 11, first_lift: 530, rest: 80, top: 3100 }]);
  if (path.endsWith('/group_members')) return answer([{ user_id: me.id, profiles: { name: me.user_metadata.name, color: me.user_metadata.color } }, { user_id: 'other', profiles: { name: 'דנה', color: 5 } }]);
  return answer([]);
}
const backend = process.env.EXPO_PUBLIC_SUPABASE_URL || /https:\/\/\w+\.supabase\.co/.exec(readFileSync(join(root, 'src/cloud-config.ts'), 'utf8'))?.[0];
if (backend) await context.routeWebSocket(/\/realtime\//, () => {}); // Accepts the live-updates connection and stays silent.
await context.route((url) => url.origin !== new URL(home).origin && url.protocol.startsWith('http'), (route) => {
  const { host } = new URL(route.request().url());
  asked.push(host);
  if (backend && host === new URL(backend).host) return supabase(route);
  if (host === 'nominatim.openstreetmap.org')
    return route.fulfill({ json: [{ name: 'הר הבדיקה', display_name: 'הר הבדיקה, Test Valley, Testland', lat: String(base.lat + 0.0001), lon: String(base.lng) }] });
  if (host === 'he.wikipedia.org') return route.fulfill({ json: {} });
  if (host.includes('overpass')) return route.fulfill({ json: resort });
  if (host === 'api.open-meteo.com') return route.fulfill({ json: forecast });
  if (host === 'www.google.com') return route.fulfill({ body: 'maps' });
  if (!backend || host !== new URL(backend).host) errors.push(`unexpected request to ${host}`);
  return route.abort();
});

const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (name) => page.getByRole('tab', { name }).click();
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });
const text = () => page.evaluate(() => document.body.innerText);
const saved = () => page.evaluate(() => new Promise((ok, no) => {
  const open = indexedDB.open('snowflake', 1);
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const get = open.result.transaction('kv').objectStore('kv').get('data');
    get.onsuccess = () => { open.result.close(); ok(get.result); };
    get.onerror = () => no(get.error);
  };
}));
const until = async (what, f, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await page.waitForTimeout(200);
  }
};
/** Shapes in the largest drawing on screen; icons are small. */
const shapes = () => page.evaluate(() => {
  const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
  const svg = [...document.querySelectorAll('svg')].sort((a, b) => area(b) - area(a))[0];
  return svg && area(svg) > 40000 ? svg.querySelectorAll('path, polyline, polygon, line').length : 0;
});
const fits = async (where) => {
  const wide = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > w) return [`page is ${document.documentElement.scrollWidth} wide`];
    // Content inside a sideways scroller or a drawing may be wider on purpose.
    const inner = (e) => { for (let p = e; p; p = p.parentElement) if (p.tagName === 'svg' || p.closest('[data-testid=mountains]') || p.getAttribute('aria-hidden') === 'true' || /auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
    return [...document.querySelectorAll('#root *')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width && r.height && (r.right > w + 1 || r.left < -1) && !inner(e);
    }).slice(0, 3).map((e) => `${e.tagName} "${(e.textContent ?? '').slice(0, 40)}"`);
  });
  assert.deepEqual(wide, [], `${where} is wider than the screen`);
};

let failed = 0;
async function step(name, f) {
  try {
    await f();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(e.message).split('\n').slice(0, 12).join('\n     ')}`);
    await shot(`failed-${failed}`).catch(() => {});
    await page.reload().catch(() => {}); // so that an open dialog does not fail the next steps too
  }
}

const tabs = ['מפה', 'הקלטה', 'תמונות', 'חברים'];
const menu = async (name) => { await button('תפריט').click(); await page.getByTestId('drawer').getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(350); };
try {
  await step('opens in Hebrew, right to left', async () => {
    await page.goto(home);
    await page.getByLabel('השם שלכם').waitFor(); // The first visit opens the login window.
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).direction), 'rtl');
    assert.equal(await page.getByRole('tab').count(), tabs.length);
    await shot('1-start');
  });
  await step('the login window can wait, and does not come back by itself', async () => {
    await button('המשך').click();
    await until('a missing name is explained', async () => (await text()).includes('כתבו שם'));
    await button('להמשיך בלי טיול משותף').click();
    await page.getByRole('tab', { name: 'מפה' }).waitFor();
    await until('the answer is saved', async () => JSON.stringify((await saved()) ?? '').includes('welcomed'));
    await page.reload();
    await page.getByRole('tab', { name: 'מפה' }).waitFor();
    await page.waitForTimeout(600);
    assert.equal(await page.getByLabel('השם שלכם').count(), 0);
  });
  const drawn = async (name, ways = (n) => n === 4) => {
    await until('the map is saved', async () => { const m = (await saved())?.map; return m?.name === name && ways(m.ways.length); });
    await until('the map is drawn', async () => (await shapes()) >= 4);
  };
  await step('find a place by name', async () => {
    await tab('מפה');
    await button('בחירת אתר סקי').first().click();
    await page.getByLabel('שם אתר הסקי').fill('Test');
    await button('חיפוש').click();
    await button(/הר הבדיקה/).first().click();
    await drawn('הר הבדיקה');
    assert.ok(asked.includes('nominatim.openstreetmap.org') && asked.some((h) => h.includes('overpass')));
    await page.getByText('OpenStreetMap').first().waitFor();
  });
  await step('a restaurant on the map says what it is', async () => {
    await button('הגדלה').click();
    await until('it has a name when zoomed in', () => page.evaluate(() => [...document.querySelectorAll('[data-testid=map] text')].some((x) => x.textContent === 'Drunk Cherry')));
    await page.waitForTimeout(400);
    await shot('2-names');
    const icon = await until('the icon is drawn', () => page.evaluate(() => { const c = [...document.querySelectorAll('[data-testid=map] circle')].find((x) => x.getAttribute('r') === '11.5'); const r = c?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
    await page.mouse.click(icon.x + 6, icon.y - 5);
    await page.getByRole('header', { name: 'Drunk Cherry' }).or(page.getByRole('heading', { name: 'Drunk Cherry' })).first().waitFor();
    await page.waitForTimeout(500);
    await shot('2-place');
    const t = await text();
    assert.ok(t.includes('מסעדה, גאורגי, פיצה') && t.includes('10:00-22:00') && t.includes('ב׳-ו׳'), t);
    const [popup] = await Promise.all([context.waitForEvent('page'), button('פתיחה ב-Google Maps').click()]);
    await popup.close();
    assert.ok(asked.includes('www.google.com'));
    await button('סגירה').click();
    await page.waitForTimeout(600);
  });
  await step('choose Gudauri from the list', async () => {
    await button('בחירת אתר סקי').first().click();
    await page.getByLabel('שם אתר הסקי').fill('גודוורי');
    await page.waitForTimeout(500);
    await shot('2-search');
    assert.equal(await page.getByRole('dialog').getByRole('button', { name: /^גודאורי/ }).or(button(/^גודאורי/)).count() > 0, true, 'a misspelled name is found');
    const before = asked.length;
    await button(/גודאורי/).first().click();
    await drawn('גודאורי', (n) => n > 40);
    assert.equal(asked.slice(before).filter((h) => /overpass|nominatim|githubusercontent/.test(h)).length, 0, 'Gudauri is built in');
    await until('the mountains are drawn', () => page.evaluate(() => { const e = document.querySelector('[data-testid=mountains]'); const i = e?.querySelector('img') ?? e; return i?.naturalWidth > 1000 && e.getBoundingClientRect().height > 600; }));
    await shot('2-map');
  });
  await step('where am I', async () => {
    await button('איפה אני').click();
    await page.waitForTimeout(1000);
    await shot('3-here');
    await button('הגדלה').click();
    await page.waitForTimeout(400);
    for (let i = 0; i < 3; i++) await button('הגדלה').click();
    await page.waitForTimeout(400);
    await shot('3-close');
    await button('הצגת כל המפה').click();
  });
  await step('add a point', async () => {
    await button('נקודה חדשה').click();
    await page.mouse.click(195, 380); // Then a tap on the map places it.
    await page.getByLabel('הערה').fill('ליד הרכבל');
    await shot('4-point');
    await button('שמירה').click();
    const [pin] = await until('the point is saved', async () => { const p = (await saved())?.pins; return p?.length && p; });
    await until('it says that it worked', async () => (await text()).includes('הנקודה על המפה'));
    await shot('4-done');
    assert.equal(pin.note, 'ליד הרכבל');
    assert.ok(Math.abs(pin.lat - base.lat) < 0.03 && Math.abs(pin.lng - base.lng) < 0.03, `point at ${pin.lat}, ${pin.lng}`);
  });
  await step('a window closes with a swipe, and a point leads to a route', async () => {
    await page.waitForTimeout(700);
    const flag = page.getByRole('button', { name: /^נקודת מפגש/ });
    await flag.click();
    await page.waitForTimeout(500);
    const x = await button('סגירה').boundingBox();
    await page.mouse.move(195, x.y + 20);
    await page.mouse.down();
    await page.mouse.move(195, x.y + 90, { steps: 5 });
    await page.mouse.move(195, x.y + 190, { steps: 5 });
    await page.mouse.up();
    await until('the swipe closes it', async () => !(await button('קחו אותי לשם').count()));
    await flag.click();
    await page.waitForTimeout(500);
    await shot('4-window');
    await button('קחו אותי לשם').click();
    await button('ניקוי מסלול').waitFor();
    await page.waitForTimeout(900);
    await shot('4-route');
    await fits('the route');
    await button('ניקוי מסלול').click();
    await button('נקודה חדשה').waitFor();
  });
  await step('the map and the point survive a reload', async () => {
    const before = asked.length;
    await page.reload();
    await tab('מפה');
    await until('the map is drawn', async () => (await shapes()) >= 4);
    const d = await saved();
    assert.equal(d.pins.length, 1);
    assert.ok(d.map.ways.length > 40);
    assert.equal(asked.slice(before).filter((h) => /overpass|nominatim/.test(h)).length, 0, 'the saved map is not downloaded again');
    await shot('5-reloaded');
  });
  await step('record a run', async () => {
    await tab('הקלטה');
    await button('התחלת הקלטה').click();
    await button('סיום הקלטה').waitFor();
    for (let i = 1; i <= 10; i++) {
      const p = at(0, i * 20);
      await context.setGeolocation({ latitude: p.lat, longitude: p.lon, accuracy: 5 });
      await page.waitForTimeout(800);
    }
    await shot('6-recording');
    await button('סיום הקלטה').click();
    await button('התחלת הקלטה').waitFor();
    const trip = (await saved()).trips.at(-1);
    assert.ok(trip.stop > trip.start);
    const km = await until('a distance on screen', async () => Number((await text()).match(/(\d+[.,]\d+)\s*ק[״"]מ(?!\S)/)?.[1].replace(',', '.') ?? 0));
    assert.ok(km >= 0.1 && km <= 0.3, `${km} km for a 0.2 km run`);
    await page.waitForTimeout(800);
    await shot('7-recorded');
    assert.ok(/(1[5-9]\d|2[0-4]\d) מ׳\s*ירידה מצטברת|ירידה מצטברת/.test(await text()));
    await page.getByLabel(/^גרף גובה, מ-\d+ עד \d+ מטר$/).waitFor();
  });
  await step('the day plays again on the map', async () => {
    await button('שידור חוזר').click();
    await button('השהיה').waitFor();
    const height = async () => Number((await page.getByTestId('replay-height').innerText()).match(/\d+/)[0]);
    const first = await height();
    await until('the replay moves', async () => Math.abs((await height()) - first) > 5);
    await button('השהיה').click();
    await shot('7-replay');
    const box = await page.getByTestId('altitude').last().boundingBox();
    await page.mouse.click(box.x + box.width - 2, box.y + 40);
    await until('dragging the graph moves the day', async () => (await height()) < first - 60);
    await button('סגירת ההדמיה').click();
  });
  await step('the day becomes a picture', async () => {
    await button('שיתוף היום').click();
    await until('the card is drawn', () => page.getByTestId('card').evaluate((i) => i.naturalWidth === 1080));
    await shot('7-card');
    const [file] = await Promise.all([page.waitForEvent('download'), button('שיתוף או שמירה').click()]);
    const jpg = readFileSync(await file.path());
    assert.deepEqual([...jpg.subarray(0, 3)], [0xff, 0xd8, 0xff]);
    assert.ok(jpg.length > 30000, `${jpg.length} bytes`);
  });
  await step('take a photo with its location', async () => {
    await tab('תמונות');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button('צילום').click()]);
    await chooser.setFiles(join(root, 'assets/icon.png'));
    const photo = await until('the photo has a location', async () => (await saved())?.photos.find((p) => p.lat != null));
    assert.ok(Math.abs(photo.lat - base.lat) < 0.01);
    await until('the photo is shown', () => page.evaluate(() => [...document.querySelectorAll('img')].some((i) => i.src.startsWith('blob:') && i.naturalWidth > 0)));
    await shot('8-photo');
    await page.getByRole('button', { name: /^תמונה, / }).first().click();
    await button('שיתוף').click();
    await until('the photo card is drawn', () => page.getByTestId('card').evaluate((i) => i.naturalWidth === 1080));
    await page.waitForTimeout(300);
    await shot('8-share');
    await button('סגירה').click();
  });
  await step('friends', async () => {
    await tab('חברים');
    await page.waitForTimeout(500);
    await shot('9-friends');
    await button('הצטרפות או טיול חדש').click();
    await page.getByLabel('השם שלכם').fill('אלכס');
    await page.getByRole('radio', { name: 'צבע 3' }).click();
    await button('כניסה עם Google').waitFor();
    assert.equal(await button('כניסה עם Facebook').count(), 0, 'Facebook is off, so it has no button');
    await shot('9-login-1');
    await button('המשך').click();
    await page.getByLabel('קוד הטיול').fill('WRONG22222');
    await button('הצטרפות לטיול').click();
    await until('a wrong code is explained', async () => (await text()).includes('לא נמצאה קבוצה עם הקוד הזה'));
    await shot('9-login-2');
    await page.getByLabel('קוד הטיול').fill(trip.code);
    await button('הצטרפות לטיול').click();
    await button('כן, שיראו אותי במפה').waitFor();
    await shot('9-login-3');
    assert.ok(!positions.length, 'nothing is sent before agreeing');
    await button('כן, שיראו אותי במפה').click();
    await until('the trip is open', async () => { const t = await text(); return t.includes(trip.code) && t.includes('אלכס (אתם)') && t.includes('דנה'); });
    await until('the position is sent', () => positions.length);
    assert.deepEqual(me.user_metadata, { name: 'אלכס', color: 2 });
    await page.waitForTimeout(900);
    await shot('9-joined');
    await button('שליחת הזמנה').click();
    await until('the invitation has a link with the code', async () => (await text()).includes(`#join-${trip.code}`));
    await button('סגירה').click();
    await page.getByRole('switch', { name: 'שיתוף המיקום שלי' }).click();
    await until('the position is erased', () => erased);
    await page.reload();
    await tab('חברים');
    await until('still signed in', async () => (await text()).includes(trip.code));
  });
  await step('photos from the gallery find their place and reach the album', async () => {
    // A real picture, with the camera's data put in after its first two bytes.
    const plain = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d'); x.fillStyle = '#48a'; x.fillRect(0, 0, 3000, 2000); x.fillStyle = '#fff'; x.fillRect(500, 900, 2000, 900); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }), 'base64');
    const withData = (o) => { const head = Buffer.from(jpeg(o)).subarray(8, -2); return Buffer.concat([plain.subarray(0, 2), head, plain.subarray(2)]); };
    const track = (await saved()).trips.at(-1);
    const pad = (n) => String(n).padStart(2, '0');
    const camera = await page.evaluate((t) => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()]; }, track.start + 5000);
    const time = `${camera[0]}:${pad(camera[1])}:${pad(camera[2])} ${pad(camera[3])}:${pad(camera[4])}:${pad(camera[5])}`;
    const list = [
      { name: 'during.jpg', mimeType: 'image/jpeg', buffer: withData({ time }) },
      { name: 'gps.jpg', mimeType: 'image/jpeg', buffer: withData({ time: '2026:12:20 09:00:00', lat: [42.5, 'N'], lng: [44.5, 'E'], alt: 3000 }) },
      { name: 'old.jpg', mimeType: 'image/jpeg', buffer: withData({ time: '2026:12:19 09:00:00' }) },
    ];
    await tab('תמונות');
    const before = (await saved()).photos.length;
    const choose = async () => { const [c] = await Promise.all([page.waitForEvent('filechooser'), button('מהגלריה').click()]); await c.setFiles(list); };
    await choose();
    await until('the result is explained', async () => (await text()).includes('נוספו 3 תמונות'), 20000);
    await shot('8-gallery');
    const photos = (await saved()).photos.slice(before);
    const [during, gps, old] = [track.start + 5000, 0, 0].map((t, i) => (i === 0 ? photos.find((p) => Math.abs(p.t - t) < 2000) : i === 1 ? photos.find((p) => p.lng === 44.5) : photos.find((p) => p.lat == null)));
    assert.ok(during && Math.abs(during.lat - base.lat) < 0.003, 'placed by the recording');
    assert.ok(gps && gps.alt === 3000, 'placed by its own GPS');
    assert.ok(old, 'a photo from another day has no place');

    offline = true;
    await button(`שיתוף עם ${trip.name}`).click();
    await until('it waits without a connection', async () => (await text()).includes('השיתוף ימשיך לבד'));
    assert.equal(rows.length, 0);
    await page.reload();
    await page.getByRole('tab', { name: 'מפה' }).waitFor();
    await page.waitForTimeout(500);
    offline = false;
    await tab('תמונות');
    await until('it continues after the connection returns', () => rows.length === 3, 45000);
    assert.equal(files.size, 6, 'each photo has a preview');
    for (const p of rows) {
      const full = files.get(p.path), small = files.get(p.thumb);
      assert.ok(small.length < full.length / 3 && small.length < 60000, `${small.length} of ${full.length}`);
      assert.ok(!full.includes('Exif'), 'the camera data is not sent');
    }
    await button('אלבום משותף').click();
    await until('the album shows them', async () => (await page.getByRole('button', { name: /^תמונה של אלכס/ }).count()) === 3);
    await choose();
    await until('the same photos are not added twice', async () => (await text()).includes('3 תמונות כבר נוספו קודם'), 20000);
    await button('סגירה').click();
    await button('שלי').click();
  });
  await step('a photo without a place is put on the map by hand', async () => {
    await page.getByRole('button', { name: /^תמונה, 19\.12/ }).click();
    await page.waitForTimeout(600); // The previous dialog fades out.
    assert.equal(await button('סימון המקום במפה').count(), 0, 'not after it was shared');
    await button('סגירה').click();
    const [c] = await Promise.all([page.waitForEvent('filechooser'), button('מהגלריה').click()]);
    const png = await page.evaluate(() => { const k = document.createElement('canvas'); k.width = 50; k.height = 40; return k.toDataURL('image/png').split(',')[1]; });
    await c.setFiles([{ name: 'IMG_20261218_080000.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }]);
    await until('it is added', async () => (await text()).includes('נוספה תמונה אחת'));
    await page.waitForTimeout(600);
    await button('סגירה').click();
    await page.getByRole('button', { name: /^תמונה, 18\.12/ }).click();
    await button('סימון המקום במפה').click();
    await until('the map asks for the place', async () => (await text()).includes('איפה צולמה התמונה'));
    await page.mouse.click(195, 380);
    await until('the place is saved', async () => (await saved()).photos.some((p) => new Date(p.t).getDate() === 18 && p.lat != null));
  });
  await step('the day as a story', async () => {
    await tab('הקלטה');
    await button('סיפור').click();
    await button('הבא').waitFor();
    const seen = [];
    for (let i = 0; i < 10 && !(await button('הטפט של היום').count()); i++) {
      await page.waitForTimeout(i === 1 ? 3600 : 900);
      seen.push(await text());
      await shot(`10-story-${i + 1}`);
      await button('הבא').click();
    }
    const all = seen.join('\n');
    assert.ok(all.includes('גודאורי') && all.includes('מטר ירידה') && all.includes('°') && all.includes('פרס השעון המעורר') && all.includes('דנה'), all.slice(0, 600));
    assert.ok(all.includes('על הרכבל כבר ב-08:50'), 'the first lift award');
    await page.waitForTimeout(700);
    await shot('10-story-end');
    await button('לראות שוב').click();
    await button('הבא').waitFor();
    await until('pages move by themselves', async () => (await page.getByLabel(/^עמוד [2-9] מתוך/).count()) > 0, 8000);
    const where = () => page.getByLabel(/^עמוד \d+ מתוך/).getAttribute('aria-label');
    const box = await button('הבא').boundingBox();
    await page.mouse.move(box.x + 60, box.y + 200);
    await page.mouse.down();
    await page.waitForTimeout(400);
    const held = await where();
    await page.waitForTimeout(5600);
    assert.equal(await where(), held, 'holding a page stops it');
    await page.mouse.up();
    await fits('the story');
    await button('סגירת הסיכום').click();
  });
  await step('the day as a wallpaper', async () => {
    await tab('תמונות');
    await button('טפט').click();
    const card = (h) => until('the wallpaper is drawn', () => page.getByTestId('card').evaluate((i, x) => i.naturalWidth === 1080 && i.naturalHeight === x, h).catch(() => false), 15000);
    await card(2400);
    await page.waitForTimeout(500);
    await shot('11-wall-collage');
    await fits('the wallpaper window');
    const tray = () => page.getByRole('checkbox').count();
    await button(/^מהיום \(/).click();
    const few = await tray();
    await button(/^כל התמונות \(/).click();
    assert.ok((await tray()) >= few + 2, `photos of other days can be used: ${few}, ${await tray()}`);
    await card(2400);
    await page.waitForTimeout(500);
    await shot('11-wall-all');
    const words = page.getByRole('textbox', { name: 'המשפט על התמונה' }), first = await words.inputValue();
    await button('משפט אחר').click();
    assert.ok((await words.inputValue()) && (await words.inputValue()) !== first, 'another phrase');
    await words.scrollIntoViewIfNeeded();
    await shot('11-wall-words');
    const [file] = await Promise.all([page.waitForEvent('download'), button('הורדה').click()]);
    const jpg = readFileSync(await file.path());
    writeFileSync(join(out, '11-saved-collage.jpg'), jpg);
    assert.ok(jpg.length > 60000 && jpg[0] === 0xff, `${jpg.length} bytes`);
    for (const [name, id] of [['תמונה', 'photo'], ['המסלול', 'route']]) {
      await page.getByText(name, { exact: true }).click();
      await page.waitForTimeout(700);
      await card(2400);
      const [f] = await Promise.all([page.waitForEvent('download'), button('הורדה').click()]);
      writeFileSync(join(out, `11-saved-${id}.jpg`), readFileSync(await f.path()));
    }
    await page.getByText('סטורי', { exact: true }).click();
    await card(1920);
    await shot('11-wall-story');
    await button('שיתוף').last().click();
    await button('שיתוף או שמירה').waitFor();
    await page.waitForTimeout(500);
    await shot('11-wall-share');
    await button('סגירה').first().click();
    await page.waitForTimeout(600);
  });
  await step('the storage meter', async () => {
    await menu('הגדרות');
    await until('it shows the space', async () => /1\.7 מתוך 1,024/.test(await text()));
    await shot('10-settings');
  });
  await step('a friend on the map', async () => {
    await tab('מפה');
    await page.getByRole('button', { name: /^דנה, / }).waitFor();
    await shot('9-map');
  });
  await step('the side panel', async () => {
    await button('תפריט').click();
    await until('it shows who is signed in', async () => (await page.getByTestId('drawer').innerText()).includes('אלכס'));
    await page.waitForTimeout(400);
    await shot('10-menu');
    await fits('the side panel');
    await page.mouse.click(20, 500);
    await until('it closes', async () => !(await page.getByTestId('drawer').count()));
  });
  await step('weather, emergency details and packing list', async () => {
    await menu('מזג אוויר');
    await until('the temperature is shown', async () => /7(\.4)?/.test(await text()) && asked.includes('api.open-meteo.com'));
    await shot('10-weather');
    await button('חירום').first().click();
    await page.getByRole('button', { name: 'חיוג 112' }).or(page.getByRole('link', { name: 'חיוג 112' })).first().waitFor();
    await until('coordinates are shown', async () => /42\.4\d+[\s\S]{0,20}44\.4\d+/.test(await text()));
    await shot('10-emergency');
    await menu('רשימת ציוד');
    const item = page.getByRole('checkbox').first();
    const name = await item.evaluate((e) => e.getAttribute('aria-label') || e.textContent);
    assert.ok(!(await item.isChecked()));
    await item.click();
    await until('the item is ticked', () => item.isChecked());
    await shot('10-more');
    await page.waitForTimeout(300);
    await page.reload();
    await menu('רשימת ציוד');
    await until('the item is still ticked', () => page.getByRole('checkbox', { name, checked: true }).count());
  });
  await step('fits a narrow phone', async () => {
    await page.setViewportSize({ width: 360, height: 640 });
    for (const name of tabs) {
      await tab(name);
      await page.waitForTimeout(300);
      await shot(`narrow-${tabs.indexOf(name) + 1}`);
      await fits(name);
    }
  });
  await step('an invitation link fills in the code', async () => {
    const other = await browser.newContext({ locale: 'he-IL', viewport: { width: 390, height: 800 } });
    await other.route((url) => url.origin !== new URL(home).origin, (route) => route.abort());
    const guest = await other.newPage();
    await guest.goto(`${home}#join-ABCD234567`);
    await guest.getByLabel('השם שלכם').fill('נועה');
    await guest.getByRole('button', { name: 'המשך' }).click();
    assert.equal(await guest.getByLabel('קוד הטיול').inputValue(), 'ABCD234567');
    assert.ok(!guest.url().includes('join'), 'the code leaves the address');
    await other.close();
  });
  await step('no errors in the page', () => assert.deepEqual(errors.filter((e) => !/status of 400|ERR_FAILED/.test(e)), [])); // The wrong trip code answers 400, and one upload was cut off on purpose.
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `${failed} failed. Screenshots: e2e/out` : 'All passed');
process.exitCode = failed ? 1 : 0;
