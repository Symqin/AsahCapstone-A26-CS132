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
| `src/pages/` | Beranda, Katalog, DetailAcara, Terkirim, AdminMasuk (`/admin`), AdminMenu (`/admin/menu`) |
| `src/components/` | Button, Stepper, MenuCard, CartRow, CartPanel, CartBar, ChatPanel (popup Dee Bot), Field, StepBar, Header, Footer, DeeBotButton |
| `src/store/` | `menus.jsx` (katalog dari API), `cart.jsx` (keranjang `dk_cart_v1`), `chat.jsx` (popup dan riwayat Dee Bot), `adminAuth.jsx` (sesi admin) |
| `src/lib/` | `api.js`, `adminApi.js`, `scrollLock.js` (kunci scroll saat panel terbuka), `adminSession.js` (token admin di `sessionStorage`, kunci `dk_admin_session`), `adminMenuForm.js` (validasi form & filter tabel admin), `format.js`, `validation.js`, `whatsapp.js`, `cart.js` (aturan keranjang), `router.jsx` |
| `src/styles/` | `tokens.css` (token Figma), `global.css`, `admin.css` |
| `public/images`, `public/icons` | Logo, foto dekoratif beranda, dan ikon dari Figma. Foto menu katalog tetap dari Supabase Storage. |

## Deploy

Online di https://dee-kitchen.vercel.app (Vercel project `dee-kitchen`, root `frontend`, framework Vite). Merge ke `main` langsung men-deploy ulang.

- `vercel.json` me-rewrite semua path ke `index.html`, jadi `/katalog`, `/detail-acara`, dan `/admin` tidak 404 saat dibuka langsung atau di-refresh.
- Env di Vercel: `VITE_API_BASE_URL=https://dee-kitchen-api.vercel.app/api/v1` dan `VITE_WA_NUMBER`. Nilai `VITE_` ditanam saat build, jadi setelah mengubahnya perlu redeploy.
- Deploy preview dari branch selain `main` dikunci login Vercel dan ditolak CORS backend (hanya `FRONTEND_ORIGIN` produksi yang diizinkan), sehingga menu tidak tampil di preview. Uji di lokal atau setelah merge.

## Catatan perilaku

- Stepper: angka di tengah bisa diketik (simpan dengan Enter atau keluar kolom, Esc membatalkan). Angka di bawah minimum otomatis naik ke minimum; tombol +/− loncat 5 dan merapat ke kelipatan terdekat. Aturan di `src/lib/cart.js`.
- Selama `CartPanel`, Dee Bot layar penuh (HP), atau dialog admin terbuka, scroll halaman dikunci lewat `src/lib/scrollLock.js` supaya halaman di belakang tidak ikut bergeser.
- Kartu menu di HP (≤ 900px): foto kiri, deskripsi utuh, tombol/stepper selebar isi kartu, tinggi kartu seragam.

Catatan: Detail acara memakai pesan dan tautan dari `POST /api/v1/orders/whatsapp-link`. Jika endpoint menjawab 503 atau jaringan gagal, pesan disusun di browser dari harga katalog terbaru (`lib/whatsapp.js`) agar pesanan tetap bisa dikirim.

## Admin (fitur tambahan)

- `/admin` menampilkan halaman masuk sesuai mockup. Form memanggil `POST /api/v1/admin/session`; setelah berhasil diarahkan ke `/admin/menu`.
- Token JWT disimpan di `sessionStorage` (`dk_admin_session`) bersama waktu kedaluwarsanya; sesi hilang saat tab ditutup dan otomatis dibersihkan bila lewat 12 jam. Respons `401` saat memuat/menyimpan otomatis mengeluarkan sesi.
- `/admin/menu` berisi tabel katalog: ringkasan jumlah, pencarian, filter kategori, toggle `Tersedia` dan `Favorit`, tombol ubah/hapus, panel tambah/ubah, dan dialog konfirmasi hapus.
- Di layar ≤ 720px (frame Figma "Mobile – Admin …"): tabel diganti kartu per menu (foto, nama, harga · minimal, link Ubah, saklar Tampil), ringkasan satu baris, tombol "+ Tambah menu" menempel di bawah. Panel tambah/ubah jadi layar penuh dengan tombol kembali, Minimal dan Satuan sebaris, satu tombol simpan, dan link "Hapus menu ini". Konfirmasi hapus muncul sebagai bottom sheet. Halaman masuk memakai header hijau "Masuk ke dapur".
- Foto diunggah ke `POST /api/v1/admin/uploads` (JPG/PNG/WebP, maks 2 MB) lalu URL-nya dikirim sebagai `imageUrl` ke endpoint menu. Browser tidak memegang secret Supabase.

## Integrasi chat

- Frontend memanggil Express melalui `POST /api/v1/chat` dengan `message` dan `sessionId` opsional. Frontend tidak mengirim history; Express memuat maksimal 10 pesan terakhir dari Supabase.
- `sessionId` disimpan di `localStorage` (`dk_chat_session_v1`). Saat popup pertama kali dibuka, riwayat dipulihkan dari `GET /api/v1/chat/{sessionId}/messages?limit=20`. Sesi yang tidak aktif lebih dari 24 jam (`404 SESSION_NOT_FOUND`) dihapus: popup dikosongkan dan pesan dikirim ulang sebagai sesi baru.
- Tombol "Cek Rekomendasi" di Beranda langsung membuka popup Dee Bot dan mengirim pesan rekomendasi secara otomatis (`openChat(pesan, { autoSend: true })`), dengan menunggu pemulihan riwayat sesi selesai terlebih dahulu agar pesan tidak duplikat. Tautan `/dee-bot?pesan=...` tetap hanya mengisi draft tanpa mengirim otomatis.
- `action.type === "add_to_cart"`: `ChatPanel` menampilkan kartu usulan (foto, nama, harga dari katalog, stepper). Satu menu atau rekomendasi langsung terpilih; beberapa menu dari pencarian sebagian ("nasi box") dipilih sendiri lewat checkbox. Tombol "Masukkan N menu ke keranjang" memakai `cart.addMany` (aturan minimum yang sama; jumlah di atas minimum dipakai apa adanya), menutup chat, lalu membuka `CartPanel`. Tidak ada yang masuk keranjang tanpa klik pelanggan.
- `action.type === "contact_owner"`: tombol ke WhatsApp pemilik.
- `degraded: true` berarti jawaban fallback tetap berhasil. Untuk error 503, tampilkan status layanan sedang tidak tersedia dan pertahankan draft pesan bila memungkinkan.
- Jangan mengakses tabel chat atau menggunakan `SUPABASE_SECRET_KEY` dari browser. Semua permintaan Supabase sensitif melewati backend.

## Gambar menu

Foto menu dibaca melalui `imageUrl` yang diberikan endpoint katalog. File aslinya berada di bucket publik Supabase Storage `menu-images`; frontend tidak perlu mengunggah gambar langsung.

## Variabel environment

Frontend hanya boleh memakai variabel publik seperti `VITE_API_BASE_URL` dan `VITE_WA_NUMBER`. Jangan memberi awalan `VITE_` pada secret Supabase, LLM, atau `INTERNAL_API_KEY`.
