-- Furniture categories, managed by administrators (/app/categories). Before this they were a fixed
-- list in the code. Presets keep referring to a category by name (furniture_items.category), so a
-- rename goes through rename_furniture_category, which renames the category and its presets together.

create table if not exists public.furniture_categories (
  id         text primary key,
  name       text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One category per name, whatever the case.
create unique index if not exists furniture_categories_name_key on public.furniture_categories (lower(name));

alter table public.furniture_categories enable row level security;
grant all on public.furniture_categories to service_role;

-- The categories the code used to hard-code, plus any other name a preset already uses.
insert into public.furniture_categories (id, name)
select gen_random_uuid()::text, c.name
from (
  select unnest(array['Sofas & chairs', 'Tables', 'Beds', 'Storage', 'Lighting', 'Decor', 'Other']) as name
  union
  select distinct category from public.furniture_items where is_preset and category is not null
) as c
on conflict do nothing;

create or replace function public.rename_furniture_category(p_id text, p_name text, p_now timestamptz)
returns setof public.furniture_categories
language plpgsql
set search_path = public
as $$
declare
  v_old text;
begin
  select name into v_old from furniture_categories where id = p_id for update;
  if v_old is null then
    return;
  end if;
  update furniture_items set category = p_name, updated_at = p_now
  where is_preset and lower(category) = lower(v_old);
  return query
    update furniture_categories set name = p_name, updated_at = p_now where id = p_id returning *;
end;
$$;

revoke all on function public.rename_furniture_category(text, text, timestamptz) from public;
grant execute on function public.rename_furniture_category(text, text, timestamptz) to service_role;

notify pgrst, 'reload schema';
