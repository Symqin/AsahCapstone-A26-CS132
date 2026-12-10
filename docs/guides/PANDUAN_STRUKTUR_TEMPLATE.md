# Panduan Struktur Template Dee Kitchen

> Panduan ini menjelaskan peran file dan folder pada scaffold serta membedakan rancangan target dari fitur yang sudah aktif.

## Gambaran struktur

```text
deeKitchen/
├── frontend/       React + Vite (katalog, keranjang, Dee Bot)    FS
├── backend/        Express API dan integrasi Supabase            FS
├── ml-service/     FastAPI internal (classifier, rule, LLM)      AE
├── data/           dataset intent, menu bersih, transaksi dummy  DS
├── notebooks/      data wrangling dan analisis (scaffold)        DS
└── docs/           kontrak, panduan, dan project plan            bersama
```

Pembagian folder mengikuti project plan: FS (AI Full-Stack Developer) membangun frontend dan backend, AE (Next-Gen AI Engineer) membangun chatbot dan model di `ml-service/`, DS (Data Science Specialist) mengolah data dan menganalisis pertanyaan bisnis.

## Folder utama proyek

| File | Fungsi |
|---|---|
| [`.gitignore`](../../.gitignore) | Mengabaikan `.env`, dependency, hasil build, cache, dan file lokal yang tidak perlu masuk Git. |
| [`README.md`](../../README.md) | Pengenalan, status implementasi, struktur, petunjuk menjalankan backend, dan tautan dokumen. |

## `frontend/`

Folder aplikasi React + Vite. UI belum diimplementasikan. Rancangan integrasi Dee Bot, session ID browser, dan Storage ada di [`frontend/README.md`](../../frontend/README.md).

| Bagian | Fungsi |
|---|---|
| `frontend/public/images/` | Aset publik statis yang memang menjadi bagian frontend, misalnya logo. Foto menu katalog diambil dari Supabase Storage, bukan disalin ke folder ini. |
| `frontend/src/components/` | Komponen berulang seperti kartu menu, keranjang, dan widget chat. |
| `frontend/src/pages/` | Halaman aplikasi seperti beranda, katalog, keranjang, dan form pesanan. |
| `frontend/src/store/` | State bersama aplikasi seperti isi keranjang. Session ID chat direncanakan disimpan di localStorage. |
| `frontend/src/lib/` | Fungsi pemanggil Express API, format rupiah, dan validasi antarmuka. |
| `frontend/src/styles/` | Token desain dan gaya global. |

## `backend/`

Backend Node.js + Express. Katalog sudah memakai Supabase jika environment tersedia; route chat sudah memanggil FastAPI dan menyimpan riwayat; route pesanan (`whatsapp-link`) masih stub.

