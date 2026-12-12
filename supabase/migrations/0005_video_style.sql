-- Ogledom: colours of each part of the video (price band, facts band, subtitles, end card) and the font for
-- the facts, per agency. Empty = automatic. Run once in Supabase (SQL Editor → New query → paste → Run). Safe to run again.
alter table public.agencies add column if not exists style jsonb not null default '{}'::jsonb;
