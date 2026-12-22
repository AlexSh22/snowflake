import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test, { before } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { cleanName, imageType, loginCode, switchedOn, toError } from '../src/cloud-errors.ts';

/** A real Postgres with the parts of Supabase that the migrations rely on. */
const stub = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage;
  grant usage on schema auth, storage, public to anon, authenticated;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant all on storage.objects, storage.buckets to anon, authenticated;
  create publication supabase_realtime;
  -- Supabase's generous defaults: the migration must not depend on them being absent.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [ann, ben, eve, dan] = [1, 2, 3, 4].map(id);
const db = new PGlite();

type Row = Record<string, any>;
async function as(role: string, uid: string, sql: string, args: unknown[] = []): Promise<Row[]> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query<Row>(sql, args)).rows;
  });
}
const user = (uid: string, sql: string, args?: unknown[]) => as('authenticated', uid, sql, args);
const denied = (p: Promise<unknown>) => assert.rejects(p, /permission denied|row-level security/);
const create = async (uid: string, name = 'Trip'): Promise<Row> => (await user(uid, 'select public.create_group($1) as g', [name]))[0].g;
const join = async (uid: string, code: string): Promise<Row> => (await user(uid, 'select public.join_group($1) as g', [code]))[0].g;
const leave = (uid: string, g: string) => user(uid, 'select public.leave_group($1)', [g]);
const pin = (uid: string, g: string) => user(uid, `insert into pins (group_id, t, kind, note, lat, lng) values ($1, 1, 'meet', 'hi', 46, 7) returning id, user_id`, [g]);
const photo = (uid: string, g: string, path: string) => user(uid, 'insert into photos (group_id, t, path, lat, lng) values ($1, 1, $2, 46, 7) returning id', [g, path]);
const move = (uid: string, g: string, t: number) => user(uid, `insert into positions (group_id, t, lat, lng) values ($1, $2, 46, 7)
  on conflict (group_id, user_id) do update set group_id = excluded.group_id, t = excluded.t, lat = excluded.lat, lng = excluded.lng`, [g, t]);
const dayRow = (uid: string, g: string, km: number, day = '2027-01-05', runs = 9) => user(uid, `insert into day_stats (group_id, day, km, down, runs) values ($1, $3, $2, 4000, $4)
  on conflict (group_id, user_id, day) do update set group_id = excluded.group_id, day = excluded.day, km = excluded.km, down = excluded.down, runs = excluded.runs`, [g, km, day, runs]);
const file = (uid: string, name: string) => user(uid, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [name]);
const TABLES = ['profiles', 'groups', 'group_members', 'pins', 'photos', 'positions', 'day_stats'];

before(async () => {
  await db.exec(stub);
  // Someone who signed up before the migration.
  await db.query(`insert into auth.users values ($1, 'dan@x.com', '{"full_name": "Dan"}')`, [dan]);
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  await db.query(`insert into auth.users values ($1, 'ann@x.com', '{"full_name": "  Ann \\n Levi "}'), ($2, 'ben@x.com', '{"name": "ben@x.com"}'), ($3, 'eve@x.com', null)`, [ann, ben, eve]);
});

test('names come from the account, never the email', async () => {
  const { rows } = await db.query<Row>('select name from public.profiles order by id');
  assert.deepEqual(rows.map((r) => r.name), ['Ann Levi', 'חבר', 'חבר', 'Dan']);
  assert.equal(cleanName({ full_name: '  Ann \n Levi ' }), 'Ann Levi');
  assert.equal(cleanName({ name: 'ben@x.com' }), 'חבר');
});

