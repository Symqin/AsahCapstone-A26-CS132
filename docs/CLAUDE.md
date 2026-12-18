# CLAUDE.md – Dee Kitchen (Capstone Asah 2026 · Tim A26-CS132)

Panduan untuk Claude (dan anggota tim) saat mengerjakan repo ini. Baca `docs/PROJECT_CONTEXT.md` dan panduan ini sebelum setiap tugas, perintah teknis, atau perubahan kode; baca sampai habis sebelum menulis kode.
Untuk tampilan dan alur pengguna, ikuti Figma dan project plan. Untuk API serta penyimpanan chat, ikuti keputusan terbaru di `docs/api/openapi.yaml`, `docs/api/kontrak-api-chat.md`, dan `backend/supabase/schema.sql`. Jika sumber-sumber itu bertentangan, klarifikasi ke tim sebelum mengubah kontrak.

---

## 1. Ringkasan proyek

**Dee Kitchen** adalah katering keluarga (sejak 2020): nasi box, tumpeng mini, nasi liwet, rice bowl.
Kami membangun **website katalog + keranjang + chatbot asisten pelanggan (Dee Bot)** yang meneruskan ringkasan pesanan ke **WhatsApp pemilik**.

Alur utama (jangan diubah tanpa persetujuan tim):

```
Beranda → (Dee Bot / Cek Rekomendasi) → Katalog (+ keranjang melayang) → Detail acara & ringkasan → WhatsApp pemilik → Terkirim
```

Keputusan revisi desain (Desember 2026): halaman Katalog hanya berisi menu; keranjang menjadi panel melayang yang dibuka dari `CartBar`; langkah Cek & kirim dihapus karena redundant, sehingga ringkasan pesanan dan tombol kirim ke WhatsApp berada di halaman Detail acara.

**Di luar cakupan (jangan dibuat):** pembayaran online, pelacakan pengiriman, WhatsApp Business API, posting otomatis ke Instagram, pencatatan keuangan/stok, panel admin lengkap (kelola pesanan, laporan, banyak akun), akun/login pelanggan.

**Fitur tambahan (kerjakan hanya jika alur utama sudah stabil di akhir Minggu 3):** halaman admin sederhana untuk kelola menu (login pemilik, ubah harga/deskripsi/foto, tandai menu tidak tersedia).

### Tim & tanggung jawab

| Peran | Anggota | Area di repo |
|---|---|---|
| AI Full-Stack Developer (FS) | Muhamad Rizqi Aditiyo, Syahril Mutaqin, Muhammad Fayaz Irham | `frontend/`, `backend/` (termasuk `backend/src/chat/`: klien FastAPI dan riwayat chat) |
| Next-Gen AI Engineer (AE) | Danuardi Saputro, Fransiskus Asisi Brian Nugrah Mariarvin | `ml-service/`: classifier, prompt, LLM, fallback, serving, serta preprocessing, pelatihan, dan perbandingan model |
| Data Science Specialist (DS) | Muhammad Fathir Rizki | `data/`, `notebooks/`: data wrangling, serah data bersih, dan analisis pertanyaan bisnis |

Pembagian ini mengikuti project plan: DS menyerahkan data bersih, AE melakukan preprocessing untuk model, melatih, dan membandingkan model. Semua logika AI (prompt, LLM, guardrail, fallback) berada di `ml-service/`; Express tidak memanggil LLM langsung.

### Jadwal (Minggu 1 = 23 Nov 2026)

| Minggu | Target |
|---|---|
| 1 (23–29 Nov) | Mockup, repo & struktur API, kontrak API disepakati, rumusan masalah & data awal |
| 2 (30 Nov–6 Des) | Katalog & API menu, generator pesan WA, data bersih diserahkan, perbandingan model |
| 3 (7–13 Des) | Integrasi FE–BE–AI, deploy online, chatbot & REST API serving model selesai, (admin jika sempat) |
| 4 (14–20 Des) | Pengujian ponsel & desktop, perbaikan bug, README, panduan, laporan akhir |

---

## 2. Sumber kebenaran desain

