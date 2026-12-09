# Keputusan: provider LLM dan fallback

Status: **usulan**, menunggu persetujuan tim AE (Danuardi, Brian).
Tanggal: 2026-12-08. Penyusun: Brian, dibantu Claude (AI) untuk riset dan draf.

## Pertanyaan

Apakah Gemini free tier saja cukup untuk route `llm` (intent `tanya_menu`, `info_pemesanan`, dan pesan dengan confidence < 0.6), atau perlu fallback ke provider lain?

## Kesimpulan singkat

**Perlu fallback.** Free tier Gemini tidak cukup andal sebagai satu-satunya provider, bahkan untuk demo. Urutan yang diusulkan:

1. Gemini Flash (utama)
2. Model kedua dengan kuota terpisah (Gemini Flash-Lite, lalu Groq jika tim setuju)
3. FAQ statis, `route: "fallback"`, `degraded: true`, HTTP 200 (sudah ada di kontrak)

## Bukti

### Uji sendiri (2026-12-08, `ml-service/eval/llm_eval.py`, model `gemini-3.6-flash`)

| Run | Panggilan | Berhasil | Error |
|---|---|---|---|
| Uji kecil, jeda 6 dtk | 8 | 5 | 1× 503 (model overload), 1× timeout, 1× 429 (quota) |
| Uji penuh, jeda 15 dtk | 4 (dihentikan) | 0 | 4× 429 berturut-turut |

429 yang terus muncul walau jeda 15 detik menunjukkan **kuota harian** (bukan per menit) sudah habis setelah sekitar 10 panggilan di hari yang sama, termasuk pengecekan daftar model. Angka pasti limit belum dibaca dari AI Studio.

### Dokumentasi resmi

- Limit diukur dalam RPM (request per menit), TPM (token per menit), dan RPD (request per hari). Limit berlaku **per project, bukan per API key**, dan RPD reset tengah malam waktu Pasifik (sekitar 15.00 WIB). Angka per model hanya ditampilkan di Google AI Studio. Sumber: [Rate limits, Gemini API](https://ai.google.dev/gemini-api/docs/rate-limits).
- Konsekuensi: membuat API key kedua di project yang sama **tidak menambah kuota**.

### Laporan komunitas (belum terverifikasi resmi)

- Free tier model Flash dilaporkan turun ke sekitar **20 RPD dan 5 RPM**, sedangkan Flash-Lite sekitar 500 RPD. Sumber: [forum Google AI Developers](https://discuss.ai.google.dev/t/gemini-3-8-flash-free-tier-20-rpd-is-too-limited-for-practical-evaluation/180609).
- Angka ini konsisten dengan hasil uji kita, tetapi wajib dicek ulang di halaman rate limit AI Studio untuk project tim.

### Privasi free tier

- Di layanan tanpa bayar (AI Studio dan kuota API gratis), Google boleh memakai input dan output untuk memperbaiki produknya, dan reviewer manusia bisa membacanya. Google menyarankan tidak mengirim data sensitif atau pribadi. Layanan berbayar dikecualikan. Sumber: [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms), [Pricing](https://ai.google.dev/gemini-api/docs/pricing).
- Dampak untuk Dee Kitchen: pesan pelanggan bisa berisi nama, nomor HP, atau alamat. **Masking data pribadi sebelum dikirim ke LLM** jadi wajib, apa pun provider-nya, dan perlu disebut di kebijakan privasi website.

## Opsi

| Opsi | Kelebihan | Kekurangan |
|---|---|---|
| A. Gemini saja + FAQ | Paling sederhana, sudah sesuai kontrak | ~20 RPD habis dalam beberapa menit demo; 503 saat model ramai; evaluasi 118 kasus butuh beberapa hari |
| B. Gemini Flash → Flash-Lite → FAQ | Satu adapter, kuota terpisah per model, kuota Flash-Lite lebih besar | Provider sama, jadi gangguan Google tetap kena dua-duanya; kualitas Flash-Lite perlu diuji |
| C. Gemini → Groq → FAQ | Beda provider, tahan gangguan Google | Adapter kedua (API gaya OpenAI), key dan kebijakan privasi kedua, gaya jawaban bisa beda |
| D. Aktifkan billing Gemini | Limit naik, data tidak dipakai training | Ada biaya, butuh kartu, keputusan tim dan biaya di luar wewenang AE |

**Rekomendasi: B sekarang, C jika uji menunjukkan gangguan sisi provider masih sering.** B hampir tanpa kode tambahan (cukup ganti nama model), jadi bisa diuji minggu ini. Groq ditambahkan kalau 503 dari Google masih sering muncul.

## Desain teknis (FastAPI)

- **Error yang dioper ke tingkat berikutnya:** 429, 5xx (termasuk 503), dan timeout. Error 400 tidak dioper karena akan gagal juga di provider lain.
- **Budget waktu total tetap sekitar 10 detik**, sesuai `docs/api/kontrak-api-chat.md`. Contoh: utama 6 detik, cadangan 4 detik. Selaraskan `LLM_TIMEOUT_MS` (`.env` lokal saat ini 15000).
- **Circuit breaker:** setelah 429, lewati provider itu selama sekitar 60 detik (atau sampai reset harian kalau error menyebut kuota harian), supaya user tidak menunggu panggilan yang pasti gagal.
- **Env baru:** `LLM_MODEL_BACKUP` (opsional; kosong berarti tanpa cadangan). `LLM_API_KEY_BACKUP` opsional; kalau kosong, cadangan memakai `LLM_API_KEY` yang sama. Key kedua di project Google yang sama tidak menambah kuota. `LLM_PROVIDER_BACKUP` baru diperlukan jika opsi C diambil.
- **Kontrak API tidak berubah.** Provider yang menjawab dicatat di log (`provider=gemini|gemini-lite|groq`), bukan di response.
- **Evaluasi:** `llm_eval.py` dijalankan per model atau provider, dan metrik dilaporkan terpisah.

## Status implementasi (8 Des 2026)

- `ml-service/app/llm.py`: `GeminiProvider`, `LLMRouter` (budget waktu dibagi, circuit breaker 60 detik untuk 429 biasa, lebih lama untuk kuota harian), `router_from_env`. Hanya standard library.
- `ml-service/tests/test_llm.py`: 13 tes tanpa jaringan (transport dan jam palsu), lulus. Jalankan dari `ml-service/`: `python -m unittest discover -s tests -t .`
- Belum: router belum dipasang ke route `/v1/chat` (FastAPI belum ada di repo), belum diuji ke API Gemini sungguhan, nama model Flash-Lite belum diverifikasi untuk key tim.

## Belum dicek

- Limit RPM, TPM, dan RPD resmi untuk `gemini-3.6-flash` dan Flash-Lite di project tim (lihat AI Studio).
- Limit free tier dan kebijakan data Groq.
- Kualitas jawaban Flash-Lite pada test set 118 kasus.
