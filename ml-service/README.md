# Layanan AI Dee Kitchen

Folder ini menjadi layanan FastAPI internal untuk klasifikasi intent dan orkestrasi jawaban Dee Bot. Browser hanya berbicara ke Express. FastAPI bersifat stateless dan tidak menyimpan sesi atau pesan.

## Tanggung jawab layanan

1. Memprediksi intent pesan pelanggan memakai classifier yang dilatih tim Data Science.
2. Mengarahkan intent ke jawaban template, aturan rekomendasi, atau LLM.
3. Menghasilkan fallback aman jika LLM gagal atau melewati batas waktu.
4. Menyediakan endpoint health untuk memeriksa kesiapan classifier.

Express menangani autentikasi internal, sesi chat, pembacaan konteks menu, pemuatan history, rate limit publik, serta penyimpanan pesan. Kontrak lengkap tersedia di [`../docs/api/kontrak-api-chat.md`](../docs/api/kontrak-api-chat.md).

## Intent yang diklasifikasikan

| Label | Maksud |
|---|---|
| `sapaan` | Sapaan atau pembuka percakapan. |
| `tanya_menu` | Pertanyaan katalog, pilihan paket, komposisi, dan harga. |
| `info_pemesanan` | PO, minimum order, waktu persiapan, pengambilan, dan pengantaran. |
| `pemesanan` | Pelanggan bermaksud mulai membuat pesanan. |
| `keluhan` | Keluhan atau masalah pelanggan yang perlu perhatian pemilik. |
| `rekomendasi` | Meminta pilihan menu berdasarkan jumlah tamu, acara, atau budget. |
| `di_luar_konteks` | Pesan di luar layanan Dee Kitchen. |

Label lama `menu`, `harga`, `minimal_order`, dan `pengantaran` tidak dipakai lagi sebagai kelas terpisah. Topiknya masuk ke `tanya_menu` atau `info_pemesanan`.

## Aturan respons

- `sapaan` dan `di_luar_konteks` memakai template. Pertanyaan di luar konteks tidak diteruskan ke LLM.
- `tanya_menu` dan `info_pemesanan` dapat memakai LLM dengan menu dan aturan yang disediakan Express sebagai satu-satunya sumber fakta.
- `pemesanan` menghasilkan action `open_order_form`; `keluhan` menghasilkan action `contact_owner`.
- `rekomendasi` memakai kode deterministik untuk memilih menu dan menghitung harga. Angka tidak boleh dihasilkan bebas oleh LLM.
- Confidence di bawah `0.6` adalah ambang awal untuk jawaban LLM ber-guardrail atau klarifikasi. Tim perlu meninjau ambang memakai validation set.
- Timeout LLM sekitar 10 detik atau kegagalan provider menghasilkan fallback aman, `route: fallback`, `degraded: true`, dan jawaban sukses.
- Classifier yang tidak siap atau FastAPI yang tidak dapat dihubungi menghasilkan 503 dari API publik.

## Endpoint yang direncanakan

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| `POST` | `/v1/chat` | Internal, `X-Internal-Key` | Klasifikasi dan susun jawaban dari pesan, history, serta konteks menu. Tidak menerima atau menyimpan session ID. |
| `POST` | `/v1/intent` | Internal, `X-Internal-Key` | Prediksi intent dan skor kelas untuk evaluasi/integrasi. |
| `GET` | `/health` | Pemeriksaan layanan | Status service dan kesiapan model. |

Semua endpoint menerima JSON. FastAPI memetakan error validasi Pydantic 422 menjadi 400 sesuai draf kontrak internal. Express menerjemahkan error ke kode uppercase API publik.

## Rencana data dan evaluasi model

- Dataset utama: `../data/processed/intents.csv`, dengan label sesuai tujuh intent di atas.
- Sumber data ditandai per baris sebagai sintetis, publik, atau primer; sumber primer hanya dipakai jika memang dikumpulkan/ditinjau tim dan tidak memuat identitas pelanggan.
- Target awal sekitar 100 contoh per intent adalah heuristik untuk memulai, bukan jaminan kualitas. Usahakan seimbang dan bervariasi, termasuk bahasa informal dan typo yang wajar.
- Hapus duplikat persis dan near-duplicate sebelum pembagian data agar contoh serupa tidak bocor dari train ke test.
- Gunakan split stratified 80/20 dan seed tetap. Bandingkan sekurangnya TF-IDF + Logistic Regression dan TF-IDF + Linear SVM memakai accuracy serta macro F1; laporkan confusion matrix dan skor per kelas.
- Pilih model berdasarkan hasil validasi, performa kelas minoritas, ukuran artefak, dan kemampuan deployment. IndoBERT hanya dipertimbangkan jika sumber daya hosting mendukung.
- Jangan memakai percakapan pelanggan mentah tanpa persetujuan dan proses anonimisasi yang disepakati.

## Environment

Layanan membutuhkan nilai `INTERNAL_API_KEY` yang sama dengan backend. Salin `.env.example` untuk menyiapkan environment lokal, lalu isi key provider/model LLM dan timeout di lingkungan FastAPI. Jangan menaruh credential dalam source control.

## Status

README ini mendokumentasikan rancangan. Aplikasi FastAPI, model terlatih, requirements, dan endpoint belum tersedia di scaffold saat ini. Jangan menjalankan contoh endpoint sebelum implementasi dibuat.
