# Frontend Dee Kitchen

Folder ini menjadi aplikasi React + Vite untuk katalog menu, keranjang, formulir pesanan, dan widget Dee Bot. Implementasi antarmuka belum tersedia di scaffold saat ini.

## Integrasi chat yang direncanakan

- Frontend memanggil Express melalui `POST /api/v1/chat` dengan `message` dan `sessionId` opsional. Frontend tidak mengirim history; Express memuat maksimal 10 pesan terakhir dari Supabase.
- Simpan `sessionId` yang diterima pada `localStorage` agar percakapan bisa dipulihkan setelah halaman dibuka ulang. Hapus ID saat pengguna memilih mulai percakapan baru.
- Saat widget dibuka, bila ada ID sesi, panggil `GET /api/v1/chat/{sessionId}/messages?limit=20` dan render pesan dari waktu terlama ke terbaru.
- Tampilkan `reply`; gunakan `action.type` untuk membuka formulir pesanan atau menampilkan kontak pemilik.
- Tampilkan panel rekomendasi dari `recommendation.items` dan `estimatedTotal` hanya jika objek recommendation tidak `null`.
- `degraded: true` berarti jawaban fallback tetap berhasil. Untuk error 503, tampilkan status layanan sedang tidak tersedia dan pertahankan draft pesan bila memungkinkan.
- Jangan mengakses tabel chat atau menggunakan `SUPABASE_SECRET_KEY` dari browser. Semua permintaan Supabase sensitif melewati backend.

## Gambar menu

Foto menu dibaca melalui `imageUrl` yang diberikan endpoint katalog. File aslinya direncanakan berada di bucket publik Supabase Storage `menu-images`; frontend tidak perlu mengunggah gambar langsung.

## Variabel environment

Frontend hanya boleh memakai variabel publik seperti `VITE_API_BASE_URL` dan `VITE_WA_NUMBER`. Jangan memberi awalan `VITE_` pada secret Supabase, LLM, atau `INTERNAL_API_KEY`.
