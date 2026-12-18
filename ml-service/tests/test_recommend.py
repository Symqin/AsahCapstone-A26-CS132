"""Tes rule rekomendasi: menu utama, plus tumpeng hanya kalau user memintanya.

Tumpeng dulu ditambahkan otomatis 1 per 20 tamu (asumsi dari desain Figma). Data
transaksi dummy 2025 menunjukkan tumpeng mini hampir selalu dipesan sendiri, bukan
sebagai pelengkap, jadi sekarang tumpeng opsional sampai pemilik mengonfirmasi.
"""
import unittest

from app import recommend as recommend_module
from app.recommend import recommend


def M(slug, name, category, price, minimum=20, unit="porsi", available=True):
    menu = {"slug": slug, "name": name, "price": price, "price_unit": unit,
            "minimum_order": minimum, "description": None, "available": available}
    if category is not None:
        menu["category"] = category
    return menu


# Diambil dari backend/supabase/seed.sql (harga contoh).
LIWET = M("nasi-liwet-solo", "Paket Nasi Liwet Solo", "liwet", 25000)
AYAM_BAKAR = M("nasi-box-ayam-bakar", "Nasi Box Ayam Bakar", "box", 30000)
TUMPENG = M("tumpeng-mini", "Tumpeng Mini", "tumpeng", 40000, minimum=1, unit="pcs")
SUP = M("sup-matahari", "Sup Matahari", "lain", 5000, minimum=1, unit="pcs")

MENUS = [LIWET, AYAM_BAKAR, TUMPENG, SUP]


def items(rec):
    return [(i["slug"], i["quantity"]) for i in rec["items"]]


class TumpengOpsionalTest(unittest.TestCase):
    def test_rasio_otomatis_sudah_dihapus(self):
        self.assertFalse(hasattr(recommend_module, "GUESTS_PER_SIDE"))

    def test_tanpa_diminta_hanya_menu_utama(self):
        text, rec = recommend("Arisan 40 orang, Sabtu 12 Desember", MENUS)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 40)])
        self.assertEqual(rec["estimatedTotal"], 1_200_000)
        self.assertIn("Rp1.200.000", text)

    def test_tanpa_diminta_tumpeng_ditawarkan_di_teks(self):
        text, _ = recommend("Arisan 40 orang", MENUS)
        self.assertIn("Tumpeng Mini", text)
        self.assertIn("Rp40.000", text)

    def test_diminta_dengan_jumlah(self):
        _, rec = recommend("arisan 40 orang, tambah tumpeng 2", MENUS)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 40), ("tumpeng-mini", 2)])
        self.assertEqual(rec["estimatedTotal"], 1_280_000)

    def test_diminta_jumlah_di_depan(self):
        _, rec = recommend("arisan 40 orang sama 3 tumpeng mini", MENUS)
        self.assertEqual(dict(items(rec))["tumpeng-mini"], 3)

    def test_diminta_tanpa_jumlah_pakai_minimum_bukan_jumlah_tamu(self):
        text, rec = recommend("arisan 40 orang pakai tumpeng", MENUS)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 40), ("tumpeng-mini", 1)])
        self.assertIn("bisa diubah", text)

    def test_tumpeng_buat_n_orang_tidak_dibaca_jumlah_tumpeng(self):
        _, rec = recommend("ada tumpeng buat 40 orang?", MENUS)
        self.assertEqual(dict(items(rec))["tumpeng-mini"], 1)

    def test_jumlah_utama_ikut_aturan_keranjang(self):
        # Di atas minimum jumlah dipakai apa adanya; kelipatan 5 dihapus sejak 17 Des 2026 (9f88f49).
        _, rec = recommend("buat 41 orang", MENUS)
        self.assertEqual(dict(items(rec))["nasi-box-ayam-bakar"], 41)
        _, rec = recommend("buat 12 orang", MENUS)
        self.assertEqual(dict(items(rec))["nasi-box-ayam-bakar"], 20)  # tetap tidak di bawah minimum

    def test_kategori_lain_tidak_dipilih(self):
        _, rec = recommend("buat 40 orang", MENUS)
        self.assertNotIn("sup-matahari", dict(items(rec)))

    def test_tumpeng_tidak_tersedia_tidak_ditawarkan(self):
        menus = [LIWET, AYAM_BAKAR, {**TUMPENG, "available": False}]
        text, rec = recommend("buat 40 orang tambah tumpeng 2", menus)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 40)])
        self.assertNotIn("Tumpeng", text)


