"""Logika /v1/chat tanpa FastAPI: intent -> template, rule, LLM, atau fallback.

Routing (docs/api/kontrak-api-chat.md):
- confidence < THRESHOLD           -> cek bukti rule dulu (lihat _evidence), kalau tidak ada -> LLM
- sapaan, di_luar_konteks          -> template (di_luar_konteks tidak memanggil LLM)
- keluhan                          -> template + action
- pemesanan                        -> rule: cocokkan menu, usulkan item keranjang (order.py)
- rekomendasi                      -> rule (dihitung kode dari katalog)
- tanya_menu, info_pemesanan       -> LLM
- LLM gagal / tidak dikonfigurasi  -> FAQ statis, route "fallback", degraded true

Bukti rule saat classifier ragu (sejak 9 Des, penambal sampai classifier dilatih ulang
dengan data DS): menu disebut bersama jumlahnya -> pemesanan; jumlah tamu disebut ->
rekomendasi. Intent "keluhan" tidak dialihkan. Field `intent` di respons berisi intent yang
dipakai menjawab; `confidence` tetap nilai classifier.
Pemesanan tanpa menu yang cocok tapi ada jumlah tamu -> rekomendasi.

Pesan lanjutan yang hanya menyebut jumlah ("25 porsi ya") setelah user menyebut satu menu
di 2 pesan terakhirnya -> pemesanan menu itu (follow_up_order, sejak 18 Des 2026). Sebelumnya
pesan seperti ini jatuh ke rekomendasi dan menyarankan menu lain.

Modul ini sengaja tidak mengimpor FastAPI/pydantic supaya bisa dites dengan
unittest biasa. Input adalah dict sesuai kontrak; validasi skema ada di main.py.
"""
from __future__ import annotations

import logging
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Mapping, Protocol, Sequence

from .classifier import THRESHOLD, Prediction
from .llm import AllProvidersFailed, LLMRouter
from .privacy import mask_pii
from .order import match_order, normalize_qty, order_reply
from .recommend import parse_event, parse_group, parse_guests, recommend, rupiah

log = logging.getLogger("dee.chat")

# v2 (18 Des 2026): tombol "Pesan via WhatsApp" di v1 tidak ada di UI; diganti alur
# keranjang -> detail acara -> "Kirim ke WhatsApp", dan tanpa emoji. v1 disimpan untuk jejak eval.
PROMPT_PATH = Path(__file__).parent / "prompts" / "system_v2.txt"
WIB = timezone(timedelta(hours=7))
HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
         "Agustus", "September", "Oktober", "November", "Desember"]
MAX_REPLY = 500
LLM_TEMPERATURE = 0.3

TEMPLATES = {
    "sapaan": ("Halo Kak, selamat datang di Dee Kitchen! Aku bisa bantu info menu, "
               "cara pemesanan, atau rekomendasi paket untuk acaramu. Mau tanya apa?"),
    "di_luar_konteks": ("Maaf Kak, aku hanya bisa membantu seputar menu dan pemesanan Dee Kitchen. "
                        "Ada yang ingin Kakak tanyakan tentang nasi box, tumpeng, atau liwet?"),
    "keluhan": ("Mohon maaf atas ketidaknyamanannya, Kak. Supaya bisa segera ditangani, "
                "silakan sampaikan langsung ke pemilik Dee Kitchen lewat tombol WhatsApp."),
}
ACTIONS = {"keluhan": "contact_owner"}
RULE_INTENTS = {"pemesanan", "rekomendasi"}

FALLBACK_INFO = ("Maaf Kak, aku belum bisa menjawab itu sekarang. Info singkat: pesanan paling lambat H-2 sebelum "
                 "acara, jarak dekat diantar tim Dee Kitchen, jarak jauh lewat kurir online. "
                 "Harga akhir dan kepastian pesanan dikonfirmasi pemilik lewat WhatsApp ya.")
# Tombol WhatsApp di chat hanya muncul dengan action contact_owner (keluhan). Balasan lain
# menunjuk kontak WhatsApp di bagian bawah halaman.
FALLBACK_GENERIC = ("Maaf Kak, aku belum bisa menjawab itu sekarang. Kakak bisa lihat menu di katalog, atau tanya "
                    "langsung ke pemilik lewat WhatsApp di bagian bawah halaman ya.")


class Classifier(Protocol):
    def predict(self, text: str) -> Prediction: ...


# ---------- prompt ----------

