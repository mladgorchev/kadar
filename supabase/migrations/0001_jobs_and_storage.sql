-- Kadar: video jobs + private storage bucket.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run),
-- or with the Supabase CLI: supabase db push

create table if not exists public.jobs (
  id             uuid primary key,
  status         text not null default 'uploading'
                 check (status in ('uploading', 'queued', 'voice', 'rendering', 'done', 'error')),
  input          jsonb not null,          -- property, agency, script, language, file names
  warnings       jsonb not null default '[]'::jsonb,
  error          text,
  duration_sec   real,
  voice_provider text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists jobs_created_at_idx on public.jobs (created_at desc);

-- Only the server (secret / service_role key) touches this table. With RLS on and no
-- policies, the public anon key can't read or write it.
alter table public.jobs enable row level security;

-- Private bucket for uploaded photos and finished videos. The browser uploads with
-- short-lived signed URLs created by the server; videos are shared with signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kadar', 'kadar', false,
  52428800, -- 50 MB per file (the Supabase free plan's upload limit)
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4']
)
on conflict (id) do nothing;