test('every table has row level security and anon has no rights', async () => {
  const { rows } = await db.query<Row>(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`);
  assert.deepEqual(rows.map((r) => r.relname).sort(), [...TABLES].sort());
  assert.ok(rows.every((r) => r.relrowsecurity));
  for (const t of TABLES) {
    await denied(as('anon', '', `select * from ${t}`));
    await denied(as('anon', '', `delete from ${t}`));
  }
  await denied(as('anon', '', `select create_group('x')`));
  await denied(as('anon', '', `select join_group('x')`));
  await denied(as('anon', '', `select leave_group('${ann}')`));
  await denied(as('anon', '', `select private.in_group('${ann}')`));
  assert.equal((await as('anon', '', 'select * from storage.objects')).length, 0);
  await denied(user(ann, 'select private.new_code()'));
  await assert.rejects(user('', `select create_group('x')`), /not-signed-in/);
});

test('codes: format, good, bad, and never listed', async () => {
  const g = await create(ann);
  assert.match(g.code, /^[A-HJ-NP-Z2-9]{10}$/);
  await assert.rejects(join(ben, 'AAAAAAAAAA'), /bad-code/);
  await assert.rejects(join(ben, ''), /bad-code/);
  assert.equal((await user(ben, 'select * from groups where code = $1', [g.code])).length, 0);
  const typed = ` ${g.code.slice(0, 5).toLowerCase()}-${g.code.slice(5)} `;
  assert.equal((await join(ben, typed)).id, g.id);
  await join(ben, g.code);
  assert.equal((await user(ben, 'select * from group_members where group_id = $1', [g.id])).length, 2);
  await assert.rejects(create(ann, '   '), /check constraint/);
});

test('outsiders see nothing', async () => {
  const g = await create(ann);
  await pin(ann, g.id);
  const path = `${g.id}/${ann}/${id(9)}`;
  await file(ann, path);
  await photo(ann, g.id, path);
  await move(ann, g.id, 5);
  await dayRow(ann, g.id, 20);
  for (const t of TABLES) assert.ok((await user(ann, `select * from ${t}`)).length > 0, t);
  for (const t of TABLES.filter((x) => x !== 'profiles')) assert.equal((await user(eve, `select * from ${t}`)).length, 0, t);
  assert.deepEqual((await user(eve, 'select id from profiles')).map((r) => r.id), [eve]);
  assert.equal((await user(eve, 'select * from storage.objects')).length, 0);
  await denied(pin(eve, g.id));
  await denied(move(eve, g.id, 1));
  await denied(dayRow(eve, g.id, 1));
  await denied(file(eve, `${g.id}/${eve}/${id(8)}`));
  await denied(file(eve, 'odd name'));
});

test('no direct way into a trip, and no writing as someone else', async () => {
  const g = await create(ann);
  await denied(user(eve, 'insert into group_members (group_id, user_id) values ($1, $2)', [g.id, eve]));
  await join(ben, g.code);
  for (const sql of [
    `insert into pins (group_id, user_id, t, kind, lat, lng) values ('${g.id}', '${ann}', 1, 'meet', 1, 1)`,
    `insert into positions (group_id, user_id, t, lat, lng) values ('${g.id}', '${ann}', 1, 1, 1)`,
    `insert into day_stats (group_id, user_id, day, km, down, runs) values ('${g.id}', '${ann}', '2027-01-05', 1, 1, 1)`,
    `update group_members set group_id = '${g.id}'`, `update groups set name = 'x'`, `update profiles set name = 'x'`,
    `update positions set user_id = '${ann}'`, `delete from groups`, `delete from group_members`,
  ]) await denied(user(ben, sql));
  await denied(file(ben, `${g.id}/${ann}/${id(7)}`));
  await assert.rejects(photo(ben, g.id, `${g.id}/${ann}/${id(7)}`), /check constraint/);
  assert.equal((await pin(ben, g.id))[0].user_id, ben);
  // The rows themselves are guarded too, not only the columns.
  await db.exec('grant insert, update on public.pins, public.positions, public.day_stats to authenticated');
  try {
    await denied(user(ben, `insert into pins (group_id, user_id, t, kind, lat, lng) values ('${g.id}', '${ann}', 1, 'meet', 1, 1)`));
    await denied(user(ben, `insert into positions (group_id, user_id, t, lat, lng) values ('${g.id}', '${ann}', 1, 1, 1)`));
    await denied(user(ben, `insert into day_stats values ('${g.id}', '${ann}', '2027-01-05', 1, 1, 1)`));
  } finally {
    await db.exec('revoke insert, update on public.pins, public.positions, public.day_stats from authenticated');
    await db.exec(`grant insert (group_id, t, kind, note, lat, lng) on public.pins to authenticated;
      grant insert (group_id, t, lat, lng), update (group_id, t, lat, lng) on public.positions to authenticated;
      grant insert (group_id, day, km, down, runs, first_lift, rest, top), update (group_id, day, km, down, runs, first_lift, rest, top) on public.day_stats to authenticated;`);
  }
});

test('only your own things can be deleted or changed', async () => {
  const g = await create(ann);
  await join(ben, g.code);
  const [p] = await pin(ann, g.id);
  const path = `${g.id}/${ann}/${id(6)}`;
  await file(ann, path);
  const [ph] = await photo(ann, g.id, path);
  await move(ann, g.id, 5);
  await dayRow(ann, g.id, 20);
  const none = async (sql: string, args: unknown[] = []) => assert.equal((await user(ben, sql, args)).length, 0, sql);
  await none('delete from pins where id = $1 returning id', [p.id]);
  await none('delete from photos where id = $1 returning id', [ph.id]);
  await none('delete from storage.objects where name = $1 returning id', [path]);
  await none('delete from positions where user_id = $1 returning t', [ann]);
  await none('update positions set t = 9 where user_id = $1 returning t', [ann]);
  await none('delete from day_stats where user_id = $1 returning km', [ann]);
  await none('update day_stats set km = 9 where user_id = $1 returning km', [ann]);
  assert.equal((await user(ann, 'delete from pins where id = $1 returning id', [p.id])).length, 1);
  assert.equal((await user(ann, 'delete from storage.objects where name = $1 returning id', [path])).length, 1);
  assert.equal((await user(ann, 'delete from photos where id = $1 returning id', [ph.id])).length, 1);
});

test('positions and day totals are replaced, not appended', async () => {
  const g = await create(ann);
  await move(ann, g.id, 5);
  await move(ann, g.id, 6);
  assert.deepEqual((await user(ann, 'select t from positions where group_id = $1', [g.id])).map((r) => Number(r.t)), [6]);
  await dayRow(ann, g.id, 20);
  await dayRow(ann, g.id, 31.5);
  await dayRow(ann, g.id, 5, '2027-01-06');
  assert.deepEqual((await user(ann, 'select km from day_stats where group_id = $1 order by day', [g.id])).map((r) => r.km), [31.5, 5]);
});

test('values are checked', async () => {
  const g = await create(ann);
  for (const [lat, lng] of [[91, 0], [0, 181], ['NaN', 0]])
    await assert.rejects(user(ann, `insert into pins (group_id, t, kind, lat, lng) values ($1, 1, 'meet', $2, $3)`, [g.id, lat, lng]), /check constraint/);
  await assert.rejects(user(ann, `insert into pins (group_id, t, kind, lat, lng) values ($1, 1, 'bomb', 1, 1)`, [g.id]), /check constraint/);
  await assert.rejects(user(ann, `insert into pins (group_id, t, kind, note, lat, lng) values ($1, 1, 'meet', repeat('a', 501), 1, 1)`, [g.id]), /check constraint/);
  await assert.rejects(dayRow(ann, g.id, -1), /check constraint/);
  await assert.rejects(dayRow(ann, g.id, 501), /check constraint/);
  await assert.rejects(dayRow(ann, g.id, 1, '1999-01-01'), /check constraint/);
  await assert.rejects(dayRow(ann, g.id, 1, '2027-01-05', 501), /check constraint/);
});

test('leaving cuts access; the last one out deletes the trip', async () => {
  const g = await create(ann);
  await join(ben, g.code);
  await pin(ben, g.id);
  await move(ben, g.id, 5);
  await dayRow(ben, g.id, 20);
  const path = `${g.id}/${ben}/${id(5)}`;
  await file(ben, path);
  await photo(ben, g.id, path);
  assert.equal((await user(ann, 'delete from storage.objects where name = $1 returning id', [path])).length, 0);
  await leave(eve, g.id);
  await leave(ben, g.id);
  for (const t of ['groups', 'group_members', 'pins', 'photos', 'positions', 'day_stats'])
    assert.equal((await user(ben, `select * from ${t} where ${t === 'groups' ? 'id' : 'group_id'} = $1`, [g.id])).length, 0, t);
  assert.equal((await user(ben, 'select * from storage.objects where name = $1', [path])).length, 0);
  await denied(pin(ben, g.id));
  await denied(move(ben, g.id, 6));
  // Ann still sees his pin and name, but not his position or totals.
  assert.equal((await user(ann, 'select * from pins where group_id = $1', [g.id])).length, 1);
  assert.equal((await user(ann, 'select * from profiles where id = $1', [ben])).length, 1);
  assert.equal((await user(ann, 'select * from positions where group_id = $1', [g.id])).length, 0);
  assert.equal((await user(ann, 'select * from day_stats where group_id = $1', [g.id])).length, 0);
  // Alone now, she may clear his file before the trip goes.
  assert.equal((await user(ann, 'delete from storage.objects where name = $1 returning id', [path])).length, 1);
  await leave(ann, g.id);
  for (const t of ['pins', 'photos', 'group_members']) assert.equal((await db.query(`select * from public.${t} where group_id = $1`, [g.id])).rows.length, 0);
  assert.equal((await db.query('select * from public.groups where id = $1', [g.id])).rows.length, 0);
  await assert.rejects(join(ben, g.code), /bad-code/);
});

test('every change moves touched_at, and only trips are published', async () => {
  const g = await create(ann);
  const at = async () => (await db.query<Row>('select touched_at::text as x from public.groups where id = $1', [g.id])).rows[0].x;
  let before = await at();
  for (const change of [
    () => join(ben, g.code), () => pin(ann, g.id), () => user(ann, 'delete from pins where group_id = $1', [g.id]),
    () => move(ann, g.id, 1), () => move(ann, g.id, 2), () => user(ann, 'delete from positions where group_id = $1', [g.id]),
    () => dayRow(ann, g.id, 1), () => dayRow(ann, g.id, 2), () => leave(ben, g.id),
  ]) {
    // touched_at::text drops trailing zeros and the test database counts in milliseconds.
    await new Promise((ok) => setTimeout(ok, 5));
    await change();
    const now = await at();
    assert.notEqual(now, before, String(change));
    before = now;
  }
  const { rows } = await db.query<Row>(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`);
  assert.deepEqual(rows.map((r) => r.tablename), ['groups']);
  assert.equal((await db.query<Row>(`select public from storage.buckets where id = 'photos'`)).rows[0].public, false);
});

