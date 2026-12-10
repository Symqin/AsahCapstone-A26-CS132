## Kontrak API: Chatbot Dee Kitchen
Status: DISETUJUI Brian (2026-11-28); perubahan `add_to_cart` diterapkan di branch `feat/integrasi-chat`, menunggu review PR tim FS | Pemakai: widget chat (FE) lewat Express | Jenis: baru

### Intent (7)
| Intent | Cara menjawab |
|---|---|
| `sapaan` | Template |
| `tanya_menu` | LLM + daftar menu dari DB |
| `info_pemesanan` (PO H-2, pengantaran) | LLM |
| `pemesanan` | Rule mencocokkan menu dan jumlah dari pesan, lalu mengusulkan isi keranjang (`action: add_to_cart`) |
| `keluhan` | Balasan sopan + kontak pemilik (`action: contact_owner`) |
| `rekomendasi` | Aturan kode menghitung pilihan dan total dari katalog, plus usulan keranjang (`action: add_to_cart`). |
| `di_luar_konteks` | Template penolakan, tanpa memanggil LLM |

Confidence < 0.6 (angka awal, di-tune dengan data validasi) → LLM dengan prompt guardrail.

Dataset (DS): CSV `id,text,intent,source(sintetis|publik|primer),created_by`; target awal ±≥100 per intent (heuristik, bukan standar), seimbang, variasi informal dan typo; split stratified 80/20, dedup near-duplicate sebelum split.

### Endpoint
| Method | Path | Siapa boleh | Sukses | Gagal |
|---|---|---|---|---|
| POST | `/v1/chat` (FastAPI, internal) | Express (`X-Internal-Key`) | 200 | 400, 401, 503 |
| POST | `/v1/intent` (FastAPI, internal) | Express (`X-Internal-Key`) | 200 | 400, 401, 503 |
| GET | `/health` (FastAPI) | publik | 200 | 503 |
| POST | `/api/v1/chat` (Express, publik) | pengunjung | 200 | 400, 404, 429, 503 |
| GET | `/api/v1/chat/{sessionId}/messages` (Express) | pengunjung dengan ID sesi anonim | 200 | 400, 404, 429, 503 |

### Schema (sumber tunggal internal: Pydantic di FastAPI; Express mencerminkan dengan zod + contract test)
`POST /v1/chat`
- Request: `{ message: string(1..500), history: [{role: "user"|"assistant", content: string}] (maks 10), menu_context: [{slug, name, price, price_unit, minimum_order, description?, available, category?}] }`. Express mengirim hingga 10 pesan terbaru dari database; `session_id` tidak dikirim ke FastAPI.
- Response: `{ reply: string(1..500), intent: Intent, confidence: number(0..1), route: "llm"|"template"|"rule"|"fallback", action: "add_to_cart"|"contact_owner"|null, recommendation: Recommendation|null, cartSuggestions: [{slug, qty}]|null, degraded: boolean, latency_ms: number }`. `recommendation` memuat `guests`, `budget`, `currency: "IDR"`, `estimatedTotal`, dan `items` (`slug, name, quantity, unit, unitPrice, subtotal`) jika intent rekomendasi; harga dihitung oleh kode. `cartSuggestions` terisi bila `action` = `add_to_cart`.
- Express mengubah `action` menjadi objek publik: `{ type: "add_to_cart", items: [{ slug, quantity }] }` (dari `cartSuggestions`, slug yang tidak ada di katalog dibuang; kalau kosong, `action` menjadi `null`) atau `{ type: "contact_owner" }`. Objek ini disimpan apa adanya di kolom `chat_messages.action`, jadi riwayat chat memuat usulan keranjang yang sama.

`POST /v1/intent`
- Request: `{ text: string(1..500) }`
- Response: `{ intent: Intent, confidence: number, scores: Record<Intent, number> }`

`GET /health` → `{ status: "ok"|"unavailable", model_loaded: boolean, model_version: string }`

`POST /api/v1/chat`
- Request: `{ sessionId?: uuid, message: string(1..500) }`. Tanpa `sessionId`, Express membuat sesi anonim baru.
- Response: `{ data: { sessionId: uuid, messageId: uuid, reply: string(1..500), intent: Intent, confidence: number(0..1), route: Route, action: { type: "add_to_cart", items } | { type: "contact_owner" } | null, recommendation: Recommendation|null, degraded: boolean, createdAt: datetime } }`.
- `messageId` adalah ID baris jawaban assistant yang tersimpan. Route publik: `llm`, `template`, `rule`, atau `fallback`.
- `GET /api/v1/chat/{sessionId}/messages?limit=20` -> `{ data: { sessionId, messages: [{ messageId, role, content, createdAt, intent?, confidence?, route?, action?, recommendation?, degraded? }], count } }`. `limit` default 20, maksimum 50; pesan terlama dikembalikan lebih dulu setelah server memilih pesan terbaru.

### Error
Format: `{ error: { code, message, fields? } }`. Handler 422 FastAPI dioverride menjadi 400 `validation_error`.