- **Figma (utama):** https://www.figma.com/design/S3F7Q6BfT1KhQ6xdVPJKnI/Dee-Kitchen_-A26-CS132-
  - Baris desktop: Beranda, Dee Bot, Katalog, Keranjang (panel melayang), Detail acara, Pesanan terkirim
  - Baris mobile: Beranda, Katalog, Keranjang (panel melayang), Detail acara, Terkirim, Dee Bot
  - Frame Cek & kirim lama dipindah ke page `Arsip` dan tidak diimplementasikan
  - Frame `State – …` = kondisi error validasi (nomor WhatsApp kosong)
  - Frame `Components` = Button, Stepper, MenuCard, CartRow, Field + variable warna
  - Frame `Admin – …` / `Mobile – Admin …` = fitur tambahan (masuk, kelola menu, ubah menu, konfirmasi hapus); dikerjakan hanya jika alur utama sudah stabil
- **Prototipe interaktif (Claude Design):** https://claude.ai/artifact/2J5LLj9qhpp3J4VgLyzBkr – acuan perilaku (keranjang, validasi, Dee Bot).
- **MenuCard (keputusan final):** harga + minimum di atas, tombol `+ Tambah` / stepper **selebar kartu** di bawahnya, dipisah garis putus-putus. Semua kartu dalam satu baris sama tinggi. (Komponen Figma sedang dirapikan ke bentuk ini.)

Kalau implementasi berbeda dari Figma, **ikuti Figma**, kecuali bertentangan dengan aksesibilitas (bagian 7.5).

---

## 3. Arsitektur & struktur repo

```
dee-kitchen/
├── frontend/          React 19 + Vite 7 (SPA)
│   ├── public/images/ logo dan aset statis; foto menu asli ada di Supabase Storage `menu-images` (jangan diganti foto stok)
│   └── src/
│       ├── components/  Button, Stepper, MenuCard, CartRow, CartPanel, Field, ChatPanel, StepBar, CartBar
│       ├── pages/       Beranda, Katalog, DetailAcara, Terkirim, Admin (tambahan)
│       ├── store/       cart (Context + useReducer, disimpan di localStorage)
│       ├── lib/         api.js, format.js (rupiah, tanggal), whatsapp.js, validation.js
│       └── styles/      tokens.css (dari Figma), global.css
├── backend/           Node.js + Express (REST API) – FS
│   ├── src/
│   │   ├── routes/      menus.js, orders.js, chat.js, admin.js (tambahan)
│   │   ├── chat/        mlClient.js (panggil FastAPI + timeout), history.js (sesi & riwayat Supabase)
│   │   ├── db/          supabase.js
│   │   ├── lib/         ApiError.js
│   │   └── middleware/  errorHandler.js, notFound.js, rateLimit.js, validate.js, auth.js (admin)
│   ├── supabase/        schema.sql, seed.sql
│   └── test/            test otomatis (`npm test`)
├── ml-service/        Python FastAPI – AE
│   ├── app/             main.py, route /v1/chat, /v1/intent, /health; prompt, LLM, guardrail, fallback FAQ
│   ├── models/          model terpilih (+ label encoder / vectorizer)
│   └── training/        preprocessing, pelatihan, perbandingan model, evaluasi
├── data/              DS – raw/ (dummy berlabel jelas), processed/ (intents.csv, menus_clean.csv, transaksi bersih), result.pdf
├── notebooks/         DS – data wrangling dan analisis pertanyaan bisnis
└── docs/              kontrak API, panduan, hasil-uji.md dan panduan-pengguna.md (Minggu 4)
```

Aliran data:

```
Browser --REST--> Express --> Supabase (menus, chat_sessions, chat_messages)
   |                  |
   |                  +-- X-Internal-Key --> FastAPI (stateless)
   |                                            +-- intent classifier
   |                                            +-- template / rules / LLM
   +-- public URL --> Supabase Storage (foto menu)
   +-- wa.me ------> WhatsApp pemilik
```

Express mengelola sesi chat, riwayat, rate limit, dan data menu. FastAPI menerima hingga 10 pesan konteks untuk satu jawaban dan tidak menyimpan sesi. Foto menu dibaca dari Storage; database hanya menyimpan URL.

---

## 4. Perintah

```bash
# frontend
cd frontend && npm install && npm run dev        # http://localhost:5173
npm run build && npm run preview

# backend
cd backend && npm install && npm run dev         # http://localhost:3000
npm test                                          # node --test, tanpa butuh Supabase

# ml-service
cd ml-service && pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest
```

