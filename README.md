# Dee Kitchen

Website katalog dan asisten pelanggan untuk Dee Kitchen. Proyek ini disusun menjadi frontend React, backend Express, layanan klasifikasi intent, dan area data science.

## Struktur repository

```text
frontend/       React + Vite
backend/        REST API Express
ml-service/     Layanan klasifikasi intent (FastAPI)
data/           Data mentah dan hasil olahan
notebooks/      Analisis data science
docs/           Dokumentasi pengguna dan hasil uji
openapi.yaml    Kontrak REST API
```

## Menjalankan backend

```bash
cd backend
npm install
npm run dev
```

Backend berjalan di `http://localhost:3000`. Endpoint dasar menggunakan prefix `/api/v1`.

> Katalog menu memakai Supabase setelah konfigurasi environment dan tabel `menus` tersedia. Endpoint health tetap merespons walau database belum terhubung; pemesanan dan chat masih mengembalikan `503 SERVICE_UNAVAILABLE` sampai implementasinya dibuat.

## Dokumen

- [Kontrak API](../Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md)
- [Project plan](../%5BAsah%202026%5D%20Project%20Plan%20-%20A26-CS132.pdf)
- [OpenAPI](../openapi.yaml)
