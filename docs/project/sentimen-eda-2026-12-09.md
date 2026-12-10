# EDA dataset sentimen SmSA (9 Des 2026)

Skrip: `ml-service/training/eda_sentiment.py`. Angka lengkap: `data/processed/smsa_eda.json`. Sumber dan lisensi data: `data/raw/smsa/README.md`.

## Ringkasan angka

| Split | Baris | Positif | Netral | Negatif | Teks berkata kunci makanan* |
|---|---|---|---|---|---|
| train | 11.000 | 58,3% | 10,4% | 31,2% | 56,3% |
| valid | 1.260 | 58,3% | 10,4% | 31,3% | 55,0% |
| test | 500 | 41,6% | 17,6% | 40,8% | 28,0% |

\* Perkiraan kasar dengan daftar kata (makan, menu, rasa, enak, porsi, warung, harga, pelayanan, dll.), bukan label resmi.

Panjang teks (median kata): positif 38, negatif 19, netral 12.

Kualitas: label di luar tiga kelas 0, teks kosong 0, teks sama dengan label berbeda 0. Duplikat persis di train 67 baris. Teks yang sama muncul di train dan valid 14. Train dan test tidak tumpang tindih.

## Temuan dan keputusan untuk tiket 2

1. **Kelas tidak seimbang.** Netral hanya 10% di train. Metrik utama macro-F1 (akurasi menyesatkan), dan dicoba `class_weight="balanced"`.
2. **Distribusi test berbeda dari train.** Test lebih seimbang (41/18/41) dan isinya lebih banyak di luar makanan (berita, provider, hotel, lalu lintas). Skor test SmSA mengukur sentimen umum, bukan khusus kuliner. Ditulis apa adanya di README.
3. **Panjang teks berkorelasi dengan label.** Positif cenderung panjang, netral pendek. Model bisa memakai panjang sebagai jalan pintas; dicek lewat contoh salah prediksi.
4. **Subset makanan di train sangat positif** (5.336 positif, 804 negatif, 54 netral). Sejalan dengan dugaan bahwa ulasan Dee Kitchen juga akan dominan positif.
5. **Pembersihan sebelum latih:** buang 67 duplikat di train dan 14 baris train yang juga ada di valid. Test resmi tidak diubah supaya angka bisa dibandingkan dengan benchmark.
6. **Split:** pakai split resmi (train untuk latih dan cross-validation, valid untuk tuning, test sekali di akhir).

## Belum dikerjakan

- Ulasan Dee Kitchen untuk *case study* belum dikumpulkan (manual oleh tim, tanpa nama pengulas).
- Notebook EDA belum dibuat: `nbformat`/Jupyter belum terpasang di `.venv`.
