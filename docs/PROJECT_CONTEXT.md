# Dee Kitchen - Project Context

Ringkasan operasional untuk anggota tim dan asisten coding. Baca file ini sebelum
menjalankan perintah proyek atau mengubah kode. Setelah itu, baca sumber detail
yang relevan dengan tugas; ringkasan ini tidak menggantikan kontrak dan skema.

## Aturan Memulai Tugas

Sebelum setiap implementasi, perbaikan, atau eksekusi teknis:

1. Baca `docs/PROJECT_CONTEXT.md` dan `docs/CLAUDE.md`.
2. Periksa status Git dan perubahan lokal; jangan menimpa atau membuang perubahan
   yang bukan pekerjaan sendiri.
3. Baca dokumen sumber kebenaran yang relevan. Untuk API publik gunakan
   `docs/api/openapi.yaml`; untuk integrasi chat gunakan `docs/api/kontrak-api-chat.md`;
   untuk database gunakan `backend/supabase/schema.sql`; untuk UI/alur pengguna
   gunakan Figma dan project plan.
4. Jika dokumen atau kebutuhan bertentangan, jangan menebak atau mengubah kontrak;
   minta klarifikasi tim.
5. Sesudah perubahan, jalankan pemeriksaan/test relevan dan jelaskan statusnya.

## Tujuan dan Cakupan

Dee Kitchen adalah website katalog katering keluarga untuk nasi box, tumpeng
mini, nasi liwet, dan rice bowl. Produk inti: katalog, keranjang, formulir detail
acara, pengiriman ringkasan pesanan ke WhatsApp pemilik, serta Dee Bot untuk
pertanyaan dan rekomendasi pelanggan.

Alur utama yang disepakati:

```text
Beranda -> Dee Bot / Cek Rekomendasi -> Katalog (+ keranjang melayang)
-> Detail Acara & ringkasan -> WhatsApp Pemilik -> Terkirim
```

Katalog hanya berisi menu; keranjang adalah panel melayang. Langkah Cek & Kirim
dihapus karena redundant: ringkasan dan tombol kirim ada di Detail Acara.

Jangan menambahkan pembayaran online, tracking pengiriman, WhatsApp Business
API, posting Instagram otomatis, pengelolaan keuangan/stok, akun pelanggan,
atau panel admin lengkap. Admin sederhana untuk pemilik hanya tambahan setelah
alur inti stabil.

## Arsitektur

- `frontend/` (FS): React + Vite SPA. Browser hanya memanggil API publik Express.
- `backend/` (FS): Node.js + Express; validasi, API publik, katalog, order, sesi dan
  histori chat, rate limit, serta integrasi layanan internal. `backend/src/chat/`
  hanya berisi klien FastAPI dan penyimpanan riwayat; Express tidak memanggil LLM.
- Supabase Postgres: tabel menu publik dan tabel chat privat. Supabase Storage
  menyimpan foto pada bucket `menu-images`; tabel hanya menyimpan URL.
- `ml-service/` (AE): FastAPI internal, stateless, untuk klasifikasi intent dan
  orkestrasi template/rule/LLM. Browser tidak memanggilnya langsung.
  `ml-service/training/` berisi preprocessing model, pelatihan, dan perbandingan model.
- `data/` dan `notebooks/` (DS): data wrangling, data bersih untuk tim lain
  (`intents.csv` ke AE, `menus_clean.csv` sebagai rujukan menu), dan analisis pertanyaan bisnis.

```text
Browser -> Express -> Supabase (menus, chat_sessions, chat_messages)
                    -> FastAPI dengan X-Internal-Key -> classifier / rules / LLM
Browser -> public URL Supabase Storage untuk gambar
Browser -> wa.me untuk mengirim pesanan ke pemilik
```

## Kontrak API dan Data

- Prefix API publik: `/api/v1`; JSON memakai `camelCase`; nilai uang integer
  rupiah; tanggal `YYYY-MM-DD`, jam WIB `HH:mm`, timestamp ISO 8601 ber-offset.
- Sukses umumnya dibungkus `{ "data": ... }`; error memakai
  `{ "error": { "code", "message", "details?" } }`.
- `docs/api/openapi.yaml` (OpenAPI 3.1) adalah sumber kebenaran kontrak publik.
- Kontrak target publik mencakup health, katalog, generator tautan WhatsApp,
  chat, pemulihan histori chat, dan endpoint admin tambahan.
- Harga pesanan/rekomendasi harus dihitung server dari katalog; abaikan harga
  yang dikirim klien. Form pesanan tidak disimpan dan pembayaran tidak diproses.
- Menu memakai slug unik. Kategori: `box`, `tumpeng`, `liwet`, `bowl`, `lain`;
  satuan: hanya `porsi` (dikunci di database dan admin); minimum default 20.
- Pesanan target: 1-20 item tanpa slug duplikat; menu harus tersedia; jumlah
  memenuhi minimum (di atas itu bebas, tanpa kelipatan); tanggal minimal H+2 WIB
  (sama untuk semua menu, tanpa waktu persiapan khusus); alamat wajib untuk delivery.

