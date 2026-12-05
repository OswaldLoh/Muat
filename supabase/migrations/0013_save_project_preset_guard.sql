-- A project save never changes a preset project row (only administrators edit presets, through
-- the admin catalogue API, which calls save_preset_project below). Without this, a user who opens
-- a preset room by its id and autosaves would turn it into their own copy for everyone.
--
-- Same body as 0010, plus:
--   - the projects upsert refuses to touch a row where is_preset = true
--   - save_preset_project() is the administrator-only alternative that writes a preset directly

create or replace function public.save_project(p_project jsonb, p_items jsonb, p_placements jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_project_id uuid := (p_project->>'id')::uuid;
  v_is_preset  boolean;
begin
  select is_preset into v_is_preset from projects where id = v_project_id;
  if v_is_preset then
    raise exception 'cannot overwrite preset project %', v_project_id using errcode = '42501';
  end if;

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
    updated_at = excluded.updated_at
  where not projects.is_preset;

  insert into furniture_items as fi (id, name, w, d, h, price_rm, seller_url, source_image_url, model_url, generation_job_id, category, remark)
  select i.id, i.name, i.w, i.d, i.h, i.price_rm, i.seller_url, i.source_image_url, i.model_url, i.generation_job_id, i.category, i.remark
  from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i(
    id text, name text, w double precision, d double precision, h double precision, price_rm double precision,
    seller_url text, source_image_url text, model_url text, generation_job_id text, category text, remark text, owned boolean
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
    category = excluded.category,
    remark = excluded.remark,
    updated_at = now()
  where not fi.is_preset;

  insert into furniture_items as fi (id, name, w, d, h, price_rm, seller_url, source_image_url, model_url, generation_job_id, category, remark)
  select i.id, i.name, i.w, i.d, i.h, i.price_rm, i.seller_url, i.source_image_url, i.model_url, i.generation_job_id, i.category, i.remark
  from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i(
    id text, name text, w double precision, d double precision, h double precision, price_rm double precision,
    seller_url text, source_image_url text, model_url text, generation_job_id text, category text, remark text, owned boolean
  )
  where not i.owned
  on conflict (id) do update set
    seller_url = coalesce(fi.seller_url, excluded.seller_url),
    source_image_url = coalesce(fi.source_image_url, excluded.source_image_url),
    model_url = coalesce(fi.model_url, excluded.model_url),
    generation_job_id = coalesce(fi.generation_job_id, excluded.generation_job_id),
    category = coalesce(fi.category, excluded.category),
    remark = case when fi.category is null then excluded.remark else fi.remark end,
    updated_at = case
      when (fi.model_url is null and excluded.model_url is not null)
        or (fi.source_image_url is null and excluded.source_image_url is not null)
        or (fi.seller_url is null and excluded.seller_url is not null)
        or (fi.generation_job_id is null and excluded.generation_job_id is not null)
        or (fi.category is null and excluded.category is not null)
      then now() else fi.updated_at end
  where not fi.is_preset;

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

-- Administrator-only: writes a preset project directly, bypassing the guard above. The admin API
-- route (forbiddenUnlessAdmin) is responsible for authorising callers; the service-role grant is
-- what lets the route invoke the RPC at all.
create or replace function public.save_preset_project(p_project jsonb, p_placements jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_project_id uuid := (p_project->>'id')::uuid;
begin
  insert into projects (id, name, kind, plan, share_token, description, is_preset, created_at, updated_at)
  values (
    v_project_id,
    p_project->>'name',
    p_project->>'kind',
    p_project->'plan',
    p_project->>'share_token',
    p_project->>'description',
    true,
    (p_project->>'created_at')::timestamptz,
    (p_project->>'updated_at')::timestamptz
  )
  on conflict (id) do update set
    name = excluded.name,
    kind = excluded.kind,
    plan = excluded.plan,
    share_token = excluded.share_token,
    description = excluded.description,
    is_preset = true,
    updated_at = excluded.updated_at;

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

revoke all on function public.save_project(jsonb, jsonb, jsonb) from public;
grant execute on function public.save_project(jsonb, jsonb, jsonb) to service_role;
revoke all on function public.save_preset_project(jsonb, jsonb) from public;
grant execute on function public.save_preset_project(jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