### Environment variables (jangan pernah commit `.env`)

| Variabel | Dipakai di | Keterangan |
|---|---|---|
| `VITE_API_BASE_URL` | frontend | URL backend sampai `/api/v1` |
| `VITE_WA_NUMBER` | frontend | `6281219866980` (format internasional, tanpa `+`) |
| `WA_NUMBER` | backend | sama dengan `VITE_WA_NUMBER`, dipakai menyusun `whatsappUrl` |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | backend | untuk baca katalog dengan RLS |
| `SUPABASE_SECRET_KEY` | backend | akses server ke tabel chat privat; hanya di backend, jangan pernah gunakan di frontend |
| `ML_SERVICE_URL` | backend | URL FastAPI internal |
| `INTERNAL_API_KEY` | backend + FastAPI | key bersama untuk header `X-Internal-Key`; rahasia server |
| `ML_SERVICE_TIMEOUT_MS` | backend | batas waktu panggilan FastAPI; default `15000` |
| `TRUST_PROXY` | backend | jumlah proxy di depan Express (default `1`) agar rate limit membaca IP asli |
| `CHAT_SESSION_IDLE_HOURS` | backend | masa aktif sesi chat sejak pesan terakhir; default `24` (retensi database tetap 30 hari) |
| `LLM_API_KEY`, `LLM_API_KEY_BACKUP`, `LLM_MODEL`, `LLM_MODEL_BACKUP` | FastAPI | provider/model generatif; simpan hanya di environment layanan AI |
| `LLM_TIMEOUT_MS` | FastAPI | batas waktu LLM; default `10000` |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET` | backend | hanya untuk halaman admin (tambahan) |
| `FRONTEND_ORIGIN` | backend | origin yang diizinkan CORS; produksi `https://dee-kitchen.vercel.app`, lokal default `http://localhost:5173` |

### Deploy (aktif sejak 17 Des 2026)

| Bagian | URL | Hosting |
|---|---|---|
| Frontend | https://dee-kitchen.vercel.app | Vercel project `dee-kitchen`, root `frontend`, framework Vite; `frontend/vercel.json` me-rewrite semua route ke `index.html` |
| Backend | https://dee-kitchen-api.vercel.app/api/v1 | Vercel project `dee-kitchen-api`, root `backend`, framework Express, region `sin1`; Vercel memakai `src/app.js` (export default app), `src/server.js` hanya untuk lokal |
| ml-service | (URL Render, lihat env `ML_SERVICE_URL` backend) | Render, dikelola AE |

- Merge ke `main` otomatis men-deploy frontend dan backend. Branch lain membuat deploy preview yang dikunci login Vercel dan ditolak CORS backend, jadi uji fitur di lokal atau setelah merge.
- Env diisi di dashboard Vercel/Render. Secret (`SUPABASE_SECRET_KEY`, `JWT_SECRET`, `INTERNAL_API_KEY`) bertipe *Sensitive*. Env baru baru terbaca setelah redeploy.
- `INTERNAL_API_KEY` harus sama persis di backend Vercel dan ml-service Render; ganti di kedua sisi sekaligus.
- Rate limit di memori berlaku per instance Vercel, bukan global.

---

## 5. Data menu dan Supabase

Data harga pada katalog adalah contoh dari capstone; pemilik mengonfirmasi harga akhir. Minimum order **semua menu 20 porsi** (arahan pemilik, Desember 2026); 20 menjadi default menu baru, dan pemilik tetap bisa mengubahnya per menu lewat admin. Satuan semua menu **porsi**; pilihan `pcs` dihapus dan database hanya menerima `porsi`. Menu dan foto mengikuti `slug` berikut:

