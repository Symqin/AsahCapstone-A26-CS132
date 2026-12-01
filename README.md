# Dee Kitchen

Website katalog dan asisten pelanggan untuk Dee Kitchen. Repository disiapkan untuk frontend React, backend Express, layanan AI FastAPI, data science, dan dokumentasi tim A26-CS132.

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

## Status saat ini

Scaffold backend tersedia dan endpoint katalog terhubung ke Supabase setelah environment serta tabel disiapkan. Route pesanan dan chat masih scaffold; frontend dan layanan FastAPI belum diimplementasikan. Dokumen kontrak mendefinisikan target, bukan jaminan endpoint sudah berjalan.

Rancangan chat menyimpan pesan di tabel Supabase privat selama maksimal 30 hari setelah pesan terakhir. Express mengelola sesi dan memanggil FastAPI yang stateless dengan hingga 10 pesan konteks. Image menu disimpan di bucket Supabase Storage `menu-images`; database hanya menyimpan URL-nya.

## Menjalankan backend

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run dev
npm test
```

Backend berjalan di `http://localhost:3000`; endpoint API memakai prefix `/api/v1`. Lihat [panduan backend](backend/README.md) untuk konfigurasi Supabase.

## Dokumen

- [Kontrak API publik](docs/api/Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md)
- [OpenAPI YAML](docs/api/openapi.yaml)
- [Kontrak API chat internal](docs/api/kontrak-api-chat.md)
- [Panduan struktur template](docs/guides/PANDUAN_STRUKTUR_TEMPLATE.md)
- [Project plan](docs/project/%5BAsah%202026%5D%20Project%20Plan%20-%20A26-CS132.pdf)
- [Worksheet capstone](docs/project/%5BAsah%202026%5D%20Worksheet%20Capstone%20-%20A26-CS132.xlsx)