class DefaultTanpaBudgetTest(unittest.TestCase):
    """Tanpa budget: Nasi Box (kategori box) termurah, karena di data transaksi dummy
    2025 Nasi Box paling sering dipesan di semua segmen. Tidak ada box: termurah."""
    BENTO = M("rice-bowl-bento", "Rice Bowl Bento", "bowl", 15000)
    KATSU = M("nasi-box-katsu", "Nasi Box Katsu", "box", 20000)

    def test_box_didahulukan_walau_ada_yang_lebih_murah(self):
        _, rec = recommend("buat 50 orang", [self.BENTO, LIWET, AYAM_BAKAR, self.KATSU])
        self.assertEqual(items(rec), [("nasi-box-katsu", 50)])

    def test_menu_lain_jadi_alternatif(self):
        text, _ = recommend("buat 50 orang", [self.BENTO, LIWET, AYAM_BAKAR, self.KATSU])
        self.assertIn("Alternatif menu utama: Rice Bowl Bento", text)

    def test_tanpa_box_pilih_termurah(self):
        _, rec = recommend("buat 50 orang", [self.BENTO, LIWET])
        self.assertEqual(items(rec), [("rice-bowl-bento", 50)])

    def test_ada_budget_tidak_terpengaruh(self):
        # dengan budget tetap: termahal yang muat
        _, rec = recommend("50 orang budget 1,3 juta", [self.BENTO, LIWET, AYAM_BAKAR, self.KATSU])
        self.assertEqual(items(rec), [("nasi-liwet-solo", 50)])


class BudgetTest(unittest.TestCase):
    def test_tanpa_tumpeng_menu_termahal_yang_muat(self):
        _, rec = recommend("30 orang budget 1 juta", MENUS)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 30)])
        self.assertEqual(rec["estimatedTotal"], 900_000)

    def test_tumpeng_diminta_kombinasi_termahal_yang_muat(self):
        _, rec = recommend("30 orang budget 1 juta, tumpeng 2", MENUS)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 30), ("tumpeng-mini", 2)])
        self.assertEqual(rec["estimatedTotal"], 980_000)

    def test_utama_turun_supaya_tumpeng_tetap_masuk(self):
        # ayam bakar + tumpeng = 980rb (lewat), liwet + tumpeng = 830rb (muat)
        _, rec = recommend("30 orang budget 900rb, tumpeng 2", MENUS)
        self.assertEqual(items(rec), [("nasi-liwet-solo", 30), ("tumpeng-mini", 2)])

    def test_tumpeng_dilepas_dan_diberi_tahu(self):
        # liwet saja 750rb muat, liwet + tumpeng 830rb lewat
        text, rec = recommend("30 orang budget 780rb, tumpeng 2", MENUS)
        self.assertEqual(items(rec), [("nasi-liwet-solo", 30)])
        self.assertIn("belum masuk budget", text)

    def test_tidak_ada_yang_muat(self):
        text, rec = recommend("30 orang budget 500rb", MENUS)
        self.assertIsNone(rec)
        self.assertIn("belum ada menu", text)


class KompatibilitasTest(unittest.TestCase):
    def test_tanpa_kategori_satu_menu_seperti_dulu(self):
        menus = [{k: v for k, v in m.items() if k != "category"} for m in MENUS]
        _, rec = recommend("buat 40 orang", menus)
        self.assertEqual(len(rec["items"]), 1)

    def test_tanpa_jumlah_tamu_bertanya(self):
        text, rec = recommend("rekomendasi dong", MENUS)
        self.assertIsNone(rec)
        self.assertIn("berapa orang", text)


class BatasAtasTest(unittest.TestCase):
    def test_tamu_sangat_banyak_dipotong_dan_diarahkan_ke_pemilik(self):
        text, rec = recommend("buat 5000 orang", MENUS)
        self.assertEqual(dict(items(rec))["nasi-box-ayam-bakar"], 1000)
        self.assertIn("dibatasi", text)



class BudgetTypoTest(unittest.TestCase):
    """Salah ketik kata budget tetap terbaca (temuan uji terminal 9 Des)."""

    def test_variasi_salah_ketik(self):
        for word in ("budet", "budetnya", "bajet", "buget", "budjet", "bujed"):
            with self.subTest(word=word):
                _, rec = recommend(f"buat 30 orang, {word} 1000000", MENUS)
                self.assertEqual(rec["budget"], 1_000_000)

    def test_tanpa_angka_tetap_tanpa_budget(self):
        _, rec = recommend("kurang lebih 30 orang, budget menyesuaikan", MENUS)
        self.assertIsNone(rec["budget"])