## Dee Bot

Tujuh intent yang disepakati:
`sapaan`, `tanya_menu`, `info_pemesanan`, `pemesanan`, `keluhan`, `rekomendasi`,
`di_luar_konteks`.

- React mengirim `message` dan `sessionId` opsional ke Express; frontend tidak
  mengirim history.
- Express membuat/memvalidasi sesi, membaca hingga 10 pesan terdahulu serta
  konteks menu, memanggil FastAPI dengan `X-Internal-Key`, menyimpan pesan user
  dan assistant di Supabase, lalu mengembalikan respons.
- FastAPI tidak menyimpan sesi atau pesan. Internal API dan payload ada di
  `docs/api/kontrak-api-chat.md`.
- Simpan `sessionId` acak di `localStorage`; histori dipulihkan melalui Express.
- Formulir "Cek Rekomendasi" di Beranda langsung membuka popup Dee Bot dan mengirim
  pesan rekomendasi otomatis (tanpa perlu menekan tombol kirim lagi).
- Sesi chat aktif 24 jam sejak pesan terakhir (lewat dari itu sesi baru); data
  tetap tersimpan 30 hari di database, lalu dihapus cleanup harian pg_cron
  (`backend/supabase/cron.sql`, job `dk-cleanup-chat-harian`).
- Jangan menyimpan data nama, telepon, alamat form pesanan, kredensial, atau data
  sensitif dalam chat. Siapa pun dengan session UUID dapat membaca sesi, jadi
  jangan menaruh ID sesi di log atau membagikannya.
- Sapaan dan luar konteks memakai template; pemesanan dan rekomendasi memberi
  action `add_to_cart` (usulan isi keranjang, masuk setelah pelanggan klik);
  keluhan memberi `contact_owner`.
- Rekomendasi dan angka dihitung deterministik oleh kode. LLM hanya boleh memakai
  fakta dari konteks, tidak boleh mengarang harga, menu, promo, ketersediaan,
  atau ongkir.
- LLM gagal/timeout sekitar 10 detik: fallback aman dengan HTTP 200,
  `route: fallback`, `degraded: true`. FastAPI/classifier atau penyimpanan DB
  yang wajib tidak tersedia: 503. Batas target chat 20 request/menit/IP.
- Ambang confidence awal 0.6 perlu dievaluasi dengan validation set.

## Supabase dan Secrets

- Katalog: backend memakai `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY`;
  Row Level Security mengizinkan pembacaan publik.
- Tabel chat privat: hanya backend, memakai `SUPABASE_SECRET_KEY`; key ini,
  `INTERNAL_API_KEY`, dan kredensial LLM tidak boleh berada di frontend, Git,
  atau log.
- Jangan memberi prefix `VITE_` pada secret. Frontend hanya boleh menerima
  konfigurasi publik seperti `VITE_API_BASE_URL` dan `VITE_WA_NUMBER`.
- Terapkan schema dari `backend/supabase/schema.sql`. Periksa isinya sebelum
  menjalankan SQL; jangan berasumsi schema lokal sama dengan rancangan lama.

## Frontend dan UX

- Ikuti Figma yang dirujuk `docs/CLAUDE.md`, termasuk layout desktop/mobile dan
  komponen yang telah ditentukan; jangan mengganti foto menu dengan foto stok.
- Pertahankan design tokens yang ditetapkan. Hindari gradien, glassmorphism,
  emoji pada UI, dan warna di luar palet.
- Keranjang disimpan sebagai `dk_cart_v1`; tambah langsung sejumlah minimum.
  Jumlah bebas di atas minimum dan bisa diketik; tombol +/− loncat 5 untuk
  minimum >= 20 (saat ini semua menu) dan 1 bila minimum < 20. Turun di bawah
  minimum lewat tombol − menghapus item. Validasi ulang ketersediaan saat data katalog dimuat.
- Validasi pesanan mencakup nama, nomor WhatsApp, tanggal H+2 WIB, jam, dan alamat
  bila delivery. Hindari `toISOString()` untuk menentukan tanggal lokal WIB.
- Aksesibilitas: elemen semantik, label form terhubung, pesan error diumumkan,
  tombol minimal 44px. Uji lebar 360, 390, 768, 1280, dan 1440 px.
- Format mata uang melalui helper `formatRupiah`; format `Rp25.000`.

## Data Science

- Target dataset `data/processed/intents.csv` berkolom `id,text,intent,source,created_by`.
- Jangan commit credential atau data pribadi. Jangan gunakan percakapan pelanggan
  mentah tanpa izin dan anonimisasi yang disetujui.
- Label harus jelas; cek data kosong, label tidak valid, duplikat dan near-duplicate.
- Dedup sebelum stratified split 80/20 dengan seed tetap. AE membandingkan TF-IDF +
  Logistic Regression dan TF-IDF + Linear SVM; laporkan accuracy, macro F1,
  confusion matrix dan performa per kelas. Tandai keterbatasan data kecil.
