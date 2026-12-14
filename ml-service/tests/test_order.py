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

    def test_tidak_cocok_tanpa_saran_keranjang(self):
        # Dulu: semua menu tersedia diusulkan. Sejak 9 Des: keranjang kosong, bot tanya balik.
        out = match_order("mau pesan dong kak", MENUS)
        self.assertEqual(out["match"], "none")
        self.assertEqual(out["items"], [])

    def test_menu_tidak_tersedia_tidak_diusulkan(self):
        out = match_order("pesan sup matahari", MENUS)
        self.assertEqual(out["match"], "unavailable")
        self.assertNotIn("sup", slugs(out))

    def test_katalog_kosong(self):
        out = match_order("pesan nasi box", [])
        self.assertEqual(out["items"], [])


class QtyBukanJumlahTest(unittest.TestCase):
    """Celah 1: angka tanggal/waktu di dekat nama menu bukan jumlah pesanan."""

    def test_angka_hari_setelah_nama_menu(self):
        out = match_order("mau pesen nasi box ayam bakar 2 hari lagi", MENUS)
        self.assertEqual(out["items"], [{"slug": "nb-ayam-bakar", "qty": 20}])
        self.assertFalse(out["adjusted"])

    def test_angka_tanggal_sebelum_nama_menu(self):
        out = match_order("pesan buat tanggal 12 nasi box ikan bakar", MENUS)
        self.assertEqual(out["items"], [{"slug": "nb-ikan", "qty": 20}])
        self.assertFalse(out["adjusted"])

    def test_angka_bulan_setelah_nama_menu(self):
        out = match_order("pesan tumpeng mini 12 desember", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 1}])

    def test_jumlah_tetap_terbaca_walau_ada_tanggal(self):
        out = match_order("pesan 40 nasi box ayam bakar tanggal 12", MENUS)
        self.assertEqual(out["items"], [{"slug": "nb-ayam-bakar", "qty": 40}])


class BanyakMenuTest(unittest.TestCase):
    """Celah 2: dua menu yang disebut lengkap tidak boleh hilang salah satunya."""

    def test_dua_menu_exact_dengan_jumlah_masing_masing(self):
        out = match_order("pesan 50 nasi box ayam bakar dan 3 tumpeng mini", MENUS)
        self.assertEqual(out["match"], "exact")
        self.assertEqual(out["items"], [{"slug": "nb-ayam-bakar", "qty": 50},
                                        {"slug": "tumpeng-mini", "qty": 3}])

    def test_angka_tidak_dipakai_dua_menu(self):
        out = match_order("pesan nasi box ayam bakar 50 tumpeng mini 3", MENUS)
        self.assertEqual(out["items"], [{"slug": "nb-ayam-bakar", "qty": 50},
                                        {"slug": "tumpeng-mini", "qty": 3}])

    def test_nama_pendek_di_dalam_nama_panjang_tidak_dihitung(self):
        menus = MENUS + [M("tumpeng", "Tumpeng", minimum=1)]
        out = match_order("pesan 2 tumpeng mini", menus)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 2}])

    def test_balasan_menyebut_semua_menu(self):
        from app.order import order_reply
        out = match_order("pesan 50 nasi box ayam bakar dan 3 tumpeng mini", MENUS)
        text = order_reply(out, MENUS)
        self.assertIn("Nasi Box Ayam Bakar 50", text)
        self.assertIn("Tumpeng Mini 3", text)


class BatasAtasTest(unittest.TestCase):
    """Celah 3: jumlah tidak masuk akal dipotong ke batas atas sementara."""

    def test_qty_di_atas_batas_dipotong(self):
        from app.order import MAX_QTY
        out = match_order("pesan 100000 nasi box ikan bakar", MENUS)
        qty = out["items"][0]["qty"]
        self.assertLessEqual(qty, MAX_QTY)
        self.assertEqual((qty - 20) % 5, 0)  # tetap kelipatan stepper
        self.assertTrue(out["capped"])

    def test_balasan_arahkan_ke_pemilik_saat_dipotong(self):
        from app.order import order_reply
        out = match_order("pesan 100000 nasi box ikan bakar", MENUS)
        self.assertIn("pemilik", order_reply(out, MENUS))

    def test_qty_wajar_tidak_dipotong(self):
        out = match_order("pesan 50 nasi box ikan bakar", MENUS)
        self.assertFalse(out["capped"])


class KataPengisiTest(unittest.TestCase):
    """Kata pengisi ("dong", "ya", "kak") di antara nama menu dan angka tidak memutus jumlah."""

    def test_angka_setelah_dong(self):
        out = match_order("saya mau pesan tumpeng dong 90", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 90}])

    def test_angka_sebelum_kata_pengisi(self):
        out = match_order("pesan 60 ya nasi box ayam bakar", MENUS)
        self.assertEqual(out["items"], [{"slug": "nb-ayam-bakar", "qty": 60}])

    def test_beberapa_kata_pengisi(self):
        out = match_order("tumpeng mini kak dong 4", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 4}])

    def test_kata_biasa_tetap_memutus(self):
        # "untuk" bukan pengisi: angka di belakangnya tidak dianggap jumlah tumpeng.
        out = match_order("tumpeng mini untuk rt 5", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 1}])

    def test_tanggal_setelah_pengisi_tetap_bukan_jumlah(self):
        out = match_order("tumpeng mini ya 12 desember", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 1}])


