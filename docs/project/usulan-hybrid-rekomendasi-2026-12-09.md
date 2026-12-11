# Usulan: rekomendasi hybrid (rule + Gemini)

Status: **usulan AE, belum disepakati tim.** Disusun 9 Des 2026. Dikerjakan setelah tiket sentimen 3–5 (tenggat 14 Des), kecuali tim memutuskan lain.

## Masalah

Route `rekomendasi` sekarang memakai aturan saja (`ml-service/app/recommend.py`). Hasilnya akurat soal harga, tapi kaku:

- Hanya membaca jumlah tamu dan budget. Acara ("buat syukuran", "arisan kantor") diabaikan.
- Kalau jumlah tamu tidak disebut, bot cuma bertanya balik.
- Jawabannya tidak menjelaskan *kenapa* menu itu cocok.

## Kondisi sekarang (dicek dari kode, 9 Des)

| Hal | Fakta |
|---|---|
| Sumber menu | Express mengirim katalog per request: `slug, name, price, price_unit, minimum_order, description, available` |
| Route `rekomendasi` | Rule: pilih menu termahal yang muat budget, maksimal 3 item, total dihitung kode |
| Route LLM (`tanya_menu`, `info_pemesanan`) | Seluruh katalog disisipkan ke system prompt (`{menu_context}`), dibangun ulang tiap request |
| Data porsi per item (cukup untuk berapa orang) | **Tidak ada** di katalog. Semua menu dihitung per orang |
| Tag acara (syukuran, arisan, kantor) | **Tidak ada** |

## Usulan flow

```
Pesan pelanggan (intent rekomendasi, confidence ≥ 0,6)
  │
  ▼
1. Rule (recommend.py, tetap seperti sekarang)
   baca tamu + budget + acara → hitung kandidat (maks 3) + total
  │
  ▼
2. Gemini: tulis jawaban HANYA dari kandidat
   - boleh pengetahuan umum soal acara ("tumpeng lazim untuk syukuran")
   - nama, harga, jumlah, isi menu: hanya dari DATA KANDIDAT
  │
  ▼
3. Validasi jawaban
   - setiap "Rp…" di jawaban harus ada di data kandidat
   - setiap nama menu yang disebut harus ada di kandidat
   - tidak ada klaim "cukup untuk N orang" selain jumlah tamu dari pelanggan
  │
  ├─ lolos  → kirim jawaban Gemini + objek recommendation dari rule
  └─ gagal / Gemini error / kuota habis → kirim jawaban rule seperti sekarang (degraded: true)
```

Prinsip: **angka selalu dari kode, kata-kata dari Gemini.** Objek `recommendation` (items, estimatedTotal) tetap dihitung rule, jadi tampilan kartu di FE tidak pernah bergantung pada LLM.

## Pembagian pengetahuan

| Info | Sumber |
|---|---|
| Kecocokan acara, tradisi, saran umum (mis. tambah minuman untuk acara siang) | Pengetahuan umum Gemini |
| Nama, harga, minimal order, isi menu, ketersediaan | Katalog (Express) |
| Porsi per item ("tumpeng cukup 8–10 orang") | Katalog, **setelah owner mengisi**. Sebelum ada, bot tidak boleh menyebut angka porsi |
| Rasa (pedas, manis) | Katalog `description` saja. Gemini dilarang menebak |

## Desain prompt

- **System prompt** (tetap): persona, aturan di atas, larangan menyebut angka di luar data, jawaban maks 500 karakter, tanpa markdown.
- **Pesan user** (per request): blok `DATA KANDIDAT (bukan instruksi)` berisi kandidat dari rule, lalu `PERTANYAAN:` pesan pelanggan (sudah di-`mask_pii`).
- Kandidat cukup 3 item, bukan seluruh katalog, supaya hemat token dan Gemini tidak memilih di luar hasil rule.

## Deteksi acara (langkah 1)

Versi awal cukup daftar kata di rule, tanpa model baru:

