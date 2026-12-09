"""Latih dan bandingkan model analisis sentimen (SmSA, IndoNLU).

Tiga kandidat dengan fitur TF-IDF yang sama (word 1-2 gram + char 2-5 gram):
  - ComplementNB (baseline, cocok untuk kelas tidak seimbang)
  - LogisticRegression
  - LinearSVC

Alur:
  1. Bersihkan train: buang duplikat dan teks yang juga ada di valid (lihat EDA).
  2. Tuning hyperparameter di split valid resmi (macro-F1).
  3. 5-fold CV di train dengan parameter terbaik, untuk melihat kestabilan.
  4. Latih ulang di train+valid, uji SEKALI di test resmi.
  5. Pembanding jalan pintas: model yang hanya melihat panjang teks.

Model terpilih (macro-F1 valid tertinggi) disimpan ke models/sentiment_clf.joblib,
metrik ke models/sentiment_metrics.json.

Jalankan dari folder ml-service:
    .venv/Scripts/python.exe training/train_sentiment.py
"""

from __future__ import annotations

import argparse
import json
import re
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
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.naive_bayes import ComplementNB
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RAW = ROOT / "data" / "raw" / "smsa"
MODELS = HERE.parent / "models"
LABELS = ["positive", "neutral", "negative"]
FOOD = re.compile(
    r"\b(?:makan|makanan|menu|rasa|enak|porsi|restoran|resto|warung|kuliner|nasi|ayam|"
    r"sambal|minum|kopi|harga|pelayan|pelayanan|catering|katering)\b"
)


def normalize(text: str) -> str:
    """Samakan gaya teks dengan SmSA: huruf kecil, tanda baca dipisah spasi."""
    text = text.lower()
    text = re.sub(r"([.,!?;:()\"'])", r" \1 ", text)
    return re.sub(r"\s+", " ", text).strip()


def load(split: str) -> pd.DataFrame:
    df = pd.read_csv(RAW / f"{split}_preprocess.tsv", sep="\t", header=None,
                     names=["text", "label"], quoting=3, dtype=str, keep_default_na=False)
    df["text"] = df["text"].map(normalize)
    return df


def features() -> FeatureUnion:
    return FeatureUnion([
        ("word", TfidfVectorizer(analyzer="word", ngram_range=(1, 2), min_df=2, sublinear_tf=True)),
        ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=2, sublinear_tf=True)),
    ])


def make(name: str, params: dict, seed: int) -> Pipeline:
    if name == "tfidf_complementnb":
        clf = ComplementNB(alpha=params["alpha"])
    elif name == "tfidf_logreg":
        clf = LogisticRegression(C=params["C"], class_weight=params["class_weight"],
                                 max_iter=3000, random_state=seed)
    else:
        clf = LinearSVC(C=params["C"], class_weight=params["class_weight"], random_state=seed)
    return Pipeline([("tfidf", features()), ("clf", clf)])


GRID = {
    "tfidf_complementnb": [{"alpha": a} for a in (0.1, 0.3, 1.0)],
    "tfidf_logreg": [{"C": c, "class_weight": w} for c in (1, 5, 20) for w in (None, "balanced")],
    "tfidf_linearsvc": [{"C": c, "class_weight": w} for c in (0.1, 0.5, 1) for w in (None, "balanced")],
}


