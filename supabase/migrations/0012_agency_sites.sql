-- Ogledom: a public page for each agency (ogledom.bg/a/<slug>) with all its published properties and its agents.
-- Run once in Supabase (SQL Editor → New query → paste → Run), after 0001–0011. Safe to run again.
alter table public.agencies add column if not exists site_slug text unique;                     -- the page's address
alter table public.agencies add column if not exists site      jsonb not null default '{}'::jsonb; -- {on, about, index}
