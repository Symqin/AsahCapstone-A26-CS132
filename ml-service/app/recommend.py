"""Rekomendasi menu berbasis aturan (route "rule").

Pilihan menu dan total selalu dihitung dari katalog yang dikirim Express,
bukan oleh LLM (kontrak API, perilaku tepi).

Aturan versi awal (perlu disepakati tim):
- Jumlah tamu dibaca dari "50 orang", "30 porsi", "40 pax", dst.
- Budget dibaca dari "2 juta", "1,5jt", "500rb", "Rp1.500.000", "budget 1500000"
  (termasuk salah ketik umum: budet, buget, budjet, bujet, bujed, bajet).
  Budget yang diikuti "per orang/porsi" dianggap per kepala lalu dikali jumlah tamu.
- Menu utama (kategori box, liwet, bowl) dihitung per orang: jumlah = tamu, minimal
  minimum order, lalu dirapikan dengan aturan keranjang (order.normalize_qty).
- Tumpeng (kategori tumpeng) OPSIONAL: hanya masuk kalau user menyebutnya. Jumlahnya
  angka tepat di dekat nama tumpeng ("tumpeng 2", "3 tumpeng mini"); tanpa angka pakai
  minimum order, bukan jumlah tamu. Kalau tidak disebut, tumpeng hanya ditawarkan di teks.
  Alasan: di data transaksi dummy 2025 tumpeng mini hampir selalu dipesan sendiri, bukan
  sebagai pelengkap (kombinasi utama + tumpeng hanya 1 dari 71 order >= 20 porsi). Rasio
  otomatis 1 per 20 dari desain Figma dihapus sampai pemilik mengonfirmasi.
- Kategori "lain" tidak direkomendasikan. Menu tanpa category diperlakukan sebagai menu
  utama tanpa pelengkap, sama seperti versi sebelumnya.
- Ada budget: pilih menu utama termahal yang masih muat bersama pelengkap. Kalau tidak
  ada kombinasi yang muat, tumpeng dilepas dan user diberi tahu. Tanpa budget: Nasi Box
  (kategori box) termurah, karena paling sering dipesan di data transaksi dummy 2025; kalau
  tidak ada menu box, menu utama total termurah.
"""
from __future__ import annotations

import functools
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
    (re.compile(r"(?:budget|budjet|budet|buget|bujet|bujed|bajet|dana|anggaran)\D{0,12}(\d[\d.,]*)" + f"({PER_HEAD})?"), 1),
]
MAX_ITEMS = 3
MAIN_CATEGORIES = {"box", "liwet", "bowl"}
SIDE_CATEGORIES = {"tumpeng"}
DEFAULT_CATEGORY = "box"  # pilihan tanpa budget; keputusan tim 9 Des, belum dari pemilik

# Jenis acara (sama dengan pilihan di Beranda). Kata kunci dicocokkan setelah huruf kecil.
# Aturan diambil dari data/raw/transaksi_dummy_2025 (versi cleaned_v2, hanya status Selesai),
# dengan memetakan jenis acara ke segmen pelanggan. Data ini DUMMY, jadi perlu dikonfirmasi pemilik:
# - jumat_berkah -> Donatur Jumat Berkah (45 order): menu terbanyak Rice Bowl Bento (17 order).
# - arisan       -> Arisan/Keluarga (29 order): Nasi Box Nasi Kuning (17 order). Satu-satunya
#                   segmen yang memesan Tumpeng Mini (4 order, 3 di antaranya bersama menu utama),
#                   jadi tumpeng ditawarkan lebih jelas di teks, TIDAK otomatis masuk keranjang.
# - rapat_kantor -> Perusahaan/Pabrik (8 order): Nasi Box Katsu (4 order).
# - syukuran, ulang_tahun: tidak ada segmen yang cocok di data, jadi pilihan menu tetap default.
# Preferensi hanya dipakai tanpa budget; dengan budget aturan budget tetap berlaku. Hanya menu
# teratas yang dipakai (selisih menu berikutnya di data kecil); kalau tidak tersedia, kembali ke default.
EVENT_TYPES = [
    ("jumat_berkah", "Jum'at berkah", re.compile(r"\bjum'?at\s*berkah\b|\bberkah\b")),
    ("ulang_tahun", "ulang tahun", re.compile(r"\bulang\s*tahun\b|\bultah\b|\bbirthday\b")),
    ("syukuran", "syukuran", re.compile(r"\bsyukuran\b|\bselametan\b|\bslametan\b|\btasyakuran\b")),
    ("arisan", "arisan", re.compile(r"\barisan\b")),
    ("rapat_kantor", "rapat kantor", re.compile(r"\brapat\b|\bmeeting\b|\bkantor\b")),
]
EVENT_PREFERRED = {  # slug menu, urut dari yang paling sering dipesan segmen itu
    "jumat_berkah": ["rice-bowl-bento"],
    "arisan": ["nasi-box-nasi-kuning"],
    "rapat_kantor": ["nasi-box-katsu"],
}
TUMPENG_EVENTS = {"arisan"}


def parse_event(text: str) -> tuple[str, str] | None:
    """(kode, label) jenis acara yang disebut user, atau None."""
    low = text.lower()
    for code, label, pattern in EVENT_TYPES:
        if pattern.search(low):
            return code, label
    return None


def rupiah(n: int) -> str:
    return f"Rp{n:,}".replace(",", ".")


_NUM_WORDS = ("satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan",
              "sepuluh", "beberapa")