test('login links: only ours, with a code', () => {
  const back = 'snowflake://auth';
  assert.equal(loginCode(`${back}?code=abcd-1234-efgh`, back), 'abcd-1234-efgh');
  assert.equal(loginCode(`${back}?error=access_denied&error_description=x`, back), null);
  for (const bad of ['https://evil.example/?code=abcd1234', `${back}evil?code=abcd1234`, back, `${back}?error=server_error`])
    assert.throws(() => loginCode(bad, back), /login-failed/);
});

test('errors become short codes', () => {
  const code = (e: unknown) => toError(e).message;
  assert.equal(code({ code: 'P0001', message: 'bad-code' }), 'bad-code');
  assert.equal(code({ code: '', message: 'TypeError: Failed to fetch' }), 'offline');
  assert.equal(code(new TypeError('Network request failed')), 'offline');
  assert.equal(code({ code: '42501', message: 'new row violates row-level security policy' }), 'no-access');
  assert.equal(code({ code: '23514', message: 'violates check constraint' }), 'bad-value');
  assert.equal(code({ code: 'PGRST301', message: 'JWT expired' }), 'not-signed-in');
  assert.equal(code({ message: 'boom' }), 'failed');
  assert.equal(imageType(new Uint8Array([0xff, 0xd8, 0xff])), 'image/jpeg');
  assert.equal(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), 'image/png');
});

