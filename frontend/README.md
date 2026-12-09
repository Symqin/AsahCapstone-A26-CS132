# Frontend Dee Kitchen

Aplikasi React + Vite untuk Beranda, Katalog, keranjang melayang, Detail acara (ringkasan + kirim ke WhatsApp), halaman Terkirim, dan Dee Bot sebagai popup. Tampilan mengikuti Figma (page "Desain").

## Menjalankan

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev      # http://localhost:5173, backend harus jalan di :3000
npm test         # aturan keranjang, format rupiah/tanggal WIB, validasi, pesan WA
npm run build
```

## Struktur

| Folder | Isi |
|---|---|
| `src/pages/` | Beranda, Katalog, DetailAcara, Terkirim |
| `src/components/` | Button, Stepper, MenuCard, CartRow, CartPanel, CartBar, ChatPanel (popup Dee Bot), Field, StepBar, Header, Footer, DeeBotButton |
| `src/store/` | `menus.jsx` (katalog dari API), `cart.jsx` (keranjang `dk_cart_v1`), `chat.jsx` (popup dan riwayat Dee Bot) |
| `src/lib/` | `api.js`, `format.js`, `validation.js`, `whatsapp.js`, `cart.js` (aturan keranjang), `router.jsx` |
| `src/styles/` | `tokens.css` (token Figma), `global.css` |
| `public/images`, `public/icons` | Logo, foto dekoratif beranda, dan ikon dari Figma. Foto menu katalog tetap dari Supabase Storage. |

Catatan: selama `POST /api/v1/orders/whatsapp-link` masih 503, Detail acara memakai pesan yang disusun di browser dari harga katalog terbaru (`lib/whatsapp.js`) agar pesanan tetap bisa dikirim. Begitu endpoint aktif, pesan dan tautan dari server yang dipakai.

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