if __name__ == "__main__":
    unittest.main()


class PenjelasanMinimumTest(unittest.TestCase):
    """Uji server 10 Des: "buat 10 orang" dapat 20 porsi tanpa alasan."""

    def test_tamu_di_bawah_minimum_dijelaskan(self):
        text, rec = recommend("Buat 10 orang aja", MENUS)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 20)])
        self.assertIn("minimum 20 porsi", text)

    def test_tamu_di_atas_minimum_tanpa_penjelasan(self):
        text, _ = recommend("Buat 40 orang", MENUS)
        self.assertNotIn("minimum", text)


KUNING = M("nasi-box-nasi-kuning", "Nasi Box Nasi Kuning", "box", 35000)
BENTO = M("rice-bowl-bento", "Rice Bowl Bento", "bowl", 15000)
KATSU = M("nasi-box-katsu", "Nasi Box Katsu", "box", 20000)
KATALOG = MENUS + [KUNING, BENTO, KATSU]


class JenisAcaraTest(unittest.TestCase):
    """Aturan dari transaksi_dummy_2025_cleaned_v2 (status Selesai), lihat recommend.py."""

    def test_parse_event(self):
        from app.recommend import parse_event
        self.assertEqual(parse_event("Arisan 40 orang")[0], "arisan")
        self.assertEqual(parse_event("ultah anak 30 orang")[0], "ulang_tahun")
        self.assertEqual(parse_event("Jum'at berkah 50 orang")[0], "jumat_berkah")
        self.assertEqual(parse_event("Rapat kantor 20 orang")[0], "rapat_kantor")
        self.assertIsNone(parse_event("50 orang"))

    def test_jenis_acara_disebut_di_balasan(self):
        text, _ = recommend("Arisan 40 orang", KATALOG)
        self.assertIn("Untuk arisan 40 orang", text)

    def test_arisan_nasi_kuning(self):
        _, rec = recommend("Arisan 40 orang", KATALOG)
        self.assertEqual(items(rec), [("nasi-box-nasi-kuning", 40)])

    def test_arisan_tawarkan_tumpeng_tanpa_masuk_keranjang(self):
        text, rec = recommend("Arisan 40 orang", KATALOG)
        self.assertNotIn("tumpeng-mini", dict(items(rec)))
        self.assertIn("Untuk arisan sering juga ditambah Tumpeng Mini", text)

    def test_jumat_berkah_rice_bowl_bento(self):
        _, rec = recommend("Jum'at berkah 50 orang", KATALOG)
        self.assertEqual(items(rec), [("rice-bowl-bento", 50)])

    def test_rapat_kantor_katsu(self):
        _, rec = recommend("Rapat kantor 60 orang", KATALOG)
        self.assertEqual(items(rec), [("nasi-box-katsu", 60)])

    def test_menu_favorit_tidak_tersedia_pakai_berikutnya(self):
        habis = dict(BENTO, available=False)
        _, rec = recommend("Jum'at berkah 50 orang", MENUS + [KUNING, habis, KATSU])
        _, rec_d = recommend("50 orang", MENUS + [KUNING, habis, KATSU])
        self.assertEqual(items(rec), items(rec_d))  # kembali ke pilihan default

    def test_syukuran_tetap_default(self):
        _, rec_s = recommend("Syukuran 40 orang", KATALOG)
        _, rec_d = recommend("40 orang", KATALOG)
        self.assertEqual(items(rec_s), items(rec_d))

    def test_budget_tetap_menang(self):
        _, rec = recommend("Arisan 40 orang budget 1 juta", KATALOG)
        self.assertLessEqual(rec["estimatedTotal"], 1_000_000)

    def test_tumpeng_diminta_tetap_masuk(self):
        _, rec = recommend("Arisan 40 orang, tumpeng 2", KATALOG)
        self.assertEqual(dict(items(rec))["tumpeng-mini"], 2)

    def test_tanpa_jenis_acara_teks_lama(self):
        text, _ = recommend("50 orang", MENUS)
        self.assertTrue(text.startswith("Untuk 50 orang,"))