| code | status | kapan |
|---|---|---|
| `validation_error` | 400 | input tidak valid |
| `unauthorized` | 401 | `X-Internal-Key` tidak ada atau salah |
| `SESSION_NOT_FOUND` | 404 | ID sesi publik tidak dikenal, tidak aktif > 24 jam, atau kedaluwarsa |
| `RATE_LIMITED` | 429 | > 20 request/menit per IP |
| `AI_UNAVAILABLE` | 503 | classifier tidak termuat atau FastAPI tidak bisa dihubungi |

Kode validasi internal `validation_error` dipetakan Express ke `BAD_REQUEST`; error internal tetap memakai format lowercase. API publik memakai envelope `{error:{code,message,details?}}` dan kode uppercase (`SESSION_NOT_FOUND`, `RATE_LIMITED`, `AI_UNAVAILABLE`, atau `SERVICE_UNAVAILABLE`).

### Otorisasi
- FastAPI: satu dependency `verify_internal_key` membandingkan header dengan env `INTERNAL_API_KEY` (constant-time compare).
- Express publik: tanpa akun/login; dilindungi rate limit 20 request per menit per IP. `sessionId` adalah UUID anonim untuk satu percakapan, disimpan FE di `localStorage`; ID itu diperlukan untuk membaca riwayat dan harus diperlakukan sebagai rahasia.

### Perilaku tepi
- LLM gagal/timeout (~10 detik) → 200, jawaban FAQ statis, `route: "fallback"`, `degraded: true`.
- Timeout Express → FastAPI ~15 detik, lalu 503 `AI_UNAVAILABLE` (API publik).
- Menu dan hingga 10 pesan riwayat diambil oleh Express dari DB per request; FastAPI stateless dan tidak menerima `session_id`.
- `history` > 10 pesan dipotong Express (yang terbaru dipertahankan).
- Rekomendasi menggunakan `route: "rule"`; pilihan menu dan total selalu dihitung dari katalog oleh kode, bukan LLM.
- Out-of-context diuji dengan ≥10 pertanyaan.

Sesi anonim tidak terkait akun. Express membuat UUID saat `sessionId` belum dikirim; FE menyimpannya di `localStorage`. Sesi tidak berganti setiap pesan. Sesi **aktif** (bisa dilanjutkan dan dipulihkan) selama 24 jam sejak pesan terakhir (`CHAT_SESSION_IDLE_HOURS`); lewat dari itu Express menjawab 404 dan FE memulai sesi baru. Baris tetap **tersimpan** sampai `expires_at` (30 hari sejak pesan terakhir) untuk evaluasi; trigger database menolak insert pesan ke sesi kedaluwarsa agar sesi tidak hidup kembali.

### Skema DB terkait (milik FS)
`chat_sessions(id uuid pk, created_at, last_message_at, expires_at)`, `chat_messages(id uuid pk, session_id fk, role, content, intent, confidence, route, action, recommendation, degraded, created_at)`. Sesi aktif 24 jam sejak pesan terakhir (dicek Express lewat `last_message_at`); retensi 30 hari lewat `expires_at`, diperpanjang trigger pada setiap pesan baru. Tabel chat privat dengan RLS; Express memakai `SUPABASE_SECRET_KEY`. Fungsi `delete_expired_chat_sessions()` dijalankan harian oleh jadwal pg_cron `dk-cleanup-chat-harian` (03.00 WIB, `backend/supabase/cron.sql`). Migrasi direview dengan `db-migration-review`.

### Dampak ke section lain
| Area | Perubahan | Pemilik |
|---|---|---|
| Express | route `/api/v1/chat`, rate limit, ambil menu, proxy ke FastAPI, simpan pesan | FS |
| FE | widget chat; tangani `action` dan `degraded` | FS |
| Dataset | CSV sesuai spek | DS (Fathir) |

### Kompatibilitas dan urutan rilis
Semua endpoint baru. Deploy: FastAPI → Express → FE.

### Keputusan
1. 7 intent: enam intent draf AE ditambah `rekomendasi`; penambahan ini perlu dikonfirmasi AE/DS.
2. Express mengelola sesi, mengirim history dan konteks menu; FastAPI stateless tanpa `session_id`: rancangan ini perlu dikonfirmasi FS.
3. LLM gagal → 200 fallback: disetujui (perlu persetujuan FS).
4. Model: TF-IDF+LogReg vs TF-IDF+LinearSVC; IndoBERT jika hosting kuat: disetujui.
5. Format error internal `{error:{code,message,fields?}}`: tetap lowercase di FastAPI; Express memetakan ke envelope publik `{error:{code,message,details?}}` dengan kode uppercase OpenAPI.
6. Masa aktif sesi chat 24 jam sejak pesan terakhir (usulan FS, 10 Des, diterapkan di branch `fix/chat-sesi-24-jam`); retensi database tetap 30 hari dan masih perlu dikonfirmasi AE/FS/DS karena teks percakapan dapat berisi informasi pribadi.
