# Kontrak API – Dee Kitchen (A26-CS132)

Dokumen ini merangkum spesifikasi [`openapi.yaml`](openapi.yaml), OpenAPI 3.1 versi 1.2.0. Jika ada perbedaan, `openapi.yaml` adalah sumber kebenaran.

> **Status dokumen:** ini adalah kontrak target yang disepakati untuk API, bukan bukti bahwa semua endpoint sudah berjalan. Backend dapat membaca katalog dari Supabase setelah environment dan tabel `menus` dikonfigurasi; health tetap merespons walau database belum terhubung. Endpoint pesanan dan chat masih berupa scaffold dan belum memenuhi kontrak ini. Admin juga merupakan fitur tambahan.

## Konvensi umum

- Base URL lokal: `http://localhost:3000`; production: `https://<apiHost>`.
- Semua endpoint memakai prefix `/api/v1` dan bertukar data JSON.
- Nama properti JSON memakai `camelCase`. Data sukses umumnya berada di dalam properti `data`.
- Menu dikenali dengan `slug` yang unik dan permanen.
- Harga dan nilai uang berupa bilangan bulat rupiah. Harga pesanan dihitung ulang di server dari tabel `menus`.
- Tanggal menggunakan `YYYY-MM-DD`, jam `HH:mm` menurut WIB, dan timestamp ISO 8601 dengan offset.
- Data identitas pemesan dari formulir tidak disimpan oleh endpoint pesanan. Percakapan chat hanya dapat dilanjutkan dan dipulihkan selama **24 jam sejak pesan terakhir**; setelah itu pelanggan memulai sesi baru. Baris chat tetap tersimpan di database sampai 30 hari sejak pesan terakhir (retensi untuk evaluasi), lalu dihapus oleh jadwal pg_cron `dk-cleanup-chat-harian` (03.00 WIB, `backend/supabase/cron.sql`).
- Endpoint publik tidak memerlukan autentikasi. Endpoint Admin adalah fitur tambahan dan memakai `Authorization: Bearer <token>`.

### Cara membaca kontrak

- **Path** adalah alamat endpoint; `{slug}` merupakan bagian alamat yang harus diganti dengan slug menu, misalnya `/api/v1/menus/nasi-liwet-solo`.
- **Request** adalah data yang dikirim klien. Body JSON wajib dikirim dengan `Content-Type: application/json`.
- **Response** adalah data yang dijanjikan server. Response sukses katalog, pesanan, chat, dan admin dibungkus di properti `data`; error dibungkus di `error`.
- **Wajib** berarti properti harus ada. Properti opsional boleh dihilangkan. Nilai `null` berbeda dari properti yang tidak dikirim.
- Kode HTTP menjelaskan hasil umum request; `error.code` memberi kode yang dapat ditangani antarmuka. Contohnya `422` dengan `VALIDATION_ERROR` berarti isi request perlu diperbaiki.
- Contoh pada dokumen menjelaskan bentuk payload. Nama, nomor, harga, tanggal, dan domain contoh bukan kredensial atau data operasional.

## Endpoint

| Method | Path | Keterangan |
|---|---|---|
| `GET` | `/api/v1/health` | Status backend, database, dan ml-service. |
| `GET` | `/api/v1/menus` | Daftar menu, dapat difilter berdasarkan kategori dan ketersediaan. |
| `GET` | `/api/v1/menus/{slug}` | Detail menu. |
| `POST` | `/api/v1/orders/whatsapp-link` | Validasi pesanan dan buat tautan WhatsApp. Pesanan tidak disimpan dan pembayaran tidak diproses. |
| `POST` | `/api/v1/chat` | Kirim pesan ke Dee Bot; pesan dan jawaban disimpan dalam sesi. |
| `GET` | `/api/v1/chat/{sessionId}/messages` | Pulihkan riwayat sesi chat yang masih aktif (≤24 jam sejak pesan terakhir). |
| `POST` | `/api/v1/admin/session` | Login pemilik (fitur tambahan). |
| `POST` | `/api/v1/menus` | Tambah menu (fitur tambahan). |
| `PATCH` | `/api/v1/menus/{slug}` | Ubah sebagian data menu (fitur tambahan). |
| `DELETE` | `/api/v1/menus/{slug}` | Hapus menu (fitur tambahan). Untuk menyembunyikan sementara, gunakan `PATCH` dengan `available: false`. |

### Ringkasan respons per endpoint

Kode sukses dan error berikut mengikuti `openapi.yaml`:

