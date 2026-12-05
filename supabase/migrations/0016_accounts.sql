-- Real accounts. Run after 0015. Sign-up, sign-in and ownership are handled by the Muat server with the service-role key,
-- so these tables stay closed to the public anon key (RLS on, no policies).

create table if not exists public.app_users (
  id            uuid primary key,
  email         text not null,
  name          text not null check (char_length(name) between 1 and 80),
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- One account per email, whatever the capitals.
create unique index if not exists app_users_email_key on public.app_users (lower(email));

alter table public.app_users enable row level security;
grant select, insert on public.app_users to service_role;

-- Who owns each room. Rooms made before accounts existed have no owner and are visible to nobody;
-- hand them to an account with:
--   update public.projects set owner_id = '<user id>' where owner_id is null;
alter table public.projects add column if not exists owner_id uuid references public.app_users(id) on delete cascade;
create index if not exists projects_owner_idx on public.projects (owner_id, updated_at desc);

-- Furniture saved from Add furniture without a room belongs to whoever saved it.
alter table public.furniture_items add column if not exists owner_id uuid references public.app_users(id) on delete cascade;
create index if not exists furniture_items_owner_idx on public.furniture_items (owner_id);