| slug | Nama | Kategori | Harga | Minimum | Satuan |
|---|---|---|---:|---:|---|
| `nasi-liwet-solo` | Paket Nasi Liwet Solo | `liwet` | 25.000 | 20 | porsi |
| `nasi-box-ayam-bakar` | Nasi Box Ayam Bakar | `box` | 30.000 | 20 | porsi |
| `nasi-box-nasi-kuning` | Nasi Box Nasi Kuning | `box` | 35.000 | 20 | porsi |
| `tumpeng-mini` | Tumpeng Mini | `tumpeng` | 40.000 | 20 | porsi |
| `rice-bowl-bento` | Rice Bowl Bento | `bowl` | 15.000 | 20 | porsi |
| `nasi-box-ayam-goreng` | Nasi Box Ayam Goreng | `box` | 25.000 | 20 | porsi |
| `rice-bowl-ayam-suwir` | Rice Bowl Ayam Suwir Pedas Kemangi | `bowl` | 15.000 | 20 | porsi |
| `nasi-box-katsu` | Nasi Box Katsu | `box` | 20.000 | 20 | porsi |
| `sup-matahari` | Sup Matahari | `lain` | 20.000 | 20 | porsi |

Foto asli menu di bucket Storage `menu-images`; kolom `menus.image_url` hanya menyimpan URL. Jangan menyimpan byte gambar di Postgres.

### Data chat dan privasi

- `chat_sessions`: ID sesi UUID, waktu dibuat, waktu pesan terakhir, dan waktu kedaluwarsa.
- `chat_messages`: role `user`/`assistant`, isi pesan, intent, confidence, route, action, rekomendasi, status fallback, dan timestamp.
- **Masa aktif sesi 24 jam** sejak pesan terakhir: selama itu chat bisa dilanjutkan dan riwayat dipulihkan di popup; lewat dari itu Express menjawab `404 SESSION_NOT_FOUND` dan FE memulai sesi baru (`CHAT_SESSION_IDLE_HOURS`, default 24).
- **Retensi database 30 hari** sejak pesan terakhir (`expires_at`) untuk evaluasi chatbot; setiap pesan baru memperpanjangnya. `public.delete_expired_chat_sessions()` dijalankan oleh jadwal pg_cron `dk-cleanup-chat-harian` (03.00 WIB, `backend/supabase/cron.sql`); schema saja tidak membuat jadwal.
- Data nama, telepon, alamat pada form pesanan tidak disimpan ke tabel chat. Jangan menaruh data sensitif pada pesan chat.
- Tabel chat privat dengan RLS aktif tanpa policy publik. Express mengaksesnya menggunakan `SUPABASE_SECRET_KEY`; key itu tidak boleh masuk frontend.
- Hanya Express menyimpan/membaca riwayat. FastAPI stateless dan menerima konteks sampai 10 pesan untuk satu jawaban.

Sumber skema yang dapat dijalankan adalah `backend/supabase/schema.sql`; data awal sembilan menu di atas ada di `backend/supabase/seed.sql`. Trigger chat menolak pesan baru untuk sesi yang sudah kedaluwarsa, tetapi Express tetap harus mengecek `expires_at` dan masa aktif 24 jam (`last_message_at`) lebih dulu dan menjawab `404 SESSION_NOT_FOUND`. Publishable key hanya dipakai untuk pembacaan menu publik melalui policy RLS; server memakai klien admin terpisah untuk chat.

---

## 6. Kontrak REST API (Representational State Transfer Application Programming Interface)

**Sumber kebenaran:** `docs/api/openapi.yaml` (OpenAPI 3.1, dokumen v1.2.0). Penjelasan publik ada di [kontrak API publik](api/Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md), kontrak Express-to-FastAPI ada di `docs/api/kontrak-api-chat.md`. Ini kontrak target; periksa README komponen untuk status implementasinya.

Aturan umum: prefix `/api/v1`, property JSON `camelCase`, uang integer rupiah, tanggal `YYYY-MM-DD`, jam WIB `HH:mm`, response sukses di `data`, error `{ "error": { "code", "message", "details?" } }`.

| Method | Endpoint | Perilaku |
|---|---|---|
| GET | `/api/v1/health` | Status backend, database, dan layanan ML. |
| GET | `/api/v1/menus` | Daftar menu tersedia; urut `sortOrder`. |
| GET | `/api/v1/menus/{slug}` | Detail menu. |
| POST | `/api/v1/orders/whatsapp-link` | Validasi keranjang, hitung ulang harga dari katalog, buat URL WhatsApp; pesanan tidak disimpan. |
| POST | `/api/v1/chat` | Terima `sessionId?` dan `message`; simpan pesan, panggil FastAPI, kembalikan jawaban. |
| GET | `/api/v1/chat/{sessionId}/messages` | Pulihkan riwayat sesi yang masih aktif (≤24 jam); default 20, maksimum 50. |
| POST | `/api/v1/admin/session` | Login pemilik (tambahan). |
| POST/PATCH/DELETE | `/api/v1/menus`, `/api/v1/menus/{slug}` | Kelola menu dengan bearer token (tambahan). |