test('avatar colour and changing your own profile', async () => {
  const flo = id(7);
  await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"name":"Flo","color":"6"}')`, [flo]);
  const mine = async () => (await user(flo, 'select name, color from profiles where id = $1', [flo]))[0];
  assert.deepEqual(await mine(), { name: 'Flo', color: 6 });
  await user(flo, `select set_profile('  Flora  ', 2)`);
  assert.deepEqual(await mine(), { name: 'Flora', color: 2 });
  for (const bad of [`set_profile('', 1)`, `set_profile('a@b.co', 1)`, `set_profile('Flo', 8)`, `set_profile('Flo', null)`])
    await assert.rejects(user(flo, `select ${bad}`), /bad-value/, bad);
  await assert.rejects(user(flo, `update profiles set name = 'x' where id = $1`, [flo]), /permission denied/);
  await assert.rejects(as('anon', '', `select set_profile('x', 1)`), /permission denied/);
  // A strange colour from the login is not an error.
  await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"name":"Gil","color":"99"}')`, [id(8)]);
  assert.equal((await user(id(8), 'select color from profiles where id = $1', [id(8)]))[0].color, 0);
});

test('login buttons appear only for what is switched on', () => {
  assert.deepEqual(switchedOn({ external: { google: true, facebook: false, anonymous_users: true, github: true } }), ['google']);
  assert.deepEqual(switchedOn({ external: { google: true, facebook: true } }), ['google', 'facebook']);
  for (const odd of [null, {}, { external: null }, { external: { google: 'yes' } }]) assert.deepEqual(switchedOn(odd), []);
});