| Endpoint | Sukses | Error |
|---|---|---|
| `GET /api/v1/health` | `200` | — |
| `GET /api/v1/menus` | `200` | `400`, `429`, `500`, `503` |
| `POST /api/v1/menus` (admin) | `201` | `401`, `409`, `422`, `500` |
| `GET /api/v1/menus/{slug}` | `200` | `404`, `500`, `503` |
| `PATCH /api/v1/menus/{slug}` (admin) | `200` | `401`, `404`, `422`, `500` |
| `DELETE /api/v1/menus/{slug}` (admin) | `204` | `401`, `404`, `500` |
| `POST /api/v1/orders/whatsapp-link` | `200` | `400`, `404`, `409`, `422`, `429`, `500` |
| `POST /api/v1/chat` | `200` | `400`, `404`, `429`, `503` |
| `GET /api/v1/chat/{sessionId}/messages` | `200` | `400`, `404`, `429`, `503` |
| `POST /api/v1/admin/session` | `200` | `401`, `429`, `500` |

`400` berarti request atau query tidak valid; `401` berarti autentikasi admin gagal; `404` berarti menu tidak ditemukan; `409` berarti slug sudah dipakai atau menu tidak tersedia; `422` berarti nilai request gagal validasi; `429` berarti batas request tercapai; `500` berarti error backend; `503` berarti Supabase atau layanan AI yang wajib tersedia sedang tidak dapat digunakan.

## Health

`GET /api/v1/health` mengembalikan `200` ketika backend hidup. Jika ml-service tidak aktif, respons tetap `200`; katalog dan pemesanan tetap dapat berjalan.

```json
{
  "status": "ok",
  "db": "ok",
  "ml": "ok",
  "time": "2026-11-27T09:30:00+07:00"
}
```

`db` dan `ml` masing-masing bernilai `ok` atau `down`; `status` bernilai `ok`.

| Field | Wajib | Nilai / format | Arti |
|---|---|---|---|
| `status` | Ya | Enum `ok` | Proses backend hidup dan bisa menerima request. |
| `db` | Ya | `ok` atau `down` | Status koneksi database. |
| `ml` | Ya | `ok` atau `down` | Status layanan machine learning. |
| `time` | Ya | ISO 8601 date-time dengan offset | Waktu pemeriksaan; contoh memakai offset WIB `+07:00`. |

`200` hanya memastikan backend merespons. Nilai `db: down` atau `ml: down` menunjukkan dependensi itu belum siap; health tidak menyatakan bahwa semua fitur bisnis sudah bisa dipakai.

## Menu

### `GET /api/v1/menus`

Query opsional:

| Parameter | Nilai | Default | Keterangan |
|---|---|---|---|
| `category` | `box`, `tumpeng`, `liwet`, `bowl`, `lain` | Semua kategori | Filter kategori. Nilai lain menghasilkan `400 INVALID_CATEGORY`. |
| `available` | boolean | `true` | `false` menyertakan menu yang sedang tidak tersedia. |

Hasil diurutkan berdasarkan `sortOrder` dan dapat di-cache dengan `Cache-Control: public, max-age=60`.

Response sukses memiliki bentuk `{ "data": [<Menu>, ...], "meta": { "count": n } }`. `count` adalah jumlah elemen yang dikembalikan pada response tersebut. Kontrak ini belum menyediakan pagination.

```json
{
  "data": [
    {
      "slug": "nasi-liwet-solo",
      "name": "Paket Nasi Liwet Solo",
      "category": "liwet",
      "description": "Nasi liwet gurih untuk acara keluarga.",
      "price": 25000,
      "priceUnit": "porsi",
      "minimumOrder": 20,
      "leadTimeHours": null,
      "imageUrl": "https://example.com/nasi-liwet.jpg",
      "available": true,
      "isPopular": true,
      "sortOrder": 1,
      "updatedAt": "2026-11-27T09:30:00+07:00"
    }
  ],
  "meta": { "count": 1 }
}
```

### `GET /api/v1/menus/{slug}`

Mengembalikan `{ "data": <Menu> }`. Jika slug tidak ditemukan, respons `404 MENU_NOT_FOUND`.

### Skema `Menu`

| Field | Tipe | Ketentuan |
|---|---|---|
| `slug` | string | Wajib, unik/permanen, maksimal 60 karakter, format huruf kecil/angka dipisahkan tanda hubung. |
| `name` | string | Wajib. |
| `category` | string | Wajib: `box`, `tumpeng`, `liwet`, `bowl`, atau `lain`. |
| `description` | string | Wajib, maksimal 160 karakter. |
| `price` | integer | Wajib, harga per unit dalam rupiah; minimal 1. |
| `priceUnit` | string | Wajib: `porsi` atau `pcs`. |
| `minimumOrder` | integer | Wajib, minimal 1. |
| `leadTimeHours` | integer atau `null` | Waktu persiapan khusus; `null` berarti aturan umum H+2. |
| `imageUrl` | URL atau `null` | URL gambar menu. |
| `available` | boolean | Jika `false`, menu tidak bisa ditambahkan ke keranjang. |
| `isPopular` | boolean | Penanda menu favorit. |
| `sortOrder` | integer | Urutan tampil; angka kecil tampil lebih dulu. |
| `updatedAt` | timestamp | ISO 8601 dengan offset. |

