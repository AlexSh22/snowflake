// Runs two pretend friends through a shared trip on the real Supabase project, then leaves nothing but two
// guest logins behind (they can only be removed from the dashboard). Usage: npm run check-cloud
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { PROJECT } from '../src/cloud-config.ts';

const make = () => createClient(PROJECT.url, PROJECT.key, { auth: { persistSession: false } });
const ok = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const say = (t: string) => console.log(`ok   ${t}`);

const settings = await (await fetch(`${PROJECT.url}/auth/v1/settings`, { headers: { apikey: PROJECT.key } })).json() as any;
console.log(`logins that are on: ${Object.keys(settings.external ?? {}).filter((k) => settings.external[k]).join(', ')}`);

const ann = make(), ben = make(), nobody = make();
const enter = async (c: typeof ann, name: string, color: number) =>
  (await c.auth.signInAnonymously({ options: { data: { name, color } } }));

const first = await enter(ann, 'Check A', 3);
if (first.error?.code === 'anonymous_provider_disabled') {
  console.log('::warning::"Allow anonymous sign-ins" is still off in Supabase, so nobody can enter with a name yet.');
  process.exit(0);
}
ok(first);
const benId = ok(await enter(ben, 'Check B', 5)).user!.id;
const annId = first.data.user!.id;
say('two guests entered with a name');

let trip: { id: string; code: string } | null = null;
try {
  trip = ok(await ann.rpc('create_group', { group_name: 'Check' })) as { id: string; code: string };
  assert.match(trip.code, /^[A-Z2-9]{10}$/);
  assert.equal(ok(await ben.from('groups').select('id')).length, 0);
  assert.equal((await ben.rpc('join_group', { group_code: 'AAAAAAAAAA' })).error?.message, 'bad-code');
  assert.ok((await nobody.from('groups').select('id')).error, 'reading without a login must fail');
  say('an outsider sees nothing');

  ok(await ben.rpc('join_group', { group_code: trip.code.toLowerCase() }));
  const people = ok(await ben.from('group_members').select('user_id, profiles(name, color)').eq('group_id', trip.id)) as any[];
  assert.deepEqual(people.map((p) => [p.profiles.name, p.profiles.color]).sort(), [['Check A', 3], ['Check B', 5]]);
  say('joined with the code, names and colours arrive');

  let heard = () => {};
  const change = new Promise<void>((done) => { heard = done; });
  // "Subscribed" only means the line is open. Changes flow once the database side reports in, up to a minute after a quiet spell.
  const t0 = Date.now();
  await new Promise<void>((done, fail) => {
    setTimeout(() => fail(new Error('the database did not start sending changes within 60 s')), 60000);
    ben.channel('check').on('system', {}, (m: any) => { if (m.extension === 'postgres_changes') { if (m.status === 'ok') done(); else console.log(`     ${m.message}`); } })
     .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${trip!.id}` }, () => heard())
      .subscribe((s, e) => { if (s !== 'SUBSCRIBED' && s !== 'CLOSED') fail(new Error(`${s} ${e?.message ?? ''}`)); });
  });
  console.log(`     live updates were ready after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const sent = Date.now();
  ok(await ann.from('positions').upsert({ group_id: trip.id, t: Date.now(), lat: 42.48, lng: 44.48 }, { onConflict: 'group_id,user_id' }));
  await Promise.race([change, new Promise((_, no) => setTimeout(() => no(new Error('no live update within 15 s')), 15000))]);
  assert.equal(ok(await ben.from('positions').select('user_id')).length, 1);
  say(`a position arrives live, after ${Date.now() - sent} ms`);

  // The smallest JPEG header is enough: the server checks the declared type, not the picture.
  const path = `${trip.id}/${annId}/${randomUUID()}`;
  ok(await ann.storage.from('photos').upload(path, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { contentType: 'image/jpeg' }));
  const thumb = `${trip.id}/${annId}/${randomUUID()}`;
  ok(await ann.storage.from('photos').upload(thumb, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { contentType: 'image/jpeg' }));
  const items = async () => (ok(await ben.from('groups').select('items_at').eq('id', trip!.id).single()) as any).items_at;
  const quiet = await items();
  ok(await ann.from('positions').upsert({ group_id: trip.id, t: Date.now(), lat: 42.49, lng: 44.48 }, { onConflict: 'group_id,user_id' }));
  assert.equal(await items(), quiet, 'a position must not reload the album');
  ok(await ann.from('photos').insert({ group_id: trip.id, t: Date.now(), path, thumb, lat: 42.48, lng: 44.48, alt: 2200 }));
  assert.notEqual(await items(), quiet);
  assert.ok(Number(ok(await ben.rpc('storage_used'))) >= 8);
  const [link] = ok(await ben.storage.from('photos').createSignedUrls([path], 60));
  assert.equal((await fetch(link.signedUrl)).status, 200);
  assert.ok((await nobody.storage.from('photos').createSignedUrl(path, 60)).error, 'a stranger must not get the photo');
  assert.ok((await ben.storage.from('photos').upload(`${trip.id}/${annId}/${randomUUID()}`, new Uint8Array([1]), { contentType: 'image/jpeg' })).error);
  ok(await ann.storage.from('photos').remove([path, thumb]));
  say('a photo is shared with the friend only');

  ok(await ben.rpc('set_profile', { new_name: 'Check C', new_color: 1 }));
  assert.equal((ok(await ann.from('profiles').select('name').eq('id', benId)) as any[])[0].name, 'Check C');
  say('a changed name reaches the friend');
} finally {
  if (trip) {
    await ben.rpc('leave_group', { target: trip.id });
    await ann.rpc('leave_group', { target: trip.id });
  }
}
assert.equal(ok(await ann.from('groups').select('id')).length, 0);
say('leaving removes the trip');
process.exit(0);
