"""Sweep hyperparameter C untuk kedua kandidat model, memakai CV di data train saja.

Tujuannya mencatat pengaruh C terhadap macro-F1 dan memeriksa apakah C yang dipakai train.py
(LogReg C=10, LinearSVC C=1.0) masuk akal. Test set tidak dipakai untuk memilih C; angka test
dicetak hanya sebagai informasi.

Jalankan preprocess.py dulu, lalu dari folder ml-service:
  .venv/Scripts/python training/tune.py
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.model_selection import StratifiedGroupKFold, StratifiedKFold, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from train import DEFAULT_DATA, THRESHOLD, features

GRID = {
    "tfidf_logreg": [0.1, 1, 10, 100],
    "tfidf_linearsvc": [0.01, 0.1, 1, 10],
}


def build(name: str, c: float, seed: int) -> Pipeline:
    if name == "tfidf_logreg":
        clf = LogisticRegression(C=c, max_iter=2000, random_state=seed)
    else:
        clf = CalibratedClassifierCV(LinearSVC(C=c, random_state=seed), cv=3)
    return Pipeline([("tfidf", features()), ("clf", clf)])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", type=Path, default=DEFAULT_DATA)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    train = pd.read_csv(args.data / "train.csv", dtype=str)
    test = pd.read_csv(args.data / "test.csv", dtype=str)
    if "group" in train.columns:
        cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=args.seed)
        groups = train["group"]
    else:
        cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=args.seed)
        groups = None

    print(f"train={len(train)} test={len(test)}")
    print(f"{'model':16} {'C':>6} {'CV macro-F1':>16} {'test F1':>8} {'< ambang':>9}")
    for name, grid in GRID.items():
        for c in grid:
            model = build(name, c, args.seed)
            scores = cross_val_score(model, train["text"], train["intent"], cv=cv, groups=groups,
                                     scoring="f1_macro")
            model.fit(train["text"], train["intent"])
            pred = model.predict(test["text"])
            below = float(np.mean(model.predict_proba(test["text"]).max(axis=1) < THRESHOLD))
            f1 = f1_score(test["intent"], pred, average="macro")
            print(f"{name:16} {c:>6} {scores.mean():>9.3f} +/- {scores.std():.3f} {f1:>8.3f} {below:>8.0%}")


if __name__ == "__main__":
    main()
