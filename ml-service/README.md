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
- **Intent classifier** (machine learning klasik, dilatih tim): mengenali 7 maksud pesan, yaitu `sapaan`, `tanya_menu`, `info_pemesanan`, `pemesanan`, `keluhan`, `rekomendasi`, `di_luar_konteks`. Hasilnya dipakai untuk routing: pertanyaan menu dan informasi pemesanan dijawab dengan konteks menu/aturan, permintaan rekomendasi dihitung oleh kode dari katalog, pesan siap pesan diarahkan ke form (`action: open_order_form`), keluhan diarahkan ke pemilik (`action: contact_owner`), dan pertanyaan di luar konteks ditolak sopan tanpa memanggil LLM.
- **Model generatif** (API LLM proprietary): menyusun jawaban dengan gaya bahasa usaha, memakai prompt terstruktur dan daftar menu terkini dari database sebagai satu-satunya sumber fakta.
- **Pelatihan model**: tim Gen AI melakukan preprocessing, pelatihan, dan perbandingan minimal dua model di `ml-service/training/` memakai `data/processed/intents.csv` yang diserahkan tim Data Science.
- **Serving**: FastAPI internal dipanggil backend Express. Prompt, pemanggilan LLM, guardrail, dan fallback FAQ seluruhnya berada di layanan ini. Express mengelola sesi dan menyimpan riwayat di Supabase; FastAPI tetap stateless dan tidak menyimpan pesan. Frontend tidak memanggil FastAPI atau LLM langsung.

Alur singkat: widget chat (React) → Express `/api/v1/chat` (buat/validasi sesi, muat maksimal 10 pesan terakhir dan menu dari Supabase) → FastAPI `/v1/chat` (classifier → template/aturan/LLM) → Express menyimpan pesan user dan assistant → jawaban. Riwayat dapat dipulihkan lewat `GET /api/v1/chat/{sessionId}/messages`. Detail di [`kontrak-api-chat.md`](../docs/api/kontrak-api-chat.md).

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

## Penggunaan AI dalam pengerjaan
Draf rumusan masalah, system prompt v0, dan lembar uji disusun dengan bantuan Claude (Anthropic) dari dokumen use case tim, lalu diperiksa dan disunting oleh tim Gen AI.

<!-- Bagian berikutnya (diisi W2–W4): Sumber Data & Dataset, Preprocessing, Perbandingan Model, Hasil Uji di Luar Konteks, Cara Menjalankan, Library & Versi -->
