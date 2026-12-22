-- Property numbers (номер на имота), like Shopify's order numbers: each workspace sets a prefix and suffix around a
-- running number that starts at 1001. Each property keeps the number it was given (changing the prefix later only
-- affects new properties), so a number already in an ad or on a portal never changes. Agents can also type their own.

alter table public.workspaces add column if not exists ref_prefix text not null default '';
alter table public.workspaces add column if not exists ref_suffix text not null default '';
alter table public.workspaces add column if not exists ref_next   integer not null default 1001;
alter table public.properties add column if not exists ref text;

-- Give each new property the next number of its workspace. The row lock on the workspace keeps two properties made
-- at the same moment from getting the same number; if a typed-in number already took it, the next free one is used.
create or replace function public.property_ref() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer; pre text; suf text; r text;
begin
  if new.ref is not null or new.workspace_id is null then return new; end if;
  loop
    update workspaces set ref_next = ref_next + 1 where id = new.workspace_id
      returning ref_next - 1, ref_prefix, ref_suffix into n, pre, suf;
    if n is null then return new; end if;
    r := pre || n::text || suf;
    exit when not exists (select 1 from properties where workspace_id = new.workspace_id and ref = r);
  end loop;
  new.ref := r;
  return new;
end $$;

drop trigger if exists properties_ref on public.properties;
create trigger properties_ref before insert on public.properties for each row execute function public.property_ref();

-- Number the properties that already exist, oldest first, then continue after them.
with numbered as (
  select id, workspace_id, 1000 + row_number() over (partition by workspace_id order by created_at, id) as n
  from public.properties where ref is null and workspace_id is not null
)
update public.properties p set ref = numbered.n::text from numbered where p.id = numbered.id;

update public.workspaces w set ref_next = greatest(w.ref_next, coalesce((
  select max(ref::integer) + 1 from public.properties p where p.workspace_id = w.id and p.ref ~ '^[0-9]{1,9}$'), 1001));

create unique index if not exists properties_ws_ref_idx on public.properties (workspace_id, ref);