@functools.cache
def _group_pattern() -> re.Pattern:
    # Dibangun saat dipakai: order.GROUP_UNITS belum ada ketika modul ini dimuat (impor melingkar).
    return re.compile(r"(?<!\w)(?:(?:\d{1,3}|" + "|".join(_NUM_WORDS) + r")\s+|se-?\s*)(?:"
                      + "|".join(order.GROUP_UNITS) + r")\b", re.I)


def parse_group(text: str) -> str | None:
    """Ukuran kelompok tanpa jumlah orang ("3 RT", "sekampung"), sesuai tulisan user."""
    m = _group_pattern().search(text)
    return m.group(0) if m else None


def ask_portions(group: str) -> str:
    return (f"Untuk {group} kira-kira butuh berapa porsi, Kak? Sebutkan jumlahnya, "
            "nanti aku hitungkan pilihan menu yang pas dari katalog.")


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
        "_category": menu.get("category"), "_minimum": int(menu["minimum_order"]),
    }


def _public(line: dict) -> dict:
    return {k: v for k, v in line.items() if not k.startswith("_")}


def _describe(line: dict) -> str:
    return f"{line['name']} {line['quantity']} {line['unit']} ({rupiah(line['subtotal'])})"


def _side_request(message: str, side_menus: Sequence[Mapping]) -> dict | None:
    """Tumpeng yang disebut user di pesan, dengan jumlahnya. None kalau tidak disebut."""
    msg = order._tokens(message)
    best = None  # (run, start, menu)
    for m in sorted(side_menus, key=lambda m: int(m["price"])):
        name = [t for t in order._tokens(order._clean_name(m["name"])) if not t.isdigit()]
        run, start = order._longest_run(msg, name) if name else (0, -1)
        if run and (best is None or run > best[0]):
            best = (run, start, m)
    if best is None:
        return None
    run, start, menu = best
    qty, pos = order._requested_qty(message, msg, start, start + run, set())
    # Tanpa angka di dekat nama, _requested_qty jatuh ke jumlah tamu; itu bukan jumlah tumpeng.
    line = _line(menu, qty if pos is not None else None)
    line["_default_qty"] = pos is None
    return line


def recommend(message: str, menus: Sequence[Mapping]) -> tuple[str, dict | None]:
    guests = parse_guests(message)
    if guests is None and (group := parse_group(message)):
        return ask_portions(group), None
    if guests is None:
        return ("Boleh tahu untuk berapa orang dan kira-kira budgetnya berapa, Kak? "
                "Nanti aku hitungkan pilihan menu yang pas dari katalog."), None

    event = parse_event(message)
    event_code = event[0] if event else None
    parsed = parse_budget(message)
    budget = None
    if parsed:
        value, per_head = parsed
        budget = value * guests if per_head else value

    available = [m for m in menus if m.get("available", False)]
    mains = [_line(m, guests) for m in available
             if m.get("category") is None or m.get("category") in MAIN_CATEGORIES]
    side_menus = [m for m in available if m.get("category") in SIDE_CATEGORIES]
    side = _side_request(message, side_menus)

    if not mains:
        return ("Maaf Kak, saat ini belum ada menu yang tersedia di katalog. "
                "Silakan tanyakan langsung ke pemilik lewat WhatsApp di bagian bawah halaman ya."), None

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
        # Tanpa budget: Nasi Box termurah (paling sering dipesan di data transaksi dummy
        # 2025); tidak ada box -> termurah. Alternatif: menu lain, termurah dulu.
        by_total = sorted(mains, key=lambda o: o["subtotal"])
        first = next((o for o in by_total if o["_category"] == DEFAULT_CATEGORY), by_total[0])
        for slug in EVENT_PREFERRED.get(event_code, []):
            pick = next((o for o in by_total if o["slug"] == slug), None)
            if pick:
                first = pick
                break
        ranked, extra = [first] + [o for o in by_total if o is not first], side

    lines = [ranked[0]] + ([extra] if extra else [])
    side_dropped = side is not None and extra is None
    alts = ranked[1:MAX_ITEMS]
    total = sum(line["subtotal"] for line in lines)

    budget_txt = f" dengan budget {rupiah(budget)}" if budget is not None else ""
    event_txt = f"{event[1]} " if event else ""
    reply = (f"Untuk {event_txt}{guests} orang{budget_txt}, ini pilihan yang pas: "
             + " dan ".join(_describe(line) for line in lines)
             + f". Estimasi {rupiah(total)}.")
    main = lines[0]
    if guests < main["_minimum"]:
        reply += (f" Pesanan {main['name']} minimum {main['_minimum']} {main['unit']}, jadi untuk "
                  f"{guests} orang aku isi {main['quantity']} {main['unit']}.")
    if alts:
        reply += (" Alternatif menu utama: "
                  + ", ".join(f"{a['name']} ({rupiah(a['subtotal'])})" for a in alts) + ".")
    if side_dropped:
        reply += f" {side['name']} belum masuk budget, jadi belum aku masukkan."
    elif side is None and side_menus:
        offer = min(side_menus, key=lambda m: int(m["price"]))
        if event_code in TUMPENG_EVENTS:
            reply += (f" Untuk {event[1]} sering juga ditambah {offer['name']} "
                      f"({rupiah(int(offer['price']))}/{offer['price_unit']}), sebut saja jumlahnya "
                      "kalau mau ditambahkan.")
        else:
            reply += (f" Kalau mau tambah {offer['name']} ({rupiah(int(offer['price']))}/"
                      f"{offer['price_unit']}), sebut saja jumlahnya ya.")
    elif side is not None and side["_default_qty"]:
        reply += (f" {side['name']} aku isi {side['quantity']} {side['unit']}, jumlahnya "
                  "bisa diubah di keranjang.")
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