Response `Menu` selalu mengirim field wajib pada tabel ini. `leadTimeHours` boleh bernilai `null` jika tidak ada waktu persiapan khusus; `imageUrl` juga boleh `null` jika foto belum tersedia.

Semua field yang ditandai wajib di schema harus tetap ada pada response, termasuk `imageUrl` meskipun nilainya `null`. `leadTimeHours` bersifat opsional pada schema dan, jika dikirim, boleh berupa angka atau `null`. Dalam contoh kontrak field ini disertakan agar klien mudah menangani bentuk data yang konsisten.

## Pesanan ke WhatsApp

### `POST /api/v1/orders/whatsapp-link`

Request:

```json
{
  "customerName": "Rina",
  "customerPhone": "0812-3456-7890",
  "items": [
    { "slug": "nasi-liwet-solo", "quantity": 30 },
    { "slug": "nasi-box-ayam-bakar", "quantity": 20 }
  ],
  "eventDate": "2026-12-05",
  "eventTime": "11:00",
  "fulfillment": "delivery",
  "address": "Jl. Margonda Raya 10, Depok",
  "notes": "Sambal dipisah"
}
```

`customerName`, `customerPhone`, `items`, `eventDate`, `eventTime`, dan `fulfillment` wajib. `fulfillment` adalah `pickup` atau `delivery`; `address` wajib untuk `delivery`. `notes` dan `address` boleh `null` bila tidak diperlukan.

Batas field mengikuti OpenAPI: `customerName` 2–60 karakter; `customerPhone` maksimal 20 karakter sebelum dibersihkan; `address` dan `notes` maksimal 200 karakter. `eventTime` memakai format 24 jam `HH:mm` dari `00:00` sampai `23:59`.

Validasi pesanan:

1. `items` berisi 1–20 item dan tidak boleh ada slug duplikat.
2. Setiap slug harus ada dan tersedia. Harga dari frontend diabaikan.
3. `quantity` harus memenuhi `minimumOrder`; jika `minimumOrder` ≥ 20, jumlah harus kelipatan 5.
4. Nomor WhatsApp dibersihkan menjadi angka, minimal 9 digit; awalan `0` diubah menjadi `62`.
5. `eventDate` paling cepat H+2 menurut WIB, atau lebih lama jika suatu menu memiliki `leadTimeHours` yang lebih besar.
6. Semua pelanggaran validasi dikembalikan sekaligus sebagai `422 VALIDATION_ERROR` dengan detail per field.

#### Batas setiap field request

| Field | Wajib | Tipe dan batas | Aturan tambahan |
|---|---|---|---|
| `customerName` | Ya | String, 2–60 karakter | Nama pelanggan. |
| `customerPhone` | Ya | String, maksimal 20 karakter | Setelah karakter selain angka dibuang, harus ada minimal 9 digit; awalan `0` diubah menjadi `62`. |
| `items` | Ya | Array, 1–20 item | Slug tidak boleh duplikat; setiap menu harus ada dan tersedia. |
| `items[].slug` | Ya | String `Slug`, maksimal 60 karakter | Format huruf kecil/angka dipisahkan tanda hubung. |
| `items[].quantity` | Ya | Integer, minimal 1 | Minimal `minimumOrder` menu; kelipatan 5 jika minimum menu ≥ 20. |
| `eventDate` | Ya | String tanggal `YYYY-MM-DD` | Paling cepat H+2 WIB, atau lebih lama jika `leadTimeHours` menu menuntutnya. |
| `eventTime` | Ya | String `HH:mm` | Format 24 jam dari `00:00` sampai `23:59`, menurut WIB. |
| `fulfillment` | Ya | `pickup` atau `delivery` | Menentukan cara pesanan diterima pelanggan. |
| `address` | Kondisional | String atau `null`, maksimal 200 karakter | Wajib jika `fulfillment` adalah `delivery`; untuk `pickup` boleh `null`. |
| `notes` | Tidak | String atau `null`, maksimal 200 karakter | Catatan tambahan untuk pemilik. |

Respons `200`:

```json
{
  "data": {
    "summary": {
      "customerName": "Rina",
      "items": [
        {
          "slug": "nasi-liwet-solo",
          "name": "Paket Nasi Liwet Solo",
          "quantity": 30,
          "unitPrice": 25000,
          "subtotal": 750000
        }
      ],
      "eventDate": "2026-12-05",
      "eventTime": "11:00",
      "fulfillment": "delivery",
      "estimatedTotal": 750000,
      "currency": "IDR"
    },
    "message": "Halo Dee Kitchen, saya mau pesan...",
    "whatsappUrl": "https://wa.me/6281219866980?text=..."
  }
}
```