Frontend tidak mengirim `history`. Express membaca 10 pesan sebelumnya dari database dan mengirimkannya ke FastAPI. Respons chat memuat `sessionId`, `messageId`, `reply`, `intent`, `confidence`, `route`, `action`, `recommendation`, `degraded`, dan `createdAt`. `route` adalah `llm`, `template`, `rule`, atau `fallback`; rekomendasi harga dihitung dari kode/katalog.

## 7. Frontend

### 7.1 Design tokens (dari Figma, taruh di `src/styles/tokens.css`)

```css
:root {
  --orange: #E2560B;      --orange-dark: #B8430A;   /* aksi utama, harga */
  --amber: #F5A100;       --amber-soft: #FBE3A6;    /* aksen, badge, kartu CTA */
  --leaf: #2E4A2B;                                   /* hijau daun pisang: strip info, cerita, Dee Bot, stepper aktif */
  --cream: #F4F1E4;       --paper: #FFFDF6;  --sand: #E9E2CC;
  --ink: #2A2622;         --muted: #6D655A;  --line: #D8CFB8;
  --wa: #1C9A4E;          --wa-bubble: #DCF3C8;      /* hanya untuk aksi/pratinjau WhatsApp */
  --error: #9B2C12;

  --font-display: 'Fraunces', Georgia, serif;          /* judul, harga besar, nama menu */
  --font-body: 'Bricolage Grotesque', system-ui, sans-serif;
  --font-hand: 'Caveat', cursive;                      /* aksen kecil saja, maksimal 1 per layar */

  --radius: 8px;  --radius-lg: 10px;  --radius-bubble: 12px;
  --border: 1.5px solid var(--ink);
  --shadow-hard: 5px 5px 0 var(--ink);                 /* kartu penting: form cari, keranjang, ringkasan */
}
```

Aturan visual:
- Warna logo (oranye, kuning) + hijau daun pisang. **Jangan** pakai gradien, glassmorphism, emoji di UI, atau warna di luar token.
- Judul: Fraunces, letter-spacing -2%, satu kata kunci dimiringkan + oranye (contoh: "Masakan rumah, *disajikan* untuk acaramu.").
- Body 15–18px, teks kecil minimal 12.5px. Tombol tinggi minimal 44px.
- Format uang: `Rp25.000` (titik ribuan, tanpa spasi). Pakai helper `formatRupiah()`, **jangan** `toLocaleString` tanpa locale.

### 7.2 Komponen (nama sama dengan Figma)

| Komponen | Varian / props | Catatan |
|---|---|---|
| `Button` | `variant: primary \| outline \| whatsapp \| dark`, `fullWidth` | primary = oranye, satu per area |
| `Stepper` | `variant: dark \| light`, `value`, `onInc`, `onDec`, `onSet` | dark di kartu menu, light di keranjang; angka di tengah bisa diketik |
| `MenuCard` | `menu`, `qty` | qty 0 → `+ Tambah`; qty > 0 → Stepper dark + border hijau. Katalog HP (≤ 900px): foto 112px di kiri, judul dan deskripsi utuh (tanpa "…"), harga + minimum satu baris, tombol/stepper selebar isi kartu, semua kartu setinggi sama (min 240px) |
| `CartRow` | `item` | foto 56px, nama, subtotal, stepper light, link Hapus |
| `Field` | `label`, `error`, `hint` | error: border oranye-tua + pesan di bawah, `aria-describedby` |
| `StepBar` | `current: 0..1` | Keranjang · Detail acara |
| `CartBar` | desktop + mobile | bar melayang di bawah (jumlah item + estimasi total), muncul jika keranjang tidak kosong; membuka `CartPanel`; tidak menutupi tombol Dee Bot |
| `CartPanel` | Keranjang | panel melayang kanan (desktop), bottom sheet / layar penuh (mobile); isi `CartRow` + tombol "Lanjut: detail acara". Selama panel/dialog terbuka, scroll halaman dikunci (`lib/scrollLock.js`); berlaku juga untuk Dee Bot layar penuh dan dialog admin |
| `ChatPanel` | Dee Bot | panel kanan bawah (desktop), layar penuh (mobile) |

