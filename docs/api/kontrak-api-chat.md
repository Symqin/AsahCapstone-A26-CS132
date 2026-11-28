# Kontrak API Chat Internal — Dee Kitchen

**Status:** rancangan teknis; belum seluruh endpoint diimplementasikan.  
**Pemanggil:** backend Express. FastAPI tidak dipanggil langsung oleh browser.  
**Sumber kebenaran API publik:** [`openapi.yaml`](openapi.yaml) dan [Kontrak API](Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md).

### Perubahan dari draf AE dan keputusan yang perlu dikonfirmasi

- Daftar intent menjadi tujuh dengan tambahan `rekomendasi`.
- `session_id` dihilangkan dari request FastAPI. Express saja yang memiliki dan mengelola sesi; FastAPI tetap stateless.
- Riwayat chat disimpan Express di Supabase selama 30 hari sejak pesan terakhir agar bisa dipulihkan.
- Request/response publik memakai camelCase dan envelope `data` sesuai kontrak API Dee Kitchen; error publik mengikuti kode uppercase yang sudah digunakan OpenAPI. Error internal FastAPI tetap dapat lowercase.

> Mohon konfirmasi tim AE/FS/DS untuk intent `rekomendasi`, retensi 30 hari, dan keputusan bahwa `session_id` hanya dikelola Express. Retensi berarti teks chat disimpan; pengguna dapat saja mengetik informasi pribadi walaupun data formulir pesanan tidak disimpan.

## Arsitektur dan batas tanggung jawab

- React mengirim pesan ke Express melalui `POST /api/v1/chat`.
- Express membuat atau memvalidasi sesi, membaca maksimal 10 pesan sebelumnya dan menu yang tersedia dari Supabase, lalu memanggil FastAPI.
- FastAPI menerima konteks untuk satu jawaban dan bersifat stateless: ia tidak menyimpan sesi atau mengakses database.
- Express menyimpan pesan pelanggan dan jawaban assistant di Supabase, lalu mengembalikan response publik.
- React menyimpan `sessionId` acak di `localStorage` dan meminta riwayat melalui Express ketika chat dibuka kembali.
- Model klasifikasi mengenali intent. FastAPI menerapkan template, aturan rekomendasi, atau LLM sesuai intent dan confidence.

```text
React ── POST /api/v1/chat ──▶ Express ── baca/tulis ──▶ Supabase
                                  │                         chat_sessions
                                  └── X-Internal-Key ──▶ FastAPI  chat_messages
                                                           ├─ classifier
                                                           └─ LLM (untuk intent yang sesuai)
```

## Daftar intent

| Intent | Respons yang diharapkan |
|---|---|
| `sapaan` | Template sapaan. |
| `tanya_menu` | Jawaban tentang katalog memakai menu aktual dari database. |
| `info_pemesanan` | Informasi PO, minimum, waktu persiapan, dan pengantaran. |
| `pemesanan` | Arahkan ke formulir pesanan (`open_order_form`). |
| `keluhan` | Tanggapi sopan dan arahkan ke pemilik (`contact_owner`). |
| `rekomendasi` | Pilih menu dan hitung harga secara deterministik dari katalog. |
| `di_luar_konteks` | Template penolakan tanpa memanggil LLM. |

Confidence di bawah `0.6` adalah ambang awal untuk memakai LLM dengan guardrail atau meminta klarifikasi. Angka ini perlu ditinjau memakai data validasi. Intent dan confidence disimpan bersama pesan assistant.

## Autentikasi layanan

Semua endpoint internal selain health memerlukan `X-Internal-Key`. Nilai harus sama dengan `INTERNAL_API_KEY` pada environment backend dan FastAPI. FastAPI membandingkannya dengan constant-time comparison. Jangan menaruh key ini pada frontend, repository, atau log request.

## `POST /v1/chat`

Dipanggil Express ke FastAPI. FastAPI tidak menerima `session_id`; identitas sesi hanya dikelola Express.

Header:

```http
Content-Type: application/json
X-Internal-Key: <INTERNAL_API_KEY>
```

Request:

```json
{
  "message": "Ada menu untuk 50 orang?",
  "history": [
    { "role": "user", "content": "Halo" },
    { "role": "assistant", "content": "Halo, Kak. Ada yang ingin ditanyakan?" }
  ],
  "menu_context": [
    {
      "slug": "nasi-liwet-solo",
      "name": "Paket Nasi Liwet Solo",
      "price": 25000,
      "price_unit": "porsi",
      "minimum_order": 20,
      "description": "Nasi liwet gurih untuk acara keluarga.",
      "available": true
    }
  ]
}
```

| Field | Aturan |
|---|---|
| `message` | Wajib, string 1–500 karakter. |
| `history` | Opsional; Express mengirim paling banyak 10 pesan terbaru, urut terlama ke terbaru. |
| `history[].role` | `user` atau `assistant`. |
| `history[].content` | Isi pesan sebelumnya, maksimal 500 karakter. |
| `menu_context` | Array menu terkini yang diperlukan untuk menjawab; kirim array kosong jika tidak ada data menu yang relevan. Harga satuan adalah rupiah integer. |

