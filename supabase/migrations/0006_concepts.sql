-- Text-to-3D: each row is one text-to-image request (the shopper's description and the images
-- drawn from it). Used for the daily image cap and to trace which prompt led to which model.
create table if not exists public.concepts (
  id           uuid primary key,
  prompt       text not null check (char_length(prompt) between 1 and 500),
  name         text not null,
  image_prompt text not null,
  image_urls   text[] not null,
  created_at   timestamptz not null
);

create index if not exists concepts_created_at_idx on public.concepts(created_at);

alter table public.concepts enable row level security;
grant select, insert, update, delete on public.concepts to service_role;