### 7.3 Aturan keranjang (wajib persis)

- `+ Tambah` langsung memasukkan **jumlah minimum** menu (saat ini 20 untuk semua menu). Tidak ada modal.
- Jumlah **bebas di atas minimum** (21, 33, dan seterusnya boleh). Angka bisa diketik langsung di stepper; angka di bawah minimum otomatis naik ke minimum. Tombol +/− hanya jalan pintas: loncat **5** untuk minimum ≥ 20 (saat ini semua menu), **1** bila minimum < 20, dan merapat ke kelipatan terdekat (23 → 25 atau 20). Ambil dari `minimumOrder`, jangan hardcode. (Diputuskan 17 Des 2026; sebelumnya wajib kelipatan 5.)
- `−` yang membuat jumlah di bawah minimum **menghapus** item. Keranjang tidak boleh berisi item di bawah minimum.
- Keranjang disimpan di `localStorage` (`dk_cart_v1`), divalidasi ulang dengan data menu terbaru saat halaman dibuka (menu yang `available=false` dibuang + beri tahu pengguna).
- Detail acara diisi **sekali** untuk semua menu.
- Setelah pesan dikirim ke WhatsApp → keranjang dikosongkan → halaman Terkirim.

### 7.4 Validasi detail acara

- Wajib: nama, nomor WhatsApp (≥ 9 digit setelah buang non-angka), tanggal acara, jam acara.
- Tanggal minimal **H-2 berdasarkan tanggal lokal (WIB)**. Jangan pakai `toISOString()` untuk menghitung tanggal (bug UTC setelah 17.00 WIB). Pakai helper `localISODate()`.
- Alamat wajib jika `fulfillment = delivery` (di UI: "Diantar").
- Halaman Detail acara memuat form, ringkasan pesanan (item, subtotal, estimasi total), dan pratinjau pesan WhatsApp. Tidak ada halaman Cek & kirim terpisah.
- Tombol "Kirim ke WhatsApp" nonaktif sampai valid; saat ditekan dalam kondisi tidak valid, tandai field yang salah. Saat valid, frontend memanggil `POST /api/v1/orders/whatsapp-link`, menampilkan error per field dari `details` bila gagal, lalu membuka `whatsappUrl` bila berhasil.

### 7.5 Aksesibilitas

- Semua aksi pakai `<button>` / `<a href>` asli, ikon-saja wajib `aria-label`.
- Kontras teks minimal 4.5:1 (abu `--muted` di atas `--cream` sudah lolos; jangan lebih terang).
- Form: `<label>` terhubung, pesan error dengan `role="alert"`.
- Responsif: diuji di 360px, 390px, 768px, 1280px, 1440px.

### 7.6 Format pesan WhatsApp (disusun server di field `message`, ditampilkan sebagai pratinjau di Detail acara)

```
Halo Dee Kitchen, saya mau pesan:

1. Nasi Box Ayam Bakar × 30 porsi = Rp900.000
2. Tumpeng Mini × 20 porsi = Rp800.000

Estimasi total: Rp1.700.000

Nama: Ibu Sari
WhatsApp: 6281234567890
Tanggal acara: Sabtu, 12 Desember 2026, 11.00 WIB
Pengambilan: Diantar ke Jl. Melati No. 5
Catatan: sambal dipisah

Mohon konfirmasi ketersediaan, harga akhir, dan ongkos kirimnya. Terima kasih.
```

Pakai `\n` sungguhan (bukan `\\n`) lalu `encodeURIComponent` sekali. Buka dengan `https://wa.me/${WA_NUMBER}?text=...`. Untuk ambil sendiri: `Pengambilan: Ambil sendiri`, tanpa alamat.

---

## 8. Dee Bot (chatbot) & AI

### 8.1 Alur chat