`estimatedTotal` adalah estimasi dari harga katalog dan belum termasuk ongkos kirim; pemilik mengonfirmasi harga akhir. `message` berisi teks WhatsApp dengan newline. `whatsappUrl` memakai nomor pemilik dari `WA_NUMBER` dan teks yang di-encode sekali. Endpoint ini tidak menyimpan pesanan; pelanggan meninjau dan mengirim pesan sendiri melalui WhatsApp.

#### Bentuk response pesanan

| Bagian | Isi |
|---|---|
| `data.summary` | Ringkasan pesanan dan pelanggan: `customerName`, `items`, tanggal/jam acara, `fulfillment`, `estimatedTotal`, dan `currency: IDR`. |
| `data.summary.items[]` | Satu baris per menu: `slug`, `name`, `quantity`, `unitPrice`, dan `subtotal`, semuanya berasal dari katalog server. |
| `data.message` | Teks pesan WhatsApp yang belum di-encode dan menggunakan newline sungguhan. |
| `data.whatsappUrl` | URL `https://wa.me/...`; isi `message` di-encode satu kali. |

Setiap elemen `data.summary.items[]` memakai skema `OrderLine` berikut:

| Field | Wajib | Tipe | Arti |
|---|---|---|---|
| `slug` | Ya | Slug | Identitas menu di katalog. |
| `name` | Ya | String | Nama menu saat pesanan diringkas. |
| `quantity` | Ya | Integer | Jumlah yang dipesan. |
| `unitPrice` | Ya | Integer rupiah | Harga satu unit yang dibaca ulang dari katalog server. |
| `subtotal` | Ya | Integer rupiah | `quantity × unitPrice`. |

Harga dari request frontend tidak dipakai. Backend mengambil ulang harga menu, menghitung subtotal dan total, lalu menyusun pesan. Request yang gagal validasi mengembalikan seluruh kesalahan sekaligus di `error.details`.

Respons terkait: `400 BAD_REQUEST`, `404 MENU_NOT_FOUND`, `409 MENU_UNAVAILABLE`, `422 VALIDATION_ERROR`, `429 RATE_LIMITED`, `500 INTERNAL_ERROR`.

## Dee Bot

Dee Bot menyimpan riwayat chat agar pelanggan dapat melanjutkan percakapan setelah halaman ditutup atau dimuat ulang. Express mengelola sesi dan penyimpanan; FastAPI menerima konteks sementara untuk menghasilkan satu jawaban dan tidak mengakses database.

### `POST /api/v1/chat`

Request:

```json
{
  "sessionId": "9b46e8bb-97de-41f5-b7ae-99cb453a71e8",
  "message": "Ada menu untuk 50 orang dengan budget Rp1.500.000?"
}
```

`sessionId` opsional. Jika tidak dikirim, server membuat UUID untuk sesi baru. Jika dikirim, sesi harus masih ada dan aktif, yaitu pesan terakhirnya belum lewat 24 jam. Antarmuka menyimpan UUID tersebut di `localStorage` dan mengirimkannya pada pesan berikutnya. `message` wajib, panjang 1–500 karakter. Frontend tidak mengirim `history`; Express memuat paling banyak 10 pesan terakhir dari database.

| Field request | Wajib | Tipe dan batas | Keterangan |
|---|---|---|---|
| `sessionId` | Tidak | UUID | ID sesi sebelumnya. Tanpa field ini, server membuat sesi baru. Sesi tidak dikenal, tidak aktif lebih dari 24 jam, atau kedaluwarsa menghasilkan `404 SESSION_NOT_FOUND`. |
| `message` | Ya | String, 1–500 karakter | Pesan terbaru dari pelanggan. |

Alur: Express memvalidasi input, membaca sampai 10 pesan sebelumnya dan menu yang tersedia, mengirim konteks ke FastAPI, lalu menyimpan pesan pelanggan dan jawaban Dee Bot di Supabase. Riwayat diurutkan dari yang paling lama ke paling baru saat dikirim ke AI. Data chat tidak menyimpan nama, nomor telepon, atau alamat dari formulir pemesanan.

Respons `200`:

