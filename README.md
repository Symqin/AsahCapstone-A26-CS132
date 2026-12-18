# Dee Kitchen

Website katalog dan asisten pelanggan untuk Dee Kitchen, katering rumahan di Legenda Wisata, Gunung Putri. Pelanggan memilih menu, mengisi detail acara, lalu mengirim ringkasan pesanan ke WhatsApp pemilik. Dee Bot membantu menjawab pertanyaan dan memberi rekomendasi menu. Capstone Asah 2026, tim A26-CS132.

## Akses online

| Bagian | URL |
|---|---|
| Website | https://dee-kitchen.vercel.app |
| Admin pemilik | https://dee-kitchen.vercel.app/admin |
| API publik | https://dee-kitchen-api.vercel.app/api/v1 (cek: `/api/v1/health`) |

Panduan pemakaian untuk pelanggan dan pemilik ada di [`docs/panduan-pengguna.pdf`](docs/panduan-pengguna.pdf).

## Struktur

```text
frontend/       Aplikasi React + Vite                              FS
backend/        REST API Express dan integrasi Supabase            FS
ml-service/     FastAPI internal: intent, jawaban chatbot, model   AE
data/           Dataset mentah dan data bersih                     DS
notebooks/      Data wrangling dan analisis pertanyaan bisnis      DS
docs/           Kontrak API, panduan, dan dokumen proyek
```

FS = AI Full-Stack Developer, AE = Next-Gen AI Engineer, DS = Data Science Specialist.

## Arsitektur dan hosting

```text
Browser ──> Frontend (Vercel) ──REST──> Backend Express (Vercel Functions, region sin1)
                                           ├──> Supabase Postgres (menus, chat_sessions, chat_messages)
                                           └──X-Internal-Key──> ml-service FastAPI (Render) ──> Gemini
Browser ──> Supabase Storage (foto menu, bucket menu-images)
Browser ──> wa.me (pesanan ke WhatsApp pemilik)
```

| Bagian | Platform | Catatan |
|---|---|---|
| Frontend | Vercel, project `dee-kitchen`, root `frontend` | `frontend/vercel.json` mengarahkan semua route ke `index.html` (SPA). |
| Backend | Vercel, project `dee-kitchen-api`, root `backend` | Vercel mendeteksi `src/app.js` yang meng-export app Express. |
| ml-service | Render (dikelola tim AE) | Paket gratis bisa tidur bila lama tidak dipakai; chat pertama setelahnya bisa lambat. |
| Database & foto | Supabase | Skema di `backend/supabase/`. |

Setiap merge ke `main` otomatis men-deploy ulang frontend dan backend. Secret (`SUPABASE_SECRET_KEY`, `INTERNAL_API_KEY`, `JWT_SECRET`, key LLM) hanya diisi di dashboard hosting, tidak pernah di Git.

## Status

- **Frontend**: Beranda, Katalog, keranjang melayang, Detail acara (ringkasan + kirim ke WhatsApp), Terkirim, Dee Bot sebagai popup, FAQ, dan kontak dapur. Tampilan mengikuti Figma untuk desktop dan HP.
- **Backend**: health, katalog dari Supabase, chat dan riwayat chat, `orders/whatsapp-link` (validasi pesanan, harga dihitung ulang dari katalog), serta admin.
- **ml-service**: classifier intent TF-IDF + Logistic Regression, routing template/rule/LLM, rekomendasi, pemesanan lewat chat (`add_to_cart`), dan fallback saat LLM gagal.
- **Admin** (tambahan): login pemilik, kelola menu (tambah, ubah, hapus, sembunyikan, favorit), unggah foto.

Aturan pesanan: minimal 20 porsi per menu, di atas itu jumlah bebas (bisa diketik); tanggal acara paling cepat H+2 WIB; alamat wajib bila diantar. Detail ada di [`docs/CLAUDE.md`](docs/CLAUDE.md) §7.3–7.4.

## Menjalankan secara lokal

Butuh Node.js 20+ dan Python 3.11+. Salin setiap `.env.example` menjadi `.env`, lalu isi nilainya (minta ke tim; jangan commit `.env`).