def today_wib(now: datetime | None = None) -> str:
    d = (now or datetime.now(WIB)).astimezone(WIB)
    return f"{HARI[d.weekday()]}, {d.day} {BULAN[d.month - 1]} {d.year}"


def clean_name(name: str) -> str:
    # Label teknis seperti "[DUMMY]" tidak boleh sampai ke pelanggan (aturan 9 prompt).
    return re.sub(r"\[[^\]]*\]\s*", "", str(name)).strip()


def format_menu_context(menus: Sequence[Mapping]) -> str:
    if not menus:
        return "(data menu belum tersedia)"
    lines = []
    for m in menus:
        unit = m["price_unit"]
        parts = [clean_name(m["name"]), f"mulai dari {rupiah(int(m['price']))} per {unit}",
                 f"minimal: {m['minimum_order']} {unit}"]
        if m.get("description"):
            parts.append(f"isi: {m['description']}")
        parts.append("tersedia" if m.get("available") else "tidak tersedia")
        lines.append("- " + " | ".join(parts))
    return "\n".join(lines)


def build_system_prompt(template: str, menus: Sequence[Mapping], today: str) -> str:
    return (template.replace("{menu_context}", format_menu_context(menus))
                    .replace("{tanggal_hari_ini}", today))


def to_llm_history(history: Sequence[Mapping]) -> list[tuple[str, str]]:
    """Masking PII, gabung pesan beruntun dengan role sama, dan buang balasan
    assistant di awal: sebagian model Gemini menolak giliran yang tidak berselang-seling."""
    out: list[tuple[str, str]] = []
    for h in history:
        role, text = h["role"], mask_pii(h["content"])
        if not out and role == "assistant":
            continue
        if out and out[-1][0] == role:
            out[-1] = (role, out[-1][1] + "\n" + text)
        else:
            out.append((role, text))
    # Pesan user baru dikirim terpisah; riwayat harus berakhir di assistant.
    if out and out[-1][0] == "user":
        out.append(("assistant", "(tidak ada balasan)"))
    return out


_MD_RULES = [
    (re.compile(r"^[ \t]{0,3}#{1,6}[ \t]+", re.M), ""),     # judul markdown
    (re.compile(r"^[ \t]*[*•][ \t]+", re.M), "- "),        # bullet * atau • jadi "- "
    (re.compile(r"\*\*(.+?)\*\*|__(.+?)__"), r"\1\2"),      # tebal
    (re.compile(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])"), r"\1"),  # miring
    (re.compile(r"[ \t]+$", re.M), ""),                     # spasi di ujung baris
    (re.compile(r"\n{3,}"), "\n\n"),                        # baris kosong beruntun
]


def clean_reply(text: str) -> str:
    """Chat widget menampilkan teks polos, jadi sintaks markdown dari LLM dibuang."""
    for pattern, repl in _MD_RULES:
        text = pattern.sub(repl, text)
    return text.strip()


