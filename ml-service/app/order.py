"""Rule intent "pemesanan": cocokkan pesan dengan nama menu di katalog, lalu
usulkan item untuk keranjang. Tanpa LLM, tanpa state percakapan.

- exact       : seluruh kata nama menu muncul berurutan di pesan -> semua menu yang disebut lengkap
                (nama yang berada di dalam nama lain yang lebih panjang, mis. "tumpeng" di
                "tumpeng mini", tidak dihitung). Menu lain yang namanya disingkat ("rice bowl ayam
                suwir") ikut masuk kalau singkatannya minimal MIN_SHORT_RUN kata, tidak menimpa nama
                yang sudah cocok, dan tidak sama panjangnya dengan menu lain (singkatan ambigu
                seperti "rice bowl" tidak ditebak)
- partial     : sebagian nama cocok (mis. "nasi box") -> semua menu dengan kecocokan terpanjang
- unavailable : yang cocok hanya menu tidak tersedia -> saran menu lain
- none        : tidak ada yang cocok -> keranjang kosong, bot tanya menu mana (nama menu tersedia
                disebut di teks). Kalau jumlah tamu disebut, chat.py mengalihkan ke rekomendasi.

Angka pengganti huruf di kata yang diawali huruf dibaca sebagai huruf ("m4t4h4ri" -> "matahari").
`requested` = True kalau jumlah diambil dari pesan (bukan minimum order); dipakai chat.py
sebagai bukti pesanan saat classifier ragu.

Jumlah awal: angka tepat sebelum atau sesudah nama menu ("50 nasi box", "tumpeng 3"), atau pola "30 orang/porsi/box",
atau minimum order. Angka tanggal/waktu ("tanggal 12", "2 hari lagi", "12 desember") diabaikan.
Kalau beberapa menu disebut lengkap, satu angka hanya dipakai satu menu.
Lalu disesuaikan ke aturan keranjang (docs/CLAUDE.md 7.3): tidak di bawah minimum, dan untuk
menu minimum >= 20 naik per kelipatan 5 dari minimum. Jumlah di atas MAX_QTY dipotong dan
pelanggan diarahkan ke pemilik.
Pelanggan tetap mengatur jumlah di kartu menu sebelum masuk keranjang.
"""
from __future__ import annotations

import math
import re
from typing import Mapping, Sequence

# Modul, bukan nama: recommend.py juga mengimpor order (impor melingkar).
from . import recommend

MAX_SUGGESTIONS = 6
MIN_SHORT_RUN = 2  # singkatan nama menu minimal 2 kata berurutan ("rice bowl ayam suwir")
BIG_STEP_MIN = 20  # minimum >= 20 -> stepper kelipatan 5
BIG_STEP = 5
# Batas atas sementara per menu. Asumsi tim ML, belum dikonfirmasi pemilik Dee Kitchen.
MAX_QTY = 1000

# Kata sebelum angka yang menandai angka itu tanggal/waktu, bukan jumlah ("tanggal 12 nasi box").
_NOT_QTY_BEFORE = {"tanggal", "tgl", "jam", "pukul", "hari"}
# Satuan kelompok yang jumlah orangnya tidak tentu ("3 rt", "4 keluarga"). Angka di depannya
# bukan jumlah porsi; bot menanyakan porsinya (lihat recommend.parse_group).
GROUP_UNITS = ("rt", "rw", "keluarga", "kk", "rumah", "kampung", "desa", "kelurahan",
               "lingkungan", "komplek", "kompleks", "gang", "warga")
# Kata sesudah angka yang menandai angka itu waktu/tanggal ("nasi box 2 hari lagi", "tumpeng 12 desember").
_NOT_QTY_AFTER = {
    "hari", "minggu", "bulan", "tahun", "jam", "menit", "pagi", "siang", "sore", "malam",
    "januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september",
    "oktober", "november", "desember", *GROUP_UNITS,
    "jan", "feb", "mar", "apr", "jun", "jul", "agu", "agt", "ags", "sep", "okt", "nov", "des",
}


# Kata pengisi yang dilompati saat mencari angka di dekat nama menu ("tumpeng dong 90").
# Sengaja sempit: kata bermakna ("untuk", "rt") tetap memutus supaya angka lain tidak salah baca.
_FILLER = {"dong", "deh", "ya", "yaa", "yah", "kak", "ka", "min", "sis", "gan", "aja", "saja",
           "sih", "nih", "lah", "yg", "yang", "sebanyak", "sejumlah", "boleh"}