```json
{
  "data": {
    "sessionId": "9b46e8bb-97de-41f5-b7ae-99cb453a71e8",
    "messageId": "be0fef52-c631-482d-bd75-8f328ba1da0f",
    "reply": "Untuk 50 orang, Paket Nasi Liwet Solo bisa menjadi pilihan. Estimasi katalog Rp1.250.000.",
    "intent": "rekomendasi",
    "confidence": 0.88,
    "route": "rule",
    "action": { "type": "add_to_cart", "items": [{ "slug": "nasi-liwet-solo", "quantity": 50 }] },
    "recommendation": {
      "guests": 50,
      "budget": 1500000,
      "currency": "IDR",
      "estimatedTotal": 1250000,
      "items": [
        {
          "slug": "nasi-liwet-solo",
          "name": "Paket Nasi Liwet Solo",
          "quantity": 50,
          "unitPrice": 25000,
          "subtotal": 1250000
        }
      ]
    },
    "degraded": false,
    "createdAt": "2026-11-28T10:30:00+07:00"
  }
}
```

`messageId` adalah ID baris jawaban assistant yang tersimpan. `action` bernilai `null`, `{ "type": "add_to_cart", "items": [{ "slug", "quantity" }] }`, atau `{ "type": "contact_owner" }`. `add_to_cart` berisi usulan isi keranjang (maks 6 menu, jumlah sudah mengikuti minimum dan kelipatan 5); frontend mengambil nama, harga, dan foto dari katalog dan hanya menambahkannya ke keranjang setelah pelanggan mengeklik. `recommendation` bernilai `null` untuk pesan biasa. Pada rekomendasi, `guests` dan `budget` dapat bernilai `null` jika tidak diketahui; harga dan total dihitung oleh kode dari katalog, bukan dibuat oleh LLM.


Contoh jawaban biasa (tanpa rekomendasi):

```json
{
  "data": {
    "sessionId": "9b46e8bb-97de-41f5-b7ae-99cb453a71e8",
    "messageId": "be0fef52-c631-482d-bd75-8f328ba1da0f",
    "reply": "Pre-order paling lambat H-2 ya, Kak. Untuk tanggal dan harga akhir, pemilik akan mengonfirmasi lewat WhatsApp.",
    "intent": "info_pemesanan",
    "confidence": 0.91,
    "route": "llm",
    "action": null,
    "recommendation": null,
    "degraded": false,
    "createdAt": "2026-11-28T10:30:00+07:00"
  }
}
```

#### Tujuh intent

| Intent | Perilaku utama |
|---|---|
| `sapaan` | Jawaban template singkat. |
| `tanya_menu` | Jawaban memakai data menu terkini dan LLM dengan guardrail. |
| `info_pemesanan` | Menjelaskan aturan PO, minimum, dan pengantaran berdasarkan ketentuan yang disetujui. |
| `pemesanan` | Mencocokkan menu dan jumlah yang disebut pelanggan, lalu mengusulkan isi keranjang dengan `action: add_to_cart`. |
| `keluhan` | Menanggapi sopan dan menyarankan kontak pemilik dengan `action: contact_owner`. |
| `rekomendasi` | Memilih menu dan menghitung total di kode; `route` bernilai `rule`; usulan keranjang lewat `action: add_to_cart`. |
| `di_luar_konteks` | Penolakan sopan berbasis template, tanpa memanggil LLM. |

`confidence` adalah keyakinan classifier, bernilai 0–1. Nilai di bawah 0,6 menjadi ambang awal untuk memakai LLM dengan guardrail dan/atau meminta klarifikasi; ambang ini perlu ditinjau ulang memakai data validasi.

#### Arti route dan degraded

| Field | Nilai | Arti |
|---|---|---|
| `route` | `llm` | Jawaban disusun LLM dari konteks menu dan ketentuan yang diberikan. |
| `route` | `template` | Jawaban template, misalnya sapaan atau penolakan di luar konteks. |
| `route` | `rule` | Jawaban atau rekomendasi dihitung dengan aturan kode. |
| `route` | `fallback` | LLM gagal/timeout dan sistem memberi jawaban fallback yang aman. |
| `degraded` | `true` / `false` | `true` menandai jawaban fallback karena LLM gagal; jawaban tetap sukses `200`. |

Kegagalan LLM atau timeout sekitar 10 detik menghasilkan fallback `200`. FastAPI tidak tersedia, classifier tidak termuat, atau database gagal menyimpan/memuat percakapan menghasilkan `503 AI_UNAVAILABLE` atau `503 SERVICE_UNAVAILABLE`, sesuai dependensi yang bermasalah. Batas API chat adalah 20 request per menit per IP.

### `GET /api/v1/chat/{sessionId}/messages`

Memulihkan pesan yang tersimpan untuk sesi milik browser tersebut. UUID sesi menjadi pengenal akses; siapa pun yang memperoleh ID dapat membaca riwayatnya. Frontend tidak mengirim kredensial pengguna, jadi simpan ID secara lokal dan jangan menaruhnya di log atau membagikannya. Jangan memasukkan informasi pembayaran, kata sandi, atau data sensitif ke chat.

