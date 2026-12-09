"""Tes rule rekomendasi: menu utama + pelengkap (tumpeng) sesuai desain Dee Bot di Figma.

Rasio pelengkap 1 tumpeng per 20 tamu adalah ASUMSI tim AE, belum dari pemilik.
"""
import unittest

from app.recommend import GUESTS_PER_SIDE, recommend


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


class KombinasiTest(unittest.TestCase):
    def test_asumsi_rasio_tercatat(self):
        self.assertEqual(GUESTS_PER_SIDE, 20)

    def test_contoh_desain_arisan_40_orang(self):
        text, rec = recommend("Arisan 40 orang, Sabtu 12 Desember", MENUS)
        self.assertEqual(items(rec), [("nasi-liwet-solo", 40), ("tumpeng-mini", 2)])
        self.assertEqual(rec["estimatedTotal"], 1_080_000)
        self.assertIn("Paket Nasi Liwet Solo", text)
        self.assertIn("Tumpeng Mini", text)
        self.assertIn("Rp1.080.000", text)

    def test_tumpeng_dibulatkan_ke_atas(self):
        _, rec = recommend("buat 41 orang", MENUS)
        self.assertEqual(dict(items(rec))["tumpeng-mini"], 3)

    def test_jumlah_utama_ikut_aturan_keranjang(self):
        # minimum >= 20 naik per kelipatan 5 (docs/CLAUDE.md 7.3)
        _, rec = recommend("buat 41 orang", MENUS)
        self.assertEqual(dict(items(rec))["nasi-liwet-solo"], 45)

    def test_kategori_lain_tidak_dipilih(self):
        _, rec = recommend("buat 40 orang", MENUS)
        self.assertNotIn("sup-matahari", dict(items(rec)))

    def test_tanpa_tumpeng_tersedia_hanya_menu_utama(self):
        menus = [LIWET, AYAM_BAKAR, {**TUMPENG, "available": False}]
        _, rec = recommend("buat 40 orang", menus)
        self.assertEqual(items(rec), [("nasi-liwet-solo", 40)])
        self.assertEqual(rec["estimatedTotal"], 1_000_000)


class BudgetTest(unittest.TestCase):
    def test_kombinasi_termahal_yang_muat(self):
        _, rec = recommend("30 orang budget 1 juta", MENUS)
        self.assertEqual(items(rec), [("nasi-box-ayam-bakar", 30), ("tumpeng-mini", 2)])
        self.assertEqual(rec["estimatedTotal"], 980_000)

    def test_utama_turun_supaya_tumpeng_tetap_masuk(self):
        # ayam bakar + tumpeng = 980rb (lewat), liwet + tumpeng = 830rb (muat)
        _, rec = recommend("30 orang budget 900rb", MENUS)
        self.assertEqual(items(rec), [("nasi-liwet-solo", 30), ("tumpeng-mini", 2)])

    def test_tumpeng_dilepas_kalau_kombinasi_tidak_ada_yang_muat(self):
        # liwet saja 750rb muat, liwet + tumpeng 830rb lewat
        _, rec = recommend("30 orang budget 780rb", MENUS)
        self.assertEqual(items(rec), [("nasi-liwet-solo", 30)])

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
        self.assertEqual(dict(items(rec))["nasi-liwet-solo"], 1000)
        self.assertIn("dibatasi", text)


if __name__ == "__main__":
    unittest.main()