1. React mengirim `message` dan `sessionId` opsional ke Express. Express menerapkan validasi dan rate limit (20 request chat per menit per IP).
2. Jika session ID belum ada, Express membuat sesi UUID. Jika ID diberikan, Express memastikan sesi masih aktif.
3. Express membaca hingga 10 pesan sebelumnya dan menu tersedia dari Supabase.
4. Express memanggil FastAPI melalui `POST /v1/chat` dengan `X-Internal-Key`. FastAPI tidak menerima session ID, tidak menyimpan percakapan, dan bekerja hanya dari request tersebut.
5. Classifier mengenali salah satu dari tujuh intent. `sapaan` dan `di_luar_konteks` memakai template; intent menu/pemesanan memakai konteks dan routing sesuai aturan di bawah.
6. Rekomendasi dan total dihitung di kode dari data menu, bukan ditebak LLM. Action `add_to_cart` (pemesanan dan rekomendasi) membawa usulan isi keranjang `[{ slug, quantity }]` yang baru masuk keranjang setelah pelanggan mengeklik; `contact_owner` mengarahkan keluhan ke pemilik.
7. Express menyimpan pesan user dan jawaban assistant di Supabase, lalu mengembalikan response. Jika database gagal, jangan mengaku pesan tersimpan; kembalikan 503.
8. React menyimpan session ID di localStorage dan memulihkan riwayat via `GET /api/v1/chat/{sessionId}/messages`.

### 8.2 Intent

- `sapaan`
- `tanya_menu`
- `info_pemesanan`
- `pemesanan`
- `keluhan`
- `rekomendasi`
- `di_luar_konteks`

Confidence di bawah `0.6` adalah ambang awal untuk memakai LLM dengan guardrail atau meminta klarifikasi; evaluasi lagi setelah dataset tersedia. Jangan memakai label lama `menu`, `harga`, `minimal_order`, atau `pengantaran` sebagai kelas terpisah.

### 8.3 Guardrail dan fallback

- LLM hanya boleh memakai menu context dan ketentuan bisnis yang dikirim backend. Dilarang mengarang menu, harga, promo, ongkir, atau ketersediaan.
- Sapaan dan pertanyaan di luar topik memakai template; pertanyaan di luar konteks tidak memanggil LLM.
- Untuk tanya menu dan aturan, LLM merangkai jawaban dari data yang disediakan. Pertanyaan yang butuh konfirmasi pemilik diarahkan ke kontak.
- Jika LLM gagal/timeout sekitar 10 detik, kirim jawaban fallback yang aman dengan `route: fallback`, `degraded: true`, tetapi tetap HTTP 200.
- Jika FastAPI/classifier tidak siap, API publik mengembalikan `503 AI_UNAVAILABLE`. Timeout Express ke FastAPI sekitar 15 detik.
- Simpan key provider LLM di environment FastAPI. Backend Express menyimpan hanya `INTERNAL_API_KEY` untuk pemanggilan internal dan secret key Supabase untuk riwayat.

### 8.4 Model classifier

- Serving: FastAPI `POST /v1/chat`, `POST /v1/intent`, dan `GET /health` (sudah berjalan).
- Data: `data/processed/intents.csv` dari DS; sumber dan `created_by` dicatat. Jangan memakai percakapan pelanggan mentah tanpa izin dan anonimisasi.
- AE mengerjakan preprocessing model (tokenisasi, vektorisasi, penanganan ketidakseimbangan kelas), pelatihan, dan perbandingan di `ml-service/training/`, lalu menulis tabel perbandingan dan alasan pemilihan di `ml-service/README.md`.
- Bandingkan setidaknya TF-IDF + Logistic Regression dan TF-IDF + Linear SVM memakai stratified split 80/20, seed tetap, accuracy, macro F1, dan confusion matrix.
- Target sekitar 100 sampel per intent hanya heuristik. Tetapkan model dari hasil evaluasi dan kemampuan hosting.

Rincian payload internal di `docs/api/kontrak-api-chat.md`; target response API publik ada di `docs/api/openapi.yaml`.

### 8.5 Target uji saat implementasi

- Pertanyaan menu/pemesanan dijawab sesuai sumber data.
- Uji contoh semua tujuh intent termasuk bahasa informal, typo, dan input ambigu.
- Pertanyaan di luar konteks ditolak sopan tanpa pemanggilan LLM.
- Simulasikan LLM mati (fallback 200), FastAPI mati (503), database mati (503), serta sesi belum ada/kedaluwarsa.
- Catat hasil implementasi pada `docs/hasil-uji.md` bila file tersebut dibuat.

