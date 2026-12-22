-- Ogledom: a public page for each property (ogledom.bg/i/<code>) and buyers' viewing requests from it.
-- Run once in Supabase (SQL Editor → New query → paste → Run), after 0001–0006. Safe to run again.
alter table public.properties add column if not exists page_code  text unique;                     -- the link's code, made on first publish
alter table public.properties add column if not exists page_on    boolean not null default false;  -- published
alter table public.properties add column if not exists page       jsonb not null default '{}'::jsonb; -- {tourUrl, showPrice, showVideo}
alter table public.properties add column if not exists page_views integer not null default 0;

-- Viewing requests („Заявете оглед“) left on a property's page.
create table if not exists public.leads (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  property_id  uuid references public.properties (id) on delete cascade,
  name         text not null,
  phone        text not null,
  message      text not null default '',
  created_at   timestamptz not null default now(),
  seen_at      timestamptz
);
create index if not exists leads_ws_idx on public.leads (workspace_id, created_at desc);
create index if not exists leads_property_idx on public.leads (property_id, created_at desc);

-- Server-only, like the other tables.
alter table public.leads enable row level security;

-- One more view of a published page.
create or replace function public.page_view(code text) returns void
language sql security definer set search_path = public as $$
  update public.properties set page_views = page_views + 1 where page_code = code and page_on;
$$;
revoke all on function public.page_view(text) from public, anon, authenticated;
