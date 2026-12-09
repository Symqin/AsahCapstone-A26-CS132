# SmSA (IndoNLU)

Dataset sentimen ulasan dan komentar berbahasa Indonesia, bagian dari benchmark IndoNLU. Dipakai sebagai data latih model analisis sentimen di `ml-service/training/`.

| Hal | Isi |
|---|---|
| Sumber | https://github.com/IndoNLP/indonlu, folder `dataset/smsa_doc-sentiment-prosa/` (branch `master`) |
| Diunduh | 9 Des 2026 |
| File | `train_preprocess.tsv` (11.000), `valid_preprocess.tsv` (1.260), `test_preprocess.tsv` (500) |
| Format | TSV tanpa header: `text<TAB>label`. Teks sudah huruf kecil dan tanda baca dipisah spasi. |
| Label | `positive`, `neutral`, `negative` |
| Lisensi | File `LICENSE` di repo sumber berisi Apache License 2.0 (disalin ke folder ini). Badge README dan kartu dataset Hugging Face menyebut MIT. Keduanya mengizinkan pemakaian dan distribusi ulang dengan atribusi. |
| Asal teks | Komentar dan ulasan dari beberapa platform online, dianotasi ahli bahasa (menurut kartu dataset). Platformnya tidak disebut. |

## Sitasi

```bibtex
@inproceedings{wilie2020indonlu,
  title={IndoNLU: Benchmark and Resources for Evaluating Indonesian Natural Language Understanding},
  author={Bryan Wilie and Karissa Vincentio and Genta Indra Winata and Samuel Cahyawijaya and X. Li and Zhi Yuan Lim and S. Soleman and R. Mahendra and Pascale Fung and Syafri Bahar and A. Purwarianti},
  booktitle={Proceedings of AACL-IJCNLP 2020},
  year={2020}
}

@inproceedings{purwarianti2019improving,
  title={Improving Bi-LSTM Performance for Indonesian Sentiment Analysis Using Paragraph Vector},
  author={Ayu Purwarianti and Ida Ayu Putu Ari Crisdayanti},
  booktitle={ICAICTA 2019},
  pages={1--5},
  year={2019}
}
```

Hasil EDA: `docs/project/sentimen-eda-2026-12-09.md`.
