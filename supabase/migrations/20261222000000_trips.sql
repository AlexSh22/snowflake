-- Snowflake: shared ski trips. Run once in the Supabase SQL editor. Either all of it applies or none.
-- Rule of the house: only members of a trip see its data, and people write only as themselves.
begin;

-- Helpers live outside the "public" schema, so the web API does not offer them.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

---------------------------------------------------------------- tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  created_at timestamptz not null default now(),
  -- Moves on every change in the trip. This is what the app listens to.
  touched_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user on public.group_members (user_id);

create table public.pins (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  t bigint not null check (t between 0 and 4102444800000),
  kind text not null check (kind in ('meet', 'food', 'run', 'park', 'warn')),
  note text not null default '' check (char_length(note) <= 500),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180)
);
create index pins_group on public.pins (group_id, t desc);
create index pins_user on public.pins (user_id);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  t bigint not null check (t between 0 and 4102444800000),
  path text not null unique,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  alt double precision check (alt between -1000 and 10000),
  check ((lat is null) = (lng is null)),
  -- A row can only point at a file in its own trip and person's folder.
  check (path ~ ('^' || group_id::text || '/' || user_id::text || '/[0-9a-f-]{36}$'))
);
create index photos_group on public.photos (group_id, t desc);
create index photos_user on public.photos (user_id);

-- One row per member: a new position replaces the old one, so there is never a history.
create table public.positions (
  group_id uuid not null,
  user_id uuid not null default auth.uid(),
  t bigint not null check (t between 0 and 4102444800000),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  primary key (group_id, user_id),
  -- Leaving the trip removes the position.
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);

create table public.day_stats (
  group_id uuid not null,
  user_id uuid not null default auth.uid(),
  day date not null check (day between '2000-01-01' and '2099-12-31'),
  km double precision not null check (km between 0 and 500),
  down double precision not null check (down between 0 and 100000),
  runs integer not null check (runs between 0 and 500),
  primary key (group_id, user_id, day),
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade
);

---------------------------------------------------------------- helpers
-- SECURITY DEFINER lets these look at group_members without triggering its own policy (no recursion).

create function private.in_group(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = g and m.user_id = (select auth.uid()));
$$;

-- For file names: "<trip>/<person>/<file>". Compares text, so an odd name is a "no", not an error.
create function private.in_group_path(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m
    where m.group_id::text = split_part(path, '/', 1) and m.user_id = (select auth.uid()));
$$;

-- The last member may clean up everyone's files before the trip disappears.
create function private.alone_in_path(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.in_group_path(path) and not exists (select 1 from public.group_members m
    where m.group_id::text = split_part(path, '/', 1) and m.user_id <> (select auth.uid()));
$$;

-- Names are visible inside a shared trip, also of someone who left but whose pins or photos stayed.
create function private.knows(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select person = (select auth.uid()) or exists (
    select 1 from public.group_members me
    where me.user_id = (select auth.uid()) and (
      exists (select 1 from public.group_members m where m.group_id = me.group_id and m.user_id = person)
      or exists (select 1 from public.pins p where p.group_id = me.group_id and p.user_id = person)
      or exists (select 1 from public.photos p where p.group_id = me.group_id and p.user_id = person)));
$$;

-- 10 characters out of 32 (no I, O, 0, 1): 50 random bits, taken from the fully random bytes of a v4 uuid.
create function private.new_code() returns text
language sql volatile set search_path = '' as $$
  with r as materialized (select uuid_send(gen_random_uuid()) as b)
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(r.b, i) % 32) + 1, 1), '' order by i)
  from r, unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12]) as i;
$$;

-- The name comes from the Google or Facebook account. Never falls back to the email address.
create function private.clean_name(meta jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce((
    select left(n, 60) from (
      select btrim(regexp_replace(coalesce(v, ''), '[[:cntrl:][:space:]]+', ' ', 'g')) as n, o
      from unnest(array[meta ->> 'full_name', meta ->> 'name']) with ordinality as x (v, o)) y
    where n <> '' and position('@' in n) = 0 order by o limit 1), 'חבר');
$$;

---------------------------------------------------------------- triggers

create function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name) values (new.id, private.clean_name(new.raw_user_meta_data)) on conflict (id) do nothing;
  return new;
end $$;
create trigger snowflake_new_user after insert on auth.users for each row execute function private.on_new_user();
insert into public.profiles (id, name) select id, private.clean_name(raw_user_meta_data) from auth.users on conflict (id) do nothing;

create function private.touch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.groups set touched_at = clock_timestamp() where id = old.group_id;
  else
    update public.groups set touched_at = clock_timestamp() where id = new.group_id;
  end if;
  return null;
end $$;
create trigger touch after insert or delete on public.group_members for each row execute function private.touch();
create trigger touch after insert or delete on public.pins for each row execute function private.touch();
create trigger touch after insert or delete on public.photos for each row execute function private.touch();
create trigger touch after insert or update or delete on public.positions for each row execute function private.touch();
create trigger touch after insert or update or delete on public.day_stats for each row execute function private.touch();

create function private.drop_empty_group() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.groups g where g.id = old.group_id
    and not exists (select 1 from public.group_members m where m.group_id = old.group_id);
  return null;
end $$;
create trigger drop_empty_group after delete on public.group_members for each row execute function private.drop_empty_group();

---------------------------------------------------------------- what the app may call