```powershell
# 1. ml-service (port 8000)
cd ml-service
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt -r requirements-training.txt
.venv\Scripts\python training/preprocess.py
.venv\Scripts\python training/train.py        # membuat models/intent_clf.joblib
.venv\Scripts\python -m uvicorn app.main:app --port 8000

# 2. backend (port 3000)
cd backend
npm install
npm run dev
npm test

# 3. frontend (port 5173)
cd frontend
npm install
npm run dev
npm test
```

`INTERNAL_API_KEY` harus sama di `backend/.env` dan `ml-service/.env`, dan `ML_SERVICE_URL` di backend diisi `http://localhost:8000`. Supabase disiapkan dengan menjalankan `backend/supabase/schema.sql`, `seed.sql`, `storage.sql`, dan `cron.sql` (lihat [README backend](backend/README.md)).

## Perbandingan model

Classifier intent Dee Bot (7 intent) dilatih di `ml-service/training/` dengan fitur TF-IDF gabungan word 1–2 gram dan char 2–5 gram, split 80/20 stratified per kelompok kalimat mirip, seed 42.

| Model | Macro-F1 CV (5-fold) | Macro-F1 lintas sumber* |
|---|---|---|
| TF-IDF + Logistic Regression (**dipakai**) | 0.94 | 0.87 |
| TF-IDF + Linear SVM (dikalibrasi) | 0.942 | 0.87 |

\* Dilatih pada data DS, diuji pada kalimat seed yang ditulis terpisah; paling mendekati chat asli.

Logistic Regression dipilih karena selisihnya dengan Linear SVM hanya sekitar 0.002, probabilitasnya keluar langsung untuk ambang confidence 0.6 tanpa kalibrasi tambahan, dan lebih mudah dijelaskan. Pesan dengan confidence di bawah 0.6 diteruskan ke LLM dengan guardrail. Rincian, metrik per skenario, dan keterbatasannya ada di [README ml-service](ml-service/README.md#training-intent-classifier).

## Sumber data

| Data | Lokasi | Keterangan |
|---|---|---|
| Menu (9 menu, harga, minimum, foto) | `backend/supabase/seed.sql` (sumber data aplikasi); `data/processed/menus_clean.csv` (versi bersih dari DS untuk analisis) | Dari pemilik Dee Kitchen; foto asli di Supabase Storage. Harga akhir dikonfirmasi pemilik. |
| Kalimat intent chatbot | `data/processed/intents.csv`, `ml-service/training/seed_intents.csv` | Disusun tim DS dan AE (sintetis, berlabel), bukan percakapan pelanggan asli. |
| Transaksi 2025 | `data/raw/transaksi_dummy_2025.csv` | **Sintetis** untuk analisis pertanyaan bisnis; temuannya ilustratif, bukan klaim tentang bisnis nyata. |

Kamus data dan cara pembuatan ada di [`data/README.md`](data/README.md); proses wrangling dan analisis data transaksi ada di [`notebooks/wrangling_and_visualization.ipynb`](notebooks/wrangling_and_visualization.ipynb), dengan ringkasan hasil di [`data/result.pdf`](data/result.pdf). Data pribadi pelanggan tidak disimpan di repo; isi formulir pesanan tidak disimpan di server.

## Dokumen

- [Panduan pengguna (PDF)](docs/panduan-pengguna.pdf)
- [Catatan hasil uji](docs/hasil-uji.md) · [spreadsheet test case + bukti](docs/hasil-uji/catatan-pengujian.xlsx)
- [Kontrak API publik](docs/api/Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md) · [OpenAPI YAML](docs/api/openapi.yaml)
- [Kontrak API chat internal](docs/api/kontrak-api-chat.md)
- [Konteks proyek](docs/PROJECT_CONTEXT.md) · [Aturan teknis](docs/CLAUDE.md)
- [Panduan struktur template](docs/guides/PANDUAN_STRUKTUR_TEMPLATE.md)
- [Project plan](docs/project/%5BAsah%202026%5D%20Project%20Plan%20-%20A26-CS132.pdf) · [Worksheet capstone](docs/project/%5BAsah%202026%5D%20Worksheet%20Capstone%20-%20A26-CS132.xlsx)
