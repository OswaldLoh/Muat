-- Preset rooms and houses: projects created by administrators that every user can browse and
-- clone as a starting point. A preset is a projects row with is_preset = true. Retiring a preset
-- hides it from the Suggested catalogue; clones already made by users keep working.
--
-- description is the short blurb shown under the preset's title in the catalogue. It is nullable
-- on user projects (they never see or need it).

alter table public.projects
  add column if not exists is_preset   boolean not null default false,
  add column if not exists retired_at  timestamptz,
  add column if not exists description text;

create index if not exists projects_suggested_idx
  on public.projects(kind, name)
  where is_preset and retired_at is null;

notify pgrst, 'reload schema';