| File/folder | Fungsi |
|---|---|
| [`backend/package.json`](../../backend/package.json) | Dependency Node dan perintah menjalankan server. |
| [`backend/.env.example`](../../backend/.env.example) | Template environment untuk database, FastAPI, internal key, timeout layanan, dan nomor WhatsApp. File `.env` aktual jangan di-commit. |
| [`backend/README.md`](../../backend/README.md) | Cara menjalankan, setup database/Storage, retensi chat, endpoint dan status fitur. |
| [`backend/src/server.js`](../../backend/src/server.js) | Memuat konfigurasi lalu menjalankan HTTP server. |
| [`backend/src/app.js`](../../backend/src/app.js) | Menyiapkan Express, CORS, parser JSON, routes, 404, dan error handler. |
| [`backend/src/routes/index.js`](../../backend/src/routes/index.js) | Memasang route health, menu, pesanan, dan chat di bawah `/api/v1`. |
| [`backend/src/routes/health.js`](../../backend/src/routes/health.js) | Endpoint health backend dan status integrasi. |
| [`backend/src/routes/menus.js`](../../backend/src/routes/menus.js) | `GET /api/v1/menus` dan detail menu; membaca tabel `menus`. |
| [`backend/src/routes/orders.js`](../../backend/src/routes/orders.js) | Kerangka endpoint tautan WhatsApp; validasi dan generator belum selesai. |
| [`backend/src/routes/chat.js`](../../backend/src/routes/chat.js) | Kerangka `POST /api/v1/chat`; saat ini menjawab 503. Targetnya mengelola sesi, menyimpan pesan, dan memanggil FastAPI. |
| `backend/src/chat/` | Milik FS. Rencana isi: klien pemanggil FastAPI (dengan `X-Internal-Key` dan timeout) serta penyimpanan sesi/riwayat chat di Supabase. Prompt, LLM, dan guardrail tidak ditaruh di sini, tetapi di `ml-service/`. |
| [`backend/src/db/supabase.js`](../../backend/src/db/supabase.js) | Membuat klien Supabase terpisah: publishable key untuk akses katalog dan secret key server untuk tabel privat. |
| `backend/src/lib/ApiError.js` | Struktur error terkontrol untuk middleware. |
| `backend/src/middleware/notFound.js` | Respons JSON 404 untuk route tak dikenal. |
| `backend/src/middleware/errorHandler.js` | Mengubah error request dan server ke bentuk error API seragam. |
| [`backend/supabase/schema.sql`](../../backend/supabase/schema.sql) | Skema tabel menu dan tabel chat privat, policy RLS, trigger masa berlaku, indeks, serta fungsi pembersihan sesi kedaluwarsa. Fungsi cleanup perlu dijadwalkan harian di Supabase. |
| [`backend/supabase/seed.sql`](../../backend/supabase/seed.sql) | Data awal sembilan menu katalog; dijalankan setelah schema dan tidak menimpa menu yang sudah ada. |
| [`backend/test/`](../../backend/test/) | Test otomatis `node --test` untuk health, validasi query menu, dan bentuk error. Jalankan dengan `npm test`. |

### Rancangan penyimpanan chat

Express menyimpan pasangan pesan user/assistant pada `chat_messages` di bawah `chat_sessions`. FastAPI tetap stateless dan hanya menerima hingga 10 pesan konteks per request. Session ID disimpan frontend agar riwayat dapat dipulihkan melalui endpoint GET. Setiap sesi berlaku 30 hari setelah pesan terakhir; scheduler harus menjalankan fungsi cleanup. Detail ada pada [kontrak publik](../api/Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md) dan [kontrak internal](../api/kontrak-api-chat.md).

### Gambar menu

File gambar disimpan di bucket Supabase Storage publik `menu-images`, sedangkan `menus.image_url` hanya menyimpan public URL. Bucket sudah dibuat dan sembilan foto awal sudah diunggah, tetapi bucket tidak dibuat otomatis oleh schema. Upload sementara dilakukan lewat Dashboard atau script dengan secret key; upload aplikasi nantinya harus memakai backend berautentikasi.

## `ml-service/`

Rancangan layanan FastAPI internal untuk klasifikasi tujuh intent dan menghasilkan jawaban Dee Bot. Implementasi aplikasi dan model belum tersedia.

| Bagian | Fungsi |
|---|---|
| [`ml-service/.env.example`](../../ml-service/.env.example) | Template environment FastAPI, termasuk internal key dan konfigurasi provider LLM. Rahasia hanya di `.env` lokal/deployment. |
| [`ml-service/README.md`](../../ml-service/README.md) | Rumusan masalah chatbot, solusi Gen AI, batasan, intent, dan privasi riwayat; bagian data/model/cara menjalankan menyusul. |
| `ml-service/app/` | Tempat FastAPI dan route `/v1/chat`, `/v1/intent`, `/health`, termasuk prompt, pemanggilan LLM, guardrail, dan fallback FAQ. |
| `ml-service/models/` | Artefak classifier terpilih. |
| `ml-service/training/` | Preprocessing data untuk model, pelatihan, perbandingan minimal dua model, dan evaluasi. Dikerjakan AE dari `data/processed/intents.csv`. |

