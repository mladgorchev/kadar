-- Ogledom: paid plans through Stripe. A workspace's plan is set by Stripe's webhook (/api/billing/webhook).
-- Run once in Supabase (SQL Editor → New query → paste → Run), after 0001–0005. Safe to run again.
alter table public.workspaces drop constraint if exists workspaces_plan_check;
alter table public.workspaces add constraint workspaces_plan_check check (plan in ('free', 'agent', 'agency', 'unlimited'));
alter table public.workspaces add column if not exists stripe_customer_id     text unique;
alter table public.workspaces add column if not exists stripe_subscription_id text;
alter table public.workspaces add column if not exists plan_status            text;        -- Stripe's subscription status
alter table public.workspaces add column if not exists plan_limit             integer;     -- properties a month, when the price sets its own (large agencies)
alter table public.workspaces add column if not exists period_start           timestamptz; -- the current billing month
alter table public.workspaces add column if not exists period_end             timestamptz;
alter table public.workspaces add column if not exists cancel_at              timestamptz; -- set when the subscription ends at the period's end
