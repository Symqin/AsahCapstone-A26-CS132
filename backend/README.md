# Backend API

Backend menggunakan Node.js, Express, dan ES modules.

## Menjalankan

```bash
npm install
Copy-Item .env.example .env
npm run dev
```

API lokal tersedia di `http://localhost:3000/api/v1`.

## Supabase

1. Isi `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` di `.env` memakai URL proyek dan publishable key dari Supabase. Keduanya cukup untuk endpoint katalog yang hanya membaca data.
2. Jalankan `supabase/schema.sql` lewat SQL Editor Supabase untuk membuat tabel `menus`.
3. Jalankan backend. `GET /api/v1/menus` membaca data dari tabel itu; `GET /api/v1/health` melaporkan `db: "ok"` jika tabel dapat dibaca.

Secret key, jika nanti diperlukan untuk fitur Admin, hanya boleh berada di backend. Jangan gunakan awalan `VITE_` untuk secret key. Publishable key yang diberikan Supabase memang dapat digunakan klien publik; pada Dee Kitchen, permintaan database tetap melewati API backend dan RLS membatasi aksesnya.

### Foto menu di Supabase Storage

1. Di Supabase Dashboard, buka **Storage** lalu buat bucket bernama `menu-images` dan jadikan **Public**. Foto katalog memang dapat dilihat semua pengunjung.
2. Batasi tipe file ke JPEG, PNG, atau WebP dan ukuran file sesuai kebutuhan (saran awal: maksimal 5 MB per foto).
3. Unggah foto lewat Dashboard, misalnya dengan nama objek `nasi-liwet-solo/menu.jpg`.
4. Salin public URL foto dan simpan URL tersebut pada kolom `menus.image_url`. Kolom ini menyimpan alamat file; isi gambar disimpan di Storage, bukan di tabel Postgres.

> Bucket publik membuat file dapat dibaca siapa saja yang memiliki URL, tetapi tidak otomatis mengizinkan pengunjung mengunggah atau menghapus file. Aplikasi Dee Kitchen belum memiliki endpoint upload; untuk sekarang unggah melalui Dashboard. Upload dari halaman Admin perlu ditambahkan di backend dengan autentikasi sebelum fitur Admin dibuat.

## Endpoint kerangka

| Method | Path | Status scaffold |
|---|---|---|
| `GET` | `/api/v1/health` | Aktif; melaporkan backend hidup dan status integrasi |
| `GET` | `/api/v1/menus` | Aktif setelah tabel `menus` dan environment Supabase tersedia |
| `GET` | `/api/v1/menus/{slug}` | Aktif setelah tabel `menus` dan environment Supabase tersedia |
| `POST` | `/api/v1/orders/whatsapp-link` | `503` sampai validasi pesanan dan generator WhatsApp dibuat |
| `POST` | `/api/v1/chat` | `503` sampai layanan chatbot dibuat |

Respons error memakai format kontrak API. Generator pesanan, Dee Bot, dan fitur Admin masih berupa scaffold.
