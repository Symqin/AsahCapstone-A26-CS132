# Perbandingan model analisis sentimen (9 Des 2026)

Skrip: `ml-service/training/train_sentiment.py`. Metrik lengkap: `ml-service/models/sentiment_metrics.json`. Model terpilih: `ml-service/models/sentiment_clf.joblib` (4,2 MB, tidak di-commit karena `models/*.joblib` ada di `.gitignore`). EDA: `docs/project/sentimen-eda-2026-12-09.md`.

## Setup

- Data: SmSA (IndoNLU), split resmi. Train dibersihkan 11.000 → 10.919 (67 duplikat, 14 teks yang juga ada di valid).
- Fitur sama untuk semua model: TF-IDF word 1–2 gram + char 2–5 gram (`min_df=2`, `sublinear_tf`).
- Tuning di valid resmi (macro-F1). Kestabilan dengan 5-fold CV di train. Model akhir dilatih di train+valid, lalu diuji **sekali** di test resmi.
- Seed 42. scikit-learn 1.9.1. Waktu total sekitar 5 menit di laptop.

## Hasil

| Model | Parameter terbaik | Valid macro-F1 | CV macro-F1 (5-fold) | Test macro-F1 | Test akurasi | Test subset makanan* (n=140) |
|---|---|---|---|---|---|---|
| TF-IDF + ComplementNB | alpha=0.1 | 0,8088 | 0,8021 ± 0,0084 | 0,6179 | 0,664 | 0,6941 |
| **TF-IDF + LogisticRegression** | C=20, class_weight=balanced | **0,8597** | 0,8589 ± 0,0077 | 0,7592 | 0,798 | 0,7838 |
| TF-IDF + LinearSVC | C=0.5, class_weight=balanced | 0,8577 | 0,8595 ± 0,0096 | 0,7676 | 0,808 | 0,7726 |
| Pembanding: panjang teks saja | – | – | – | 0,3416 | – | – |

\* Teks test yang memuat kata kunci makanan (perkiraan kasar, bukan label resmi).

F1 per kelas model terpilih di test: positif 0,826, netral 0,615, negatif 0,837.

Confusion matrix LogReg di test (baris = asli, kolom = prediksi):

| | positif | netral | negatif |
|---|---|---|---|
| positif | 154 | 15 | 39 |
| netral | 9 | 48 | 31 |
| negatif | 2 | 5 | 197 |

## Keputusan: LogisticRegression

- Dipilih dengan aturan yang ditetapkan sebelum melihat test: macro-F1 valid tertinggi.
- LogReg dan LinearSVC praktis seri (selisih valid 0,002, CV 0,0006, test 0,008, semuanya di dalam simpangan CV). Jadi pemilihan bukan soal skor.
- LogReg memberi probabilitas asli, dibutuhkan API untuk `confidence`. LinearSVC butuh kalibrasi tambahan. Sama dengan pilihan di classifier intent, jadi satu pola untuk dua model.
- ComplementNB kalah jelas (−0,05 valid, −0,14 test). Tetap dicantumkan sebagai baseline.
- `class_weight="balanced"` sedikit membantu LogReg dan LinearSVC karena kelas netral cuma 10%.

## Catatan jujur untuk README

1. **Skor test jauh di bawah valid** (0,86 → 0,76). Penyebabnya distribusi test berbeda: lebih seimbang dan isinya lebih banyak di luar makanan (berita, politik, provider, maskapai). Angka 0,76 adalah angka yang dilaporkan, bukan 0,86.
2. **Kesalahan terbesar: positif dan netral ditebak negatif** (39 dan 31 kasus). Netral tetap kelas terlemah (F1 0,615).
3. **Panjang teks bukan jalan pintas utama.** Model yang hanya melihat panjang teks dapat 0,34, jauh di bawah 0,76. Jadi model memang membaca isi.
4. **Coba manual kalimat bergaya catering** (8 kalimat buatan tim, ilustrasi saja, bukan evaluasi): pujian dan keluhan jelas tertebak benar. Yang meleset: "harganya agak mahal tapi rasanya sepadan" → negatif (0,93), dan pesan pemesanan biasa → negatif dengan confidence rendah (0,44). Model tiga kelas tidak bisa menangkap ulasan campuran.
5. **Dee Kitchen belum diuji** karena ulasannya belum dikumpulkan.

## Implikasi untuk tiket 3 (API)

- Teks harus dinormalisasi sebelum prediksi (huruf kecil, tanda baca dipisah spasi), sama seperti fungsi `normalize()` di skrip latih. Fungsi ini perlu dipindah ke `app/` supaya dipakai bersama.
- Usul: confidence di bawah 0,6 dilaporkan sebagai "tidak yakin", tidak dipaksa jadi label.
