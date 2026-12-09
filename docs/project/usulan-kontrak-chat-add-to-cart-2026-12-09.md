# Usulan kontrak: Dee Bot melempar pesanan ke keranjang

Status: **usulan, menunggu persetujuan FS** (Express + FE). Implementasi sisi ml-service ada di branch `feat/chat-add-to-cart`, belum di-merge.
Tanggal: 9 Desember 2026.

## Masalah

Sekarang intent `pemesanan` hanya membalas template dan `action: open_order_form`. Pelanggan yang sudah bilang "mau pesan 50 nasi box" tetap harus mencari menunya sendiri di katalog.

## Perilaku baru

```
User: "saya mau pesen 50 nasi box"
  -> intent pemesanan (confidence >= 0.6)
  -> rule di ml-service (tanpa LLM) mencocokkan pesan dengan nama menu di menu_context
       exact       : nama lengkap cocok          -> 1 menu
       partial     : sebagian nama ("nasi box")  -> semua menu dengan kecocokan terpanjang (maks 6)
       unavailable : yang cocok available=false  -> saran menu tersedia
       none        : tidak ada yang cocok        -> saran menu tersedia (urutan katalog, maks 6)
  -> jumlah awal: angka sebelum nama menu / "30 orang|porsi|box" / minimum order,
     disesuaikan ke aturan 7.3 (tidak di bawah minimum, kelipatan 5 untuk minimum >= 20)
  -> FE menampilkan MenuCard + Stepper di ChatPanel, pelanggan mengatur jumlah
  -> tombol "Masukkan ke keranjang" -> dispatch ke cart store -> halaman Keranjang
```

Dee Bot **tidak** menanyakan detail acara (tanggal, alamat, nama). Detail acara tetap diisi di halaman Detail acara, jadi alur utama di `docs/CLAUDE.md` tidak berubah.

## Perubahan kontrak

### FastAPI `POST /v1/chat` (response)

| Field | Sebelum | Sesudah |
|---|---|---|
| `action` | `"open_order_form" \| "contact_owner" \| null` | `"add_to_cart" \| "contact_owner" \| null` |
| `cartSuggestions` | tidak ada | `[{ "slug": string, "qty": int >= 1 }] \| null` (baru) |
| `route` untuk `pemesanan` | `template` | `rule` |

Contoh:

```json
{
  "reply": "Ada 4 pilihan yang cocok, Kak. Pilih menunya, atur jumlahnya, lalu masukkan ke keranjang ya.",
  "intent": "pemesanan",
  "confidence": 0.93,
  "route": "rule",
  "action": "add_to_cart",
  "recommendation": null,
  "cartSuggestions": [
    { "slug": "nasi-box-ayam-bakar", "qty": 50 },
    { "slug": "nasi-box-ayam-goreng", "qty": 50 }
  ],
  "degraded": false,
  "latency_ms": 4
}
```

- Hanya `slug` dan `qty`. Nama, harga, foto diambil FE dari katalog (`GET /api/v1/menus`), sesuai prinsip angka dari backend.
- Katalog kosong: `action: null`, `cartSuggestions: null`.
- Confidence < 0.6 tetap ke LLM; `cartSuggestions` null.

### Express `POST /api/v1/chat`

Teruskan `cartSuggestions` apa adanya; `action` jadi `{ "type": "add_to_cart" }`. Express sebaiknya membuang slug yang tidak ada di katalog sebelum dikirim ke FE.

### FE

- `ChatPanel` me-render `MenuCard` (qty awal dari `cartSuggestions`) untuk `action.type === "add_to_cart"`.
- Masuk keranjang lewat reducer yang sama dengan katalog, jadi aturan 7.3 tetap dijaga di satu tempat.
- Jangan otomatis menambah ke keranjang tanpa klik pelanggan.

## Breaking change

`open_order_form` dihapus. Konsumen: `backend/src/chat/mlClient.js` dan `ChatPanel` (belum dicek di sesi ini). Urutan rilis usulan: FE dan Express siap menangani `add_to_cart` dulu, baru ml-service di-deploy.

## Batasan yang diketahui

- Pencocokan berbasis kata persis; salah ketik ("nasi bok") jatuh ke `none` dan tetap dapat saran.
- Satu pesan menyebut dua menu dengan jumlah berbeda ("20 nasi box ayam dan 10 tumpeng") belum dipisah per jumlah.
- Katalog belum punya kategori; "kategori" disimpulkan dari kata di nama menu.

Dokumen dan kode disusun dengan bantuan AI (Claude).
