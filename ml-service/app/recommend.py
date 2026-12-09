"""Rekomendasi menu berbasis aturan (route "rule").

Pilihan menu dan total selalu dihitung dari katalog yang dikirim Express,
bukan oleh LLM (kontrak API, perilaku tepi).

Aturan versi awal (perlu disepakati tim):
- Jumlah tamu dibaca dari "50 orang", "30 porsi", "40 pax", dst.
- Budget dibaca dari "2 juta", "1,5jt", "500rb", "Rp1.500.000", "budget 1500000".
  Budget yang diikuti "per orang/porsi" dianggap per kepala lalu dikali jumlah tamu.
- Semua menu dihitung per orang: jumlah = max(tamu, minimum order menu).
- Ada budget: pilih menu termahal yang masih muat (asumsi: paling lengkap).
  Tanpa budget: urut dari total termurah.
"""
from __future__ import annotations

import re
from typing import Mapping, Sequence

GUESTS = re.compile(r"(\d{1,5})\s*(?:orang|org|porsi|pax|tamu|peserta|undangan|box)\b")
PER_HEAD = r"(?=\s*(?:/|per)\s*(?:orang|org|porsi|pax|box|kepala))"
BUDGET_PATTERNS = [
    (re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:jt|juta)\b" + f"({PER_HEAD})?"), 1_000_000),
    (re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:rb|ribu|k)\b" + f"({PER_HEAD})?"), 1_000),
    (re.compile(r"rp\.?\s*(\d{1,3}(?:[.,]\d{3})+|\d+)" + f"({PER_HEAD})?"), 1),
    (re.compile(r"(?:budget|bujet|dana|anggaran)\D{0,12}(\d[\d.,]*)" + f"({PER_HEAD})?"), 1),
]
MAX_ITEMS = 3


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

    options = []
    for m in menus:
        if not m.get("available", False):
            continue
        qty = max(guests, int(m["minimum_order"]))
        options.append({
            "slug": m["slug"], "name": m["name"], "quantity": qty,
            "unit": m["price_unit"], "unitPrice": int(m["price"]),
            "subtotal": int(m["price"]) * qty,
        })
    if not options:
        return ("Maaf Kak, saat ini belum ada menu yang tersedia di katalog. "
                "Silakan tanyakan langsung ke pemilik lewat tombol WhatsApp ya."), None

    if budget is not None:
        fits = sorted((o for o in options if o["subtotal"] <= budget),
                      key=lambda o: (-o["unitPrice"], o["subtotal"]))
        if not fits:
            cheapest = min(options, key=lambda o: o["subtotal"])
            return (f"Maaf Kak, untuk {guests} orang dengan budget {rupiah(budget)} belum ada menu "
                    f"yang pas. Pilihan termurah {cheapest['name']} sekitar "
                    f"{rupiah(cheapest['subtotal'])}. Harga akhir bisa dikonfirmasi ke pemilik "
                    f"lewat WhatsApp ya."), None
        ranked = fits
    else:
        ranked = sorted(options, key=lambda o: o["subtotal"])

    top = ranked[0]
    alts = ranked[1:MAX_ITEMS]
    budget_txt = f" dengan budget {rupiah(budget)}" if budget is not None else ""
    reply = (f"Untuk {guests} orang{budget_txt}, pilihan yang pas: {top['name']} "
             f"{top['quantity']} {top['unit']}, estimasi {rupiah(top['subtotal'])}.")
    if alts:
        reply += " Alternatif: " + ", ".join(f"{a['name']} ({rupiah(a['subtotal'])})" for a in alts) + "."
    reply += " Harga akhir dikonfirmasi pemilik lewat WhatsApp ya, Kak."

    recommendation = {
        "guests": guests,
        "budget": budget,
        "currency": "IDR",
        "estimatedTotal": top["subtotal"],
        "items": [top],
    }
    return reply, recommendation
