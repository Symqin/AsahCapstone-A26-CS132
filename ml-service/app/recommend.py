"""Rekomendasi menu berbasis aturan (route "rule").

Pilihan menu dan total selalu dihitung dari katalog yang dikirim Express,
bukan oleh LLM (kontrak API, perilaku tepi).

Aturan versi awal (perlu disepakati tim):
- Jumlah tamu dibaca dari "50 orang", "30 porsi", "40 pax", dst.
- Budget dibaca dari "2 juta", "1,5jt", "500rb", "Rp1.500.000", "budget 1500000".
  Budget yang diikuti "per orang/porsi" dianggap per kepala lalu dikali jumlah tamu.
- Menu utama (kategori box, liwet, bowl) dihitung per orang: jumlah = tamu, minimal
  minimum order, lalu dirapikan dengan aturan keranjang (order.normalize_qty).
- Pelengkap (kategori tumpeng): 1 pcs per GUESTS_PER_SIDE tamu, dibulatkan ke atas.
  ASUMSI tim AE (1 per 20) mengikuti contoh desain Dee Bot di Figma, belum dari pemilik.
- Kategori "lain" tidak direkomendasikan. Menu tanpa category diperlakukan sebagai menu
  utama tanpa pelengkap, sama seperti versi sebelumnya.
- Ada budget: pilih menu utama termahal yang masih muat bersama pelengkap. Kalau tidak
  ada kombinasi yang muat, pelengkap dilepas. Tanpa budget: menu utama total termurah.
"""
from __future__ import annotations

import re
from typing import Mapping, Sequence

# Modul, bukan nama: order.py juga mengimpor parse_guests dari sini (impor melingkar).
from . import order

GUESTS = re.compile(r"(\d{1,5})\s*(?:orang|org|porsi|pax|tamu|peserta|undangan|box)\b")
PER_HEAD = r"(?=\s*(?:/|per)\s*(?:orang|org|porsi|pax|box|kepala))"
BUDGET_PATTERNS = [
    (re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:jt|juta)\b" + f"({PER_HEAD})?"), 1_000_000),
    (re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:rb|ribu|k)\b" + f"({PER_HEAD})?"), 1_000),
    (re.compile(r"rp\.?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)" + f"({PER_HEAD})?"), 1),
    (re.compile(r"(?:budget|bujet|dana|anggaran)\D{0,12}(\d[\d.,]*)" + f"({PER_HEAD})?"), 1),
]
MAX_ITEMS = 3
GUESTS_PER_SIDE = 20  # asumsi: 1 tumpeng mini per 20 tamu, belum dikonfirmasi pemilik
MAIN_CATEGORIES = {"box", "liwet", "bowl"}
SIDE_CATEGORIES = {"tumpeng"}


def rupiah(n: int) -> str:
    return f"Rp{n:,}".replace(",", ".")


def parse_guests(text: str) -> int | None:
    m = GUESTS.search(text.lower())
    if not m:
        return None
    n = int(m.group(1))
    return n if n > 0 else None


def _to_number(raw: str, multiplier: int) -> float:
    if multiplier == 1:  # nilai penuh: titik/koma = pemisah ribuan
        return float(re.sub(r"[.,]", "", raw))
    return float(raw.replace(",", "."))  # 1,5 jt -> 1.5


def parse_budget(text: str) -> tuple[int, bool] | None:
    """Kembalikan (nilai, per_kepala) atau None."""
    low = text.lower()
    for pattern, multiplier in BUDGET_PATTERNS:
        m = pattern.search(low)
        if m:
            value = int(round(_to_number(m.group(1), multiplier) * multiplier))
            if value > 0:
                return value, bool(m.group(2))
    return None


def _line(menu: Mapping, wanted: int) -> dict:
    qty, capped = order.normalize_qty(wanted, int(menu["minimum_order"]))
    return {
        "slug": menu["slug"], "name": menu["name"], "quantity": qty,
        "unit": menu["price_unit"], "unitPrice": int(menu["price"]),
        "subtotal": int(menu["price"]) * qty, "_capped": capped,
    }


def _public(line: dict) -> dict:
    return {k: v for k, v in line.items() if not k.startswith("_")}


def _describe(line: dict) -> str:
    return f"{line['name']} {line['quantity']} {line['unit']} ({rupiah(line['subtotal'])})"


def recommend(message: str, menus: Sequence[Mapping]) -> tuple[str, dict | None]:
    guests = parse_guests(message)
    if guests is None:
        return ("Boleh tahu untuk berapa orang dan kira-kira budgetnya berapa, Kak? "
                "Nanti aku hitungkan pilihan menu yang pas dari katalog."), None

    parsed = parse_budget(message)
    budget = None
    if parsed:
        value, per_head = parsed
        budget = value * guests if per_head else value

    available = [m for m in menus if m.get("available", False)]
    mains = [_line(m, guests) for m in available
             if m.get("category") is None or m.get("category") in MAIN_CATEGORIES]
    side_menus = [m for m in available if m.get("category") in SIDE_CATEGORIES]
    side = None
    if side_menus:
        cheapest_side = min(side_menus, key=lambda m: int(m["price"]))
        side = _line(cheapest_side, -(-guests // GUESTS_PER_SIDE))

    if not mains:
        return ("Maaf Kak, saat ini belum ada menu yang tersedia di katalog. "
                "Silakan tanyakan langsung ke pemilik lewat tombol WhatsApp ya."), None

    if budget is not None:
        by_price = sorted(mains, key=lambda o: (-o["unitPrice"], o["subtotal"]))
        combo = [o for o in by_price if side and o["subtotal"] + side["subtotal"] <= budget]
        alone = [o for o in by_price if o["subtotal"] <= budget]
        if combo:
            ranked, extra = combo, side
        elif alone:
            ranked, extra = alone, None
        else:
            cheapest = min(mains, key=lambda o: o["subtotal"])
            return (f"Maaf Kak, untuk {guests} orang dengan budget {rupiah(budget)} belum ada menu "
                    f"yang pas. Pilihan termurah {cheapest['name']} sekitar "
                    f"{rupiah(cheapest['subtotal'])}. Harga akhir bisa dikonfirmasi ke pemilik "
                    f"lewat WhatsApp ya."), None
    else:
        ranked, extra = sorted(mains, key=lambda o: o["subtotal"]), side

    lines = [ranked[0]] + ([extra] if extra else [])
    alts = ranked[1:MAX_ITEMS]
    total = sum(line["subtotal"] for line in lines)

    budget_txt = f" dengan budget {rupiah(budget)}" if budget is not None else ""
    reply = (f"Untuk {guests} orang{budget_txt}, ini pilihan yang pas: "
             + " dan ".join(_describe(line) for line in lines)
             + f". Estimasi {rupiah(total)}.")
    if alts:
        reply += (" Alternatif menu utama: "
                  + ", ".join(f"{a['name']} ({rupiah(a['subtotal'])})" for a in alts) + ".")
    if any(line["_capped"] for line in lines):
        reply += (f" Jumlah per menu di chat dibatasi, jadi untuk {guests} orang silakan atur "
                  "langsung dengan pemilik.")
    reply += " Harga akhir dikonfirmasi pemilik lewat WhatsApp ya, Kak."

    recommendation = {
        "guests": guests,
        "budget": budget,
        "currency": "IDR",
        "estimatedTotal": total,
        "items": [_public(line) for line in lines],
    }
    return reply, recommendation
