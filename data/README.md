# Dataset Dee Kitchen

Folder `raw/` menyimpan sumber data mentah yang disetujui untuk dipakai tim. Folder `processed/` berisi data yang telah dibersihkan dan siap untuk evaluasi atau pemodelan. Jangan commit data rahasia, credential, atau data pribadi pelanggan.

## Pembagian kerja

Sesuai project plan, DS mengerjakan data wrangling di `notebooks/` dan menyerahkan data bersih ke `processed/`:

| File | Pemakai | Kegunaan |
|---|---|---|
| `processed/intents.csv` | AE | Bahan preprocessing, pelatihan, dan perbandingan model classifier di `ml-service/training/`. |
| `processed/menus_clean.csv` | Semua tim (rujukan) | Data menu dari pemilik yang sudah dibersihkan, untuk analisis dan rujukan. **Bukan sumber data aplikasi**: aplikasi memakai `backend/supabase/seed.sql` (format database: `slug`, kategori, harga integer, minimum) dan perubahan berikutnya lewat halaman admin. Harga kedua file dicocokkan saat pengujian. |
| `raw/transaksi_dummy_2025.csv` | DS | Data transaksi mentah (sintetis) yang sengaja dibuat kotor untuk latihan wrangling. |
| `processed/transaksi_dummy_2025_cleaned.csv` | DS, AE | Data transaksi bersih hasil notebook; dipakai untuk analisis pertanyaan bisnis dan pemetaan jenis acara ke menu pada rekomendasi Dee Bot. |

Proses wrangling, kamus data transaksi, analisis pertanyaan bisnis, dan keterbatasan data ada di [`notebooks/wrangling_and_visualization.ipynb`](../notebooks/wrangling_and_visualization.ipynb). Ringkasan hasil untuk pembaca non-teknis ada di [`result.pdf`](result.pdf).

## Dataset intent chatbot

Target file hasil olah adalah `processed/intents.csv` dengan kolom:

| Kolom | Isi |
|---|---|
| `id` | ID baris yang unik. |
| `text` | Satu contoh pesan, tanpa informasi identitas pribadi. |
| `intent` | Salah satu dari tujuh label: `sapaan`, `tanya_menu`, `info_pemesanan`, `pemesanan`, `keluhan`, `rekomendasi`, `di_luar_konteks`. |
| `source` | `sintetis`, `publik`, atau `primer`; jelaskan asal dan izin sumber pada dokumentasi dataset. |
| `created_by` | Kontributor atau proses pembuat baris. |

Contoh header:

```csv
id,text,intent,source,created_by
1,"Bisa pesan nasi box buat Jumat?",pemesanan,sintetis,tim
```

Jangan memasukkan chat pribadi pelanggan secara mentah. Data primer hanya boleh berupa contoh yang dibuat atau dikumpulkan dengan izin dan sudah dibersihkan dari identitas. Jika memakai sumber publik, catat tautan/sumber dan batas penggunaannya.

## Pedoman pengolahan dan evaluasi

- Buat label yang saling jelas; jangan mencampur pertanyaan menu dengan permintaan mulai memesan.
- Target awal sekitar 100 contoh per label merupakan heuristik. Utamakan contoh bermutu, seimbang, serta bervariasi dalam kata informal dan typo.
- Cek nilai kosong, label di luar daftar, duplikat persis, dan near-duplicate.
- Dedup sebelum split untuk mencegah kalimat serupa masuk ke train dan test.
- Gunakan split stratified 80/20 dengan seed tetap. Catat transformasi dan versi dataset.
- Simpan metode penilaian, metrik, dan keputusan model di README ML-service; tandai keterbatasan sampel kecil.

## Status

Status per 18 Desember 2026:

| File | Isi | Catatan |
|---|---|---|
| `processed/intents.csv` | 700 baris, 7 intent × 100 | Sintetis, dibuat tim DS. Tanpa nilai kosong, duplikat, atau label tidak valid. |
| `processed/menus_clean.csv` | 9 menu (nama, harga, kategori, keterangan) | Harga ditulis sebagai teks (`Rp 25.000`); kesembilan harga sama dengan katalog. |
| `raw/transaksi_dummy_2025.csv` | 151 baris, 12 kolom | Sintetis, berdasarkan gambaran pemilik; bukan penjualan nyata. |
| `processed/transaksi_dummy_2025_cleaned.csv` | 131 baris, 15 kolom | Hasil notebook; 15 aturan validasi lulus dan hasil jalan ulang identik (uji TC-29). |

Semua data transaksi dan intent bersifat sintetis, sehingga temuan analisis bersifat ilustratif dan tidak boleh dibaca sebagai fakta bisnis Dee Kitchen.
