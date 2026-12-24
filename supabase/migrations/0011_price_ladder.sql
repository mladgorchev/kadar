-- The price ladder (lib/plans.ts): the Старт plan, and extra properties bought one at a time (credits).

alter table public.workspaces drop constraint if exists workspaces_plan_check;
alter table public.workspaces add constraint workspaces_plan_check check (plan in ('free', 'start', 'agent', 'agency', 'unlimited'));

-- Properties bought and not used yet. They never expire.
alter table public.workspaces add column if not exists credits integer not null default 0 check (credits >= 0);

-- Every purchase and use. `ref` is the Stripe Checkout session or invoice item (a purchase is added once), or the
-- job / count that used it; `count_key` is the property that used it (it then doesn't count toward the plan's month).
create table if not exists public.credit_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('buy', 'use', 'gift')),
  amount integer not null,
  eur numeric(8, 2),
  ref text not null unique,
  count_key text,
  created_at timestamptz not null default now()
);
create index if not exists credit_events_ws on public.credit_events (workspace_id, created_at desc);
alter table public.credit_events enable row level security;

-- Adds bought properties once per Stripe reference. Returns false if that reference was already added.
create or replace function public.add_credits(ws uuid, n integer, ref_id text, paid numeric, how text default 'buy')
returns boolean language plpgsql as $$
begin
  insert into public.credit_events (workspace_id, kind, amount, eur, ref) values (ws, how, n, paid, ref_id)
  on conflict (ref) do nothing;
  if not found then return false; end if;
  update public.workspaces set credits = credits + n where id = ws;
  return true;
end $$;

-- Uses one bought property for a property key. Returns false if none is left.
create or replace function public.use_credit(ws uuid, key text, ref_id text)
returns boolean language plpgsql as $$
begin
  update public.workspaces set credits = credits - 1 where id = ws and credits > 0;
  if not found then return false; end if;
  insert into public.credit_events (workspace_id, kind, amount, ref, count_key) values (ws, 'use', -1, ref_id, key);
  return true;
end $$;

revoke all on function public.add_credits(uuid, integer, text, numeric, text) from public, anon, authenticated;
revoke all on function public.use_credit(uuid, text, text) from public, anon, authenticated;
