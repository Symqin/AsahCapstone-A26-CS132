"""Intent classifier untuk serving: memuat models/intent_clf.joblib hasil training/train.py."""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

LABELS = [
    "sapaan",
    "tanya_menu",
    "info_pemesanan",
    "pemesanan",
    "keluhan",
    "rekomendasi",
    "di_luar_konteks",
]
# Di bawah ambang ini jawaban lewat LLM dengan guardrail (kontrak API).
THRESHOLD = 0.6


def normalize(text: str) -> str:
    """Harus sama dengan training/preprocess.py::normalize (dicek di tes)."""
    text = str(text).lower().strip()
    return re.sub(r"\s+", " ", text)


@dataclass
class Prediction:
    intent: str
    confidence: float
    scores: dict[str, float]


class IntentClassifier:
    def __init__(self, model, version: str = "unknown"):
        unknown = set(model.classes_) - set(LABELS)
        if unknown:
            raise ValueError(f"label model tidak dikenal: {sorted(unknown)}")
        self.model = model
        self.version = version

    def predict(self, text: str) -> Prediction:
        proba = self.model.predict_proba([normalize(text)])[0]
        scores = {label: 0.0 for label in LABELS}
        for label, p in zip(self.model.classes_, proba):
            scores[str(label)] = round(float(p), 4)
        intent = max(scores, key=scores.get)
        return Prediction(intent, scores[intent], scores)


def load_classifier(models_dir: Path) -> IntentClassifier:
    import joblib  # impor di sini supaya modul lain bisa dites tanpa scikit-learn

    model = joblib.load(models_dir / "intent_clf.joblib")
    version = "unknown"
    metrics_path = models_dir / "metrics.json"
    if metrics_path.exists():
        m = json.loads(metrics_path.read_text(encoding="utf-8"))
        version = f"{m.get('selected', 'model')}@{m.get('trained_at', '?')}"
    return IntentClassifier(model, version)
