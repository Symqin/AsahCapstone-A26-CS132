"""Rule intent "pemesanan": cocokkan pesan dengan nama menu di katalog, lalu
usulkan item untuk keranjang. Tanpa LLM, tanpa state percakapan.

- exact       : seluruh kata nama menu muncul berurutan di pesan -> menu itu saja
- partial     : sebagian nama cocok (mis. "nasi box") -> semua menu dengan kecocokan terpanjang
- unavailable : yang cocok hanya menu tidak tersedia -> saran menu lain
- none        : tidak ada yang cocok -> saran menu tersedia sesuai urutan katalog

Jumlah awal: angka tepat sebelum atau sesudah nama menu ("50 nasi box", "tumpeng 3"), atau pola "30 orang/porsi/box",
atau minimum order. Lalu disesuaikan ke aturan keranjang (docs/CLAUDE.md 7.3): tidak di bawah
minimum, dan untuk menu minimum >= 20 naik per kelipatan 5 dari minimum.
Pelanggan tetap mengatur jumlah di kartu menu sebelum masuk keranjang.
"""
from __future__ import annotations

import math
import re
from typing import Mapping, Sequence

from .recommend import parse_guests

MAX_SUGGESTIONS = 6
BIG_STEP_MIN = 20  # minimum >= 20 -> stepper kelipatan 5
BIG_STEP = 5


def _clean_name(name: str) -> str:
    return re.sub(r"\[[^\]]*\]\s*", "", str(name)).strip()


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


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


def normalize_qty(qty: int | None, minimum: int) -> int:
    q = max(qty or minimum, minimum)
    if minimum >= BIG_STEP_MIN and (q - minimum) % BIG_STEP:
        q = minimum + math.ceil((q - minimum) / BIG_STEP) * BIG_STEP
    return q


def _requested_qty(message: str, msg: list[str], start: int, end: int) -> int | None:
    """Angka tepat sebelum nama menu ("50 nasi box") atau tepat sesudahnya ("tumpeng 3")."""
    for i in (start - 1, end):
        if 0 <= i < len(msg) and msg[i].isdigit():
            n = int(msg[i])
            return n if n > 0 else None
    return parse_guests(message)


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
        longest = max(s[0] for s in exact)
        chosen, kind = [s for s in exact if s[0] == longest], "exact"
    elif hits:
        best = max(s[0] for s in hits)
        chosen, kind = [s for s in hits if s[0] == best], "partial"
    else:
        kind = "unavailable" if scored else "none"
        chosen = [(0, False, -1, m) for m in available]

    chosen = chosen[:MAX_SUGGESTIONS]
    items, adjusted = [], False
    for run, _, start, m in chosen:
        wanted = (_requested_qty(message, msg, start, start + run)
                  if kind in ("exact", "partial") else None)
        qty = normalize_qty(wanted, int(m["minimum_order"]))
        adjusted = adjusted or (wanted is not None and qty != wanted)
        items.append({"slug": m["slug"], "qty": qty})
    return {"match": kind, "items": items, "adjusted": adjusted}


def order_reply(result: dict, menus: Sequence[Mapping]) -> str:
    by_slug = {m["slug"]: m for m in menus}
    items = result["items"]
    if not items:
        return ("Maaf Kak, saat ini belum ada menu yang bisa dipesan di katalog. "
                "Silakan tanyakan langsung ke pemilik lewat tombol WhatsApp ya.")
    kind = result["match"]
    if kind in ("exact", "partial") and len(items) == 1:
        m = by_slug[items[0]["slug"]]
        text = (f"Siap, Kak. {_clean_name(m['name'])} aku siapkan {items[0]['qty']} "
                f"{m['price_unit']}. Cek jumlahnya, lalu masukkan ke keranjang ya.")
    elif kind in ("exact", "partial"):
        text = (f"Ada {len(items)} pilihan yang cocok, Kak. Pilih menunya, atur jumlahnya, "
                "lalu masukkan ke keranjang ya.")
    elif kind == "unavailable":
        text = ("Maaf Kak, menu itu sedang tidak tersedia. Ini pilihan lain dari katalog, "
                "atur jumlahnya lalu masukkan ke keranjang ya.")
    else:
        text = ("Menu mana yang mau Kakak pesan? Ini beberapa pilihan dari katalog, "
                "atur jumlahnya lalu masukkan ke keranjang ya.")
    if result["adjusted"]:
        text += " Jumlahnya aku sesuaikan dengan minimum dan kelipatan pesanan."
    return text