class AngkaNempelSatuanTest(unittest.TestCase):
    def test_angka_nempel_pcs(self):
        out = match_order("tumpeng mini 5pcs", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 5}])

    def test_angka_nempel_box_sebelum_nama(self):
        out = match_order("pesan 40box nasi box ayam bakar", MENUS)
        self.assertEqual(out["items"], [{"slug": "nb-ayam-bakar", "qty": 40}])

    def test_tanggal_nempel_bulan_bukan_jumlah(self):
        out = match_order("tumpeng mini 12desember", MENUS)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 1}])



class TemuanTerminalTest(unittest.TestCase):
    """Temuan uji terminal 9 Des."""

    def test_tidak_cocok_tanpa_isi_keranjang(self):
        # Menu tidak disebut: jangan isi keranjang dengan semua menu, tanya balik.
        out = match_order("aku mau pesen 40 orang dong", MENUS)
        self.assertEqual(out["match"], "none")
        self.assertEqual(out["items"], [])

    def test_balasan_none_sebut_menu_tersedia(self):
        from app.order import order_reply
        text = order_reply(match_order("mau pesan dong kak", MENUS), MENUS)
        self.assertIn("Menu mana", text)
        self.assertIn("Tumpeng Mini", text)
        self.assertNotIn("Sup Matahari", text)  # tidak tersedia
        self.assertNotIn("[DUMMY]", text)

    def test_angka_pengganti_huruf_tetap_cocok_dan_qty_terbaca(self):
        menus = MENUS[:-1] + [M("sup", "Sup Matahari", minimum=1)]
        out = match_order("Sup M4t4h4ri 5pcs", menus)
        self.assertEqual(out["match"], "exact")
        self.assertEqual(out["items"], [{"slug": "sup", "qty": 5}])

    def test_angka_pengganti_huruf_nama_panjang(self):
        out = match_order("Nasi L1w3t K0mpl1t dong 40", MENUS)
        self.assertEqual(out["items"], [{"slug": "liwet", "qty": 40}])

    def test_flag_jumlah_disebut(self):
        self.assertTrue(match_order("liwet dong 40", MENUS)["requested"])
        self.assertFalse(match_order("pesan tumpeng mini", MENUS)["requested"])


if __name__ == "__main__":
    unittest.main()


# Katalog asli (backend/supabase/seed.sql): semua menu minimum 20 porsi.
SEED = [M(s, n) for s, n in [
    ("nasi-box-katsu", "Nasi Box Katsu"),
    ("nasi-box-ayam-bakar", "Nasi Box Ayam Bakar"),
    ("rice-bowl-bento", "Rice Bowl Bento"),
    ("rice-bowl-ayam-suwir-pedas-kemangi", "Rice Bowl Ayam Suwir Pedas Kemangi"),
    ("tumpeng-mini", "Tumpeng Mini"),
]]


class MenuDisingkatTest(unittest.TestCase):
    """Uji server 10 Des: menu kedua yang namanya disingkat hilang dari keranjang."""

    def test_menu_kedua_disingkat_tetap_masuk(self):
        out = match_order("nasi box katsu 30 sama rice bowl ayam suwir 20", SEED)
        self.assertEqual(out["items"], [{"slug": "nasi-box-katsu", "qty": 30},
                                        {"slug": "rice-bowl-ayam-suwir-pedas-kemangi", "qty": 20}])

    def test_singkatan_ambigu_tidak_ditebak(self):
        # "rice bowl" cocok dengan dua menu; jangan pilih salah satunya diam-diam.
        out = match_order("nasi box katsu 30 sama rice bowl 20", SEED)
        self.assertEqual(slugs(out), ["nasi-box-katsu"])

    def test_satu_kata_tidak_cukup(self):
        out = match_order("nasi box katsu 30 yang ayam", SEED)
        self.assertEqual(slugs(out), ["nasi-box-katsu"])


class KataBolehTest(unittest.TestCase):
    def test_angka_setelah_boleh_dong(self):
        out = match_order("Tumpeng mini boleh dong 15", SEED)
        self.assertEqual(out["items"], [{"slug": "tumpeng-mini", "qty": 20}])
        self.assertTrue(out["requested"])

    def test_balasan_sebut_minimum(self):
        from app.order import order_reply
        out = match_order("Tumpeng mini boleh dong 15", SEED)
        self.assertIn("minimum 20 porsi", order_reply(out, SEED))
