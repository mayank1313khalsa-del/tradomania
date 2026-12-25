-- The help bot's open questions (optional, see docs/product/HELP.md). Counts questions per person and in total,
-- so that a day's bill has a ceiling. Questions themselves are never stored.
create table if not exists public.help_use (
  day      date    not null default current_date,
  user_id  uuid    not null references auth.users (id) on delete cascade,
  n        integer not null default 0,
  primary key (day, user_id)
);
alter table public.help_use enable row level security;
revoke all on public.help_use from anon, authenticated;

-- Takes one question from today's allowance. Returns 'ok', 'person' (this visitor's limit) or 'total' (everyone's).
create or replace function public.help_take(p_user uuid, p_person integer, p_total integer) returns text
language plpgsql security definer set search_path = public as $$
declare mine integer; everyone integer;
begin
  perform pg_advisory_xact_lock(hashtext('help_take'));   -- one at a time, so the ceiling holds
  delete from help_use where day < current_date - 31;
  select coalesce(sum(n), 0) into everyone from help_use where day = current_date;
  if everyone >= p_total then return 'total'; end if;
  select coalesce(max(n), 0) into mine from help_use where day = current_date and user_id = p_user;
  if mine >= p_person then return 'person'; end if;
  insert into help_use (user_id, n) values (p_user, 1) on conflict (day, user_id) do update set n = help_use.n + 1;
  return 'ok';
end $$;
revoke all on function public.help_take(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.help_take(uuid, integer, integer) to service_role;
