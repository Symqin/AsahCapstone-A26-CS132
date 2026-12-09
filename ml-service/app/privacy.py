"""Masking data pribadi sebelum teks dikirim ke LLM.

Gemini free tier boleh memakai input untuk perbaikan produk dan bisa dibaca
reviewer manusia (lihat docs/project/llm-provider-fallback.md), jadi nomor HP
dan email pelanggan diganti penanda sebelum dikirim. Teks asli tetap dipakai
classifier dan disimpan Express; yang disamarkan hanya salinan untuk LLM.
"""
from __future__ import annotations

import re

PHONE = re.compile(r"(?<!\d)(?:\+?62|0)\s?8\d(?:[\s.-]?\d){6,12}(?!\d)")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def mask_pii(text: str) -> str:
    text = EMAIL.sub("[email disembunyikan]", text)
    return PHONE.sub("[nomor disembunyikan]", text)