create function public.create_group(group_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  g public.groups;
begin
  if me is null then raise exception 'not-signed-in'; end if;
  if (select count(*) from public.group_members m where m.user_id = me) >= 30 then raise exception 'too-many'; end if;
  insert into public.groups (name, code) values (btrim(group_name), private.new_code()) returning * into g;
  insert into public.group_members (group_id, user_id) values (g.id, me);
  return jsonb_build_object('id', g.id, 'name', g.name, 'code', g.code);
end $$;

create function public.join_group(group_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  g public.groups;
begin
  if me is null then raise exception 'not-signed-in'; end if;
  -- The lock keeps the trip from being deleted by its last member meanwhile.
  select * into g from public.groups x
    where x.code = upper(regexp_replace(group_code, '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then raise exception 'bad-code'; end if;
  if not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = me) then
    if (select count(*) from public.group_members m where m.user_id = me) >= 30
      or (select count(*) from public.group_members m where m.group_id = g.id) >= 50 then raise exception 'too-many'; end if;
    insert into public.group_members (group_id, user_id) values (g.id, me);
  end if;
  return jsonb_build_object('id', g.id, 'name', g.name, 'code', g.code);
end $$;

-- Position and day totals go with the membership; pins and photos stay for the others.
create function public.leave_group(target uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  perform 1 from public.groups g where g.id = target for update;
  delete from public.group_members m where m.group_id = target and m.user_id = auth.uid();
end $$;

---------------------------------------------------------------- permissions
-- Start from nothing, whatever the project's defaults are, then allow exactly what the app needs.

revoke all on public.profiles, public.groups, public.group_members, public.pins, public.photos, public.positions, public.day_stats
  from public, anon, authenticated;
grant select on public.profiles, public.groups, public.group_members to authenticated;
-- user_id is not in these lists: the database fills it in from the login.
grant select, delete, insert (group_id, t, kind, note, lat, lng) on public.pins to authenticated;
grant select, delete, insert (group_id, t, path, lat, lng, alt) on public.photos to authenticated;
grant select, delete, insert (group_id, t, lat, lng), update (group_id, t, lat, lng) on public.positions to authenticated;
grant select, delete, insert (group_id, day, km, down, runs), update (group_id, day, km, down, runs) on public.day_stats to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.in_group(uuid), private.in_group_path(text), private.alone_in_path(text), private.knows(uuid) to authenticated;
revoke execute on function public.create_group(text), public.join_group(text), public.leave_group(uuid) from public, anon, authenticated;
grant execute on function public.create_group(text), public.join_group(text), public.leave_group(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.pins enable row level security;
alter table public.photos enable row level security;
alter table public.positions enable row level security;
alter table public.day_stats enable row level security;

create policy "people I share a trip with" on public.profiles for select to authenticated using (private.knows(id));
create policy "my trips" on public.groups for select to authenticated using (private.in_group(id));
create policy "members of my trips" on public.group_members for select to authenticated using (private.in_group(group_id));

create policy "members read" on public.pins for select to authenticated using (private.in_group(group_id));
create policy "write as myself" on public.pins for insert to authenticated with check (user_id = (select auth.uid()) and private.in_group(group_id));
create policy "delete my own" on public.pins for delete to authenticated using (user_id = (select auth.uid()) and private.in_group(group_id));

create policy "members read" on public.photos for select to authenticated using (private.in_group(group_id));
create policy "write as myself" on public.photos for insert to authenticated with check (user_id = (select auth.uid()) and private.in_group(group_id));
create policy "delete my own" on public.photos for delete to authenticated using (user_id = (select auth.uid()) and private.in_group(group_id));

create policy "members read" on public.positions for select to authenticated using (private.in_group(group_id));
create policy "write as myself" on public.positions for insert to authenticated with check (user_id = (select auth.uid()) and private.in_group(group_id));
create policy "move my own" on public.positions for update to authenticated
  using (user_id = (select auth.uid()) and private.in_group(group_id)) with check (user_id = (select auth.uid()) and private.in_group(group_id));
create policy "delete my own" on public.positions for delete to authenticated using (user_id = (select auth.uid()));

create policy "members read" on public.day_stats for select to authenticated using (private.in_group(group_id));
create policy "write as myself" on public.day_stats for insert to authenticated with check (user_id = (select auth.uid()) and private.in_group(group_id));
create policy "change my own" on public.day_stats for update to authenticated
  using (user_id = (select auth.uid()) and private.in_group(group_id)) with check (user_id = (select auth.uid()) and private.in_group(group_id));
create policy "delete my own" on public.day_stats for delete to authenticated using (user_id = (select auth.uid()));

---------------------------------------------------------------- photo files
-- Private bucket. Files are named "<trip>/<person>/<random>", and the app deletes them through the Storage API.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "snowflake members see trip photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and private.in_group_path(name));
create policy "snowflake members add their photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and private.in_group_path(name) and split_part(name, '/', 2) = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}$');
create policy "snowflake members delete their photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((private.in_group_path(name) and split_part(name, '/', 2) = (select auth.uid())::text)
    or private.alone_in_path(name)));

---------------------------------------------------------------- live updates
-- Only "groups" is published. Every change moves its touched_at, and Supabase checks the read policy for each
-- listener. Deletes are sent without that check, so publishing the other tables would leak ids to outsiders.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
  alter publication supabase_realtime add table public.groups;
end $$;

commit;