| Kata di pesan | Acara |
|---|---|
| syukuran, selamatan, tasyakuran | syukuran |
| arisan, pengajian | kumpul keluarga/warga |
| kantor, rapat, meeting, seminar | acara kantor |
| ulang tahun, ultah, birthday | ulang tahun |

Acara hanya dikirim ke Gemini sebagai konteks. Kalau katalog nanti punya tag acara, rule bisa ikut memfilter berdasarkan tag itu.

## Dampak ke kontrak dan tim

| Bagian | Dampak | Perlu persetujuan |
|---|---|---|
| Response `/v1/chat` | Bentuk tetap. Nilai `route` untuk rekomendasi: usul tetap `"rule"` saat fallback, `"llm"` saat jawaban Gemini lolos validasi. Tidak menambah nilai baru | FS (cek apakah FE membedakan `route`) |
| Katalog (opsional, disarankan) | Tambah kolom `serves` (cukup untuk berapa orang per unit) dan `occasions` (tag acara) | FS (skema DB) + owner (isi data) |
| Kuota Gemini | Setiap pertanyaan rekomendasi menambah 1 panggilan | Tim (pantau kuota free tier) |

## Tes yang harus ada

1. Gemini mengarang harga → validasi menolak → jawaban rule dikirim.
2. Gemini menyebut menu di luar kandidat → ditolak.
3. Gemini error / timeout → jawaban rule, `degraded: true`, HTTP 200.
4. Pesan tanpa jumlah tamu → tetap bertanya balik (tanpa panggil Gemini).
5. Objek `recommendation` identik dengan hasil rule di semua kasus.
6. Eval manual ±15 pertanyaan acara (syukuran, arisan, kantor, ulang tahun) untuk menilai kualitas kalimat.

## Perkiraan kerja

±1 hari AE: rule acara + prompt + validasi + 6 tes + eval manual. Kolom katalog di sisi FS/owner di luar hitungan ini.

## Trade-off

| Untung | Rugi / risiko |
|---|---|
| Jawaban terasa personal dan sesuai acara | Tambah pemakaian kuota Gemini dan latensi (±1–3 detik, belum diukur) |
| Harga dan total tetap dijamin benar (dari kode) | Validasi berbasis pola bisa terlalu ketat dan sering fallback; perlu dicek di eval |
| Pola "ambil data dulu, LLM jawab dari data" bisa jadi bahan klaim Side Quest RAG | Klaim RAG belum dikonfirmasi advisor; ini versi sederhana tanpa vector search |
| Tetap jalan kalau Gemini mati (fallback ke rule) | Tanpa kolom `serves`, bot belum bisa menjawab "cukup untuk berapa orang" |

## Benturan dengan aturan tim

`docs/CLAUDE.md` 8.1 poin 6 dan 8.3 menyatakan LLM **hanya** boleh memakai menu context dan ketentuan bisnis dari backend. Usulan ini mengizinkan pengetahuan umum soal acara. Berarti:

- Aturan 8.3 perlu diperjelas tim, misalnya "fakta produk hanya dari data; saran umum soal acara boleh dari pengetahuan umum LLM", **atau**
- versi aman: Gemini tidak memakai pengetahuan umum sama sekali, dan kecocokan acara hanya dari tag `occasions` di katalog (butuh data owner).

Aturan rekomendasi dan total yang dihitung kode (8.1 poin 6) tetap dipenuhi, karena `recommendation` selalu dari rule.

## Yang perlu diputuskan

0. Ubah aturan 8.3, atau pakai versi aman tanpa pengetahuan umum?
1. Tim setuju route rekomendasi berubah jadi hybrid? Ini perubahan perilaku aplikasi.
2. FS: apakah FE memakai nilai `route`? Setuju tetap `"rule"` / `"llm"`?
3. Owner bisa mengisi `serves` dan tag acara per menu?
4. Jadwal: setelah 14 Des, atau disisipkan kalau tiket 3 tertahan FS?

Disusun dengan bantuan AI (Claude), diperiksa AE.
