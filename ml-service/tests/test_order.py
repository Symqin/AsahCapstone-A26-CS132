"""Tes rule pemesanan: cocokkan menu dari katalog, lalu usulkan item ke keranjang."""
import unittest

from app.order import match_order

M = lambda slug, name, minimum=20, available=True: {  # noqa: E731
    "slug": slug, "name": name, "price": 30000, "price_unit": "porsi",
    "minimum_order": minimum, "description": None, "available": available}

MENUS = [
    M("nb-ayam-bakar", "Nasi Box Ayam Bakar"),
    M("nb-ayam-goreng", "Nasi Box Ayam Goreng"),
    M("nb-rendang", "[DUMMY] Nasi Box Rendang"),
    M("nb-ikan", "Nasi Box Ikan Bakar"),
    M("tumpeng-mini", "Tumpeng Mini", minimum=1),
    M("liwet", "Nasi Liwet Komplit", minimum=10),
    M("sup", "Sup Matahari", minimum=1, available=False),
]


def slugs(out):
    return [i["slug"] for i in out["items"]]


class MatchTest(unittest.TestCase):
    def test_nama_exact_hanya_satu_menu_dengan_qty(self):
        out = match_order("mau pesan 50 nasi box ayam bakar", MENUS)
        self.assertEqual(out["match"], "exact")
        self.assertEqual(out["items"], [{"slug": "nb-ayam-bakar", "qty": 50}])

    def test_kategori_munculkan_semua_nasi_box(self):
        out = match_order("saya mau pesen 50 nasi box", MENUS)
        self.assertEqual(out["match"], "partial")
        self.assertEqual(slugs(out), ["nb-ayam-bakar", "nb-ayam-goreng", "nb-rendang", "nb-ikan"])
        self.assertTrue(all(i["qty"] == 50 for i in out["items"]))

    def test_label_dummy_tidak_menghalangi_exact(self):
        out = match_order("pesan nasi box rendang", MENUS)
        self.assertEqual(out["match"], "exact")
        self.assertEqual(slugs(out), ["nb-rendang"])

    def test_tanpa_angka_qty_minimum(self):
        out = match_order("aku mau order tumpeng mini", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 1}])

    def test_qty_setelah_nama_menu(self):
        out = match_order("mau order tumpeng 3", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 3}])

    def test_satu_hasil_partial_balasan_tunggal(self):
        from app.order import order_reply
        out = match_order("mau order tumpeng 3", MENUS)
        self.assertIn("Tumpeng Mini aku siapkan 3", order_reply(out, MENUS))

    def test_qty_format_porsi(self):
        out = match_order("pesan nasi liwet komplit buat 30 orang", MENUS)
        self.assertEqual(out["items"], [{"slug": "liwet", "qty": 30}])

    def test_qty_di_bawah_minimum_dinaikkan(self):
        out = match_order("pesan 5 nasi box ayam goreng", MENUS)
        self.assertEqual(out["items"], [{"slug": "nb-ayam-goreng", "qty": 20}])
        self.assertTrue(out["adjusted"])

    def test_qty_dibulatkan_ke_kelipatan_stepper(self):
        # Aturan 7.3: menu min >= 20 naik per 5 dari minimum.
        out = match_order("pesan 52 nasi box ayam goreng", MENUS)
        self.assertEqual(out["items"][0]["qty"], 55)
        self.assertTrue(out["adjusted"])

    def test_tidak_cocok_kasih_saran_menu_tersedia(self):
        out = match_order("mau pesan dong kak", MENUS)
        self.assertEqual(out["match"], "none")
        self.assertNotIn("sup", slugs(out))
        self.assertTrue(0 < len(out["items"]) <= 6)

    def test_menu_tidak_tersedia_tidak_diusulkan(self):
        out = match_order("pesan sup matahari", MENUS)
        self.assertEqual(out["match"], "unavailable")
        self.assertNotIn("sup", slugs(out))

    def test_katalog_kosong(self):
        out = match_order("pesan nasi box", [])
        self.assertEqual(out["items"], [])


if __name__ == "__main__":
    unittest.main()
