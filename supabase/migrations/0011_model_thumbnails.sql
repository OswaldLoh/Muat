-- Snapshot images of 3D models, so lists and cards show a plain PNG instead of drawing every
-- model live (browsers allow only ~16 live WebGL canvases; past that they drop the oldest, which
-- blanked the room view). The first browser to show a model renders it once and stores it here.
--   key        model URL + '#' + W x D x H in cm (see src/domain/furniture/model-thumbnail.ts)
--   image_url  PNG in the uploads bucket (uploads/thumbnails/<id>.png)
create table if not exists public.model_thumbnails (
  key        text primary key check (char_length(key) <= 2200),
  image_url  text not null,
  created_at timestamptz not null default now()
);

alter table public.model_thumbnails enable row level security;
grant select, insert, update, delete on public.model_thumbnails to service_role;

notify pgrst, 'reload schema';
