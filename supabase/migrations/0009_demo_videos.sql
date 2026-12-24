-- Ogledom: „Пробно видео“ on the website. A visitor pastes the link to their own listing and an email and gets a
-- video without an account. One row per try, for the limits (one per email, two a day per connection, a daily
-- cap) and so the owner can see who tried. The video is deleted after 7 days, the row after 12 months.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run), after 0008.

create table if not exists public.demo_requests (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  ip_hash       text not null,
  listing_url   text not null,
  listing_id    text not null,
  job_id        uuid,
  video_removed boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists demo_requests_email_idx   on public.demo_requests (lower(email), created_at desc);
create index if not exists demo_requests_ip_idx      on public.demo_requests (ip_hash, created_at desc);
create index if not exists demo_requests_listing_idx on public.demo_requests (listing_id, created_at desc);
create index if not exists demo_requests_created_idx on public.demo_requests (created_at desc);

-- Server-only, like the other tables: RLS on and no policies, so the public key can't touch it.
alter table public.demo_requests enable row level security;
