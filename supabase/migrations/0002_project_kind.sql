-- Rooms and houses share the projects table; a house holds several rooms in its plan.
alter table public.projects
  add column if not exists kind text not null default 'room' check (kind in ('room', 'house'));
