-- An avatar colour (one of 8), and a way to change one's own name and colour later.
begin;

alter table public.profiles add column color smallint not null default 0 check (color between 0 and 7);

create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, color)
  values (new.id, private.clean_name(new.raw_user_meta_data),
    case when new.raw_user_meta_data ->> 'color' ~ '^[0-7]$' then (new.raw_user_meta_data ->> 'color')::smallint else 0 end)
  on conflict (id) do nothing;
  return new;
end $$;

create function public.set_profile(new_name text, new_color integer) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not-signed-in'; end if;
  if btrim(coalesce(new_name, '')) = '' or position('@' in new_name) > 0 or coalesce(new_color, -1) not between 0 and 7 then raise exception 'bad-value'; end if;
  update public.profiles set name = private.clean_name(jsonb_build_object('name', new_name)), color = new_color where id = auth.uid();
  update public.groups g set touched_at = clock_timestamp()
    where exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid());
end $$;
revoke execute on function public.set_profile(text, integer) from public, anon, authenticated;
grant execute on function public.set_profile(text, integer) to authenticated;

commit;
