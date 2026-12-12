-- Ogledom: accounts. Every user gets a workspace when they sign up; brands (agencies), videos and,
-- later, the plan and credits belong to the workspace. People can be invited into a workspace.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run), after 0001 and 0002.

create table if not exists public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default '',
  plan        text not null default 'free' check (plan in ('free', 'unlimited')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists workspace_members_user_idx on public.workspace_members (user_id, created_at);

-- Invite links. Only a SHA-256 hash of the token is stored; the link itself carries the token.
create table if not exists public.workspace_invites (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  token_hash   text not null unique,
  role         text not null default 'member' check (role in ('admin', 'member')),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_by  uuid references auth.users (id) on delete set null,
  accepted_at  timestamptz
);
create index if not exists workspace_invites_ws_idx on public.workspace_invites (workspace_id, created_at desc);

-- Brands and videos belong to a workspace. Rows from before accounts get the owner's workspace
-- the first time the owner (OWNER_EMAIL in Vercel) signs in.
alter table public.agencies add column if not exists workspace_id uuid references public.workspaces (id) on delete cascade;
alter table public.jobs     add column if not exists workspace_id uuid references public.workspaces (id) on delete set null;
create index if not exists agencies_ws_idx on public.agencies (workspace_id, created_at);
create index if not exists jobs_ws_created_idx on public.jobs (workspace_id, created_at desc);

-- Server-only, like the other tables: RLS on and no policies, so the public key can't touch them.
alter table public.workspaces        enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;

-- A user's first workspace, created once even if several requests arrive together.
-- Returns the workspace id and whether it was just created.
create or replace function public.ensure_workspace(p_user uuid, p_name text, p_plan text)
returns table (workspace_id uuid, created boolean)
language plpgsql security definer set search_path = public as $$
declare w uuid;
begin
  perform pg_advisory_xact_lock(hashtext('ensure_workspace:' || p_user::text));
  select m.workspace_id into w from public.workspace_members m where m.user_id = p_user order by m.created_at limit 1;
  if w is not null then
    return query select w, false;
    return;
  end if;
  insert into public.workspaces (name, plan) values (coalesce(nullif(trim(p_name), ''), 'Моето работно пространство'), p_plan)
    returning id into w;
  insert into public.workspace_members (workspace_id, user_id, role) values (w, p_user, 'owner');
  return query select w, true;
end $$;

-- Use an invite once: adds the user to the workspace and marks the invite used.
-- Returns the workspace id, or null if the invite is unknown, used or expired.
create or replace function public.accept_invite(p_token_hash text, p_user uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare inv public.workspace_invites%rowtype;
begin
  select * into inv from public.workspace_invites where token_hash = p_token_hash for update;
  if not found or inv.accepted_at is not null or inv.expires_at < now() then
    return null;
  end if;
  insert into public.workspace_members (workspace_id, user_id, role) values (inv.workspace_id, p_user, inv.role)
    on conflict (workspace_id, user_id) do nothing;
  update public.workspace_invites set accepted_by = p_user, accepted_at = now() where id = inv.id;
  return inv.workspace_id;
end $$;

-- Only the server may call these.
revoke execute on function public.ensure_workspace(uuid, text, text) from public;
revoke execute on function public.accept_invite(text, uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function public.ensure_workspace(uuid, text, text) from anon, authenticated';
    execute 'revoke execute on function public.accept_invite(text, uuid) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.ensure_workspace(uuid, text, text) to service_role';
    execute 'grant execute on function public.accept_invite(text, uuid) to service_role';
  end if;
end $$;
