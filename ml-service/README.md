# Chatbot Asisten Pelanggan Dee Kitchen (Gen AI, A26-CS132)

> Status: draf W1 (2026-11-28), diselaraskan dengan rancangan terbaru pada 2026-11-29. Bagian data, model, dan cara menjalankan tetap dilengkapi sesuai timeline.

## Rumusan Masalah

### Latar belakang
Dee Kitchen adalah usaha katering rumahan yang dikelola satu keluarga sejak 2020. Produknya nasi box (paket rutin Jum'at berkah dan pesanan acara), nasi tumpeng, dan nasi liwet. Volume rutinnya sekitar 40–50 pax per minggu dan pernah mencapai sekitar 200 pax untuk satu pesanan. Semua pesanan bersistem pre-order (paling lambat H-2), diterima lewat WhatsApp pribadi, dan diantar sendiri untuk jarak dekat atau lewat kurir online untuk jarak jauh.

### Masalah utama
Promosi masih manual dan tidak konsisten. Informasi menu hanya dibagikan lewat status WhatsApp saat pemilik sempat, akun Instagram belum aktif, dan belum ada katalog yang bisa dibuka calon pelanggan kapan saja. Akibatnya:
- Jangkauan terbatas pada lingkungan sekitar dan pelanggan lama.
- Pesanan di luar paket Jum'at berkah tidak menentu.
- Segmen baru yang diincar (sekolah, acara pernikahan, perusahaan, warga di luar perumahan) sulit dijangkau.

### Masalah turunan yang disasar chatbot
Calon pelanggan baru tidak punya tempat untuk bertanya hal dasar (menu apa saja, kisaran harga, aturan H-2, cara pengantaran) selain langsung chat pemilik. Pemilik menjawab pertanyaan itu satu per satu di sela memasak dan mengurus rumah tangga. Calon pelanggan yang hanya ingin "lihat-lihat dulu" tidak terlayani, padahal mereka justru segmen yang sedang dicari.

### Pertanyaan yang ingin dijawab
1. Bagaimana calon pelanggan bisa mendapat jawaban atas pertanyaan umum tentang menu dan pemesanan secara mandiri, kapan saja, tanpa menyita waktu pemilik?
2. Bagaimana memastikan jawaban chatbot hanya berasal dari data menu dan ketentuan yang diberikan pemilik, tidak mengarang menu atau harga?
3. Bagaimana pesan pelanggan dikenali maksudnya (bertanya menu, meminta rekomendasi, siap memesan, atau menyampaikan keluhan) supaya diarahkan ke jalur yang tepat?

### Solusi yang dibangun (bagian Gen AI)
- **Intent classifier** (machine learning klasik, dilatih tim): mengenali 7 maksud pesan, yaitu `sapaan`, `tanya_menu`, `info_pemesanan`, `pemesanan`, `keluhan`, `rekomendasi`, `di_luar_konteks`. Hasilnya dipakai untuk routing: pertanyaan menu dan informasi pemesanan dijawab dengan konteks menu/aturan, permintaan rekomendasi dihitung oleh kode dari katalog, pesan siap pesan dicocokkan ke menu katalog lalu diusulkan ke keranjang (`action: add_to_cart`, lihat [Pemesanan lewat chat](#pemesanan-lewat-chat)), keluhan diarahkan ke pemilik (`action: contact_owner`), dan pertanyaan di luar konteks ditolak sopan tanpa memanggil LLM.
- **Model generatif** (API LLM proprietary): menyusun jawaban dengan gaya bahasa usaha, memakai prompt terstruktur dan daftar menu terkini dari database sebagai satu-satunya sumber fakta.
- **Pelatihan model**: tim Gen AI melakukan preprocessing, pelatihan, dan perbandingan minimal dua model di `ml-service/training/` memakai `data/processed/intents.csv` yang diserahkan tim Data Science.
- **Serving**: FastAPI internal dipanggil backend Express. Prompt, pemanggilan LLM, guardrail, dan fallback FAQ seluruhnya berada di layanan ini. Express mengelola sesi dan menyimpan riwayat di Supabase; FastAPI tetap stateless dan tidak menyimpan pesan. Frontend tidak memanggil FastAPI atau LLM langsung.

Alur singkat: widget chat (React) → Express `/api/v1/chat` (buat/validasi sesi, muat maksimal 10 pesan terakhir dan menu dari Supabase) → FastAPI `/v1/chat` (classifier → template/aturan/LLM) → Express menyimpan pesan user dan assistant → jawaban. Riwayat dapat dipulihkan lewat `GET /api/v1/chat/{sessionId}/messages`. Detail di [`kontrak-api-chat.md`](../docs/api/kontrak-api-chat.md).

### Pemesanan lewat chat

> Status: usulan kontrak, menunggu persetujuan FS ([usulan](../docs/project/usulan-kontrak-chat-add-to-cart-2026-12-09.md)). Branch `feat/chat-add-to-cart`.

Intent `pemesanan` (confidence >= 0.6) memakai rule di `app/order.py`, tanpa LLM:

| Kasus | Contoh | Hasil |
|---|---|---|
| exact | "pesan 30 nasi box katsu" | 1 menu, qty 30 |
| exact (beberapa menu) | "pesan 50 nasi box ayam bakar dan 3 tumpeng mini" | 2 menu, qty masing-masing 50 dan 3 |
| partial | "saya mau pesen 50 nasi box" | semua menu dengan kecocokan nama terpanjang (maks 6), qty 50 |
| unavailable | menu yang cocok `available=false` | saran menu lain yang tersedia |
| none | "mau pesan dong" | keranjang kosong, bot menyebut menu tersedia dan tanya menu mana. Kalau jumlah tamu disebut ("pesen 40 orang"), dialihkan ke rekomendasi |

- Jumlah awal: angka tepat sebelum/sesudah nama menu ("50 nasi box", "tumpeng 3"), pola "30 orang/porsi/box", atau minimum order. Angka tanggal/waktu ("tanggal 12", "2 hari lagi", "12 desember") tidak dianggap jumlah. Kalau beberapa menu disebut lengkap, satu angka hanya dipakai satu menu. Lalu disesuaikan ke aturan keranjang (`docs/CLAUDE.md` 7.3): tidak di bawah minimum; di atas minimum jumlah dipakai apa adanya (tanpa kelipatan 5). Kalau dinaikkan ke minimum, balasan memberi tahu.
- Batas atas sementara `MAX_QTY = 1000` per menu (asumsi tim ML, belum dikonfirmasi pemilik). Jumlah di atasnya dipotong dan balasan mengarahkan ke pemilik lewat WhatsApp.
- Response: `route: "rule"`, `action: "add_to_cart"`, `cartSuggestions: [{ "slug", "qty" }]`. Nama dan harga diambil FE dari katalog. Katalog kosong: `action` dan `cartSuggestions` bernilai `null`.
- FE menampilkan kartu menu dengan stepper di chat; item masuk keranjang hanya setelah pelanggan menekan tombol. Dee Bot tidak menanyakan detail acara; itu tetap diisi di halaman Detail acara.
- Classifier ragu (confidence < 0.6): kalau pesan menyebut menu beserta jumlahnya ("Liwet dong 40") dijawab rule pemesanan; kalau menyebut jumlah tamu ("kurang lebih 30 orang") dijawab rule rekomendasi. Intent `keluhan` tidak dialihkan. Field `intent` berisi intent yang dipakai menjawab, `confidence` tetap nilai classifier. Ini penambal sampai classifier dilatih ulang dengan data DS.
- Angka pengganti huruf dibaca sebagai huruf ("Sup M4t4h4ri 5pcs" = Sup Matahari 5).
- Batasan: salah ketik lain ("nasi bok") belum dikenali; dua menu hanya dipisah kalau keduanya disebut dengan nama lengkap ("50 nasi box dan 3 tumpeng" masih dibaca sebagai pencarian "nasi box"); angka di nama menu ("Paket 1", "Paket 2") diabaikan saat mencocokkan.

### Rekomendasi lewat chat

> Status: usulan kontrak, menunggu persetujuan FS ([usulan](../docs/project/usulan-kontrak-chat-rekomendasi-kombinasi-2026-12-09.md)). Branch `feat/chat-recommend-combo`. Mengikuti frame Figma "Desktop – Dee Bot".

Intent `rekomendasi` (confidence >= 0.6) memakai rule di `app/recommend.py`, tanpa LLM. Contoh (katalog Liwet, Ayam Bakar, Tumpeng Mini): "Arisan 40 orang" menghasilkan Nasi Box Ayam Bakar 40 (Rp1.200.000) dan tawaran Tumpeng Mini di teks; "Arisan 40 orang, tambah tumpeng 2" menghasilkan Ayam Bakar 40 + Tumpeng Mini 2 pcs, estimasi Rp1.280.000.

- Menu utama (kategori `box`, `liwet`, `bowl`): jumlah = tamu, dirapikan dengan aturan keranjang 7.3. Tanpa budget dipilih Nasi Box (kategori `box`) termurah, karena Nasi Box paling sering dipesan di data transaksi dummy 2025; tanpa menu box, total termurah. Menu lain jadi alternatif, termurah dulu (`DEFAULT_CATEGORY`, keputusan tim, belum dari pemilik); dengan budget dipilih yang termahal dan masih muat (bersama tumpeng kalau diminta).
- Tumpeng (kategori `tumpeng`) **opsional**: hanya masuk kalau user menyebutnya. Jumlahnya angka di dekat nama ("tumpeng 2", "3 tumpeng mini"); tanpa angka diisi minimum order dan bot bilang jumlahnya bisa diubah. Tidak disebut: hanya ditawarkan di teks. Kalau budget tidak cukup, tumpeng dilepas dan bot memberi tahu.
- Alasan: di data transaksi dummy 2025 tumpeng mini hampir selalu dipesan sendiri (kombinasi utama + tumpeng cuma 1 dari 71 order >= 20 porsi). Rasio otomatis 1 per 20 dari desain Figma dihapus sampai pemilik mengonfirmasi kebiasaan aslinya.
- Kategori `lain` tidak direkomendasikan. Menu tanpa `category` di `menu_context` dianggap menu utama tanpa pelengkap.
- Response: `action: "add_to_cart"`, `cartSuggestions` sama dengan `recommendation.items`, `estimatedTotal` = total semua item. Bot masih bertanya jumlah tamu atau tidak ada yang muat: `action` dan `cartSuggestions` `null`.

### Tujuan
- Calon pelanggan bisa mengenal menu, mendapat rekomendasi dan jawaban pertanyaan umum, lalu lanjut memesan ke WhatsApp pemilik secara mandiri.
- Jawaban chatbot konsisten dengan data menu milik pemilik dan menolak pertanyaan di luar konteks dengan sopan.
- Chatbot tetap memberi respons yang jelas saat LLM lambat, gagal, atau kuota habis (fallback FAQ).

### Batasan
- Chatbot hanya menjawab soal menu, paket, kisaran harga, dan ketentuan pemesanan berdasarkan data dari pemilik.
- Harga yang disebut adalah kisaran. Harga akhir dan konfirmasi pesanan tetap dilakukan pemilik lewat WhatsApp.
- Jawaban LLM bisa keliru, jadi informasi penting (harga, tanggal, pengantaran) selalu diarahkan untuk dikonfirmasi ke pemilik.

### Di luar scope
Pembayaran dan checkout online, pelacakan pesanan, WhatsApp Business atau auto-reply WhatsApp, pencatatan keuangan, HPP, dan stok, serta pengurusan NIB atau sertifikasi halal, serta penyimpanan data pribadi pelanggan.

### Asumsi
- Pemilik menyediakan daftar paket beserta kisaran harga, dan memperbaruinya lewat halaman admin website.
- Data latih intent classifier berupa kalimat sintetis, sumber publik yang boleh digunakan, atau sumber primer yang disetujui; asal setiap baris dicatat. Tidak memakai chat asli pelanggan tanpa izin dan anonimisasi.
- Proyek ini prototype capstone. Dampak bisnis (kenaikan pesanan, jangkauan) belum diukur dan tidak diklaim di README ini.

## Training intent classifier

Pipeline ada di `training/`. Data: `training/seed_intents.csv` (133 kalimat sintetis buatan Claude) dan `data/processed/intents.csv` dari tim DS (700 kalimat sintetis, 100 per label). Rincian sumber ada di [Sumber Data & Dataset](#sumber-data--dataset). `preprocess.py` menggabungkan kedua file ini secara default; file lain bisa diberikan lewat `--input`.

```powershell
cd ml-service
python -m venv .venv
.venv\Scripts\pip install -r requirements-training.txt
.venv\Scripts\python training/preprocess.py
.venv\Scripts\python training/train.py
```

- `preprocess.py`: menggabungkan file input, wajib kolom `id,text,intent` (kolom `source`/`created_by` diisi default kalau tidak ada), cek label hanya 7 intent, huruf kecil dan rapikan spasi, tolak teks sama dengan label berbeda, buang duplikat. Kalimat yang hampir kembar (cosine char 2–5 gram >= 0.9, mis. "hallo kak" dan "kak hallo") digabung jadi satu kelompok, lalu split 80/20 stratified per kelompok (`StratifiedGroupKFold`, seed 42) supaya kembarannya tidak ada di train dan test sekaligus. Kalimat yang perlu dicek manusia (pasang mirip beda label >= 0.7, sufiks setelah tanda tanya seperti "brp kak? min") ditulis ke `training/out/review.csv`.
- `train.py`: membandingkan TF-IDF + LogisticRegression dan TF-IDF + LinearSVC (dikalibrasi supaya punya probabilitas untuk ambang 0.6). Fitur gabungan word 1–2 gram dan char 2–5 gram (tahan typo seperti "brp", "pesen"). Model yang disimpan **LogisticRegression** (default `--select tfidf_logreg`): selisih CV dengan LinearSVC hanya ~0.002, probabilitasnya keluar langsung tanpa kalibrasi tambahan, dan lebih mudah dijelaskan. `--select best` memilih dari macro-F1 5-fold CV (per kelompok kalau ada kolom `group`). Output: `models/intent_clf.joblib` dan `models/metrics.json`. Keduanya di-commit karena Render memuat model dari repo saat deploy (commit `66d2137`).

Hasil (2026-12-08):

| Skenario | Train | Test | Macro-F1 | Di bawah ambang 0.6 | Akurasi di atas ambang |
|---|---|---|---|---|---|
| Seed saja (2026-12-04) | 84 | 21 | 0.55 (LogReg) | 90% | n/a |
| DS + seed, split per kelompok | 640 | 160 | 0.99 (LogReg, CV 0.94 +/- 0.02) | 8% | 1.00 |
| Latih DS, uji seed (lintas sumber) | 700 | 100 | 0.87 (LogReg) | 26% | 0.99 |
| DS + seed 133, split per kelompok (2026-12-17, model yang di-deploy) | 662 | 166 | 0.95 (LogReg, CV 0.949 +/- 0.022) | 11% | 0.98 |

Baris 17 Des dibaca dari `models/metrics.json`. Pembanding LinearSVC di run itu: test 0.95, CV 0.945 +/- 0.024, 10% di bawah ambang.

Pembanding LinearSVC di skenario yang sama: CV 0.942, test 0.99, 5% di bawah ambang (DS + seed); 0.87 dan 19% (lintas sumber).

Angka 0.99 terlalu optimis karena train dan test berasal dari generator yang sama. Angka lintas sumber (0.87) lebih dekat ke kondisi chat asli: sebagian besar salah prediksi punya confidence di bawah 0.6, jadi diteruskan ke LLM, bukan dijawab template. Untuk pengujian yang benar perlu kalimat asli pelanggan atau set uji yang ditulis orang lain.

## Penggunaan AI dalam pengerjaan
Draf rumusan masalah, system prompt v0, dan lembar uji disusun dengan bantuan Claude (Anthropic) dari dokumen use case tim, lalu diperiksa dan disunting oleh tim Gen AI. Seluruh 133 kalimat di `training/seed_intents.csv` dibuat oleh Claude (kolom `created_by = claude-ai`), lalu diperiksa tim Gen AI.

## Sumber Data & Dataset

Semua data di bawah adalah data sintetis atau data menu dari pemilik. Tidak ada chat pelanggan asli yang dipakai.

| Dataset | Lokasi | Jumlah | Sumber dan pembuat | Dipakai untuk | Keterbatasan |
|---|---|---|---|---|---|
| Intent chatbot (DS) | `data/processed/intents.csv` | 700 kalimat, 100 per intent | Sintetis, dibuat tim Data Science (`created_by = data science team`) | Data latih dan uji classifier intent | Bukan percakapan pelanggan asli |
| Seed intent (Gen AI) | `training/seed_intents.csv` | 133 kalimat | Sintetis, dibuat Claude (Anthropic) dan diperiksa tim Gen AI | Tambahan data latih dan set uji lintas sumber | Ditulis AI, variasi bahasa terbatas |
| Katalog menu | Diambil saat runtime dari `GET /api/v1/menus` lewat backend; sumber awal `data/processed/menus_clean.csv` dan `backend/supabase/seed.sql` | 9 menu | Data primer dari pemilik Dee Kitchen | Konteks jawaban LLM, aturan pemesanan, rekomendasi paket, cek harga di jawaban LLM | Harga akhir tetap dikonfirmasi pemilik |
| Transaksi dummy 2025 | `data/raw/transaksi_dummy_2025.csv` (151 baris), `data/processed/transaksi_dummy_2025_cleaned.csv` (131 baris) | 131 baris bersih | Sintetis, dibuat tim Data Science | Dasar pemetaan jenis acara ke menu di `app/recommend.py` (`EVENT_PREFERRED`) | Bukan penjualan nyata; temuan bersifat ilustratif |
| Lembar uji LLM | `eval/out/llm_eval_20261208-*.csv`, `eval/out/uji_habis_20261208.csv` | 118 dan 12 panggilan | Pertanyaan ditulis tim Gen AI; jawaban dari Gemini | Evaluasi jawaban LLM terhadap katalog (`docs/project/llm-eval-validasi-2026-12-08.md`) | Satu kali run dengan prompt `system_v0` |

## API Eksternal

| API | Dipakai di | Fungsi | Konfigurasi |
|---|---|---|---|
| Google Gemini API, endpoint `generateContent` ([dokumentasi](https://ai.google.dev/gemini-api/docs)) | `app/llm.py` | Jawaban generatif untuk pertanyaan yang tidak ditangani template atau rule | `LLM_API_KEY`, `LLM_MODEL` (wajib); `LLM_API_KEY_BACKUP`, `LLM_MODEL_BACKUP` (opsional); `LLM_TIMEOUT_MS` (default 10000). Evaluasi 8 Des memakai `gemini-3.5-flash-lite`. |
| Backend Dee Kitchen | Backend yang memanggil service ini | Backend mengirim pesan, history, dan katalog menu ke `POST /v1/chat` | Header `X-Internal-Key` (env `INTERNAL_API_KEY`) |

API key hanya ada di environment Render dan `.env` lokal (contoh di `.env.example`), tidak di repo. Di kuota gratis, Google boleh memakai input dan output untuk memperbaiki produknya ([Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms)). Karena itu `app/privacy.py` menyamarkan nomor HP dan email sebelum pesan dikirim ke Gemini.

## Library & Versi

Versi dikunci di file requirements (training memakai Python 3.11). Versi scikit-learn harus sama antara training dan serving karena model disimpan sebagai pickle joblib.

| Library | Versi | Fungsi | File | Sumber |
|---|---|---|---|---|
| FastAPI | 0.165.2 | REST API `/v1/chat` dan `/health` | `requirements.txt` | [PyPI](https://pypi.org/project/fastapi/) |
| Uvicorn | 0.56.0 | ASGI server di Render | `requirements.txt` | [PyPI](https://pypi.org/project/uvicorn/) |
| Pydantic | 2.14.4 | Validasi request dan response | `requirements.txt` | [PyPI](https://pypi.org/project/pydantic/) |
| scikit-learn | 1.9.1 | TF-IDF, LogisticRegression, LinearSVC, split, metrik | `requirements.txt`, `requirements-training.txt` | [PyPI](https://pypi.org/project/scikit-learn/) |
| joblib | 1.6.0 | Simpan dan muat model | `requirements.txt`, `requirements-training.txt` | [PyPI](https://pypi.org/project/joblib/) |
| NumPy | 2.4.6 | Dependensi scikit-learn | `requirements.txt` | [PyPI](https://pypi.org/project/numpy/) |
| SciPy | 1.17.1 | Matriks sparse TF-IDF | `requirements.txt` | [PyPI](https://pypi.org/project/scipy/) |
| pandas | 3.1.2 | Baca dan olah CSV saat preprocessing dan training | `requirements-training.txt`, `requirements-dev.txt` | [PyPI](https://pypi.org/project/pandas/) |
| pytest | 9.2.0 | Unit test | `requirements-dev.txt` | [PyPI](https://pypi.org/project/pytest/) |
| HTTPX | 0.29.0 | Dibutuhkan `fastapi.testclient` di tes endpoint | `requirements-dev.txt` | [PyPI](https://pypi.org/project/httpx/) |

Panggilan ke Gemini memakai `urllib` bawaan Python tanpa SDK, supaya tidak menambah dependensi.

<!-- Bagian berikutnya: Hasil Uji di Luar Konteks, Cara Menjalankan -->