- Sumber data menu aplikasi adalah `backend/supabase/seed.sql` (format database);
  perubahan berikutnya lewat halaman admin. `menus_clean.csv` dari DS adalah data
  menu pemilik yang sudah dibersihkan untuk analisis dan rujukan, bukan sumber seed.
- Target sekitar 100 contoh per intent hanya heuristik, bukan jaminan mutu.

## Status Implementasi yang Diketahui

Status berikut adalah snapshot dokumentasi dan harus diverifikasi di repo sebelum
mengambil keputusan implementasi:

- Backend Express tersedia; `GET /api/v1/health` dan GET katalog menu aktif bila
  environment serta tabel Supabase siap.
- Koneksi Supabase lokal sebelumnya telah diuji berhasil (`db: ok`). Periksa
  environment lokal aktual, jangan meminta atau menampilkan secret.
- `backend/supabase/seed.sql` berisi sembilan menu awal dengan deskripsi dari aset tim; foto sudah di bucket `menu-images`.
  Test backend (`npm test`) berjalan tanpa Supabase.
- `POST /api/v1/orders/whatsapp-link` aktif: validasi pesanan, harga dihitung ulang dari katalog,
  pesan dan `whatsappUrl` disusun server (`WA_NUMBER`). Bila 503/jaringan gagal, FE memakai pesan dari browser.
- `POST /api/v1/chat` dan `GET /api/v1/chat/{sessionId}/messages` aktif (memanggil
  FastAPI, menyimpan riwayat, `add_to_cart`); diuji end-to-end lokal dan di produksi.
- Frontend React sudah mengikuti Figma; FastAPI, classifier intent (TF-IDF + LogReg),
  dan `data/processed/intents.csv` sudah ada. File model `intent_clf.joblib` tidak
  di-commit, jadi perlu dilatih ulang (`training/preprocess.py` lalu `train.py`)
  di mesin atau saat build deploy.
- Admin sederhana sudah tersedia: login pemilik (`/admin`), kelola menu (`/admin/menu`),
  CRUD menu, dan unggah foto ke bucket `menu-images` lewat backend.
- Deploy online (17 Des 2026):
  - Website `https://dee-kitchen.vercel.app` (Vercel, project `dee-kitchen`, root `frontend`;
    `frontend/vercel.json` untuk rewrite SPA).
  - API `https://dee-kitchen-api.vercel.app/api/v1` (Vercel Functions region `sin1`, project
    `dee-kitchen-api`, root `backend`; entry `src/app.js`).
  - ml-service di Render, dikelola AE (`ML_SERVICE_URL` di env backend Vercel).
  - Merge ke `main` otomatis men-deploy frontend dan backend. Secret hanya di dashboard
    hosting. Rate limit di memori tidak dibagi antar-instance Vercel, jadi batasnya
    per instance, bukan global.
- Dokumen kontrak adalah rancangan target; jangan menyimpulkan endpoint aktif
  hanya karena ada di OpenAPI.

## Hasil Akhir yang Wajib (Project Plan)

1. Aplikasi web dan chatbot yang dapat diakses online.
2. Repositori GitHub dengan README: cara instalasi, perbandingan model, sumber data.
3. Panduan penggunaan singkat untuk pemilik dan calon pelanggan
   (rencana: `docs/panduan-pengguna.md`).
4. Catatan hasil uji (rencana: `docs/hasil-uji.md`).

Fitur di luar project plan, misalnya dasbor DS dari side quest worksheet, tidak
dikerjakan tanpa kesepakatan tim.

## Referensi Otoritatif

- `docs/CLAUDE.md`: keputusan tim, Figma, alur pengguna, aturan implementasi.
- `docs/api/openapi.yaml`: kontrak mesin API publik; sumber kebenaran publik.
- `docs/api/Kontrak API - Dee Kitchen (A26-CS132).md`: penjelasan kontrak publik.
- `docs/api/kontrak-api-chat.md`: kontrak Express ke FastAPI.
- `backend/supabase/schema.sql`: skema aktual yang dijalankan.
- `backend/README.md`, `frontend/README.md`, `ml-service/README.md`,
  `data/README.md`: setup dan status tiap komponen.
- `docs/guides/PANDUAN_STRUKTUR_TEMPLATE.md`: peta scaffold dan status implementasi.
- `docs/project/[Asah 2026] Project Plan - A26-CS132.pdf`: cakupan, pembagian tugas
  per role, jadwal, dan hasil akhir wajib.
- `docs/project/[Asah 2026] Worksheet Capstone - A26-CS132.xlsx`: deadline program
  dan checklist main/side quest per role.
- Figma: acuan desain.

Jika ringkasan ini berbeda dari sumber yang lebih otoritatif atau perubahan kode
terbaru, ikuti sumber otoritatif dan perbarui ringkasan ini bila relevan.
