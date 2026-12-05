-- Furniture gets its own tables (it used to live only inside projects.plan->'furniture').
--
-- furniture_items    the library: one row per real product, holding the shared, costly parts
--                    (3D model, source photo, seller link, Hi3D job) and the size/name/price it
--                    was first entered with.
-- project_furniture  one row per item placed in a project: where it stands and that project's
--                    own name, size and price, so editing an item in one room never changes another.
--
-- The app reads and writes both tables through save_project() below, in one transaction.
-- This migration only COPIES existing furniture: projects.plan keeps its furniture array, so code
-- deployed before this change keeps working. The new code empties that array on its next save.

create table if not exists public.furniture_items (
  id                text primary key,
  name              text not null check (char_length(name) between 1 and 200),
  w                 double precision not null check (w > 0),
  d                 double precision not null check (d > 0),
  h                 double precision not null check (h > 0),
  price_rm          double precision check (price_rm >= 0),
  seller_url        text,
  source_image_url  text,
  model_url         text,
  generation_job_id text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.project_furniture (
  project_id        uuid not null references public.projects(id) on delete cascade,
  id                text not null,
  furniture_item_id text not null references public.furniture_items(id) on delete restrict,
  name              text not null check (char_length(name) between 1 and 200),
  w                 double precision not null check (w > 0),
  d                 double precision not null check (d > 0),
  h                 double precision not null check (h > 0),
  price_rm          double precision check (price_rm >= 0),
  x                 double precision not null,
  y                 double precision not null,
  elevation         double precision not null default 0 check (elevation >= 0),
  rotation_deg      double precision not null default 0,
  locked            boolean not null default false,
  sort_order        integer not null default 0,
  primary key (project_id, id)
);

create index if not exists project_furniture_item_idx on public.project_furniture(furniture_item_id);
create index if not exists furniture_items_created_at_idx on public.furniture_items(created_at desc);
create index if not exists projects_kind_idx on public.projects(kind);

alter table public.furniture_items enable row level security;
alter table public.project_furniture enable row level security;
grant select, insert, update, delete on public.furniture_items to service_role;
grant select, insert, update, delete on public.project_furniture to service_role;

/*
 * Saves a project, its furniture items and its placements atomically.
 *   p_project     {id, name, kind, plan, share_token, created_at, updated_at}  (plan without furniture)
 *   p_items       [{id, name, w, d, h, price_rm, seller_url, source_image_url, model_url,
 *                   generation_job_id, owned}]  one entry per item id
 *   p_placements  [{id, furniture_item_id, name, w, d, h, price_rm, x, y, elevation,
 *                   rotation_deg, locked, sort_order}]
 * An item is "owned" by the placement it was created with: that placement's edits update the
 * library row. Placements reusing an item from elsewhere only fill in what the item is missing
 * (a model attached later, for example) and never overwrite it.
 */
create or replace function public.save_project(p_project jsonb, p_items jsonb, p_placements jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_project_id uuid := (p_project->>'id')::uuid;
begin
  insert into projects (id, name, kind, plan, share_token, created_at, updated_at)
  values (
    v_project_id,
    p_project->>'name',
    p_project->>'kind',
    p_project->'plan',
    p_project->>'share_token',
    (p_project->>'created_at')::timestamptz,
    (p_project->>'updated_at')::timestamptz
  )
  on conflict (id) do update set
    name = excluded.name,
    kind = excluded.kind,
    plan = excluded.plan,
    share_token = excluded.share_token,
    updated_at = excluded.updated_at;

  insert into furniture_items as fi (id, name, w, d, h, price_rm, seller_url, source_image_url, model_url, generation_job_id)
  select i.id, i.name, i.w, i.d, i.h, i.price_rm, i.seller_url, i.source_image_url, i.model_url, i.generation_job_id
  from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i(
    id text, name text, w double precision, d double precision, h double precision, price_rm double precision,
    seller_url text, source_image_url text, model_url text, generation_job_id text, owned boolean
  )
  where i.owned
  on conflict (id) do update set
    name = excluded.name,
    w = excluded.w,
    d = excluded.d,
    h = excluded.h,
    price_rm = excluded.price_rm,
    seller_url = excluded.seller_url,
    source_image_url = excluded.source_image_url,
    model_url = excluded.model_url,
    generation_job_id = excluded.generation_job_id,
    updated_at = now();

  insert into furniture_items as fi (id, name, w, d, h, price_rm, seller_url, source_image_url, model_url, generation_job_id)
  select i.id, i.name, i.w, i.d, i.h, i.price_rm, i.seller_url, i.source_image_url, i.model_url, i.generation_job_id
  from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i(
    id text, name text, w double precision, d double precision, h double precision, price_rm double precision,
    seller_url text, source_image_url text, model_url text, generation_job_id text, owned boolean
  )
  where not i.owned
  on conflict (id) do update set
    seller_url = coalesce(fi.seller_url, excluded.seller_url),
    source_image_url = coalesce(fi.source_image_url, excluded.source_image_url),
    model_url = coalesce(fi.model_url, excluded.model_url),
    generation_job_id = coalesce(fi.generation_job_id, excluded.generation_job_id),
    updated_at = case
      when (fi.model_url is null and excluded.model_url is not null)
        or (fi.source_image_url is null and excluded.source_image_url is not null)
        or (fi.seller_url is null and excluded.seller_url is not null)
        or (fi.generation_job_id is null and excluded.generation_job_id is not null)
      then now() else fi.updated_at end;

  delete from project_furniture pf
  where pf.project_id = v_project_id
    and not exists (
      select 1 from jsonb_array_elements(coalesce(p_placements, '[]'::jsonb)) as p(value)
      where p.value->>'id' = pf.id
    );

  insert into project_furniture (project_id, id, furniture_item_id, name, w, d, h, price_rm, x, y, elevation, rotation_deg, locked, sort_order)
  select v_project_id, p.id, p.furniture_item_id, p.name, p.w, p.d, p.h, p.price_rm, p.x, p.y, p.elevation, p.rotation_deg, p.locked, p.sort_order
  from jsonb_to_recordset(coalesce(p_placements, '[]'::jsonb)) as p(
    id text, furniture_item_id text, name text, w double precision, d double precision, h double precision,
    price_rm double precision, x double precision, y double precision, elevation double precision,
    rotation_deg double precision, locked boolean, sort_order integer
  )
  on conflict (project_id, id) do update set
    furniture_item_id = excluded.furniture_item_id,
    name = excluded.name,
    w = excluded.w,
    d = excluded.d,
    h = excluded.h,
    price_rm = excluded.price_rm,
    x = excluded.x,
    y = excluded.y,
    elevation = excluded.elevation,
    rotation_deg = excluded.rotation_deg,
    locked = excluded.locked,
    sort_order = excluded.sort_order;
end;
$$;

-- Functions are executable by PUBLIC by default; only the server (service role) may call this one.
revoke all on function public.save_project(jsonb, jsonb, jsonb) from public;
grant execute on function public.save_project(jsonb, jsonb, jsonb) to service_role;

-- Copy furniture already saved inside project plans. Ids are kept, so the app's first save of each
-- project updates these rows instead of adding new ones.
insert into public.furniture_items (id, name, w, d, h, price_rm, seller_url, source_image_url, model_url, generation_job_id, created_at, updated_at)
select distinct on (f->>'id')
  f->>'id',
  f->>'name',
  (f->'dims'->>'w')::double precision,
  (f->'dims'->>'d')::double precision,
  (f->'dims'->>'h')::double precision,
  (f->>'priceRM')::double precision,
  f->>'sellerUrl',
  f->>'sourceImageUrl',
  f->>'modelUrl',
  f->>'generationJobId',
  p.created_at,
  p.updated_at
from public.projects p
cross join lateral jsonb_array_elements(coalesce(p.plan->'furniture', '[]'::jsonb)) as f
order by f->>'id', p.updated_at desc
on conflict (id) do nothing;

insert into public.project_furniture (project_id, id, furniture_item_id, name, w, d, h, price_rm, x, y, elevation, rotation_deg, locked, sort_order)
select
  p.id,
  f.value->>'id',
  f.value->>'id',
  f.value->>'name',
  (f.value->'dims'->>'w')::double precision,
  (f.value->'dims'->>'d')::double precision,
  (f.value->'dims'->>'h')::double precision,
  (f.value->>'priceRM')::double precision,
  (f.value->'position'->>'x')::double precision,
  (f.value->'position'->>'y')::double precision,
  coalesce((f.value->>'elevation')::double precision, 0),
  coalesce((f.value->>'rotationDeg')::double precision, 0),
  coalesce((f.value->>'locked')::boolean, false),
  (f.ordinality - 1)::integer
from public.projects p
cross join lateral jsonb_array_elements(coalesce(p.plan->'furniture', '[]'::jsonb)) with ordinality as f(value, ordinality)
on conflict (project_id, id) do nothing;

-- Let the Supabase REST API see the new tables and relationships straight away.
notify pgrst, 'reload schema';