def fit_reply(text: str, limit: int = MAX_REPLY) -> str:
    """Kontrak: reply 1..500 karakter. Potong di akhir kalimat terdekat."""
    text = text.strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    end = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "), cut.rfind("\n"))
    return (cut[:end + 1] if end > limit // 2 else cut[:limit - 3].rstrip() + "...").strip()


def _evidence(message: str, menus: Sequence[Mapping], intent: str) -> str | None:
    """Intent rule yang didukung isi pesan saat classifier ragu, atau None (-> LLM)."""
    if intent == "keluhan":
        return None
    result = match_order(message, menus)
    if result["match"] in ("exact", "partial") and result["requested"]:
        return "pemesanan"
    if parse_guests(message) or parse_group(message):
        return "rekomendasi"
    return None


# Pesan lanjutan yang hanya berisi jumlah ("25 porsi ya", "jadi 30 aja") memakai menu dari
# pesan user sebelumnya. Kata-kata ini menandai pelanggan minta saran baru, bukan lanjutan.
_ASK_NEW = re.compile(r"\b(rekomendasi|rekomen|saran|sarankan|paket|menu apa|apa aja)\b")
_BARE_QTY = re.compile(r"^\D*?(\d{1,5})\D*$")
FOLLOW_UP_TURNS = 2  # berapa pesan user terakhir yang dicek


def _follow_up_qty(message: str) -> int | None:
    n = parse_guests(message)
    if n:
        return n
    # Angka polos hanya di pesan pendek ("25 ya", "jadi 30 aja"); tanggal/jam tidak dihitung.
    m = _BARE_QTY.match(message.strip().lower())
    if not m or len(message) > 30:
        return None
    if re.search(r"\b(tanggal|tgl|jam|pukul|hari|minggu|bulan|rb|ribu|k|jt|juta)\b", message.lower()):
        return None
    n = int(m.group(1))
    return n if n > 0 else None


def follow_up_order(message: str, history: Sequence[Mapping],
                    menus: Sequence[Mapping]) -> dict | None:
    """Hasil seperti match_order kalau pesan ini hanya menyebut jumlah untuk satu menu yang
    disebut user di giliran sebelumnya; selain itu None (alur biasa)."""
    if _ASK_NEW.search(message.lower()) or parse_group(message):
        return None
    if match_order(message, menus)["match"] != "none":
        return None
    qty = _follow_up_qty(message)
    if not qty:
        return None
    users = [h["content"] for h in history if h.get("role") == "user"]
    if users and users[-1].strip() == message.strip():  # jaga-jaga kalau history ikut memuat pesan ini
        users = users[:-1]
    for text in reversed(users[-FOLLOW_UP_TURNS:]):
        prev = match_order(text, menus)
        if prev["match"] not in ("exact", "partial"):
            continue
        if len(prev["items"]) != 1:
            return None  # beberapa menu disebut: jumlah ini untuk yang mana, tidak ditebak
        menu = next(m for m in menus if m["slug"] == prev["items"][0]["slug"])
        minimum = int(menu["minimum_order"])
        q, capped = normalize_qty(qty, minimum)
        return {"match": "exact", "items": [{"slug": menu["slug"], "qty": q}],
                "adjusted": q != qty, "capped": capped, "requested": True,
                "below_min": [menu["slug"]] if qty < minimum else []}
    return None


# ---------- guardrail output dan topik ----------

# Nominal rupiah di jawaban LLM: "Rp15.000", "Rp 15,000", "15 ribu", "15rb", "15k".
_RP = re.compile(r"\brp\.?\s?(\d{1,3}(?:[.,]\d{3})+|\d+)(?![\d.,]*\s?(?:rb|ribu|k|jt|juta)\b)", re.I)
_RIBU = re.compile(r"\b(?:rp\.?\s?)?(\d{1,4})\s?(?:rb|ribu|k)\b", re.I)


def prices_in(text: str) -> set[int]:
    found = {int(re.sub(r"[.,]", "", m.group(1))) for m in _RP.finditer(text)}
    found |= {int(m.group(1)) * 1000 for m in _RIBU.finditer(text)}
    return found


def unknown_prices(text: str, menus: Sequence[Mapping]) -> set[int]:
    """Nominal di jawaban yang bukan harga satuan menu mana pun di katalog. Prompt melarang
    menghitung total, jadi angka lain berarti harga karangan (aturan 1 dan 3 prompt)."""
    return prices_in(text) - {int(m["price"]) for m in menus}


# "rekomendasi film horor" terbaca intent rekomendasi oleh classifier (uji E2E 17 Des).
# Topik non-katering yang jelas, hanya dipakai kalau pesan tidak punya sinyal katering.
_OFF_TOPIC = re.compile(
    r"\b(film|movie|drakor|drama|series|anime|lagu|musik|band|buku|novel|komik|game|gim|"
    r"wisata|liburan|laptop|skincare|baju|sepatu|saham|crypto|kripto|"
    r"jurusan|pacar|nama bayi)\b", re.I)
# Tempat ("hotel", "kampus") dan "hp" sengaja tidak masuk: muncul di pertanyaan antar/kontak.
_CATERING = re.compile(
    r"\b(makan|makanan|menu|paket|nasi|box|tumpeng|liwet|bowl|katering|catering|lauk|porsi|"
    r"acara|pesta|hajatan|konsumsi|snack|kue|ongkir|harga|dp)\b"
    # Kata kerja dicocokkan tanpa batas kata supaya imbuhan ikut: diantar, antarkan, dikirim,
    # mengirim, pesanan, dibayar ("bisa diantar ke kota wisata" bukan off-topic).
    r"|antar|kirim|ngirim|pesan|order|bayar", re.I)


def off_topic(message: str, menus: Sequence[Mapping]) -> bool:
    if not _OFF_TOPIC.search(message) or _CATERING.search(message):
        return False
    return not (parse_guests(message) or parse_group(message) or parse_event(message)
                or match_order(message, menus)["match"] != "none")


def fallback_reply(intent: str, menus: Sequence[Mapping]) -> str:
    if intent == "tanya_menu":
        # Semua menu tersedia (dulu dipotong 5, pelanggan mengira menu lain tidak ada).
        names = [clean_name(m["name"]) for m in menus if m.get("available")]
        if names:
            return fit_reply("Maaf Kak, aku belum bisa menjawab itu sekarang. Menu yang tersedia saat ini: "
                             + ", ".join(names) + ". Detail harga ada di katalog, dan harga akhir "
                             "dikonfirmasi pemilik lewat WhatsApp ya.")
        return FALLBACK_GENERIC
    if intent == "info_pemesanan":
        return FALLBACK_INFO
    return FALLBACK_GENERIC


# ---------- service ----------

class ChatService:
    def __init__(self, classifier: Classifier, router: LLMRouter | None,
                 prompt_template: str | None = None,
                 clock: Callable[[], float] = time.monotonic,
                 today: Callable[[], str] = today_wib):
        self.classifier = classifier
        self.router = router
        self.prompt_template = prompt_template or PROMPT_PATH.read_text(encoding="utf-8")
        self.clock = clock
        self.today = today

    def reply(self, message: str, history: Sequence[Mapping], menus: Sequence[Mapping]) -> dict:
        start = self.clock()
        pred = self.classifier.predict(message)
        intent, conf = pred.intent, pred.confidence
        action = recommendation = cart = route = None
        degraded = False

        follow = None
        if not (conf >= THRESHOLD and intent in TEMPLATES) and intent != "keluhan":
            follow = follow_up_order(message, history, menus)

        if follow:
            rule = "pemesanan"
            log.info("rule_from_history predicted=%s conf=%.2f", intent, conf)
        elif intent != "keluhan" and off_topic(message, menus):
            log.info("off_topic predicted=%s conf=%.2f", intent, conf)
            route, text, rule = "template", TEMPLATES["di_luar_konteks"], None
            intent = "di_luar_konteks"
        elif conf >= THRESHOLD and intent in TEMPLATES:
            route, text = "template", TEMPLATES[intent]
            action = ACTIONS.get(intent)
            rule = None
        elif conf >= THRESHOLD and intent in RULE_INTENTS:
            rule = intent
        else:
            rule = _evidence(message, menus, intent)
            if rule:
                log.info("rule_from_evidence predicted=%s conf=%.2f rule=%s", intent, conf, rule)

        if rule == "pemesanan":
            result = follow or match_order(message, menus)
            if (result["match"] == "none" and parse_guests(message)) or (
                    not result["requested"] and parse_group(message)):
                rule = "rekomendasi"
            else:
                text = order_reply(result, menus)
                if result["items"]:
                    action, cart = "add_to_cart", result["items"]
        if rule == "rekomendasi":
            text, recommendation = recommend(message, menus)
            if recommendation:
                action = "add_to_cart"
                cart = [{"slug": i["slug"], "qty": i["quantity"]} for i in recommendation["items"]]
        if rule:
            route, intent = "rule", rule
        elif route is None:
            route, text, degraded = self._llm(message, history, menus, intent)

        return {
            "reply": fit_reply(text),
            "intent": intent,
            "confidence": round(float(conf), 4),
            "route": route,
            "action": action,
            "recommendation": recommendation,
            "cartSuggestions": cart,
            "degraded": degraded,
            "latency_ms": int((self.clock() - start) * 1000),
        }

    def _llm(self, message, history, menus, intent) -> tuple[str, str, bool]:
        if self.router is None:
            log.warning("llm_not_configured intent=%s", intent)
            return "fallback", fallback_reply(intent, menus), True
        system = build_system_prompt(self.prompt_template, menus, self.today())
        try:
            res = self.router.generate(system, mask_pii(message), LLM_TEMPERATURE,
                                       to_llm_history(history))
        except AllProvidersFailed as e:
            log.warning("llm_fallback intent=%s errors=%s", intent, e.errors)
            return "fallback", fallback_reply(intent, menus), True
        text = clean_reply(res.text)
        bad = unknown_prices(text, menus)
        if bad:
            log.warning("llm_price_mismatch intent=%s prices=%s", intent, sorted(bad))
            return "fallback", fallback_reply(intent, menus), True
        return "llm", text, False
