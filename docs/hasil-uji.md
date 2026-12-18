# Catatan Hasil Uji Dee Kitchen

Pengujian mengikuti bagian **Rencana Pengujian** di Project Plan A26-CS132 dan dijalankan langsung di situs produksi pada **17 Desember 2026**, lalu diulang seluruhnya pada **18 Desember 2026** (setelah perbaikan BUG-01 di-deploy). TC-29 (notebook DS) diuji setelah notebook diunggah pada hari yang sama, sedangkan TC-15, TC-16, dan TC-30 diuji ulang setelah perbaikan prompt Dee Bot (PR #23) di-merge:

- Website: https://dee-kitchen.vercel.app
- API: https://dee-kitchen-api.vercel.app/api/v1
- ml-service: Render (dikelola AE)

Rincian setiap test case (langkah, data uji, hasil diharapkan, hasil aktual, status, tindak lanjut, dan screenshot bukti) ada di **[`hasil-uji/catatan-pengujian.xlsx`](hasil-uji/catatan-pengujian.xlsx)**. Semua file bukti berada di folder [`hasil-uji/`](hasil-uji/).

## Ringkasan (uji ulang 18 Desember 2026)

| Area uji (Project Plan) | TC | Lulus | Lulus dengan catatan | Gagal | Belum diuji |
|---|---:|---:|---:|---:|---:|
| Tampilan dan akses online | 2 | 2 | 0 | 0 | 0 |
| Form pesanan dan penerusan ke WhatsApp | 6 | 6 | 0 | 0 | 0 |
| Halaman admin (tambahan) | 6 | 5 | 1 | 0 | 0 |
| Jawaban chatbot | 8 | 8 | 0 | 0 | 0 |
| Model AI dan REST API serving | 5 | 5 | 0 | 0 | 0 |
| Data dan hasil analisis | 3 | 3 | 0 | 0 | 0 |
| **Total** | **30** | **29** | **1** | **0** | **0** |

## Hasil utama

- **Tampilan**: 40 dari 40 kombinasi lulus (Chrome dan Edge, lebar 360/390/768/1280/1440 px, 4 halaman). Halaman Detail acara diuji dengan keranjang terisi; pengalihan halaman dihitung gagal.
- **Alur pesanan**: data benar menghasilkan pesan WhatsApp yang cocok dengan input; input kosong dan salah ditolak dengan pesan jelas; server menghitung ulang harga (harga dari browser diabaikan) dan menolak data salah (422), menu tidak ada (404), JSON rusak (400).
- **Admin**: tambah menu, ubah harga, sembunyikan, dan hapus berjalan; perubahan terlihat di katalog (paling lama sekitar 1 menit karena cache), Dee Bot, dan perhitungan pesan WhatsApp. Akses tanpa login ditolak 401.
- **Chatbot**: intent benar 12 dari 12; jawaban LLM untuk menu, harga, dan ketentuan sesuai katalog dan kini mengarahkan ke tombol "Kirim ke WhatsApp" yang benar; pertanyaan pengantaran ke Kota Wisata yang sempat ditolak setelah PR #24 kembali dijawab setelah PR #26 (BUG-02); di luar konteks ditolak sopan; rekomendasi dan pesanan lewat chat bisa masuk keranjang; keluhan diarahkan ke WhatsApp.
- **Model yang di-deploy**: pada data uji (split 80/20, seed 42, 166 kalimat) accuracy **0,952** dan macro-F1 **0,950**. Data uji masih sintetis.
- **Kegagalan layanan**: LLM gagal → jawaban cadangan (HTTP 200, `degraded: true`); ml-service mati → 503 dengan pesan jelas. Teramati di produksi 17 Des dan dikonfirmasi ulang lewat test otomatis. ml-service di paket gratis Render memang tidur saat tidak dipakai, jadi pengujian dilakukan saat layanan menyala.
- **Data**: `intents.csv` bersih (700 baris, 7 × 100, tanpa kosong/duplikat/label salah); harga `menus_clean.csv` (rujukan DS) cocok dengan katalog; aplikasi memakai `seed.sql` sebagai sumber data menu. Notebook wrangling DS (`notebooks/wrangling_and_visualization.ipynb`, diunggah 18 Des) dijalankan ulang dari awal: data transaksi 151 → 131 baris, 15/15 aturan validasi lulus, dan hasilnya identik dengan `data/processed/transaksi_dummy_2025_cleaned.csv`.
- **Test otomatis** (main `5118b3f`): backend 102/102, frontend 43/43, ml-service 173/173. Satu test usang yang dulu gagal (masih mengharapkan pembulatan kelipatan 5) sudah diperbarui AE di PR #23.

## Bug dan temuan

| ID | Ringkasan | Pemilik | Status |
|---|---|---|---|
| BUG-01 | Error nama/nomor WhatsApp tidak tampil setelah kolom diketik (TC-06) | FS | Selesai: diperbaiki di PR #22, uji ulang lulus |
| BUG-02 | Pertanyaan "bisa diantar ke kota wisata cibubur?" ditolak sebagai di luar konteks sejak guardrail PR #24 (TC-16) | AE | Selesai: diperbaiki di PR #26, uji ulang lulus |
| TEMUAN-01 | Gemini sempat tidak tersedia (17 Des, pulih 18 Des); jawaban LLM menyebut tombol "Pesan via WhatsApp" yang tidak ada | AE | Selesai: prompt v2 di PR #23, uji ulang lulus |
| TEMUAN-02 | Perubahan menu baru terlihat di katalog paling lama sekitar 1 menit (cache 60 detik) | FS | Diterima |

## Catatan

- Data uji memakai nama dan nomor fiktif. Menu uji ("Menu Uji QA") dan sesi chat yang dibuat selama pengujian dihapus setelahnya. Kredensial admin tidak dicantumkan di dokumen ini.
- Uji rate limit (20 request/menit/IP) tidak dibanjiri di produksi; perilakunya dicakup unit test backend.
- Screenshot kondisi gagal TC-06 dan kegagalan layanan 17 Des tertimpa saat uji ulang; riwayatnya dicatat di kolom hasil aktual pada sheet.
