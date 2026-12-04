-- Muat initial schema. Run in the Supabase SQL editor or with `supabase db push`.

create table if not exists public.projects (
  id          uuid primary key,
  name        text not null check (char_length(name) between 1 and 120),
  plan        jsonb not null,
  share_token text unique,
  created_at  timestamptz not null,
  updated_at  timestamptz not null
);

create table if not exists public.generation_jobs (
  id              uuid primary key,
  project_id      uuid not null references public.projects(id) on delete cascade,
  external_job_id text not null,
  image_urls      text[] not null,
  status          text not null check (status in ('pending', 'ready', 'failed')),
  step            text,
  model_url       text,
  native_size     jsonb,
  failure_reason  text,
  created_at      timestamptz not null,
  updated_at      timestamptz not null
);

create index if not exists generation_jobs_project_id_idx on public.generation_jobs(project_id);

-- The server uses the service-role key, which bypasses RLS. Enabling RLS with no policies
-- keeps these tables closed to the public anon key.
alter table public.projects enable row level security;
alter table public.generation_jobs enable row level security;

-- Public buckets: images and models are loaded by URL in the browser and by Hi3D / the LLM.
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', true), ('models', 'models', true)
on conflict (id) do nothing;
