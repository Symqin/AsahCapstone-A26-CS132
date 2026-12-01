# Backend API

Backend menggunakan Node.js, Express, dan ES modules. API publik menjadi satu-satunya pintu dari browser ke database dan layanan AI.

## Menjalankan

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

API lokal tersedia di `http://localhost:3000/api/v1`.

Jalankan test dengan `npm test` (test runner bawaan Node, file di `test/`). Test tidak membutuhkan Supabase karena environment database dikosongkan saat test berjalan.

## Environment

- `PORT` adalah port server lokal, default `3000`.
- `FRONTEND_ORIGIN` adalah origin frontend yang diizinkan CORS, default `http://localhost:5173`. Isi dengan domain frontend saat deploy.
- `WA_NUMBER` adalah nomor WhatsApp pemilik untuk menyusun `whatsappUrl`, format internasional tanpa `+`.
- `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` dipakai untuk membaca katalog publik dengan RLS.
- `SUPABASE_SECRET_KEY` hanya untuk akses server ke tabel chat privat. Jangan kirim ke frontend, jangan beri awalan `VITE_`, dan jangan commit `.env`.
- `ML_SERVICE_URL` menunjuk FastAPI internal; `INTERNAL_API_KEY` harus sama pada backend dan FastAPI serta dikirim lewat `X-Internal-Key`.
- `ML_SERVICE_TIMEOUT_MS` membatasi waktu Express menunggu FastAPI. Credential provider LLM berada di environment FastAPI, bukan di Express.

## Menyiapkan Supabase

1. Isi URL dan key pada `.env` sesuai environment yang dipakai.
2. Jalankan `supabase/schema.sql` melalui SQL Editor Supabase. Script membuat tabel `menus`, `chat_sessions`, `chat_messages`, RLS, indeks, trigger expiry, dan fungsi pembersihan. Script aman dijalankan ulang; jalankan ulang setelah file ini berubah.
3. Jalankan `supabase/seed.sql` untuk mengisi sembilan menu awal. Menu yang slug-nya sudah ada tidak ditimpa. Seed sengaja tidak mengisi `image_url`; unggah foto ke bucket `menu-images` lalu isi kolom itu dengan public URL-nya.
4. Tabel menu dapat dibaca dengan publishable key melalui policy RLS. Tabel chat tidak memiliki akses untuk `anon` atau `authenticated`; backend memakai secret key melalui klien admin terpisah.
5. Konfigurasikan jadwal pembersihan harian di Supabase Cron/penjadwal yang tersedia untuk menjalankan `select public.delete_expired_chat_sessions();`. Fungsi sudah dibuat oleh schema, tetapi jadwal tidak aktif hanya dengan menjalankan file SQL. Setiap sesi kedaluwarsa 30 hari setelah pesan terakhir; penghapusan sesi menghapus pesan terkait. Trigger menolak insert pesan ke sesi yang sudah kedaluwarsa, tetapi route chat tetap harus mengecek `expires_at` lebih dulu dan menjawab `404 SESSION_NOT_FOUND`.

Chat menyimpan isi pesan user dan assistant agar dapat dipulihkan. API publik memuat 10 pesan terakhir ke FastAPI; FastAPI sendiri stateless. Detail endpoint ada di [`../docs/api/Kontrak API – Dee Kitchen (A26-CS132).md`](../docs/api/Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md). Data nama, nomor telepon, alamat dari formulir pesanan tidak dimasukkan ke tabel chat.

### Foto menu di Supabase Storage

1. Buat bucket `menu-images` pada Supabase Dashboard dan atur public read karena foto katalog dapat dilihat pengunjung.
2. Batasi tipe file ke JPEG, PNG, atau WebP dan ukuran awal maksimal 5 MB per foto.
3. Unggah foto melalui Dashboard; salin public URL ke kolom `menus.image_url`. Kolom database hanya menyimpan alamat, bukan file gambar.
4. Upload dari halaman admin belum diimplementasikan. Jangan memberi hak upload publik; fitur admin mendatang harus melalui backend terautentikasi.

Database Postgres hanya menyimpan teks chat (maksimal 500 karakter per pesan) dan metadata, sedangkan file gambar berada di Storage terpisah. Untuk skala capstone, kuota database 500 MB diperkirakan cukup bagi riwayat teks dengan retensi 30 hari; ini asumsi awal, jadi pantau pemakaian aktual setelah aplikasi dipakai.

## Endpoint dan status implementasi

| Method | Path | Status saat ini |
|---|---|---|
| `GET` | `/api/v1/health` | Aktif; health backend dan status integrasi. |
| `GET` | `/api/v1/menus` | Aktif jika Supabase dan tabel `menus` tersedia. |
| `GET` | `/api/v1/menus/{slug}` | Aktif jika Supabase dan tabel `menus` tersedia. |
| `POST` | `/api/v1/orders/whatsapp-link` | Scaffold; belum mengimplementasikan validasi dan generator WhatsApp. |
| `POST` | `/api/v1/chat` | Scaffold 503; target kontrak menyimpan pesan dan memanggil FastAPI. |
| `GET` | `/api/v1/chat/{sessionId}/messages` | Belum dibuat; target kontrak memulihkan riwayat sampai 50 pesan. |

Kontrak target ada di [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml), sementara perincian FastAPI ada di [`../docs/api/kontrak-api-chat.md`](../docs/api/kontrak-api-chat.md). Skema database sudah menyiapkan tabel chat, tetapi route chat, validasi, penyimpanan, dan cleanup scheduler belum berjalan sampai implementasinya dibuat.