Setiap objek `menu_context` memakai `slug`, `name`, `price`, `price_unit`, `minimum_order`, `description`, dan `available`. Express mengirim harga dari katalog; jangan kirim harga dari input pengguna.

Respons `200`:

```json
{
  "reply": "Untuk 50 orang, Paket Nasi Liwet Solo bisa menjadi pilihan.",
  "intent": "rekomendasi",
  "confidence": 0.88,
  "route": "rule",
  "action": null,
  "recommendation": {
    "guests": 50,
    "budget": null,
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
  "latency_ms": 124
}
```

`reply` harus 1–500 karakter agar sesuai batas penyimpanan. `recommendation` bernilai `null` jika bukan rekomendasi. `action` bernilai `null`, `{ "type": "open_order_form" }`, atau `{ "type": "contact_owner" }`. Route yang sah adalah `llm`, `template`, `rule`, dan `fallback`. `degraded` menjadi `true` jika LLM gagal dan jawaban fallback digunakan. Nilai harga dan total rekomendasi wajib berasal dari aturan kode, bukan keluaran bebas LLM.

## `POST /v1/intent`

Endpoint internal untuk klasifikasi langsung dan evaluasi model.

Request:

```json
{ "text": "Bisa pesan nasi box untuk Jumat?" }
```

Respons `200`:

```json
{
  "intent": "pemesanan",
  "confidence": 0.91,
  "scores": {
    "sapaan": 0.01,
    "tanya_menu": 0.02,
    "info_pemesanan": 0.05,
    "pemesanan": 0.91,
    "keluhan": 0.0,
    "rekomendasi": 0.01,
    "di_luar_konteks": 0.0
  }
}
```

`text` wajib 1–500 karakter. `scores` berisi skor untuk semua intent yang ditetapkan.

## `GET /health`

Endpoint pemeriksaan layanan; tidak memerlukan `X-Internal-Key`.

```json
{
  "status": "ok",
  "model_loaded": true,
  "model_version": "intent-v1"
}
```

Health mengembalikan `200` saat layanan hidup dan `503` jika proses belum siap. `model_loaded: false` berarti classifier belum siap; backend menandai dependensi ML down dan request chat yang memerlukan classifier tidak boleh berpura-pura berhasil.

## Error internal

Bentuk respons:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Input tidak valid.",
    "fields": [{ "field": "message", "message": "Pesan wajib diisi." }]
  }
}
```

| HTTP | Kode | Arti |
|---:|---|---|
| 400 | `validation_error` | Payload tidak valid; error validasi FastAPI dipetakan dari 422 menjadi 400. |
| 401 | `unauthorized` | `X-Internal-Key` tidak ada atau salah. |
| 503 | `ai_unavailable` | Model classifier belum dimuat atau layanan AI internal tidak siap. |

FastAPI dapat memakai kode lowercase internal. Express memetakan error ke konvensi API publik Dee Kitchen, misalnya `AI_UNAVAILABLE` untuk 503. Timeout Express ke FastAPI sekitar 15 detik menghasilkan 503; timeout LLM sekitar 10 detik ditangani fallback di FastAPI dan tetap menghasilkan jawaban 200 internal.

## Perilaku fallback dan guardrail

- Sapaan dan pertanyaan di luar konteks dijawab dengan template.
- Pertanyaan menu dan ketentuan dijawab dari konteks menu/aturan yang diberikan Express. LLM dilarang mengarang harga, ketersediaan, ongkir, dan promo.
- Rekomendasi dan total dihitung oleh kode dari katalog; LLM boleh menyusun kalimat penjelas, bukan menentukan angka.
- Intent pemesanan dan keluhan mengembalikan action yang dapat dipakai frontend.
- Jika LLM gagal atau melewati timeout, balas dengan fallback statis yang sesuai intent, tandai `route: fallback` dan `degraded: true`.
- Jika classifier tidak tersedia, FastAPI tidak dapat memenuhi kontrak klasifikasi; backend menampilkan error layanan tidak tersedia.

## Penyimpanan dan retensi (tanggung jawab Express)

FastAPI tidak menyimpan payload, pesan, maupun session. Express menyimpan user dan assistant messages pada tabel privat `chat_messages`; detail skema dan masa retensi 30 hari ada di [`../../backend/supabase/schema.sql`](../../backend/supabase/schema.sql). Express mengirim hanya 10 pesan terakhir kepada FastAPI. Endpoint publik untuk membaca sesi dijelaskan di [kontrak API publik](Kontrak%20API%20%E2%80%93%20Dee%20Kitchen%20(A26-CS132).md).

## Status implementasi

Dokumen ini mendefinisikan target integrasi. Route `POST /api/v1/chat` pada Express masih stub 503; aplikasi FastAPI, classifier, LLM adapter, dan endpoint internal belum tersedia. Jangan menganggap contoh payload sebagai endpoint yang sudah aktif.
