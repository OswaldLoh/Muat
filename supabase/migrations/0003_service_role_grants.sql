-- Newer Supabase projects do not grant table privileges to the API roles by default.
-- The server talks to Postgres only with the service-role (secret) key, so grant to that role alone;
-- anon / authenticated (publishable key) stay without access.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.projects to service_role;
grant select, insert, update, delete on public.generation_jobs to service_role;
