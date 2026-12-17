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
  unit text not null default 'porsi' check (unit = 'porsi'),
  description text not null check (char_length(description) <= 160),
  image_url text, -- Public URL of the corresponding file in Supabase Storage.
  is_available boolean not null default true,
  is_popular boolean not null default false,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.menus drop column if exists lead_time_hours;
update public.menus set unit = 'porsi' where unit <> 'porsi';
alter table public.menus alter column unit set default 'porsi';
alter table public.menus drop constraint if exists menus_unit_check;
alter table public.menus add constraint menus_unit_check check (unit = 'porsi');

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

-- Chat history is private and is only accessed by the Express backend using
-- SUPABASE_SECRET_KEY. A session and its messages expire 30 days after the
-- latest message; a scheduled cleanup must call the function below daily.
create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 500),
  intent text check (intent is null or intent in (
    'sapaan', 'tanya_menu', 'info_pemesanan', 'pemesanan', 'keluhan',
    'rekomendasi', 'di_luar_konteks'
  )),
  confidence numeric(4, 3) check (
    confidence is null or confidence between 0 and 1
  ),
  route text check (route is null or route in ('llm', 'template', 'rule', 'fallback')),
  action jsonb,
  recommendation jsonb,
  degraded boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_session_created_idx
  on public.chat_messages (session_id, created_at);
create index if not exists chat_sessions_expires_at_idx
  on public.chat_sessions (expires_at);

create or replace function public.refresh_chat_session_expiry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Sesi yang sudah kedaluwarsa tidak boleh dihidupkan lagi oleh pesan baru.
  -- Exception ini membatalkan insert pesan; Express tetap wajib mengecek
  -- expires_at lebih dulu dan menjawab 404 SESSION_NOT_FOUND.
  update public.chat_sessions
  set last_message_at = new.created_at,
      expires_at = new.created_at + interval '30 days'
  where id = new.session_id
    and expires_at > now();

  if not found then
    raise exception 'chat session % is expired', new.session_id
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists chat_messages_refresh_session_expiry on public.chat_messages;
create trigger chat_messages_refresh_session_expiry
after insert on public.chat_messages
for each row execute function public.refresh_chat_session_expiry();

create or replace function public.delete_expired_chat_sessions()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count bigint;
begin
  delete from public.chat_sessions where expires_at <= now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;

revoke all on table public.chat_sessions, public.chat_messages from anon, authenticated;
grant all on table public.chat_sessions, public.chat_messages to service_role;
revoke all on function public.delete_expired_chat_sessions() from public, anon, authenticated;
grant execute on function public.delete_expired_chat_sessions() to service_role;
