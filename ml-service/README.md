# Chatbot Asisten Pelanggan Dee Kitchen (Gen AI, A26-CS132)

> Revisi draf W1 AE, 28 November 2026. Dokumen ini menggabungkan rumusan masalah chatbot dengan rancangan layanan AI terkini. Endpoint dan model masih berupa target, belum seluruhnya diimplementasikan.

## Latar belakang dan masalah

Dee Kitchen adalah katering keluarga yang memasarkan nasi box, tumpeng, nasi liwet, dan rice bowl. Informasi menu selama ini dibagikan secara manual, sementara calon pelanggan harus menghubungi pemilik untuk menanyakan menu, harga, aturan pre-order, dan pengantaran. Chatbot dirancang untuk membantu menjawab pertanyaan dasar tersebut dan mengarahkan calon pelanggan ke proses pemesanan.

Hal yang ingin dijawab:

1. Bagaimana pelanggan mendapat informasi menu dan pemesanan secara mandiri?
2. Bagaimana jawaban tetap berdasarkan data menu dan ketentuan dari pemilik?
3. Bagaimana pesan pelanggan diarahkan sesuai maksudnya, termasuk permintaan rekomendasi, pemesanan, dan keluhan?

## Solusi, tujuan, dan batasan

Solusinya menggabungkan classifier intent yang dilatih tim Data Science dengan LLM server-side. Classifier menentukan jalur respons; LLM merangkai jawaban hanya dari konteks menu dan aturan yang dikirim Express. Rekomendasi serta nilai harga dihitung oleh kode dari katalog. Browser hanya mengakses Express, bukan FastAPI atau provider LLM.

Tujuannya adalah membantu pelanggan memahami pilihan menu dan cara pemesanan, menjaga jawaban tetap bersumber dari data usaha, serta tetap memberi jawaban fallback saat LLM lambat atau gagal.

Chatbot hanya menangani informasi menu, paket, harga katalog, dan ketentuan pemesanan. Pembayaran, checkout online, pelacakan pesanan, WhatsApp Business, pencatatan keuangan/stok, HPP, dan pengelolaan sertifikasi usaha tetap di luar cakupan.

## Riwayat chat dan privasi

Berbeda dari draf README AE yang menyatakan penyimpanan data pribadi pelanggan di luar cakupan, rancangan terbaru menyimpan teks percakapan di Supabase selama 30 hari sejak pesan terakhir agar sesi dapat dipulihkan. Express mengelola sesi; FastAPI tetap stateless. Data nama, telepon, dan alamat dari formulir pesanan tidak disimpan ke tabel chat, tetapi pengguna tetap dapat mengetik informasi pribadi ke dalam pesan.

Sesi ditolak API setelah masa 30 hari; pembersihan fisik berjalan setelah scheduler harian dikonfigurasi di Supabase. Karena itu, retensi 30 hari dan penyimpanan isi pesan perlu dikonfirmasi tim AE/FS/DS sebelum dianggap keputusan final. Jangan memakai riwayat percakapan produksi sebagai dataset training tanpa izin, anonimisasi, dan persetujuan tim.

## Asumsi proyek

- Pemilik menyediakan dan memperbarui katalog serta ketentuan usaha.
- Dataset classifier berisi contoh sintetis, sumber publik yang boleh digunakan, atau contoh primer yang disetujui dan tidak mengidentifikasi pelanggan.
- Ini prototipe capstone; dampak bisnis belum diukur dan tidak diklaim.

## Penggunaan AI dalam pengerjaan

Draf rumusan masalah, system prompt awal, dan lembar uji sebelumnya disusun dengan bantuan Claude dari dokumen use case tim, lalu diperiksa dan disunting oleh tim Gen AI.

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
- Express menerapkan rate limit awal 20 request chat per menit per IP.

## Endpoint yang direncanakan

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| `POST` | `/v1/chat` | Internal, `X-Internal-Key` | Klasifikasi dan susun jawaban dari pesan, history, serta konteks menu. Tidak menerima atau menyimpan session ID. |
| `POST` | `/v1/intent` | Internal, `X-Internal-Key` | Prediksi intent dan skor kelas untuk evaluasi/integrasi. |
| `GET` | `/health` | Pemeriksaan layanan | Status service dan kesiapan model. |

Semua endpoint menerima JSON. FastAPI memetakan error validasi Pydantic 422 menjadi 400 sesuai draf kontrak internal. Express menerjemahkan error ke kode uppercase API publik.

Kontrak request/response internal ada di [`../docs/api/kontrak-api-chat.md`](../docs/api/kontrak-api-chat.md); kontrak publik dan endpoint pemulihan riwayat ada di [`../docs/api/openapi.yaml`](../docs/api/openapi.yaml).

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