test('photo previews, the storage meter, and a quiet album', async () => {
  const g = await create(ann);
  const file = (n: number, who = ann) => `${g.id}/${who}/00000000-0000-4000-8000-0000000000a${n}`;
  const add = (path: string, thumb: string | null) => user(ann, 'insert into photos (group_id, t, path, thumb) values ($1, 1, $2, $3)', [g.id, path, thumb]);
  const items = async () => (await db.query<Row>('select items_at::text as x from public.groups where id = $1', [g.id])).rows[0].x;
  const pause = () => new Promise((ok) => setTimeout(ok, 5));
  await add(file(1), file(2));
  await add(file(3), null);
  await assert.rejects(add(file(4), file(5, ben)), /photos_thumb_path/);
  await assert.rejects(add(file(6), 'https://evil.example/x'), /photos_thumb_path/);

  let before = await items();
  await pause();
  await move(ann, g.id, 1);
  assert.equal(await items(), before, 'a position must not make everyone load the album again');
  for (const change of [() => join(ben, g.code), () => pin(ann, g.id), () => user(ben, `select set_profile('Ben', 1)`), () => user(ann, 'delete from photos where thumb is null')]) {
    await pause();
    await change();
    const now = await items();
    assert.notEqual(now, before, String(change));
    before = now;
  }

  const used = async (uid: string) => Number((await user(uid, 'select storage_used() as n'))[0].n);
  const start = await used(ann);
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('photos', $1, '{"size": 1500}'), ('other', 'x', '{"size": 9}')`, [file(1)]);
  assert.equal((await used(eve)) - start, 1500);
  await assert.rejects(as('anon', '', 'select storage_used()'), /permission denied/);
});

test('day details for the awards are optional and checked', async () => {
  const g = await create(ann);
  const add = (day: string, extra: string, values: string) => user(ann, `insert into day_stats (group_id, day, km, down, runs${extra}) values ($1, '${day}', 1, 1, 1${values})`, [g.id]);
  await add('2026-12-23', '', '');
  await add('2026-12-24', ', first_lift, rest, top', ', 545, 40, 3200');
  await user(ann, `update day_stats set rest = 50 where day = '2026-12-24'`);
  for (const bad of [', 1440, 1, 1', ', 1, -1, 1', ', 1, 1, 20000']) await assert.rejects(add('2026-12-25', ', first_lift, rest, top', bad), /check constraint/);
});
