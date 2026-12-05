-- The browser now uploads files straight to Storage with signed upload URLs (Vercel refuses
-- request bodies over 4.5 MB), so the buckets themselves enforce size and type.
-- Note: Supabase's project-wide upload limit (Storage settings) also applies and must be at
-- least 100 MB for the models bucket limit to take effect; the Free plan caps it at 50 MB.
update storage.buckets
set file_size_limit = 100 * 1024 * 1024,
    allowed_mime_types = array['model/gltf-binary']
where id = 'models';

update storage.buckets
set file_size_limit = 10 * 1024 * 1024,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'uploads';
