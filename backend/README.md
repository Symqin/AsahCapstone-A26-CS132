# Backend API

Backend menggunakan Node.js, Express, dan ES modules. API publik menjadi satu-satunya pintu dari browser ke database dan layanan AI.

## Menjalankan

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

API lokal tersedia di `http://localhost:3000/api/v1`.

## Deploy

Produksi: https://dee-kitchen-api.vercel.app/api/v1 (Vercel project `dee-kitchen-api`, root `backend`, framework Express, Node 22, region `sin1`). Merge ke `main` langsung men-deploy ulang.

- Vercel memakai `src/app.js` (export default app Express) sebagai fungsi; `src/server.js` dengan `app.listen` hanya untuk lokal, jadi `PORT` tidak dipakai di Vercel.
- Env diisi di dashboard Vercel (Settings → Environment Variables). Secret bertipe *Sensitive*. Env baru baru terbaca setelah redeploy.
- `FRONTEND_ORIGIN=https://dee-kitchen.vercel.app`; `ML_SERVICE_URL` menunjuk ml-service di Render (dikelola AE) dengan `INTERNAL_API_KEY` yang sama di kedua sisi.
- Rate limit disimpan di memori per instance. Vercel bisa menjalankan beberapa instance sekaligus, jadi batas 20 request/menit/IP berlaku per instance, bukan global.
- `GET /api/v1/health` selalu 200; cek isinya: `db: ok` dan `ml: ok`. Pengecekan ml memakai timeout 2 detik, jadi `ml: down` bisa muncul sesaat saat ml-service Render baru bangun.

Jalankan test dengan `npm test` (test runner bawaan Node, file di `test/`). Test tidak membutuhkan Supabase maupun FastAPI: environment database dikosongkan, dan route chat dites dengan store serta klien ML tiruan.

## Environment

