create table if not exists public.menus (
  id bigserial primary key,
  slug text not null unique
    check (char_length(slug) <= 60 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null
    check (char_length(name) between 1 and 60),
  category text not null
    check (category in ('box', 'tumpeng', 'liwet', 'bowl', 'lain')),
  price integer not null check (price >= 1),
  min_qty integer not null default 1 check (min_qty >= 1),
  unit text not null check (unit in ('porsi', 'pcs')),
  description text not null check (char_length(description) <= 160),
  image_url text, -- Public URL of the corresponding file in Supabase Storage.
  is_available boolean not null default true,
  is_popular boolean not null default false,
  sort_order integer not null default 0,
  lead_time_hours integer check (lead_time_hours is null or lead_time_hours >= 0),
  updated_at timestamptz not null default now()
);

create or replace function public.set_menu_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists menus_set_updated_at on public.menus;
create trigger menus_set_updated_at
before update on public.menus
for each row execute function public.set_menu_updated_at();

alter table public.menus enable row level security;

drop policy if exists menus_public_read on public.menus;
create policy menus_public_read
on public.menus
for select
to anon, authenticated
using (true);

grant usage on schema public to anon, authenticated, service_role;
grant select on table public.menus to anon, authenticated;
grant all on table public.menus to service_role;
grant usage, select on sequence public.menus_id_seq to service_role;
