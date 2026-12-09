"""Klien LLM dengan fallback berurutan dan circuit breaker.

Urutan: model utama (LLM_MODEL) lalu model cadangan (LLM_MODEL_BACKUP).
Jika semua gagal, `LLMRouter.generate` melempar `AllProvidersFailed`, dan
pemanggil menjawab dengan FAQ statis (`route: "fallback"`, `degraded: true`).

Keputusan desain (lihat docs/project/llm-provider-fallback.md):
- Tidak ada retry di dalam satu provider. Retry menghabiskan kuota harian dan
  budget waktu; gagal langsung pindah ke provider berikutnya.
- Budget waktu total dibagi ke semua provider (default 10 detik, LLM_TIMEOUT_MS).
- Pindah provider untuk 429, 5xx, timeout, jaringan, dan jawaban kosong.
  400 (request salah) tidak dioper karena akan gagal juga di provider lain.
- Setelah 429, provider dilewati sementara (circuit breaker) supaya user tidak
  menunggu panggilan yang pasti ditolak.
- Hanya stdlib, supaya bisa dipakai sebelum FastAPI dipasang.
"""
from __future__ import annotations

import json
import logging
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Callable, Mapping

log = logging.getLogger("dee.llm")

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

# Lama provider dilewati setelah ditolak (detik).
COOLDOWN_RATE = 60.0        # 429 per menit
COOLDOWN_DAILY = 3600.0     # 429 kuota harian; dicoba lagi tiap jam
COOLDOWN_SERVER = 15.0      # 5xx (mis. 503 model overload)
MIN_ATTEMPT_S = 1.0         # sisa budget di bawah ini tidak dipakai mencoba lagi


class LLMError(Exception):
    """Kegagalan satu panggilan. `kind`: rate_limit, daily_quota, server, timeout,
    network, bad_request, auth, empty."""

    def __init__(self, kind: str, status: int | None = None, detail: str = ""):
        super().__init__(f"{kind} ({status})" if status else kind)
        self.kind = kind
        self.status = status
        self.detail = detail[:200]

    @property
    def passes_to_next(self) -> bool:
        return self.kind != "bad_request"


class AllProvidersFailed(Exception):
    def __init__(self, errors: list[tuple[str, str]]):
        super().__init__("; ".join(f"{p}={k}" for p, k in errors) or "no_provider_available")
        self.errors = errors


# ---------- transport ----------

Transport = Callable[[str, dict, Mapping[str, str], float], dict]


def http_post_json(url: str, body: dict, headers: Mapping[str, str], timeout: float) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError as e:
        # Jangan pernah menyertakan header/URL request: header berisi API key.
        raise classify_http(e.code, e.read()[:2000].decode(errors="replace")) from None
    except TimeoutError:
        raise LLMError("timeout") from None
    except urllib.error.URLError as e:
        kind = "timeout" if isinstance(e.reason, TimeoutError) else "network"
        raise LLMError(kind, detail=str(e.reason)) from None


def classify_http(status: int, body: str) -> LLMError:
    if status == 429:
        # Gemini menyebut quotaId berisi "PerDay" untuk kuota harian.
        return LLMError("daily_quota" if "PerDay" in body else "rate_limit", status, body)
    if status >= 500:
        return LLMError("server", status, body)
    if status in (401, 403):
        return LLMError("auth", status, body)
    if status == 400:
        return LLMError("bad_request", status, body)
    return LLMError("server", status, body)  # 404 model salah dll: coba provider lain


# ---------- provider ----------

@dataclass
class GeminiProvider:
    name: str
    model: str
    api_key: str = field(repr=False)
    transport: Transport = http_post_json

    def generate(self, system: str, user: str, timeout: float,
                 temperature: float | None = None,
                 history: list[tuple[str, str]] | None = None) -> str:
        # history: [(role "user"|"assistant", teks)], terlama dulu. Gemini memakai role "model".
        contents = [{"role": "model" if role == "assistant" else "user", "parts": [{"text": text}]}
                    for role, text in (history or [])]
        contents.append({"role": "user", "parts": [{"text": user}]})
        body: dict = {
            "system_instruction": {"parts": [{"text": system}]},
            "contents": contents,
        }
        if temperature is not None:
            body["generationConfig"] = {"temperature": temperature}
        data = self.transport(GEMINI_URL.format(model=self.model), body,
                              {"x-goog-api-key": self.api_key}, timeout)
        cand = (data.get("candidates") or [{}])[0]
        text = "".join(p.get("text", "") for p in cand.get("content", {}).get("parts", [])).strip()
        if not text:
            raise LLMError("empty", detail=str(cand.get("finishReason", "")))
        return text


