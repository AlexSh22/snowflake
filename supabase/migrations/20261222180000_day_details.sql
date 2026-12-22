-- For the friendly awards in the evening summary. Minutes after midnight, minutes of rest, and the highest point in metres.
-- Speed is left out on purpose. All three are optional, so older versions of the app keep working.
begin;
alter table public.day_stats
  add column first_lift smallint check (first_lift between 0 and 1439),
  add column rest smallint check (rest between 0 and 1440),
  add column top smallint check (top between -500 and 9000);
grant insert (first_lift, rest, top), update (first_lift, rest, top) on public.day_stats to authenticated;
commit;