Query `limit` opsional, default `20`, maksimum `50`. Server memilih hingga `limit` pesan terbaru lalu mengurutkannya dari yang terlama ke terbaru agar frontend dapat langsung menggambar percakapan. Hanya pesan dalam sesi yang masih aktif (≤24 jam sejak pesan terakhir) yang dapat diambil.

```json
{
  "data": {
    "sessionId": "9b46e8bb-97de-41f5-b7ae-99cb453a71e8",
    "messages": [
      {
        "messageId": "3e55ff79-9f71-4de9-9a33-caf271f48e89",
        "role": "user",
        "content": "Ada menu untuk 50 orang?",
        "createdAt": "2026-11-28T10:29:50+07:00"
      },
      {
        "messageId": "be0fef52-c631-482d-bd75-8f328ba1da0f",
        "role": "assistant",
        "content": "Untuk 50 orang, Paket Nasi Liwet Solo bisa menjadi pilihan.",
        "intent": "rekomendasi",
        "confidence": 0.88,
        "route": "rule",
        "action": { "type": "add_to_cart", "items": [{ "slug": "nasi-liwet-solo", "quantity": 50 }] },
        "recommendation": {
          "guests": 50,
          "budget": null,
          "currency": "IDR",
          "estimatedTotal": 1250000,
          "items": [{
            "slug": "nasi-liwet-solo",
            "name": "Paket Nasi Liwet Solo",
            "quantity": 50,
            "unitPrice": 25000,
            "subtotal": 1250000
          }]
        },
        "degraded": false,
        "createdAt": "2026-11-28T10:30:00+07:00"
      }
    ],
    "count": 2
  }
}
```

`count` adalah jumlah pesan pada response, bukan jumlah seluruh pesan yang mungkin ada sebelum limit. `sessionId` yang tidak valid menghasilkan `400 BAD_REQUEST`; sesi yang tidak ada atau kedaluwarsa menghasilkan `404 SESSION_NOT_FOUND`.

### Masa simpan riwayat

Pesan disimpan pada tabel privat `chat_messages` yang terhubung ke `chat_sessions`. Ada dua batas waktu. **Masa aktif**: sesi hanya dapat dilanjutkan dan dipulihkan selama 24 jam sejak pesan terakhir (env `CHAT_SESSION_IDLE_HOURS`, default 24); setelah itu endpoint menjawab `404 SESSION_NOT_FOUND` dan frontend memulai sesi baru. **Retensi**: baris tetap tersimpan sampai `expires_at`, yaitu 30 hari sejak pesan terakhir, untuk evaluasi chatbot; jadwal pg_cron `dk-cleanup-chat-harian` (03.00 WIB, `backend/supabase/cron.sql`) menghapus sesi kedaluwarsa dan foreign key menghapus seluruh pesannya. Tabel chat hanya boleh diakses backend menggunakan `SUPABASE_SECRET_KEY`; key ini tidak boleh dikirim ke frontend. Detail skema ada di [`../../backend/supabase/schema.sql`](../../backend/supabase/schema.sql).

### Layanan AI internal

Express memanggil FastAPI di jaringan server, bukan dari browser. Request internal memakai header `X-Internal-Key`. FastAPI stateless: menerima `message`, hingga 10 item `history` dengan `role: user|assistant` dan `content`, serta `menu_context`; respons berisi `reply`, intent, confidence, route, action, recommendation, `degraded`, dan `latency_ms`. FastAPI juga menyediakan `POST /v1/intent` untuk evaluasi klasifikasi dan `GET /health`. Kontrak lengkapnya ada di [`kontrak-api-chat.md`](kontrak-api-chat.md).
## Admin (fitur tambahan)

### Login: `POST /api/v1/admin/session`

Request:

```json
{ "username": "pemilik", "password": "..." }
```

Username diverifikasi terhadap `ADMIN_USERNAME`; password diverifikasi dengan bcrypt terhadap `ADMIN_PASSWORD_HASH`. JWT ditandatangani dengan `JWT_SECRET` dan berlaku 12 jam.

| Field request | Wajib | Tipe | Keterangan |
|---|---|---|---|
| `username` | Ya | String | Harus sama dengan konfigurasi `ADMIN_USERNAME`. |
| `password` | Ya | String/password | Diverifikasi terhadap hash bcrypt `ADMIN_PASSWORD_HASH`. |

Respons `200`:

```json
{
  "data": {
    "accessToken": "eyJ...",
    "tokenType": "Bearer",
    "expiresIn": 43200
  }
}
```

Kredensial salah menghasilkan `401 INVALID_CREDENTIALS`. Lebih dari lima kegagalan per menit per IP menghasilkan `429 RATE_LIMITED`.

