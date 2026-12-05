-- Preset rooms and houses start as drafts. A draft is visible to administrators only; it reaches
-- users' Suggested section once an administrator presses Save in the planner (published_at set).
-- Once published, a preset stays published: later saves keep the first published_at.
--
-- Run after 0012_preset_projects and 0013_save_project_preset_guard.

alter table public.projects
  add column if not exists published_at timestamptz;

create or replace function public.save_preset_project(p_project jsonb, p_placements jsonb)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_project_id uuid := (p_project->>'id')::uuid;
begin
  insert into projects (id, name, kind, plan, share_token, description, is_preset, published_at, created_at, updated_at)
  values (
    v_project_id,
    p_project->>'name',
    p_project->>'kind',
    p_project->'plan',
    p_project->>'share_token',
    p_project->>'description',
    true,
    (p_project->>'published_at')::timestamptz,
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
    published_at = coalesce(projects.published_at, excluded.published_at),
    created_at = projects.created_at,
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

revoke all on function public.save_preset_project(jsonb, jsonb) from public;
grant execute on function public.save_preset_project(jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
