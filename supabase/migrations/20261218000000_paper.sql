-- Tradomania cloud paper trading (optional). Without it the site runs in guest mode, with practice
-- accounts in each visitor's browser. With it, signed-in visitors keep their India and crypto practice
-- accounts on the server, and resting orders are checked every minute even when no page is open.
--
-- Design: each account is one JSON document kept by the same paper engine the browser runs
-- (site/js/core/paper.js, run on the server by the `paper` Edge Function). Browsers can only READ
-- their own rows; every write goes through the Edge Functions with the service-role key, which never
-- leaves the server. Writes are compare-and-swap on `version`, so two devices cannot overwrite each
-- other. Every request is written to paper_audit (also used for the rate limit).

create table if not exists public.paper_accounts (
  user_id     uuid        not null references auth.users (id) on delete cascade,
  market      text        not null check (market in ('india', 'crypto')),
  doc         jsonb       not null,
  version     bigint      not null default 1 check (version > 0),
  work        integer     not null default 0,          -- open orders (+ NSE intraday positions): rows the price worker visits
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, market),
  check (doc ? 'cash' and doc ? 'positions' and doc ? 'orders' and (doc ->> 'market') = market)
);
create index if not exists paper_accounts_work on public.paper_accounts (market) where work > 0;

create table if not exists public.paper_audit (
  id              bigint generated always as identity primary key,
  user_id         uuid        not null references auth.users (id) on delete cascade,
  market          text        not null,
  op              text        not null,
  client_key      text,
  request         jsonb,
  result          jsonb,
  ok              boolean     not null,
  version_before  bigint,
  version_after   bigint,
  by_worker       boolean     not null default false,
  created_at      timestamptz not null default now()
);
create index if not exists paper_audit_user_time on public.paper_audit (user_id, created_at desc);

-- the latest server prices, written by the `prices` worker (for reference and the status line)
create table if not exists public.quotes (
  market      text        not null check (market in ('india', 'crypto')),
  sym         text        not null,
  price       numeric     not null check (price > 0),
  bid         numeric,
  ask         numeric,
  src         text        not null,
  quoted_at   timestamptz not null,
  updated_at  timestamptz not null default now(),
  primary key (market, sym)
);

alter table public.paper_accounts enable row level security;
alter table public.paper_audit    enable row level security;
alter table public.quotes         enable row level security;

drop policy if exists "read own accounts" on public.paper_accounts;
create policy "read own accounts" on public.paper_accounts for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "read own audit" on public.paper_audit;
create policy "read own audit" on public.paper_audit for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "read quotes" on public.quotes;
create policy "read quotes" on public.quotes for select to anon, authenticated using (true);
-- No insert, update or delete policies: browsers cannot change balances, orders or the audit log.
-- (The service role used by the Edge Functions bypasses row-level security.)

revoke insert, update, delete on public.paper_accounts, public.paper_audit, public.quotes from anon, authenticated;

-- Keep the audit log to a year.
create or replace function public.paper_prune_audit() returns void language sql security definer set search_path = public as $$
  delete from public.paper_audit where created_at < now() - interval '365 days';
$$;
revoke all on function public.paper_prune_audit() from public, anon, authenticated;
