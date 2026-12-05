-- Furniture the user keeps for reuse across projects (generated, uploaded or typed in).
-- The id is a client-generated string so a piece can be saved before its 3D model finishes.
create table public.furniture_library (
  id text primary key,
  name text not null check (char_length(name) between 1 and 120),
  dims jsonb not null,
  model_url text,
  source_image_url text,
  price_rm numeric check (price_rm >= 0),
  seller_url text,
  placement text not null default 'floor' check (placement in ('floor', 'wall')),
  mount_kind text check (mount_kind in ('clock', 'picture', 'mirror', 'shelf', 'tv', 'light', 'other')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.furniture_library enable row level security;
grant select, insert, update, delete on public.furniture_library to service_role;
