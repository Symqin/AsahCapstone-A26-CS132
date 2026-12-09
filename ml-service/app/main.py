"""FastAPI ml-service Dee Kitchen.

Endpoint (docs/api/kontrak-api-chat.md):
- POST /v1/chat    internal, X-Internal-Key
- POST /v1/intent  internal, X-Internal-Key
- GET  /health     publik

Jalankan lokal:  uvicorn app.main:app --reload --port 8000  (dari folder ml-service)
"""
from __future__ import annotations

import hmac
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from .chat import ChatService
from .classifier import LABELS, load_classifier
from .llm import router_from_env

log = logging.getLogger("dee.api")
BASE = Path(__file__).resolve().parent.parent
MODELS_DIR = Path(os.environ.get("MODELS_DIR", BASE / "models"))

Intent = Literal["sapaan", "tanya_menu", "info_pemesanan", "pemesanan",
                 "keluhan", "rekomendasi", "di_luar_konteks"]
assert set(Intent.__args__) == set(LABELS)  # jaga label kontrak = label model


def load_dotenv(path: Path) -> None:
    """Pembaca .env minimal untuk dev lokal. Variabel yang sudah ada di environment
    (mis. dari platform deploy) tidak ditimpa."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


# ---------- skema ----------

class Strict(BaseModel):
    model_config = ConfigDict(extra="ignore")


class HistoryItem(Strict):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class MenuItem(Strict):
    slug: str
    name: str
    price: int = Field(ge=0)
    price_unit: str
    minimum_order: int = Field(ge=1)
    description: str | None = None
    available: bool
    # Sama dengan check constraint menus.category di backend/supabase/schema.sql.
    category: Literal["box", "tumpeng", "liwet", "bowl", "lain"] | None = None


class ChatRequest(Strict):
    message: str = Field(min_length=1, max_length=500)
    history: list[HistoryItem] = Field(default_factory=list, max_length=10)
    menu_context: list[MenuItem] = Field(default_factory=list)


class RecommendationItem(BaseModel):
    slug: str
    name: str
    quantity: int
    unit: str
    unitPrice: int
    subtotal: int


class Recommendation(BaseModel):
    guests: int
    budget: int | None
    currency: Literal["IDR"]
    estimatedTotal: int
    items: list[RecommendationItem]


class CartSuggestion(BaseModel):
    slug: str
    qty: int = Field(ge=1)


class ChatResponse(BaseModel):
    reply: str = Field(min_length=1, max_length=500)
    intent: Intent
    confidence: float = Field(ge=0, le=1)
    route: Literal["llm", "template", "rule", "fallback"]
    action: Literal["add_to_cart", "contact_owner"] | None
    recommendation: Recommendation | None
    cartSuggestions: list[CartSuggestion] | None
    degraded: bool
    latency_ms: int


class IntentRequest(Strict):
    text: str = Field(min_length=1, max_length=500)


class IntentResponse(BaseModel):
    intent: Intent
    confidence: float
    scores: dict[str, float]


class HealthResponse(BaseModel):
    status: Literal["ok", "unavailable"]
    model_loaded: bool
    model_version: str


# ---------- error ----------

class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, fields: dict | None = None):
        self.status, self.code, self.message, self.fields = status, code, message, fields


def error_body(code: str, message: str, fields: dict | None = None) -> dict:
    err = {"code": code, "message": message}
    if fields:
        err["fields"] = fields
    return {"error": err}


# ---------- app ----------

@asynccontextmanager
async def lifespan(app: FastAPI):
    load_dotenv(BASE / ".env")
    state = app.state
    state.internal_key = os.environ.get("INTERNAL_API_KEY", "")
    if not state.internal_key:
        log.error("INTERNAL_API_KEY kosong: semua endpoint internal menolak request (401)")
    try:
        state.classifier = load_classifier(MODELS_DIR)
    except Exception as e:  # file hilang, versi scikit-learn beda, dll.
        log.error("classifier gagal dimuat: %s", e)
        state.classifier = None
    try:
        router = router_from_env(os.environ)
    except ValueError as e:
        log.warning("LLM tidak dikonfigurasi (%s): route LLM akan memakai fallback", e)
        router = None
    state.chat = ChatService(state.classifier, router) if state.classifier else None
    yield


app = FastAPI(title="Dee Kitchen ml-service", version="0.1.0", lifespan=lifespan,
              docs_url=None, redoc_url=None, openapi_url=None)  # layanan internal


@app.exception_handler(ApiError)
async def api_error_handler(_: Request, exc: ApiError):
    return JSONResponse(error_body(exc.code, exc.message, exc.fields), status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    # Kontrak: 422 bawaan FastAPI diganti 400 validation_error. Nilai input tidak dikembalikan.
    fields = {".".join(str(p) for p in e["loc"] if p != "body") or "body": e["msg"]
              for e in exc.errors()}
    return JSONResponse(error_body("validation_error", "Input tidak valid", fields), status_code=400)


@app.exception_handler(Exception)
async def unhandled_handler(_: Request, exc: Exception):
    log.exception("unhandled_error")
    return JSONResponse(error_body("internal_error", "Terjadi kesalahan di layanan AI"), status_code=500)


def verify_internal_key(request: Request,
                        x_internal_key: Annotated[str | None, Header()] = None) -> None:
    expected = request.app.state.internal_key
    if not expected or not x_internal_key or not hmac.compare_digest(
            x_internal_key.encode(), expected.encode()):
        raise ApiError(401, "unauthorized", "X-Internal-Key tidak ada atau salah")


def require_classifier(request: Request) -> None:
    if request.app.state.classifier is None:
        raise ApiError(503, "AI_UNAVAILABLE", "Classifier belum termuat")


Internal = [Depends(verify_internal_key), Depends(require_classifier)]


@app.get("/health", response_model=HealthResponse)
def health(request: Request):
    clf = request.app.state.classifier
    body = {"status": "ok" if clf else "unavailable", "model_loaded": clf is not None,
            "model_version": clf.version if clf else "none"}
    return JSONResponse(body, status_code=200 if clf else 503)


@app.post("/v1/intent", response_model=IntentResponse, dependencies=Internal)
def intent(req: IntentRequest, request: Request):
    pred = request.app.state.classifier.predict(req.text)
    return {"intent": pred.intent, "confidence": pred.confidence, "scores": pred.scores}


@app.post("/v1/chat", response_model=ChatResponse, dependencies=Internal)
def chat(req: ChatRequest, request: Request):
    # def biasa (bukan async): panggilan LLM memakai urllib yang blocking,
    # jadi FastAPI menjalankannya di threadpool.
    return request.app.state.chat.reply(
        req.message,
        [h.model_dump() for h in req.history],
        [m.model_dump() for m in req.menu_context],
    )