def _clean_name(name: str) -> str:
    return re.sub(r"\[[^\]]*\]\s*", "", str(name)).strip()


_LEET = str.maketrans("013457", "oieast")


def _tokens(text: str) -> list[str]:
    # Angka yang nempel di depan huruf dipisah ("5pcs" -> "5", "pcs"; "12desember" -> "12", "desember").
    # Kata yang diawali huruf dan berisi angka dibaca sebagai huruf ("l1w3t" -> "liwet").
    raw = re.findall(r"\d+(?=[a-z])|[a-z0-9]+", text.lower())
    return [t.translate(_LEET) if t[0].isalpha() and not t.isalpha() else t for t in raw]


def _longest_run(msg: list[str], name: list[str]) -> tuple[int, int]:
    """Panjang potongan nama terpanjang yang muncul berurutan di pesan, dan posisi awalnya di pesan."""
    best, start = 0, -1
    for i in range(len(msg)):
        for j in range(len(name)):
            k = 0
            while i + k < len(msg) and j + k < len(name) and msg[i + k] == name[j + k]:
                k += 1
            if k > best:
                best, start = k, i
    return best, start


def _step_up(q: int, minimum: int) -> int:
    if minimum >= BIG_STEP_MIN and (q - minimum) % BIG_STEP:
        q = minimum + math.ceil((q - minimum) / BIG_STEP) * BIG_STEP
    return q


def _cap(minimum: int) -> int:
    """Jumlah valid terbesar yang tidak melewati MAX_QTY (tetap kelipatan stepper)."""
    if minimum >= MAX_QTY:
        return minimum
    if minimum >= BIG_STEP_MIN:
        return minimum + (MAX_QTY - minimum) // BIG_STEP * BIG_STEP
    return MAX_QTY


def normalize_qty(qty: int | None, minimum: int) -> tuple[int, bool]:
    """Kembalikan (jumlah sesuai aturan keranjang, dipotong_ke_batas_atas)."""
    q = _step_up(max(qty or minimum, minimum), minimum)
    cap = _cap(minimum)
    return (cap, True) if q > cap else (q, False)


def _qty_at(msg: list[str], i: int, used: set[int]) -> int | None:
    if not (0 <= i < len(msg)) or i in used or not msg[i].isdigit():
        return None
    if i - 1 >= 0 and msg[i - 1] in _NOT_QTY_BEFORE:
        return None
    if i + 1 < len(msg) and msg[i + 1] in _NOT_QTY_AFTER:
        return None
    n = int(msg[i])
    return n if n > 0 else None


def _requested_qty(message: str, msg: list[str], start: int, end: int,
                   used: set[int]) -> tuple[int | None, int | None]:
    """Angka tepat sebelum nama menu ("50 nasi box") atau tepat sesudahnya ("tumpeng 3").
    Kembalikan (jumlah, posisi token angka) agar angka yang sama tidak dipakai menu lain."""
    for i, step in ((start - 1, -1), (end, 1)):
        while 0 <= i < len(msg) and msg[i] in _FILLER:
            i += step
        n = _qty_at(msg, i, used)
        if n is not None:
            return n, i
    return recommend.parse_guests(message), None


def _drop_nested(exact: list[tuple]) -> list[tuple]:
    """Buang nama yang posisinya di dalam nama lain yang lebih panjang ("tumpeng" di "tumpeng mini")."""
    keep = []
    for run, ex, start, m in exact:
        inside = any(o_start <= start and start + run <= o_start + o_run and o_run > run
                     for o_run, _, o_start, _ in exact)
        if not inside:
            keep.append((run, ex, start, m))
    return sorted(keep, key=lambda s: s[2])


def _overlaps(a: tuple, b: tuple) -> bool:
    return a[2] < b[2] + b[0] and b[2] < a[2] + a[0]


def _shortened(hits: list[tuple], chosen: list[tuple]) -> list[tuple]:
    """Menu yang disebut dengan singkatan di luar nama yang sudah cocok penuh.
    Dipilih hanya kalau singkatannya paling panjang di posisinya (tidak seri dengan menu lain)."""
    rest = [s for s in hits if not s[1] and s[0] >= MIN_SHORT_RUN
            and not any(_overlaps(s, c) for c in chosen)]
    return [s for s in rest
            if not any(o is not s and _overlaps(s, o) and o[0] >= s[0] for o in rest)]


