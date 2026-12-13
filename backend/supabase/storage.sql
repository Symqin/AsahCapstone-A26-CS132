-- Bucket foto menu katalog.
-- Jalankan lewat SQL Editor Supabase. Aman dijalankan ulang.
--
-- Bucket dibuat public agar public URL foto bisa dipakai langsung oleh
-- <img> di katalog. Upload tidak dilakukan browser: backend mengunggah
-- memakai SUPABASE_SECRET_KEY, sehingga tidak perlu policy tulis untuk
-- anon/authenticated. Jangan menambahkan policy upload publik.
--
-- Batas mengikuti desain panel admin: JPG/PNG/WebP, maksimal 2 MB.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
