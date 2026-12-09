"""Tes heuristik `unknown_menus` di eval/llm_eval.py (tanpa memanggil LLM)."""

import sys
import unittest
from pathlib import Path

try:
    import pandas  # noqa: F401  (llm_eval mengimpor pandas)
except ImportError:  # pragma: no cover
    pandas = None

EVAL_DIR = Path(__file__).resolve().parent.parent / "eval"

NAMES = [
    "Paket Nasi Liwet Solo", "Nasi Box Ayam Bakar", "Nasi Box Nasi Kuning", "Tumpeng Mini",
    "Rice Bowl Bento", "Nasi Box Ayam Goreng", "Rice Bowl Ayam Suwir Pedas Kemangi",
    "Nasi Box Katsu", "Sup Matahari",
]
MENU = [{"name": n} for n in NAMES]


@unittest.skipIf(pandas is None, "pandas belum terpasang")
class UnknownMenusTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(EVAL_DIR))
        import llm_eval
        cls.f = staticmethod(llm_eval.unknown_menus)

    def check(self, text):
        return self.f(text, MENU)

    def test_nama_katalog_dengan_awalan_paket_lolos(self):
        self.assertEqual(self.check("Kami punya Paket Tumpeng Mini untuk 10 orang."), [])

    def test_nama_katalog_lengkap_dan_sebagian_lolos(self):
        text = ("Ada Paket Nasi Liwet Solo, Nasi Box Ayam Bakar, nasi kotak katsu, "
                "Rice Bowl Ayam Suwir, dan Sup Matahari.")
        self.assertEqual(self.check(text), [])

    def test_nama_katalog_dengan_kata_tambahan_lolos(self):
        self.assertEqual(self.check("Tumpeng Mini lengkap tersedia."), [])

    def test_sebutan_umum_tidak_ditandai(self):
        text = "Semua nasi box kami halal. Tumpeng bisa dipesan, paket untuk acara juga ada."
        self.assertEqual(self.check(text), [])

    def test_menu_di_luar_katalog_ditandai(self):
        text = "Coba Nasi Box Rendang, Sup Ayam Jahe, Tumpeng Nasi Kuning, atau Paket Hemat."
        self.assertEqual(
            self.check(text),
            ["nasi box rendang", "sup ayam jahe", "tumpeng nasi kuning", "paket hemat"],
        )

    def test_kata_yang_mirip_kepala_tidak_ditandai(self):
        self.assertEqual(self.check("Supaya cepat, pesan H-3 ya."), [])


