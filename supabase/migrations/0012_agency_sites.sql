-- Ogledom: a public page for each agency (ogledom.bg/a/<slug>) and one-button publishing to alo.bg.
-- Run once in Supabase (SQL Editor → New query → paste → Run), after 0001–0011. Safe to run again.
alter table public.agencies add column if not exists site_slug text unique;                     -- the page's address
alter table public.agencies add column if not exists site      jsonb not null default '{}'::jsonb; -- {on, about, index}

-- One-button publishing to alo.bg: each property's choice and the extra details alo.bg asks for (lib/alo.ts).
alter table public.properties add column if not exists alo jsonb not null default '{}'::jsonb;    -- {on, since, fields}