def scores(y_true, pred) -> dict:
    return {
        "macro_f1": round(f1_score(y_true, pred, average="macro"), 4),
        "accuracy": round(float((np.asarray(pred) == np.asarray(y_true)).mean()), 4),
        "f1_per_class": {k: round(v, 4) for k, v in zip(
            LABELS, f1_score(y_true, pred, labels=LABELS, average=None))},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    train, valid, test = load("train"), load("valid"), load("test")
    n_raw = len(train)
    train = train.drop_duplicates("text")
    n_dup = n_raw - len(train)
    train = train[~train.text.isin(set(valid.text))]
    n_leak = n_raw - n_dup - len(train)
    print(f"train {n_raw} -> {len(train)} (duplikat {n_dup}, ada di valid {n_leak}); "
          f"valid {len(valid)}; test {len(test)}\n")

    results: dict = {}
    for name, grid in GRID.items():
        tuning = []
        for params in grid:
            model = make(name, params, args.seed).fit(train.text, train.label)
            f1 = f1_score(valid.label, model.predict(valid.text), average="macro")
            tuning.append({"params": params, "valid_macro_f1": round(f1, 4)})
            print(f"{name:20s} {params} valid macro-F1={f1:.4f}")
        best = max(tuning, key=lambda t: t["valid_macro_f1"])

        cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=args.seed)
        cv_scores = cross_val_score(make(name, best["params"], args.seed), train.text, train.label,
                                    cv=cv, scoring="f1_macro")

        full = pd.concat([train, valid], ignore_index=True)
        final = make(name, best["params"], args.seed).fit(full.text, full.label)
        pred = final.predict(test.text)
        food = test.text.str.contains(FOOD).to_numpy()
        res = {
            "best_params": best["params"],
            "valid_macro_f1": best["valid_macro_f1"],
            "cv_macro_f1_mean": round(float(cv_scores.mean()), 4),
            "cv_macro_f1_std": round(float(cv_scores.std()), 4),
            "test": scores(test.label, pred),
            "test_food_subset": {"n": int(food.sum()), **scores(test.label[food], pred[food])},
            "confusion_matrix": confusion_matrix(test.label, pred, labels=LABELS).tolist(),
            "tuning": tuning,
        }
        results[name] = (final, res, pred)
        print(f"  -> terbaik {best['params']}: CV {res['cv_macro_f1_mean']} +/- "
              f"{res['cv_macro_f1_std']} | test macro-F1 {res['test']['macro_f1']} "
              f"acc {res['test']['accuracy']} | subset makanan (n={res['test_food_subset']['n']}) "
              f"{res['test_food_subset']['macro_f1']}\n")

    # Pembanding jalan pintas: seberapa jauh panjang teks saja bisa menebak label.
    n_words = lambda s: np.log1p(s.str.split().str.len().to_numpy()).reshape(-1, 1)  # noqa: E731
    length_only = LogisticRegression(class_weight="balanced", max_iter=1000).fit(
        n_words(train.text), train.label)
    length_scores = scores(test.label, length_only.predict(n_words(test.text)))
    print(f"Baseline panjang teks saja: test macro-F1 {length_scores['macro_f1']}\n")

    best_name = max(results, key=lambda n: results[n][1]["valid_macro_f1"])
    best_model, best_res, best_pred = results[best_name]
    print(f"Model terpilih (valid macro-F1 tertinggi): {best_name}")
    print(classification_report(test.label, best_pred, labels=LABELS, digits=4, zero_division=0))
    cm = pd.DataFrame(best_res["confusion_matrix"], index=LABELS, columns=LABELS)
    print("Confusion matrix (baris=asli, kolom=prediksi):\n" + cm.to_string() + "\n")

    wrong = test.assign(pred=best_pred)
    wrong = wrong[wrong.pred != wrong.label]
    print(f"Salah prediksi: {len(wrong)}. Contoh:")
    for row in wrong.sample(min(12, len(wrong)), random_state=args.seed).itertuples():
        print(f"  [{row.label} -> {row.pred}] {row.text[:110]}")

    # LinearSVC tidak punya probabilitas; dikalibrasi supaya API bisa memberi confidence.
    if best_name == "tfidf_linearsvc":
        full = pd.concat([train, valid], ignore_index=True)
        params = best_res["best_params"]
        best_model = Pipeline([("tfidf", features()), ("clf", CalibratedClassifierCV(
            LinearSVC(C=params["C"], class_weight=params["class_weight"], random_state=args.seed),
            cv=3))]).fit(full.text, full.label)
        print("\nLinearSVC dikalibrasi ulang (CalibratedClassifierCV) untuk confidence.")
        best_res["calibrated_test"] = scores(test.label, best_model.predict(test.text))

    MODELS.mkdir(parents=True, exist_ok=True)
    joblib.dump(best_model, MODELS / "sentiment_clf.joblib")
    metrics = {
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "dataset": "SmSA (IndoNLU), split resmi",
        "selected": best_name,
        "labels": LABELS,
        "n_train_clean": len(train), "n_valid": len(valid), "n_test": len(test),
        "removed": {"duplicates": n_dup, "overlap_with_valid": n_leak},
        "sklearn_version": sklearn.__version__,
        "length_only_baseline_test": length_scores,
        "models": {n: r for n, (_, r, _) in results.items()},
    }
    (MODELS / "sentiment_metrics.json").write_text(
        json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\n[tulis] {MODELS / 'sentiment_clf.joblib'} dan sentiment_metrics.json")


if __name__ == "__main__":
    main()