- `PORT` adalah port server lokal, default `3000`.
- `FRONTEND_ORIGIN` adalah origin frontend yang diizinkan CORS, default `http://localhost:5173`. Di produksi `https://dee-kitchen.vercel.app`.
- `WA_NUMBER` adalah nomor WhatsApp pemilik untuk menyusun `whatsappUrl`, format internasional tanpa `+`.
- `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` dipakai untuk membaca katalog publik dengan RLS.
- `SUPABASE_SECRET_KEY` dipakai server untuk dua hal: akses tabel chat privat dan operasi tulis menu dari halaman admin (bypass RLS). Jangan kirim ke frontend, jangan beri awalan `VITE_`, dan jangan commit `.env`. Tanpa key ini, endpoint admin menjawab `503 SERVICE_UNAVAILABLE`.
- `ADMIN_USERNAME` dan `ADMIN_PASSWORD_HASH` adalah kredensial pemilik untuk halaman admin. `ADMIN_PASSWORD_HASH` adalah hash bcrypt (cost 10), bukan password asli. Buat hash dengan `node -e "console.log(require('bcryptjs').hashSync('password-anda', 10))"`.
- `JWT_SECRET` adalah kunci penandatangan token admin (masa berlaku 12 jam). Pakai string acak panjang, misalnya `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Ganti nilai ini akan membatalkan semua token yang beredar.
- `ML_SERVICE_URL` menunjuk FastAPI internal; `INTERNAL_API_KEY` harus sama pada backend dan FastAPI serta dikirim lewat `X-Internal-Key`.
- `ML_SERVICE_TIMEOUT_MS` membatasi waktu Express menunggu FastAPI. Credential provider LLM berada di environment FastAPI, bukan di Express.
- `CHAT_SESSION_IDLE_HOURS` masa aktif sesi chat sejak pesan terakhir, default `24`. Retensi database tetap 30 hari.
- `TRUST_PROXY` jumlah proxy di depan Express (default `1`, sesuai hosting di belakang proxy seperti Vercel) supaya rate limit membaca IP asli pengunjung. Isi `0` kalau Express diakses langsung.

## Menyiapkan Supabase

1. Isi URL dan key pada `.env` sesuai environment yang dipakai.
2. Jalankan `supabase/schema.sql` melalui SQL Editor Supabase. Script membuat tabel `menus`, `chat_sessions`, `chat_messages`, RLS, indeks, trigger expiry, dan fungsi pembersihan. Script aman dijalankan ulang; jalankan ulang setelah file ini berubah.
3. Jalankan `supabase/seed.sql` untuk mengisi sembilan menu awal. Menu yang slug-nya sudah ada tidak ditimpa. Seed sengaja tidak mengisi `image_url`; unggah foto ke bucket `menu-images` lalu isi kolom itu dengan public URL-nya.
4. Tabel menu dapat dibaca dengan publishable key melalui policy RLS. Tabel chat tidak memiliki akses untuk `anon` atau `authenticated`; backend memakai secret key melalui klien admin terpisah.
5. Jalankan `supabase/storage.sql` untuk membuat bucket `menu-images` (public read, maksimal 2 MB, hanya JPG/PNG/WebP). Tanpa bucket ini, unggah foto dari admin gagal.
6. Jalankan `supabase/cron.sql` untuk mengaktifkan pg_cron dan menjadwalkan `select public.delete_expired_chat_sessions();` setiap hari pukul 03.00 WIB (job `dk-cleanup-chat-harian`). Di project Supabase tim, jadwal ini sudah aktif sejak 10 Des 2026. Data sesi disimpan sampai 30 hari setelah pesan terakhir (`expires_at`); penghapusan sesi menghapus pesan terkait. Route chat hanya menerima sesi yang pesan terakhirnya kurang dari 24 jam lalu (`CHAT_SESSION_IDLE_HOURS`, default 24) dan belum kedaluwarsa; selain itu `404 SESSION_NOT_FOUND`.

Chat menyimpan isi pesan user dan assistant agar dapat dipulihkan. API publik memuat 10 pesan terakhir ke FastAPI; FastAPI sendiri stateless. Detail endpoint ada di [`../docs/api/Kontrak API – Dee Kitchen (A26-CS132).md`](../docs/api/Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md). Data nama, nomor telepon, alamat dari formulir pesanan tidak dimasukkan ke tabel chat.

### Foto menu di Supabase Storage

1. Jalankan `supabase/storage.sql` atau buat bucket `menu-images` pada Supabase Dashboard dan atur public read karena foto katalog dapat dilihat pengunjung.
2. Batasi tipe file ke JPEG, PNG, atau WebP dan ukuran maksimal 2 MB per foto (sesuai panel admin).
3. Unggah foto melalui Dashboard; salin public URL ke kolom `menus.image_url`. Kolom database hanya menyimpan alamat, bukan file gambar.
4. Upload dari halaman admin lewat endpoint backend terautentikasi (`POST /api/v1/admin/uploads`). Jangan memberi hak upload publik; jangan buat policy tulis untuk `anon` atau `authenticated`.

Database Postgres hanya menyimpan teks chat (maksimal 500 karakter per pesan) dan metadata, sedangkan file gambar berada di Storage terpisah. Untuk skala capstone, kuota database 500 MB diperkirakan cukup bagi riwayat teks dengan retensi 30 hari; ini asumsi awal, jadi pantau pemakaian aktual setelah aplikasi dipakai.

## Endpoint dan status implementasi

| Method | Path | Status saat ini |
|---|---|---|
| `GET` | `/api/v1/health` | Aktif; health backend dan status integrasi. |
| `POST` | `/api/v1/admin/session` | Aktif; login admin, JWT berlaku 12 jam, rate limit 5 percobaan/menit/IP. |
| `GET` | `/api/v1/menus` | Aktif jika Supabase dan tabel `menus` tersedia. |
| `GET` | `/api/v1/menus/{slug}` | Aktif jika Supabase dan tabel `menus` tersedia. |
| `POST` | `/api/v1/menus` | Aktif (admin); tambah menu. 401/409 `SLUG_TAKEN`/422. |
| `PATCH` | `/api/v1/menus/{slug}` | Aktif (admin); ubah sebagian. Slug dan nama tetap; kategori bisa dipindah ke kategori statis lain. |
| `DELETE` | `/api/v1/menus/{slug}` | Aktif (admin); hapus permanen (204). |
| `POST` | `/api/v1/admin/uploads` | Aktif (admin); unggah foto JPG/PNG/WebP maks 2 MB ke bucket `menu-images`. |
| `POST` | `/api/v1/orders/whatsapp-link` | Aktif; validasi pesanan, harga dari katalog, pesan + `whatsappUrl` (butuh `WA_NUMBER`). 404/409/422, rate limit 20 request/menit/IP. Pesanan tidak disimpan. |
| `POST` | `/api/v1/chat` | Aktif jika Supabase dan FastAPI tersedia. Rate limit 20 request/menit/IP. |
| `GET` | `/api/v1/chat/{sessionId}/messages` | Aktif; default 20, maksimum 50 pesan. Rate limit 60 request/menit/IP. |

Kontrak target ada di [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml), sementara perincian FastAPI ada di [`../docs/api/kontrak-api-chat.md`](../docs/api/kontrak-api-chat.md). Cleanup harian berjalan lewat pg_cron (`supabase/cron.sql`).

### Admin (fitur tambahan)

| File | Tugas |
|---|---|
| `src/routes/admin.js` | `POST /admin/session`: validasi body, cek username dan hash bcrypt, terbitkan JWT 12 jam, rate limit 5 percobaan/menit/IP |
| `src/auth/adminToken.js` | Tanda tangan dan verifikasi JWT (`HS256`, issuer `dee-kitchen`, `JWT_SECRET`) |
| `src/middleware/auth.js` | `requireAdmin`: wajib `Authorization: Bearer <token>` yang valid; dipakai endpoint tulis menu dan upload |

Kredensial dibaca dari `ADMIN_USERNAME` dan `ADMIN_PASSWORD_HASH`. Jika keduanya belum diisi, login menjawab `503 SERVICE_UNAVAILABLE`.

Endpoint tulis menu dan upload memakai `requireAdmin`. Operasi tulis memakai `SUPABASE_SECRET_KEY`; jika key kosong hasilnya `503 SERVICE_UNAVAILABLE`. Upload menyimpan file ke bucket `menu-images` (public read) dan hanya mengembalikan public URL — browser tidak pernah memegang secret key. `GET /menus` mengirim `Cache-Control: private, no-store` bila request membawa header Authorization agar tabel admin selalu segar.

Saat menu dihapus atau fotonya diganti, foto lama ikut dihapus dari Storage (`src/lib/menuImage.js`). Yang dihapus hanya foto hasil unggahan admin (folder `menus/` di bucket `menu-images`) dan hanya jika tidak dipakai menu lain; foto asli tim di root bucket dan URL di luar Supabase tidak disentuh. Kegagalan menghapus foto hanya dicatat di log dan tidak menggagalkan penghapusan menu.

Menu baru otomatis diletakkan paling atas dengan `sort_order = min(sort_order) - 1` (atau `0` jika belum ada menu). Saat dua admin menambah menu bersamaan, nilai sort order dapat sama; katalog tetap stabil dengan tie-break `slug`, dan tidak ada update massal ke semua menu lama.

### Alur chat di Express

| File | Tugas |
|---|---|
| `src/routes/chat.js` | Validasi body, cek sesi, susun history dan konteks menu, panggil FastAPI, simpan, balas |
| `src/chat/mlClient.js` | `POST /v1/chat` ke FastAPI dengan `X-Internal-Key` dan timeout; gagal apa pun menjadi `503 AI_UNAVAILABLE`. Juga dipakai `/health` (`ml: ok` bila model termuat) |
| `src/chat/history.js` | Akses `chat_sessions` dan `chat_messages` lewat klien admin; sesi baru dihapus lagi bila penyimpanan gagal |
| `src/chat/mapper.js` | Ubah respons FastAPI ke bentuk publik: `action` string menjadi `{ type: "add_to_cart", items: [{ slug, quantity }] }` (slug tidak dikenal/tidak tersedia dibuang, maks 6) atau `{ type: "contact_owner" }` |
| `src/middleware/rateLimit.js` | Rate limit per IP di memori (cukup untuk satu instance) |

Usulan keranjang disimpan di kolom `chat_messages.action`, jadi riwayat chat menampilkan kartu yang sama tanpa migrasi database.

Menjalankan bersama FastAPI secara lokal: jalankan `ml-service` di port 8000 dengan `INTERNAL_API_KEY` yang sama, lalu isi `ML_SERVICE_URL=http://localhost:8000` dan `INTERNAL_API_KEY` di `.env` backend. Tanpa key LLM, pertanyaan menu tetap dijawab dengan fallback (`degraded: true`).