Express mengirim header `X-Internal-Key`. FastAPI tidak menyimpan data dan menerima menu context serta hingga 10 chat messages untuk satu permintaan.

## `data/`

Area Data Science untuk menyiapkan contoh intent chatbot dan artefak hasil pengolahan.

| Bagian | Fungsi |
|---|---|
| [`data/README.md`](../../data/README.md) | Skema CSV, aturan sumber/privasi, deduplikasi, dan evaluasi dataset. |
| `data/raw/` | Salinan sumber data yang diizinkan sebelum pembersihan. |
| `data/processed/` | Data bersih yang diserahkan: `intents.csv` ke AE dan `menus_clean.csv` ke FS. |
| `data/DATA_CARD.md` | Kamus data: isi kolom, sumber, cara pembuatan, dan keterbatasan. Dibuat saat data tersedia. |

Target label: `sapaan`, `tanya_menu`, `info_pemesanan`, `pemesanan`, `keluhan`, `rekomendasi`, `di_luar_konteks`. Jangan memakai chat pribadi pelanggan tanpa izin dan anonimisasi.

## `notebooks/`

Untuk Jupyter notebook Data Science, bukan untuk aplikasi produksi. Notebook dipakai DS untuk data wrangling (gathering, assessing, cleaning), memvisualisasikan, memeriksa keseimbangan label, dan menjawab pertanyaan bisnis. Pelatihan dan perbandingan model classifier berada di `ml-service/training/` milik AE. Jangan menaruh credential atau data identitas di notebook. Saat ini folder masih scaffold.

## `docs/`

| Dokumen | Fungsi |
|---|---|
| [`openapi.yaml`](../api/openapi.yaml) | Kontrak mesin untuk REST API publik Express. |
| [`Kontrak API – Dee Kitchen (A26-CS132).md`](../api/Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md) | Penjelasan manusia atas API publik, termasuk pemulihan riwayat chat. |
| [`kontrak-api-chat.md`](../api/kontrak-api-chat.md) | Kontrak internal Express ke FastAPI. |
| [`PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md) | Ringkasan operasional dan checklist sebelum tugas. |
| [`CLAUDE.md`](../CLAUDE.md) | Konteks proyek dan aturan teknis tim/asisten coding. |
| [`README.md`](../README.md) | Indeks dokumentasi. |
| `hasil-uji.md` | Rencana Minggu 4: catatan hasil uji, hasil akhir wajib project plan. |
| `panduan-pengguna.md` | Rencana Minggu 4: panduan singkat untuk pemilik dan calon pelanggan, hasil akhir wajib project plan. |
| [`[Asah 2026] Project Plan - A26-CS132.pdf`](../project/%5BAsah%202026%5D%20Project%20Plan%20-%20A26-CS132.pdf) | Rencana awal tim, disimpan sebagai dokumen referensi. |
| [`[Asah 2026] Worksheet Capstone - A26-CS132.xlsx`](../project/%5BAsah%202026%5D%20Worksheet%20Capstone%20-%20A26-CS132.xlsx) | Worksheet capstone tim. |

## Status scaffold

- Health dan endpoint katalog Express sudah tersedia; katalog membutuhkan konfigurasi Supabase.
- Skema SQL menyiapkan tabel menu dan penyimpanan chat. Chat API, history API, layanan FastAPI, model intent, dan UI frontend sudah berjalan; endpoint `whatsapp-link` dan deploy belum.
- Membuat tabel chat tidak otomatis membuat scheduler; jadwal pembersihan 30 hari perlu dikonfigurasi.
- PDF panduan ini merupakan hasil ekspor Markdown dan perlu diperbarui setiap kali sumber Markdown berubah.