| Field response | Tipe | Keterangan |
|---|---|---|
| `accessToken` | String | JWT yang dikirim pada request Admin berikutnya. |
| `tokenType` | String tetap `Bearer` | Nilai untuk skema header autentikasi. |
| `expiresIn` | Integer detik | `43200`, setara 12 jam. |

### Kelola menu

Semua endpoint berikut memerlukan header `Authorization: Bearer <accessToken>`:

- `POST /api/v1/menus`: membuat menu dengan skema `MenuInput`; berhasil dengan `201`. Field wajib: `slug`, `name`, `category`, `description`, `price`, `priceUnit`, `minimumOrder`. `slug` maksimal 60 karakter dan hanya huruf kecil, angka, serta tanda hubung; `name` 1–60 karakter; `description` maksimal 160 karakter; `price` minimal 1; `minimumOrder` minimal 1. `leadTimeHours` harus integer minimal 0 atau `null`; `imageUrl` harus URL atau `null`. Default: `available: true`, `isPopular: false`, `sortOrder: 0`. Slug yang sudah dipakai menghasilkan `409 SLUG_TAKEN`.
- `PATCH /api/v1/menus/{slug}`: mengubah sebagian field yang diizinkan; berhasil dengan `200`. `slug`, `name`, dan `category` tidak dapat diubah. Body harus berisi minimal satu field dan tidak boleh menyertakan field yang tidak diizinkan.
- `DELETE /api/v1/menus/{slug}`: menghapus menu secara permanen; berhasil dengan `204` tanpa body. Untuk menonaktifkan sementara gunakan `PATCH { "available": false }`.

Contoh header untuk operasi kelola menu:

```http
Authorization: Bearer eyJ...
Content-Type: application/json
```

Contoh body untuk membuat menu:

```json
{
  "slug": "nasi-box-ayam-bakar",
  "name": "Nasi Box Ayam Bakar",
  "category": "box",
  "description": "Nasi box dengan ayam bakar dan lauk pelengkap.",
  "price": 35000,
  "priceUnit": "porsi",
  "minimumOrder": 20,
  "leadTimeHours": null,
  "imageUrl": "https://example.com/nasi-box.jpg",
  "available": true,
  "isPopular": false,
  "sortOrder": 2
}
```

Contoh response `201` mengembalikan objek menu yang dibuat di dalam `data`. Field server seperti `updatedAt` ikut dikembalikan. Untuk perubahan sebagian, misalnya cukup kirim `{ "price": 37000, "available": false }`; field lain tidak berubah.

#### Skema request Admin menu

`POST /api/v1/menus` memakai `MenuInput`. Field wajib adalah `slug`, `name`, `category`, `description`, `price`, `priceUnit`, dan `minimumOrder`; sisanya opsional.

| Field `MenuInput` | Wajib | Tipe dan batas | Default/catatan |
|---|---|---|---|
| `slug` | Ya | Slug, maksimal 60 karakter | Unik; pola huruf kecil/angka dengan tanda hubung. |
| `name` | Ya | String, 1–60 karakter | Nama menu. |
| `category` | Ya | Enum kategori | `box`, `tumpeng`, `liwet`, `bowl`, atau `lain`. |
| `description` | Ya | String, maksimal 160 karakter | Deskripsi menu. |
| `price` | Ya | Integer ≥ 1 | Rupiah per unit. |
| `priceUnit` | Ya | `porsi` atau `pcs` | Satuan harga. |
| `minimumOrder` | Ya | Integer ≥ 1 | Pesanan minimum. |
| `leadTimeHours` | Tidak | Integer ≥ 0 atau `null` | Waktu persiapan khusus; `null` memakai aturan H+2. |
| `imageUrl` | Tidak | URI atau `null` | URL foto menu. |
| `available` | Tidak | Boolean | Default `true`. |
| `isPopular` | Tidak | Boolean | Default `false`. |
| `sortOrder` | Tidak | Integer | Default `0`; angka lebih kecil tampil lebih dulu. |

`PATCH /api/v1/menus/{slug}` memakai `MenuUpdate`. Minimal satu field harus dikirim. Field yang diterima hanya `description`, `price`, `priceUnit`, `minimumOrder`, `leadTimeHours`, `imageUrl`, `available`, `isPopular`, dan `sortOrder`; field tambahan ditolak.

Rincian field PATCH: `description` (string maksimal 160 karakter), `price` (integer minimal 1 rupiah), `priceUnit` (`porsi` atau `pcs`), `minimumOrder` (integer minimal 1), `leadTimeHours` (integer minimal 0 atau `null`), `imageUrl` (URL atau `null`), `available` (boolean), `isPopular` (boolean), dan `sortOrder` (integer). Schema menolak body kosong dan properti tambahan. Sukses mengembalikan `200` dengan `{ "data": <Menu> }`.

