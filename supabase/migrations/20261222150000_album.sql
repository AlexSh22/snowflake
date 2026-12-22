-- Album from the gallery: a small preview per photo, a storage meter, and a cheap way to know whether anything
-- but positions changed. Friends' positions move all day, and the photo list must not be sent again each time.
begin;

alter table public.photos add column thumb text unique;
alter table public.photos add constraint photos_thumb_path
  check (thumb is null or thumb ~ ('^' || group_id::text || '/' || user_id::text || '/[0-9a-f-]{36}$'));
grant insert (thumb) on public.photos to authenticated;

alter table public.groups add column items_at timestamptz not null default now();
create or replace function private.touch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid := case when tg_op = 'DELETE' then old.group_id else new.group_id end;
begin
  if tg_table_name = 'positions' then
    update public.groups set touched_at = clock_timestamp() where id = target;
  else
    update public.groups set touched_at = clock_timestamp(), items_at = clock_timestamp() where id = target;
  end if;
  return null;
end $$;

create or replace function public.set_profile(new_name text, new_color integer) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  if btrim(coalesce(new_name, '')) = '' or position('@' in new_name) > 0 or coalesce(new_color, -1) not between 0 and 7 then raise exception 'bad-value'; end if;
  update public.profiles set name = private.clean_name(jsonb_build_object('name', new_name)), color = new_color where id = auth.uid();
  update public.groups g set touched_at = clock_timestamp(), items_at = clock_timestamp()
    where exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid());
end $$;

-- Only one number for the whole project: all trips share the same storage.
create function public.storage_used() returns bigint
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  return (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o where o.bucket_id = 'photos');
end $$;
revoke execute on function public.storage_used() from public, anon, authenticated;
grant execute on function public.storage_used() to authenticated;

commit;
