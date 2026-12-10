# Usulan kontrak: rekomendasi Dee Bot berupa kombinasi menu + tombol keranjang

Status: **diterapkan di Express + FE pada branch `feat/integrasi-chat`, menunggu review PR tim FS**; ml-service sudah di `main`. Bentuk publik di Express: `action: { type: "add_to_cart", items: [{ slug, quantity }] }`, lihat `docs/api/openapi.yaml`.
Tanggal: 9 Desember 2026.
Lanjutan dari [usulan add_to_cart](usulan-kontrak-chat-add-to-cart-2026-12-09.md); usulan itu perlu disetujui lebih dulu.

## Sumber

Frame Figma **Desktop – Dee Bot** (file "Dee Kitchen_(A26-CS132)", node `3-241`):

```
User: "Arisan 40 orang, Sabtu 12 Desember"
Bot : "Untuk arisan 40 orang, ini pilihan yang pas:"
      Paket Nasi Liwet Solo  40 porsi x Rp25.000 = Rp1.000.000
      Tumpeng Mini            2 pcs  x Rp40.000 = Rp80.000
      "Estimasi Rp1.080.000. Harga akhir dikonfirmasi pemilik."
      [Masukkan 2 menu ke keranjang]
```

## Aturan rekomendasi baru (`ml-service/app/recommend.py`)

| Aturan | Isi | Status |
|---|---|---|
| Menu utama | kategori `box`, `liwet`, `bowl`; jumlah = tamu, lalu aturan keranjang 7.3 (tidak di bawah minimum, kelipatan 5 untuk minimum >= 20) | turunan aturan yang ada |
| Tumpeng | kategori `tumpeng`, **opsional**: masuk hanya kalau user menyebutnya; jumlah dari angka di dekat nama, tanpa angka = minimum order. Tidak disebut: ditawarkan di teks saja | diubah 9 Des (lihat catatan data di bawah); menunggu konfirmasi pemilik |
| Kategori `lain` | tidak direkomendasikan | asumsi |
| Tanpa budget | Nasi Box (kategori `box`) termurah (+ tumpeng kalau diminta); tanpa menu box, total termurah | diubah 9 Des: Nasi Box paling sering dipesan di data transaksi dummy; belum dari pemilik |
| Ada budget | menu utama termahal yang masih muat (bersama tumpeng kalau diminta); kalau tidak ada, tumpeng dilepas dan bot memberi tahu; kalau menu utama saja pun tidak muat, bot menyebut pilihan termurah | asumsi |
| Batas atas | 1000 per menu (sama dengan `MAX_QTY` pemesanan); balasan mengarahkan ke pemilik | asumsi |
| Menu tanpa `category` | dianggap menu utama, tanpa pelengkap (perilaku lama) | kompatibel mundur |

Catatan data (9 Des): desain Figma menambahkan tumpeng otomatis. Di data transaksi dummy 2025 (438 baris), tumpeng mini hampir selalu dipesan sendiri; kombinasi menu utama + tumpeng hanya ada di 1 dari 71 order >= 20 porsi. Karena itu tumpeng dijadikan opsional, dan respons untuk "Arisan 40 orang" **berbeda dari desain** (1 item, Rp1.000.000) sampai pemilik mengonfirmasi. Data itu dummy, jadi ini bukan bukti kebiasaan pelanggan asli.

Catatan: dengan katalog seed lengkap, "tanpa budget" memilih Nasi Box termurah yang tersedia (Nasi Box Katsu Rp20.000 kalau tersedia), bukan Paket Nasi Liwet Solo seperti di desain. Sebelum 9 Des aturannya "termurah" (Rice Bowl Bento); diganti ke Nasi Box atas keputusan tim.

## Perubahan kontrak

### Express → FastAPI (`menu_context[]`)

| Field | Sebelum | Sesudah |
|---|---|---|
| `category` | tidak dikirim (kalau dikirim, diabaikan diam-diam) | `"box" \| "tumpeng" \| "liwet" \| "bowl" \| "lain" \| null`, opsional. Nilai lain ditolak 400 |

Nilainya sama dengan check constraint `menus.category` di `backend/supabase/schema.sql`. Express cukup meneruskan kolom yang sudah ada.

### FastAPI `POST /v1/chat` (response) untuk intent `rekomendasi`

| Field | Sebelum | Sesudah |
|---|---|---|
| `action` | `null` | `"add_to_cart"` kalau ada rekomendasi; `null` kalau bot masih bertanya jumlah tamu atau tidak ada yang muat |
| `cartSuggestions` | tidak ada | `[{ "slug", "qty" }]`, isinya sama dengan `recommendation.items` |
| `recommendation.items` | selalu 1 item | 1 atau 2 item (utama + tumpeng kalau diminta) |
| `recommendation.estimatedTotal` | subtotal 1 menu | jumlah semua item |

Contoh untuk pesan "Arisan 40 orang, tambah tumpeng 2" (katalog Liwet, Ayam Bakar, Tumpeng Mini):

```json
{
  "reply": "Untuk 40 orang, ini pilihan yang pas: Paket Nasi Liwet Solo 40 porsi (Rp1.000.000) dan Tumpeng Mini 2 pcs (Rp80.000). Estimasi Rp1.080.000. Alternatif menu utama: Nasi Box Ayam Bakar (Rp1.200.000). Harga akhir dikonfirmasi pemilik lewat WhatsApp ya, Kak.",
  "intent": "rekomendasi",
  "route": "rule",
  "action": "add_to_cart",
  "recommendation": {
    "guests": 40, "budget": null, "currency": "IDR", "estimatedTotal": 1080000,
    "items": [
      { "slug": "nasi-liwet-solo", "name": "Paket Nasi Liwet Solo", "quantity": 40, "unit": "porsi", "unitPrice": 25000, "subtotal": 1000000 },
      { "slug": "tumpeng-mini", "name": "Tumpeng Mini", "quantity": 2, "unit": "pcs", "unitPrice": 40000, "subtotal": 80000 }
    ]
  },
  "cartSuggestions": [
    { "slug": "nasi-liwet-solo", "qty": 40 },
    { "slug": "tumpeng-mini", "qty": 2 }
  ]
}
```

### FE

- Kartu rekomendasi di desain tidak punya stepper, sedangkan kartu pemesanan punya. Perlu satu keputusan: dua gaya kartu, atau satu `MenuCard` dengan stepper untuk keduanya.
- Tombol "Masukkan N menu ke keranjang" memakai `cartSuggestions`, lewat reducer keranjang yang sama.

## Breaking change

Tidak ada field yang dihapus. Yang berubah adalah makna: `items` bisa lebih dari satu dan `estimatedTotal` adalah total gabungan. Kalau FE hanya membaca `items[0]`, pelengkap tidak tampil. `docs/api/` belum diubah; menunggu persetujuan FS dan izin Brian.

## Pertanyaan terbuka

1. **Pemilik:** rasio tumpeng mini per tamu (sementara 1 per 20), dan apakah tumpeng memang pelengkap default untuk semua acara.
2. **Tim:** dengan budget pas-pasan, mana yang dikorbankan: menu utama turun kelas atau tumpeng dilepas? Sekarang: menu utama turun dulu.
3. **FS:** Express bisa mengirim `category` di `menu_context`?
4. **FE:** satu gaya kartu atau dua (lihat di atas).
5. Jenis acara ("arisan") belum dipakai; desain menyebutnya di balasan.

Dokumen dan kode disusun dengan bantuan AI (Claude).