Sukses membuat menu mengembalikan `201` dengan `{ "data": <Menu> }`. Slug duplikat mengembalikan `409` (`SLUG_TAKEN`). Sukses menghapus menu mengembalikan `204` tanpa body. Ketiga operasi tulis memerlukan bearer token; token kosong, salah, atau kedaluwarsa menghasilkan `401 UNAUTHORIZED`.

## Bentuk error

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Ada isian yang perlu diperbaiki.",
    "details": [
      { "field": "customerPhone", "message": "Nomor WhatsApp minimal 9 digit." },
      { "field": "items.0.quantity", "message": "Jumlah pesanan belum memenuhi minimum." }
    ]
  }
}
```

`details` berisi pasangan `field` dan `message`; `message` berbahasa Indonesia dan aman ditampilkan kepada pengguna. Kode error yang didefinisikan OpenAPI: `BAD_REQUEST`, `INVALID_CATEGORY`, `VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `UNAUTHORIZED`, `MENU_NOT_FOUND`, `NOT_FOUND`, `MENU_UNAVAILABLE`, `SLUG_TAKEN`, `RATE_LIMITED`, `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE`, `SESSION_NOT_FOUND`, dan `AI_UNAVAILABLE`.

### Pemetaan status HTTP

| HTTP | Kode / kondisi |
|---|---|
| 400 | Body atau query tidak valid, termasuk body JSON lebih dari 32 KB (`BAD_REQUEST`, `INVALID_CATEGORY`). |
| 401 | Token admin tidak valid atau kredensial login salah. |
| 404 | Slug menu tidak ditemukan (`MENU_NOT_FOUND`). |
| 409 | Menu tidak tersedia (`MENU_UNAVAILABLE`) atau slug sudah digunakan (`SLUG_TAKEN`). |
| 422 | Isi request tidak lolos validasi (`VALIDATION_ERROR`). |
| 429 | Rate limit tercapai (`RATE_LIMITED`); header `Retry-After` menyatakan waktu tunggu dalam detik. |
| 500 | Kesalahan tak terduga (`INTERNAL_ERROR`). |
| 503 | Dependensi wajib tidak tersedia (`SERVICE_UNAVAILABLE` untuk database, `AI_UNAVAILABLE` untuk FastAPI/classifier). |

### Kode error yang dapat diterima klien

| `error.code` | Status HTTP | Arti dan pemakaian |
|---|---:|---|
| `BAD_REQUEST` | 400 | Body bukan JSON yang valid, field wajib tidak ada, atau bentuk request tidak bisa dibaca. |
| `INVALID_CATEGORY` | 400 | Query `category` pada daftar menu bukan salah satu kategori yang didukung. |
| `VALIDATION_ERROR` | 422 | Format atau nilai satu atau beberapa field tidak memenuhi aturan; `details` dapat memuat semua field bermasalah. |
| `INVALID_CREDENTIALS` | 401 | Username atau password login Admin salah. |
| `UNAUTHORIZED` | 401 | Bearer token Admin kosong, tidak sah, atau kedaluwarsa. |
| `MENU_NOT_FOUND` | 404 | Slug menu tidak ditemukan pada detail menu, perubahan/penghapusan admin, atau pesanan. |
| `MENU_UNAVAILABLE` | 409 | Salah satu menu di request pesanan sedang tidak tersedia. |
| `SLUG_TAKEN` | 409 | Slug menu baru sudah digunakan. |
| `RATE_LIMITED` | 429 | Klien melewati batas request; periksa `Retry-After` sebelum mencoba lagi. |
| `INTERNAL_ERROR` | 500 | Terjadi kesalahan tak terduga pada backend. |
| `SERVICE_UNAVAILABLE` | 503 | Dependensi database yang diperlukan, seperti Supabase, belum tersedia. |
| `SESSION_NOT_FOUND` | 404 | Sesi chat tidak ditemukan, tidak aktif lebih dari 24 jam, atau sudah kedaluwarsa. |
| `AI_UNAVAILABLE` | 503 | FastAPI atau classifier yang diperlukan untuk chat tidak tersedia. |
| `NOT_FOUND` | — | Kode umum yang disediakan enum skema `Error`; operasi dalam kontrak ini memakai kode lebih spesifik `MENU_NOT_FOUND`. |

`400`, `401`, `404`, `409`, `422`, `429`, `500`, dan `503` biasanya memakai bentuk error yang sama: `{ "error": { "code", "message", "details?" } }`. `details` opsional; jika ada, setiap entri menyebut `field` dan `message`. `DELETE /api/v1/menus/{slug}` yang berhasil adalah pengecualian untuk response sukses: `204` tidak memiliki body.

Detail skema dan seluruh response per endpoint tercantum di [`openapi.yaml`](openapi.yaml).
