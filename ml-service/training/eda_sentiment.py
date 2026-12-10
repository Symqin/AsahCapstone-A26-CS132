"""EDA dataset SmSA (IndoNLU) untuk model analisis sentimen.

Jalankan dari folder ml-service:
    .venv/Scripts/python.exe training/eda_sentiment.py

Hasil: ringkasan ke stdout dan ke ../data/processed/smsa_eda.json.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "smsa"
OUT = ROOT / "data" / "processed" / "smsa_eda.json"
SPLITS = ("train", "valid", "test")
LABELS = ("positive", "neutral", "negative")

# Kata kunci kasar untuk memperkirakan porsi teks domain makanan.
FOOD = re.compile(
    r"\b(?:makan|makanan|menu|rasa|enak|porsi|restoran|resto|warung|kuliner|nasi|ayam|"
    r"sambal|minum|kopi|harga|pelayan|pelayanan|catering|katering)\b"
)


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def load() -> pd.DataFrame:
    frames = []
    for split in SPLITS:
        df = pd.read_csv(
            RAW / f"{split}_preprocess.tsv", sep="\t", header=None,
            names=["text", "label"], quoting=3, dtype=str, keep_default_na=False,
        )
        df["split"] = split
        frames.append(df)
    return pd.concat(frames, ignore_index=True)


def main() -> None:
    df = load()
    df["norm"] = df["text"].map(norm)
    df["n_words"] = df["norm"].str.split().str.len()
    df["food"] = df["norm"].str.contains(FOOD)

    report: dict = {"rows": {s: int((df.split == s).sum()) for s in SPLITS}}
    report["unknown_labels"] = sorted(set(df.label) - set(LABELS))
    report["empty_text"] = int((df["norm"] == "").sum())

    dist = {}
    for split in SPLITS:
        counts = df[df.split == split].label.value_counts()
        total = int(counts.sum())
        dist[split] = {lab: {"n": int(counts.get(lab, 0)),
                             "pct": round(100 * counts.get(lab, 0) / total, 1)}
                       for lab in LABELS}
    report["label_distribution"] = dist

    report["words"] = {
        lab: df[df.label == lab].n_words.describe(percentiles=[.5, .95]).round(1).to_dict()
        for lab in LABELS
    }

    dup_within = {s: int(df[df.split == s].duplicated("norm").sum()) for s in SPLITS}
    report["exact_dup_within_split"] = dup_within
    conflict = df.groupby("norm").label.nunique()
    report["same_text_different_label"] = int((conflict > 1).sum())

    sets = {s: set(df[df.split == s].norm) for s in SPLITS}
    report["leak"] = {
        "train_valid": len(sets["train"] & sets["valid"]),
        "train_test": len(sets["train"] & sets["test"]),
        "valid_test": len(sets["valid"] & sets["test"]),
    }

    report["food_keyword_share_pct"] = {
        s: round(100 * df[df.split == s].food.mean(), 1) for s in SPLITS
    }
    report["food_label_distribution_train"] = (
        df[(df.split == "train") & df.food].label.value_counts().to_dict()
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
