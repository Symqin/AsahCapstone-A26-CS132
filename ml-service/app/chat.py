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
from .order import match_order, order_reply
from .recommend import parse_group, parse_guests, recommend, rupiah

log = logging.getLogger("dee.chat")

PROMPT_PATH = Path(__file__).parent / "prompts" / "system_v1.txt"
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
FALLBACK_GENERIC = ("Maaf Kak, aku belum bisa menjawab itu sekarang. Kakak bisa lihat menu di katalog, atau tanya "
                    "langsung ke pemilik lewat tombol WhatsApp ya.")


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


def fallback_reply(intent: str, menus: Sequence[Mapping]) -> str:
    if intent == "tanya_menu":
        names = [clean_name(m["name"]) for m in menus if m.get("available")][:5]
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

        if conf >= THRESHOLD and intent in TEMPLATES:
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
            result = match_order(message, menus)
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
        return "llm", clean_reply(res.text), False