---

## 9. Data Science (`data/`, `notebooks/`)

- Rumuskan pertanyaan bisnis bersama tim (contoh: menu apa yang paling cocok per jenis acara, sebaran harga per porsi).
- Data wrangling lengkap: gathering → assessing (kosong, duplikat, format, relevansi) → cleaning, dikerjakan di `notebooks/`. Kamus data didokumentasikan di notebook (`notebooks/wrangling_and_visualization.ipynb`, bagian Menyimpan Data Bersih) dan dirangkum di `data/README.md`.
- Semua temuan dari data sintetis **ditandai ilustratif**, bukan klaim tentang bisnis nyata.
- Serahkan ke `data/processed/` beserta cara pakainya:
  - `intents.csv` ke AE (format di `data/README.md`). Pelatihan dan perbandingan model dikerjakan AE, bukan DS.
  - `menus_clean.csv`: data menu dari pemilik yang sudah dibersihkan, untuk analisis dan rujukan. Bukan sumber data aplikasi: aplikasi memakai `backend/supabase/seed.sql` (format database: `slug`, kategori, harga integer, minimum) dan perubahan berikutnya lewat halaman admin. Harga kedua file dicocokkan saat pengujian (TC-28).
- Analisis pertanyaan bisnis disertai penjelasan proses dan temuan, lalu disajikan dalam bentuk yang mudah dipahami pemilik.

---

## 10. Kualitas & pengujian

| Yang diuji | Cara | Penanggung jawab |
|---|---|---|
| Tampilan & akses online | browser ponsel + desktop, 5 lebar layar di 7.5 | Fayaz |
| Keranjang & pesan WA | isi benar, input kosong, kurangi di bawah minimum | Rizqi, Syahril |
| Dee Bot | 8.5 | Danuardi, Fransiskus |
| Model & REST API | data uji + panggil API normal/gagal | Danuardi, Syahril |
| Data | kosong, duplikat, format | Fathir |
| Admin (tambahan) | login, ubah harga, akses tanpa login ditolak | Fayaz |

- Unit test untuk: `formatRupiah`, `localISODate`, aturan keranjang (7.3), penyusun pesan WA, `orders/whatsapp-link`.
- Jalankan `npm test` di `backend/` sebelum membuka PR yang mengubah backend.
- Bug dicatat di spreadsheet tim + GitHub Projects, diperbaiki lalu diuji ulang.

### Definition of Done (per fitur)
1. Sesuai layar Figma di desktop **dan** mobile.
2. Lolos aturan 7.3–7.5.
3. Ada test atau langkah uji manual di `docs/hasil-uji.md`.
4. README/endpoint terdokumentasi.
5. Di-review minimal 1 anggota lain via pull request.

---

## 11. Konvensi kerja

- Branch: `feat/…`, `fix/…`, `docs/…`; satu PR satu fitur; jangan push langsung ke `main`.
- Commit: bahasa Indonesia singkat, mis. `feat(keranjang): jumlah bisa diketik`.
- JavaScript: ESM, fungsi kecil, tanpa TypeScript kecuali tim sepakat. Python: format dengan `black`, tipe di signature FastAPI.
- Teks UI dalam bahasa Indonesia sehari-hari; istilah teknis yang lazim tetap bahasa Inggris.
- Jangan menambah library besar (UI kit, state manager) tanpa diskusi; tokens + komponen sendiri sudah cukup. Catatan: side quest worksheet memberi nilai tambah untuk CSS framework/UI component, Axios, dan schema validation (mis. Joi/zod). Keputusan mengambilnya dibahas tim dulu.
- Jangan pernah menaruh API key di frontend.

## 12. Saat Claude mengerjakan repo ini

- Baca bagian yang relevan di file ini + layar Figma terkait sebelum menulis kode.
- Ikuti struktur folder & nama komponen di atas; jangan membuat versi kedua dari komponen yang sudah ada.
- Untuk angka harga/minimum, ambil dari database atau `menus` seed, jangan hardcode di komponen.
- Kalau sebuah permintaan menyentuh hal "di luar cakupan" (bagian 1), ingatkan dulu sebelum mengerjakan.
- Selesai mengubah kode: jalankan test terkait dan sebutkan hasilnya.