# ---------- circuit breaker ----------

class CircuitBreaker:
    def __init__(self, clock: Callable[[], float] = time.monotonic):
        self._clock = clock
        self._open_until: dict[str, float] = {}

    def is_open(self, name: str) -> bool:
        return self._clock() < self._open_until.get(name, 0.0)

    def record(self, name: str, err: LLMError) -> None:
        cooldown = {"rate_limit": COOLDOWN_RATE, "daily_quota": COOLDOWN_DAILY,
                    "server": COOLDOWN_SERVER}.get(err.kind)
        if cooldown:
            self._open_until[name] = self._clock() + cooldown

    def record_success(self, name: str) -> None:
        self._open_until.pop(name, None)


# ---------- router ----------

@dataclass
class LLMResult:
    text: str
    provider: str
    latency_ms: int


class LLMRouter:
    def __init__(self, providers: list[GeminiProvider], total_budget_s: float = 10.0,
                 breaker: CircuitBreaker | None = None,
                 clock: Callable[[], float] = time.monotonic):
        if not providers:
            raise ValueError("minimal satu provider")
        self.providers = providers
        self.total_budget_s = total_budget_s
        self.clock = clock
        self.breaker = breaker or CircuitBreaker(clock)

    def generate(self, system: str, user: str, temperature: float | None = None,
                 history: list[tuple[str, str]] | None = None) -> LLMResult:
        start = self.clock()
        errors: list[tuple[str, str]] = []
        candidates = [p for p in self.providers if not self.breaker.is_open(p.name)]
        for p in self.providers:
            if p not in candidates:
                errors.append((p.name, "circuit_open"))
        for i, p in enumerate(candidates):
            remaining = self.total_budget_s - (self.clock() - start)
            if remaining < MIN_ATTEMPT_S:
                errors.append((p.name, "no_budget"))
                break
            # Sisakan waktu untuk provider berikutnya: bagi rata sisa budget.
            left = len(candidates) - i
            timeout = remaining if left == 1 else max(MIN_ATTEMPT_S, remaining * 0.6)
            t0 = self.clock()
            try:
                text = p.generate(system, user, timeout, temperature, history)
            except LLMError as err:
                self.breaker.record(p.name, err)
                errors.append((p.name, err.kind))
                log.warning("llm_fail provider=%s kind=%s status=%s", p.name, err.kind, err.status)
                if not err.passes_to_next:
                    break
                continue
            self.breaker.record_success(p.name)
            ms = int((self.clock() - t0) * 1000)
            log.info("llm_ok provider=%s latency_ms=%d", p.name, ms)
            return LLMResult(text, p.name, ms)
        raise AllProvidersFailed(errors)


def router_from_env(env: Mapping[str, str], transport: Transport = http_post_json) -> LLMRouter:
    """LLM_API_KEY + LLM_MODEL wajib. LLM_MODEL_BACKUP opsional; key-nya
    LLM_API_KEY_BACKUP bila diisi, selain itu LLM_API_KEY yang sama (kuota Gemini
    dihitung per project per model, jadi model lain tetap punya kuota sendiri)."""
    key, model = env.get("LLM_API_KEY", ""), env.get("LLM_MODEL", "")
    if not key or not model:
        raise ValueError("LLM_API_KEY dan LLM_MODEL wajib diisi")
    providers = [GeminiProvider("primary", model, key, transport)]
    backup_model = env.get("LLM_MODEL_BACKUP", "")
    if backup_model:
        providers.append(GeminiProvider("backup", backup_model,
                                        env.get("LLM_API_KEY_BACKUP") or key, transport))
    budget = float(env.get("LLM_TIMEOUT_MS") or 10000) / 1000
    return LLMRouter(providers, total_budget_s=budget)
