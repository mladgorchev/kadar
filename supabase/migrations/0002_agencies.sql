-- Ogledom: agencies (each with its own branding) and their videos.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run), after 0001.
-- Later, user accounts attach to an agency (the agency is the organisation), so this table stays.

create table if not exists public.agencies (
  id            uuid primary key default gen_random_uuid(),
  name          text not null default '',
  phone         text not null default '',
  brand_color   text not null default '#1e5aa8',
  accent_color  text not null default '',        -- '' = no second colour
  font          text not null default 'default', -- key in lib/fonts.ts
  logo          text,                            -- PNG data URL, resized in the browser (small)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Server-only, like jobs: RLS on and no policies, so the public anon key can't touch it.
alter table public.agencies enable row level security;

-- Which agency a video was made for. Older videos have none.
alter table public.jobs add column if not exists agency_id uuid references public.agencies (id) on delete set null;
create index if not exists jobs_agency_created_idx on public.jobs (agency_id, created_at desc);