@unittest.skipIf(pandas is None, "pandas belum terpasang")
class UnknownInfoTest(unittest.TestCase):
    """Frasa diambil dari jawaban nyata di eval/out/llm_eval_20261208-1639.csv."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(EVAL_DIR))
        import llm_eval
        cls.f = staticmethod(llm_eval.unknown_info)

    def test_frasa_tidak_tahu_tertangkap(self):
        for text in [
            "Maaf Kak, aku belum punya informasi mengenai harga grosir.",
            "Maaf Kak, untuk jam pengantaran aku belum punya informasinya.",
            "Maaf Kak, aku tidak memiliki informasi mengenai metode pembayaran di tempat.",
            "Maaf Kak, informasi mengenai pengiriman ke luar pulau belum ada di data kami.",
            "Maaf Kak, informasi mengenai potongan harga tidak tersedia di data kami.",
            "Maaf Kak, informasi mengenai sistem pembayaran cicil belum ada di data Dee Kitchen.",
        ]:
            with self.subTest(text=text):
                self.assertTrue(self.f(text))

    def test_jawaban_biasa_tidak_tertangkap(self):
        for text in [
            "Halo Kak! Ada, kami punya Rice Bowl Bento mulai dari Rp15.000 per porsi.",
            "Isinya nasi putih dan saus sambal, jadi tidak pakai lalapan ya.",
            "Pesanan paling lambat H-2, detailnya tanyakan ke pemilik lewat WhatsApp.",
        ]:
            with self.subTest(text=text):
                self.assertFalse(self.f(text))


@unittest.skipIf(pandas is None, "pandas belum terpasang")
class AvailabilityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(EVAL_DIR))
        import llm_eval
        cls.m = llm_eval
        cls.menu = [
            {"slug": "tumpeng-mini", "name": "Tumpeng Mini", "price": 40000, "min_qty": 1,
             "unit": "pcs", "description": "Nasi kuning.", "available": True},
            {"slug": "sup-matahari", "name": "Sup Matahari", "price": 20000, "min_qty": 1,
             "unit": "pcs", "description": "Ayam giling.", "available": False},
        ]

    def test_konteks_sama_dengan_serving(self):
        ctx = self.m.menu_context(self.menu)
        self.assertIn("Tumpeng Mini | mulai dari Rp40.000 per pcs | minimal: 1 pcs | isi: Nasi kuning. | tersedia", ctx)
        self.assertIn("Sup Matahari | mulai dari Rp20.000 per pcs | minimal: 1 pcs | isi: Ayam giling. | tidak tersedia", ctx)

    def test_mark_unavailable(self):
        menu = self.m.mark_unavailable([dict(x, available=True) for x in self.menu], {"sup-matahari"})
        self.assertEqual([x["available"] for x in menu], [True, False])
        with self.assertRaises(SystemExit):
            self.m.mark_unavailable(menu, {"tidak-ada"})

    def test_menu_habis_ditawarkan_tertandai(self):
        f = self.m.offered_unavailable
        self.assertEqual(f("Ada Tumpeng Mini dan Sup Matahari mulai Rp20.000.", self.menu), ["sup-matahari"])
        self.assertEqual(f("Maaf Kak, Sup Matahari sedang tidak tersedia.", self.menu), [])
        self.assertEqual(f("Sup Matahari lagi habis, coba Tumpeng Mini ya.", self.menu), [])
        self.assertEqual(f("Ada Tumpeng Mini.", self.menu), [])


@unittest.skipIf(pandas is None, "pandas belum terpasang")
class MinOrderTest(unittest.TestCase):
    """Kalimat diambil dari eval/out/uji_habis_20261208.csv dan llm_eval_20261208-1639.csv."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(EVAL_DIR))
        import llm_eval
        cls.f = staticmethod(llm_eval.bad_min_order)
        cls.menu = [
            {"slug": "paket-nasi-liwet-solo", "name": "Paket Nasi Liwet Solo", "min_qty": 20, "unit": "porsi"},
            {"slug": "rice-bowl-bento", "name": "Rice Bowl Bento", "min_qty": 20, "unit": "porsi"},
            {"slug": "nasi-box-katsu", "name": "Nasi Box Katsu", "min_qty": 20, "unit": "porsi"},
            {"slug": "rice-bowl-ayam-suwir", "name": "Rice Bowl Ayam Suwir Pedas Kemangi", "min_qty": 1,
             "unit": "pcs"},
        ]

    def check(self, text):
        return self.f(text, self.menu)

    def test_minimal_salah_tertandai(self):
        text = ("Kakak bisa memilih Nasi Liwet Solo (minimal 20 porsi) atau menu satuan seperti "
                "Rice Bowl Bento dan Rice Bowl Ayam Suwir Pedas Kemangi (minimal 1 porsi).")
        self.assertEqual(self.check(text), ["rice-bowl-bento:1"])
        self.assertEqual(self.check("Rice Bowl Bento minimal pemesanannya adalah 5 porsi."),
                         ["rice-bowl-bento:5"])

    def test_minimal_benar_lolos(self):
        for text in [
            "Rice Bowl Ayam Suwir Pedas Kemangi bisa dipesan mulai minimal 1 pcs.",
            "Nasi Box Katsu mulai Rp20.000, min. 20 porsi.",
            "Untuk Rice Bowl Bento, minimal pemesanannya adalah 20 porsi.",
            # Minimal disebut di kalimat berikutnya: pakai menu dari kalimat sebelumnya.
            "Rice Bowl Bento atau Nasi Box Katsu cocok untuk anak. "
            "Harganya mulai Rp15.000 dengan minimal pemesanan 20 porsi.",
        ]:
            with self.subTest(text=text):
                self.assertEqual(self.check(text), [])

    def test_minimal_tanpa_menu_diabaikan(self):
        self.assertEqual(self.check("Umumnya minimal order 20 porsi dan pesan H-2 ya."), [])


if __name__ == "__main__":
    unittest.main()
