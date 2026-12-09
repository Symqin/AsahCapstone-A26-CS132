"""Latih dan evaluasi intent classifier.

Membandingkan dua baseline wajib:
  - TF-IDF + LogisticRegression
  - TF-IDF + LinearSVC (dikalibrasi agar punya probabilitas untuk ambang 0.6)

Metrik utama macro-F1 pada test set. Model yang disimpan (default LogReg,
lihat `--select`) ditulis ke
`models/intent_clf.joblib`, metrik ke `models/metrics.json`.

Jalankan preprocess.py dulu.
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold, cross_val_score
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

from preprocess import LABELS

HERE = Path(__file__).resolve().parent
DEFAULT_DATA = HERE / "out"
DEFAULT_MODELS = HERE.parent / "models"
THRESHOLD = 0.6  # di bawah ini -> route ke LLM (kontrak API)


def features() -> FeatureUnion:
    # Word n-gram menangkap frasa ("cara pesan"); char n-gram tahan typo/singkatan ("brp", "hrg").
    return FeatureUnion(
        [
            ("word", TfidfVectorizer(analyzer="word", ngram_range=(1, 2), sublinear_tf=True)),
            ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True)),
        ]
    )


def candidates(seed: int) -> dict[str, Pipeline]:
    return {
        "tfidf_logreg": Pipeline(
            [("tfidf", features()), ("clf", LogisticRegression(C=10, max_iter=2000, random_state=seed))]
        ),
        "tfidf_linearsvc": Pipeline(
            [
                ("tfidf", features()),
                ("clf", CalibratedClassifierCV(LinearSVC(C=1.0, random_state=seed), cv=3)),
            ]
        ),
    }


def evaluate(model: Pipeline, x: pd.Series, y: pd.Series) -> dict:
    proba = model.predict_proba(x)
    classes = list(model.classes_)
    pred = np.array(classes)[proba.argmax(axis=1)]
    conf = proba.max(axis=1)
    low = conf < THRESHOLD
    return {
        "macro_f1": round(f1_score(y, pred, average="macro"), 4),
        "accuracy": round(float((pred == y).mean()), 4),
        "below_threshold_rate": round(float(low.mean()), 4),
        # Akurasi pada prediksi yang lolos ambang (yang benar-benar dipakai router).
        "accuracy_above_threshold": round(float((pred[~low] == y[~low]).mean()), 4) if (~low).any() else None,
        "report": classification_report(y, pred, labels=LABELS, output_dict=True, zero_division=0),
        "confusion_matrix": confusion_matrix(y, pred, labels=LABELS).tolist(),
        "pred": pred,
        "conf": conf,
    }


def print_confusion(cm: list[list[int]]) -> None:
    short = [label[:8] for label in LABELS]
    df = pd.DataFrame(cm, index=short, columns=short)
    print("Confusion matrix (baris=asli, kolom=prediksi):")
    print(df.to_string())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA)
    parser.add_argument("--models", type=Path, default=DEFAULT_MODELS)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--select",
        choices=["tfidf_logreg", "tfidf_linearsvc", "best"],
        default="tfidf_logreg",
        help="Model yang disimpan. Default tfidf_logreg; 'best' = skor CV tertinggi.",
    )
    args = parser.parse_args()

    train = pd.read_csv(args.data / "train.csv", dtype=str)
    test = pd.read_csv(args.data / "test.csv", dtype=str)
    x_train, y_train = train["text"], train["intent"]
    x_test, y_test = test["text"], test["intent"]
    print(f"train={len(train)} test={len(test)}\n")

    # Kalau preprocess menulis kolom group, CV juga menjaga satu kelompok near-duplicate
    # tetap di satu fold. Tanpa ini skor CV ikut terlalu optimis.
    if "group" in train.columns:
        cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=args.seed)
        groups = train["group"]
    else:
        cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=args.seed)
        groups = None
    results = {}
    for name, model in candidates(args.seed).items():
        cv_scores = cross_val_score(model, x_train, y_train, cv=cv, groups=groups, scoring="f1_macro")
        model.fit(x_train, y_train)
        res = evaluate(model, x_test, y_test)
        res["cv_macro_f1_mean"] = round(float(cv_scores.mean()), 4)
        res["cv_macro_f1_std"] = round(float(cv_scores.std()), 4)
        results[name] = (model, res)

        print(f"=== {name} ===")
        print(f"CV macro-F1 (train, 5-fold): {res['cv_macro_f1_mean']} +/- {res['cv_macro_f1_std']}")
        print(f"Test macro-F1: {res['macro_f1']}  accuracy: {res['accuracy']}")
        print(f"Di bawah ambang {THRESHOLD}: {res['below_threshold_rate']:.0%} "
              f"| akurasi di atas ambang: {res['accuracy_above_threshold']}")
        print(classification_report(y_test, res["pred"], labels=LABELS, zero_division=0))
        print_confusion(res["confusion_matrix"])
        print()

    # Default LogReg: probabilitasnya asli (tanpa kalibrasi tambahan), lebih sederhana
    # dijelaskan, dan selisih CV dengan LinearSVC hanya ~0.002. `--select best` memilih
    # berdasarkan CV, test sebagai tie-breaker.
    if args.select == "best":
        best_name = max(results, key=lambda n: (results[n][1]["cv_macro_f1_mean"], results[n][1]["macro_f1"]))
    else:
        best_name = args.select
    best_model, best_res = results[best_name]

    # Contoh salah prediksi untuk dibahas dengan DS.
    test = test.assign(pred=best_res["pred"], conf=best_res["conf"].round(2))
    wrong = test[test["pred"] != test["intent"]][["id", "text", "intent", "pred", "conf"]]
    print(f"Model terpilih: {best_name}. Salah prediksi di test: {len(wrong)}")
    if not wrong.empty:
        print(wrong.to_string(index=False))

    args.models.mkdir(parents=True, exist_ok=True)
    joblib.dump(best_model, args.models / "intent_clf.joblib")
    metrics = {
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "selected": best_name,
        "threshold": THRESHOLD,
        "labels": LABELS,
        "n_train": len(train),
        "n_test": len(test),
        "sklearn_version": sklearn.__version__,
        "models": {
            name: {k: v for k, v in res.items() if k not in ("pred", "conf")}
            for name, (_, res) in results.items()
        },
    }
    (args.models / "metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False))
    print(f"\n[tulis] {args.models / 'intent_clf.joblib'} dan metrics.json")


if __name__ == "__main__":
    main()
