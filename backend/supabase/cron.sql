-- Jadwal pembersihan chat harian. Jalankan setelah schema.sql.
-- Menghapus sesi yang lewat expires_at (30 hari sejak pesan terakhir); pesannya ikut terhapus lewat foreign key.
-- Pukul 20.00 UTC = 03.00 WIB. Aman dijalankan ulang: jadwal dengan nama yang sama diganti.

create extension if not exists pg_cron;

select cron.schedule(
  'dk-cleanup-chat-harian',
  '0 20 * * *',
  'select public.delete_expired_chat_sessions();'
);