def match_order(message: str, menus: Sequence[Mapping]) -> dict:
    msg = _tokens(message)
    scored = []  # (run, exact, start, menu)
    for m in menus:
        name = [t for t in _tokens(_clean_name(m["name"])) if not t.isdigit()]
        if not name:
            continue
        run, start = _longest_run(msg, name)
        if run:
            scored.append((run, run == len(name), start, m))

    available = [m for m in menus if m.get("available")]
    hits = [s for s in scored if s[3].get("available")]
    exact = [s for s in hits if s[1]]
    if exact:
        chosen, kind = _drop_nested(exact), "exact"
        chosen = sorted(chosen + _shortened(hits, chosen), key=lambda s: s[2])
    elif hits:
        best = max(s[0] for s in hits)
        chosen, kind = [s for s in hits if s[0] == best], "partial"
    elif scored:
        kind, chosen = "unavailable", [(0, False, -1, m) for m in available]
    else:
        kind, chosen = "none", []

    chosen = chosen[:MAX_SUGGESTIONS]
    items, adjusted, capped, requested = [], False, False, False
    below_min: list[str] = []  # slug yang jumlah mintanya di bawah minimum order
    used: set[int] = set()  # posisi angka yang sudah jadi jumlah menu lain (hanya untuk exact)
    for run, _, start, m in chosen:
        wanted = None
        if kind in ("exact", "partial"):
            wanted, pos = _requested_qty(message, msg, start, start + run, used)
            if kind == "exact" and pos is not None:
                used.add(pos)
        requested = requested or wanted is not None
        qty, cut = normalize_qty(wanted, int(m["minimum_order"]))
        adjusted = adjusted or (wanted is not None and qty != wanted)
        if wanted is not None and wanted < int(m["minimum_order"]):
            below_min.append(m["slug"])
        capped = capped or cut
        items.append({"slug": m["slug"], "qty": qty})
    return {"match": kind, "items": items, "adjusted": adjusted, "capped": capped,
            "requested": requested, "below_min": below_min}


def order_reply(result: dict, menus: Sequence[Mapping]) -> str:
    by_slug = {m["slug"]: m for m in menus}
    items = result["items"]
    if result["match"] == "none":
        names = [_clean_name(m["name"]) for m in menus if m.get("available")][:MAX_SUGGESTIONS]
        if names:
            return ("Menu mana yang mau Kakak pesan? Yang tersedia: " + ", ".join(names)
                    + ". Sebut nama menu dan jumlahnya ya.")
    if not items:
        return ("Maaf Kak, saat ini belum ada menu yang bisa dipesan di katalog. "
                "Silakan tanyakan langsung ke pemilik lewat tombol WhatsApp ya.")
    kind = result["match"]

    def label(item):
        m = by_slug[item["slug"]]
        return f"{_clean_name(m['name'])} {item['qty']} {m['price_unit']}"

    if kind in ("exact", "partial") and len(items) == 1:
        m = by_slug[items[0]["slug"]]
        text = (f"Siap, Kak. {_clean_name(m['name'])} aku siapkan {items[0]['qty']} "
                f"{m['price_unit']}. Cek jumlahnya, lalu masukkan ke keranjang ya.")
    elif kind == "exact":
        parts = [label(i) for i in items]
        listed = ", ".join(parts[:-1]) + " dan " + parts[-1]
        text = f"Siap, Kak. Aku siapkan {listed}. Cek jumlahnya, lalu masukkan ke keranjang ya."
    elif kind == "partial":
        text = (f"Ada {len(items)} pilihan yang cocok, Kak. Pilih menunya, atur jumlahnya, "
                "lalu masukkan ke keranjang ya.")
    else:  # unavailable
        text = ("Maaf Kak, menu itu sedang tidak tersedia. Ini pilihan lain dari katalog, "
                "atur jumlahnya lalu masukkan ke keranjang ya.")
    if result.get("capped"):
        text += (f" Lewat chat maksimal {MAX_QTY} per menu. Untuk jumlah lebih besar, "
                 "silakan hubungi pemilik lewat tombol WhatsApp ya.")
    elif result.get("below_min"):
        notes = [f"{_clean_name(by_slug[s]['name'])} minimum {by_slug[s]['minimum_order']} "
                 f"{by_slug[s]['price_unit']}" for s in result["below_min"]]
        text += f" Pesanan {', '.join(notes)}, jadi jumlahnya aku naikkan ke minimum."
    elif result["adjusted"]:
        text += " Jumlahnya aku sesuaikan dengan minimum dan kelipatan pesanan."
    return text
