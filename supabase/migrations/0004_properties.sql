-- Ogledom: properties (имоти). A property is the main record: its details and photos are entered once
-- (by hand or from a listing link), and any number of videos (later floor plans) are made from it.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run), after 0001–0003. Safe to run again.

create table if not exists public.properties (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid references public.workspaces (id) on delete cascade,
  agency_id         uuid references public.agencies (id) on delete set null,
  data              jsonb not null default '{}'::jsonb,   -- title, type, price, city, … and the last voice text
  photos            jsonb not null default '[]'::jsonb,   -- file names in Storage under properties/<id>/, cover first
  source_url        text,                                 -- the listing it was imported from
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  active_at         timestamptz not null default now(),   -- last edit or video; photos are removed 90 days after
  photos_removed_at timestamptz                           -- set when the clean-up removed the photos
);
create index if not exists properties_ws_idx on public.properties (workspace_id, updated_at desc);
create index if not exists properties_active_idx on public.properties (active_at) where jsonb_array_length(photos) > 0;

alter table public.jobs add column if not exists property_id uuid references public.properties (id) on delete set null;
create index if not exists jobs_property_idx on public.jobs (property_id, created_at desc);

-- Server-only, like the other tables.
alter table public.properties enable row level security;

-- Existing videos: one property per workspace + client + listing (same title and price), newest details.
-- Their photos were deleted after rendering, so these properties start without photos.
do $$
declare r record;
declare pid uuid;
begin
  for r in
    select workspace_id, agency_id, k,
           (array_agg(input -> 'property' order by created_at desc))[1] as data,
           min(created_at) as first_at, max(created_at) as last_at
    from (
      select workspace_id, agency_id, input, created_at,
             lower(regexp_replace(trim(coalesce(nullif(input -> 'property' ->> 'title', ''),
               concat_ws(' ', input -> 'property' ->> 'type', input -> 'property' ->> 'neighbourhood', input -> 'property' ->> 'city'))), '\s+', ' ', 'g'))
             || '|' || coalesce(input -> 'property' ->> 'priceEur', '') as k
      from public.jobs
      where property_id is null and input ? 'property'
    ) j
    group by workspace_id, agency_id, k
  loop
    insert into public.properties (workspace_id, agency_id, data, created_at, updated_at, active_at)
    values (r.workspace_id, r.agency_id, r.data, r.first_at, r.last_at, r.last_at)
    returning id into pid;
    update public.jobs j set property_id = pid
    where j.property_id is null
      and j.workspace_id is not distinct from r.workspace_id
      and j.agency_id is not distinct from r.agency_id
      and lower(regexp_replace(trim(coalesce(nullif(j.input -> 'property' ->> 'title', ''),
            concat_ws(' ', j.input -> 'property' ->> 'type', j.input -> 'property' ->> 'neighbourhood', j.input -> 'property' ->> 'city'))), '\s+', ' ', 'g'))
          || '|' || coalesce(j.input -> 'property' ->> 'priceEur', '') = r.k;
  end loop;
end $$;
