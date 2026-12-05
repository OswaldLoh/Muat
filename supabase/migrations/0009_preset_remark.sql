-- A free-text remark on catalogue presets. Required by the app when the category is "Other", so the
-- administrator says what the item is; optional (and cleared) for every other category.
alter table public.furniture_items add column if not exists remark text check (remark is null or char_length(remark) <= 300);

notify pgrst, 'reload schema';
