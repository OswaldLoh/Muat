-- Add furniture now saves an item to "My furniture" before it is placed in any room, and its
-- Hi3D job runs without a room. So a generation job no longer needs a project.

alter table public.generation_jobs
  alter column project_id drop not null;

notify pgrst, 'reload schema';
