# Dataset Dee Kitchen

Folder `raw/` menyimpan sumber data mentah yang disetujui untuk dipakai tim. Folder `processed/` berisi data yang telah dibersihkan dan siap untuk evaluasi atau pemodelan. Jangan commit data rahasia, credential, atau data pribadi pelanggan.

## Pembagian kerja

Sesuai project plan, DS mengerjakan data wrangling di `notebooks/` dan menyerahkan data bersih ke `processed/`:

| File | Penerima | Kegunaan |
|---|---|---|
| `processed/intents.csv` | AE | Bahan preprocessing, pelatihan, dan perbandingan model classifier di `ml-service/training/`. |
| `processed/menus_clean.csv` | FS | Sumber data menu. Setelah diserahkan, `backend/supabase/seed.sql` diperbarui dari file ini. |

Kamus data (kolom, sumber, cara pembuatan, keterbatasan) ditulis di `DATA_CARD.md`. DS juga menjawab pertanyaan bisnis melalui analisis di `notebooks/`.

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

Saat ini folder masih scaffold. Belum ada `intents.csv`, `menus_clean.csv`, `DATA_CARD.md`, atau hasil analisis.
