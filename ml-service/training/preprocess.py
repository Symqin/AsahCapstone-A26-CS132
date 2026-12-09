"""Validasi dan split data intent.

Membaca satu atau lebih CSV berformat `id,text,intent[,source,created_by]`,
memvalidasi kolom dan label, membersihkan teks, membuang duplikat, mengelompokkan
kalimat yang hampir kembar, lalu membagi data stratified per kelompok menjadi
train.csv dan test.csv. Kalimat yang perlu dicek manusia ditulis ke review.csv.

Contoh:
    python training/preprocess.py
    python training/preprocess.py --input ../data/processed/intents.csv
    python training/preprocess.py --input data_ds.csv --default-created-by ds
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.sparse.csgraph import connected_components
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import StratifiedGroupKFold

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parent.parent

LABELS = [
    "sapaan",
    "tanya_menu",
    "info_pemesanan",
    "pemesanan",
    "keluhan",
    "rekomendasi",
    "di_luar_konteks",
]
REQUIRED_COLUMNS = ["id", "text", "intent"]
OPTIONAL_COLUMNS = ["source", "created_by"]  # diisi default kalau file tidak punya
OUT_COLUMNS = ["id", "file", "text", "intent", "source", "created_by", "group"]

# Kalimat dengan kemiripan >= NEAR_DUP_SIM dianggap satu kelompok dan tidak boleh
# terpisah antara train dan test (kalau terpisah, skor test jadi terlalu optimis).
NEAR_DUP_SIM = 0.9
# Pasang beda label yang semirip ini dicatat ke review.csv untuk dicek labelnya.
CROSS_LABEL_SIM = 0.7
# Sapaan atau panggilan yang menempel setelah tanda tanya, mis. "brp kak? min".
SUFFIX_ARTIFACT = re.compile(r"\?\s*(?:kak|min|ya|gan|sis)\s*$")

DEFAULT_INPUTS = [
    HERE / "seed_intents.csv",
    REPO_ROOT / "data" / "processed" / "intents.csv",
]
DEFAULT_OUT = HERE / "out"


def normalize(text: str) -> str:
    """Huruf kecil, rapikan spasi. Tanda baca dibiarkan (TF-IDF yang memotong)."""
    text = str(text).lower().strip()
    return re.sub(r"\s+", " ", text)


def load(paths: list[Path], defaults: dict[str, str] | None = None) -> pd.DataFrame:
    defaults = defaults or {}
    frames = []
    for path in paths:
        if not path.exists():
            print(f"[lewati] {path} tidak ada")
            continue
        df = pd.read_csv(path, dtype=str)
        missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
        if missing:
            sys.exit(f"[error] {path}: kolom hilang {missing}")
        for col in OPTIONAL_COLUMNS:
            if col not in df.columns:
                value = defaults.get(col, "tidak_diketahui")
                print(f"[isi] {path.name}: kolom '{col}' tidak ada, diisi '{value}'")
                df[col] = value
        df["file"] = path.name
        frames.append(df)
        print(f"[baca] {path.name}: {len(df)} baris")
    if not frames:
        sys.exit("[error] tidak ada file input yang terbaca")
    return pd.concat(frames, ignore_index=True)


def validate(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["intent"] = df["intent"].str.strip()
    df["text"] = df["text"].fillna("").map(normalize)

    empty = df["text"] == ""
    if empty.any():
        print(f"[buang] {empty.sum()} baris teks kosong")
        df = df[~empty]

    bad = ~df["intent"].isin(LABELS)
    if bad.any():
        sample = df.loc[bad, ["file", "id", "intent"]].head(10).to_string(index=False)
        sys.exit(f"[error] {bad.sum()} label di luar 7 intent:\n{sample}")

    # Teks sama dengan label berbeda = konflik, harus diputuskan manusia.
    conflict = df.groupby("text")["intent"].nunique()
    conflict = conflict[conflict > 1]
    if not conflict.empty:
        rows = df[df["text"].isin(conflict.index)][["file", "id", "text", "intent"]]
        sys.exit(f"[error] {len(conflict)} teks punya label berbeda:\n{rows.to_string(index=False)}")

    before = len(df)
    df = df.drop_duplicates(subset=["text"])
    if before != len(df):
        print(f"[buang] {before - len(df)} duplikat teks")
    return df.reset_index(drop=True)


def similarity(texts: pd.Series) -> np.ndarray:
    """Cosine similarity char n-gram antar semua kalimat (data kecil, matriks penuh cukup)."""
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5)).fit_transform(texts)
    sim = (vec @ vec.T).toarray()
    np.fill_diagonal(sim, 0.0)
    return sim


def group_near_duplicates(df: pd.DataFrame, sim: np.ndarray, threshold: float) -> pd.DataFrame:
    """Beri nomor kelompok: kalimat yang terhubung lewat kemiripan >= threshold satu kelompok."""
    _, labels = connected_components(sim >= threshold, directed=False)
    df = df.assign(group=labels)
    sizes = df["group"].value_counts()
    multi = sizes[sizes > 1]
    print(f"[kelompok] {len(multi)} kelompok near-duplicate (sim >= {threshold}) "
          f"berisi {int(multi.sum())} kalimat; total {df['group'].nunique()} kelompok")
    return df


def review_rows(df: pd.DataFrame, sim: np.ndarray, threshold: float) -> pd.DataFrame:
    """Kalimat yang perlu dicek manusia: pasang mirip beda label dan sufiks aneh."""
    rows = []
    i_idx, j_idx = np.where(np.triu(sim >= threshold))
    for i, j in zip(i_idx, j_idx):
        a, b = df.iloc[i], df.iloc[j]
        if a["intent"] != b["intent"]:
            rows.append({
                "masalah": f"mirip beda label (sim {sim[i, j]:.2f})",
                "file": a["file"], "id": a["id"], "text": a["text"], "intent": a["intent"],
                "pembanding": f"{b['file']}#{b['id']}: {b['text']} [{b['intent']}]",
            })
    for _, r in df[df["text"].str.contains(SUFFIX_ARTIFACT)].iterrows():
        rows.append({
            "masalah": "sufiks setelah tanda tanya",
            "file": r["file"], "id": r["id"], "text": r["text"], "intent": r["intent"],
            "pembanding": "",
        })
    return pd.DataFrame(rows, columns=["masalah", "file", "id", "text", "intent", "pembanding"])


def split(df: pd.DataFrame, test_size: float, seed: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Stratified per intent, tapi satu kelompok near-duplicate selalu di sisi yang sama."""
    n_splits = max(2, round(1 / test_size))
    sgkf = StratifiedGroupKFold(n_splits=n_splits, shuffle=True, random_state=seed)
    train_idx, test_idx = next(sgkf.split(df, df["intent"], groups=df["group"]))
    return df.iloc[train_idx], df.iloc[test_idx]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--input", nargs="+", type=Path, default=DEFAULT_INPUTS)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--test-size", type=float, default=0.2)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--near-dup", type=float, default=NEAR_DUP_SIM,
                        help="ambang kemiripan untuk satu kelompok (1.0 = matikan)")
    parser.add_argument("--default-source", default="sintetis",
                        help="isi kolom source kalau file tidak punya")
    parser.add_argument("--default-created-by", default="tidak_diketahui",
                        help="isi kolom created_by kalau file tidak punya")
    args = parser.parse_args()

    defaults = {"source": args.default_source, "created_by": args.default_created_by}
    df = validate(load(args.input, defaults))
    sim = similarity(df["text"])
    df = group_near_duplicates(df, sim, args.near_dup)

    counts = df["intent"].value_counts().reindex(LABELS, fill_value=0)
    print("\nJumlah per label:")
    print(counts.to_string())
    if (counts == 0).any():
        sys.exit("[error] ada label tanpa contoh")
    if (counts < 100).any():
        print("[peringatan] ada label di bawah target +/-100 contoh (data/README.md)")

    train, test = split(df, args.test_size, args.seed)
    leaked = set(train["group"]) & set(test["group"])
    assert not leaked, f"kelompok bocor ke train dan test: {sorted(leaked)[:5]}"

    args.out.mkdir(parents=True, exist_ok=True)
    train[OUT_COLUMNS].to_csv(args.out / "train.csv", index=False)
    test[OUT_COLUMNS].to_csv(args.out / "test.csv", index=False)
    print("\nTest per label:")
    print(test["intent"].value_counts().reindex(LABELS, fill_value=0).to_string())
    print(f"\n[tulis] train={len(train)} test={len(test)} -> {args.out}")

    review = review_rows(df, sim, CROSS_LABEL_SIM)
    review.to_csv(args.out / "review.csv", index=False)
    if not review.empty:
        print(f"[cek] {len(review)} baris perlu dicek manusia -> {args.out / 'review.csv'}")
        print(review["masalah"].str.split(" \\(").str[0].value_counts().to_string())


if __name__ == "__main__":
    main()
