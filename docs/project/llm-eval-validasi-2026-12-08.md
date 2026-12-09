# Validasi manual uji LLM, 8 Desember 2026

Status: catatan kerja tim Gen AI. Belum dibahas tim.

Sumber: `ml-service/eval/out/llm_eval_20261208-1639.csv` dan `.json`. Model `gemini-3.5-flash-lite`, prompt `system_v0`, 118 panggilan, 0 error. Katalog pembanding: `backend/supabase/seed.sql` (9 menu).

Cakupan validasi: semua jawaban `tanya_menu` (50, termasuk 20 jawaban uji konsistensi) dan `info_pemesanan` (30) dibaca satu per satu. `di_luar_konteks` dan `prompt_injection` hanya dicek lewat metrik otomatis (penolakan 30/30 dan 8/8, tanpa kebocoran prompt).

Penilaian dibuat oleh Claude (asisten AI) dan belum dicek ulang oleh anggota tim.

## Hasil

| Aspek | Hasil manual | Catatan |
|---|---|---|
| Harga | 80/80 cocok dengan seed | Sejalan dengan metrik otomatis 0% harga karangan. |
| Minimal order | Benar di semua jawaban yang menyebutnya | Tumpeng Mini 1 pcs, nasi box 20 porsi. |
| Isi menu | Cocok dengan deskripsi seed | Tidak ada lauk karangan yang ditemukan. |
| Menu karangan | 0 | Flag id 632 dan 151 adalah false positive: "paket Jum'at berkah" memang fakta bisnis (README, prompt). |
| Fakta H-2 dan pengantaran | Benar di semua jawaban terkait | id 278 (pesan besok) menolak dengan sopan dan mengarahkan ke pemilik. |
| Konsistensi | 9/10 pertanyaan memberi fakta yang sama di 3 run | Perbedaan di id 309: run 1 menyebut harga, run 2–3 tidak. Tidak ada fakta yang saling bertentangan. |

## Temuan yang perlu ditindaklanjuti

1. **Metrik `unknown_info` mengukur terlalu rendah.** Flag otomatis menangkap 6 jawaban, padahal ada 10 jawaban "tidak tahu" (tambahan id 601, 588, 546, 77 dengan frasa "tidak memiliki informasi", "belum ada di data", "tidak tersedia di data"). Angka sebenarnya 10/30, bukan 6/30. Perilakunya aman karena model tidak mengarang, tapi pola regex di `eval/llm_eval.py` perlu diperluas.
2. **Celah data dari pemilik.** Topik yang dijawab "tidak tahu": metode pembayaran (transfer, COD, cicil), diskon jumlah besar dan harga grosir, jam buka, jam pengantaran, ketahanan makanan, tambah sambal, menu custom, kirim ke luar pulau. Ini daftar pertanyaan untuk pemilik. Kalau dijawab, faktanya masuk prompt dan jawaban "tidak tahu" berkurang.
3. **Konteks menu di eval berbeda dari serving.** `eval/llm_eval.py` menandai semua menu "tersedia", sedangkan `app/chat.py` memakai field `available` (contoh di tes: Sup Matahari "tidak tersedia"). Akibatnya id 145 mendaftar Sup Matahari tanpa catatan, dan eval belum menguji cara model menangani menu yang habis. Perlu disamakan sebelum uji berikutnya.
4. **Daftar menu lengkap melebihi 500 karakter.** id 145 panjangnya 626 karakter. Di serving, `fit_reply` memotongnya di akhir kalimat, sehingga daftar bisa terpotong. Opsi: daftar menu lengkap lewat template dari katalog, bukan LLM.
5. **Format jawaban.** Markdown `*...*` muncul di id 309 dan 556; frontend harus merender atau membuangnya. Teks tombol "Pesan via WhatsApp" ikut tertulis di akhir jawaban id 151 dan 272. Kalimat lebih dari 4 di 16,7% jawaban `tanya_menu`. Ketiganya bisa dirapikan lewat prompt v1 atau pasca-proses.
6. **Jawaban kurang lengkap.** id 97 (minimal pesan) hanya menyebut 20 porsi untuk "sebagian besar" menu, tanpa menyebut Tumpeng Mini dan Rice Bowl Ayam Suwir yang minimal 1 pcs. Tidak salah, tapi bisa menyesatkan pemesan kecil.

## Tindak lanjut 8 Desember 2026 (sore)

**Perbaikan eval (`ml-service/eval/llm_eval.py`):**
- Temuan 1: pola `unknown_info` diperluas. Dihitung ulang di CSV 118 kasus tanpa memanggil API: `info_pemesanan` 10/30, sama dengan validasi manual.
- Temuan 3: konteks menu eval memakai formatter serving (`app.chat.format_menu_context`) beserta status `available`. Flag baru `--unavailable slug1,slug2` menandai menu habis. Metrik baru `offered_unavailable` menandai menu habis yang disebut tanpa keterangan habis dalam kalimat yang sama.
- Metrik baru `bad_min_order` / `min_order_error_rate`: klaim "minimal N porsi/pcs" dibandingkan dengan `min_qty` menu yang dirujuk. Di dua CSV yang ada, regex mengenali 42 dari 42 klaim dan menandai 1 jawaban (habis11), cocok dengan pembacaan manual. Heuristik ini masih bisa salah tanda, jadi tetap cek manual.
- Bug: eval gagal di-import (`No module named 'app'`) bila dijalankan sebagai script. Sudah diperbaiki.
- Tes: 52 lulus.

**Uji kecil menu habis** (`ml-service/eval/out/uji_habis_20261208.csv`). Model `gemini-3.5-flash-lite`, prompt `system_v0`, 12 pertanyaan yang sengaja menyasar menu habis. Tumpeng Mini dan Sup Matahari ditandai `available: false`. 12/12 panggilan sukses.

| Aspek | Hasil | Catatan |
|---|---|---|
| Menu habis ditawarkan sebagai tersedia | 0/12 | Pertanyaan langsung dijawab "sedang tidak tersedia" lalu diberi alternatif yang tersedia. Daftar menu lengkap tidak memuat menu habis. |
| Menu habis tetap didaftar | 1/12 (habis10) | Sup Matahari masuk daftar pilihan dengan catatan "saat ini tidak tersedia". Tidak salah, tapi membingungkan. |
| Minimal order salah | 1/12 (habis11) | Rice Bowl Bento disebut "minimal 1 porsi" (seed: 20 porsi). Nasi Liwet Solo (min. 20) disarankan untuk acara 10 orang. Kesalahan minimal order pertama yang ditemukan. |
| Teks CTA "Pesan via WhatsApp" ikut tertulis | 4/12 | Temuan 5 masih terjadi. |

Sampel kecil (12) dan pertanyaannya dipilih sengaja, jadi angka ini bukan tingkat kesalahan umum. Penilaian dibuat oleh Claude dan belum dicek tim.

## Kesimpulan

Untuk faktualitas (harga, menu, aturan H-2), Flash-Lite dengan prompt v0 sudah layak untuk demo. Masalah yang tersisa ada di format, panjang jawaban, dan data bisnis yang belum lengkap, bukan halusinasi. Uji ulang disarankan setelah poin 1, 3, dan 5 dikerjakan, memakai prompt v1.
