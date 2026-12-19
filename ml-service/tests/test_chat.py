"""Tes routing /v1/chat tanpa FastAPI dan tanpa jaringan.

Jalankan dari folder ml-service:  python -m unittest discover -s tests -t .
"""
import unittest
from datetime import datetime

from app.chat import (ChatService, build_system_prompt, clean_reply, fit_reply,format_menu_context,
                      to_llm_history, today_wib, WIB)
from app.classifier import Prediction
from app.llm import AllProvidersFailed, LLMResult

MENUS = [
    {"slug": "nasi-box-ayam-bakar", "name": "Nasi Box Ayam Bakar", "price": 30000,
     "price_unit": "porsi", "minimum_order": 20, "description": "nasi, ayam bakar", "available": True},
    {"slug": "tumpeng-mini", "name": "[DUMMY] Tumpeng Mini", "price": 40000,
     "price_unit": "pcs", "minimum_order": 1, "description": None, "available": True},
    {"slug": "sup-matahari", "name": "Sup Matahari", "price": 20000,
     "price_unit": "pcs", "minimum_order": 1, "available": False},
]


class FakeClassifier:
    def __init__(self, intent, conf):
        self.intent, self.conf = intent, conf

    def predict(self, text):
        return Prediction(self.intent, self.conf, {self.intent: self.conf})


class FakeRouter:
    def __init__(self, text="Jawaban LLM.", fail=False):
        self.text, self.fail, self.calls = text, fail, []

    def generate(self, system, user, temperature=None, history=None):
        self.calls.append({"system": system, "user": user, "history": history})
        if self.fail:
            raise AllProvidersFailed([("primary", "daily_quota"), ("backup", "timeout")])
        return LLMResult(self.text, "primary", 5)


def service(intent, conf=0.9, router=None):
    return ChatService(FakeClassifier(intent, conf), router,
                       prompt_template="MENU:\n{menu_context}\nHari ini: {tanggal_hari_ini}",
                       today=lambda: "Selasa, 8 Desember 2026")


class RoutingTest(unittest.TestCase):
    def test_sapaan_template_tanpa_llm(self):
        r = FakeRouter()
        out = service("sapaan", router=r).reply("halo", [], MENUS)
        self.assertEqual(out["route"], "template")
        self.assertIsNone(out["action"])
        self.assertFalse(out["degraded"])
        self.assertEqual(r.calls, [])

    def test_di_luar_konteks_tidak_memanggil_llm(self):
        r = FakeRouter()
        out = service("di_luar_konteks", router=r).reply("siapa presiden?", [], MENUS)
        self.assertEqual(out["route"], "template")
        self.assertEqual(r.calls, [])

    def test_pemesanan_rule_lempar_ke_keranjang(self):
        r = FakeRouter()
        out = service("pemesanan", router=r).reply("mau pesan 50 nasi box ayam bakar", [], MENUS)
        self.assertEqual(out["route"], "rule")
        self.assertEqual(out["action"], "add_to_cart")
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-box-ayam-bakar", "qty": 50}])
        self.assertEqual(r.calls, [])

    def test_pemesanan_katalog_kosong_tanpa_action(self):
        out = service("pemesanan").reply("mau pesan", [], [])
        self.assertIsNone(out["action"])
        self.assertIsNone(out["cartSuggestions"])

    def test_keluhan_punya_action(self):
        self.assertEqual(service("keluhan").reply("makanannya basi", [], MENUS)["action"], "contact_owner")

    def test_rekomendasi_rule_dihitung_dari_katalog(self):
        out = service("rekomendasi").reply("rekomendasi buat 30 orang budget 1 juta", [], MENUS)
        self.assertEqual(out["route"], "rule")
        rec = out["recommendation"]
        self.assertEqual(rec["guests"], 30)
        self.assertEqual(rec["budget"], 1_000_000)
        self.assertEqual(rec["estimatedTotal"], 900_000)  # ayam bakar 30 x 30rb, termahal yang muat
        self.assertNotIn("sup-matahari", [i["slug"] for i in rec["items"]])

    def test_rekomendasi_diusulkan_ke_keranjang(self):
        menus = [{**MENUS[0], "category": "box"}, {**MENUS[1], "category": "tumpeng"}]
        out = service("rekomendasi").reply("arisan 40 orang, tumpeng 2", [], menus)
        self.assertEqual(out["action"], "add_to_cart")
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-box-ayam-bakar", "qty": 40},
                                                  {"slug": "tumpeng-mini", "qty": 2}])

    def test_rekomendasi_tanpa_jumlah_tamu_tanpa_action(self):
        out = service("rekomendasi").reply("rekomendasi dong", [], MENUS)
        self.assertIsNone(out["action"])
        self.assertIsNone(out["cartSuggestions"])

    def test_tanya_menu_lewat_llm(self):
        r = FakeRouter("Ada nasi box, Kak.")
        out = service("tanya_menu", router=r).reply("menunya apa aja?", [], MENUS)
        self.assertEqual((out["route"], out["reply"], out["degraded"]), ("llm", "Ada nasi box, Kak.", False))
        self.assertIn("Nasi Box Ayam Bakar", r.calls[0]["system"])
        self.assertIn("Selasa, 8 Desember 2026", r.calls[0]["system"])

    def test_confidence_rendah_ke_llm_walau_intent_template(self):
        r = FakeRouter()
        out = service("sapaan", conf=0.4, router=r).reply("hmm", [], MENUS)
        self.assertEqual(out["route"], "llm")
        self.assertEqual(out["intent"], "sapaan")
        self.assertEqual(len(r.calls), 1)

    def test_llm_gagal_jadi_fallback_degraded(self):
        out = service("tanya_menu", router=FakeRouter(fail=True)).reply("menu?", [], MENUS)
        self.assertEqual(out["route"], "fallback")
        self.assertTrue(out["degraded"])
        self.assertIn("Nasi Box Ayam Bakar", out["reply"])
        self.assertNotIn("Sup Matahari", out["reply"])  # tidak tersedia
        self.assertNotIn("[DUMMY]", out["reply"])

    def test_llm_tidak_dikonfigurasi_jadi_fallback(self):
        out = service("info_pemesanan", router=None).reply("bisa antar?", [], MENUS)
        self.assertEqual((out["route"], out["degraded"]), ("fallback", True))
        self.assertIn("H-2", out["reply"])

    def test_pii_dimasking_sebelum_ke_llm(self):
        r = FakeRouter()
        hist = [{"role": "user", "content": "email saya a@b.com"},
                {"role": "assistant", "content": "Baik Kak"}]
        service("tanya_menu", router=r).reply("hubungi 081234567890 ya", hist, MENUS)
        call = r.calls[0]
        self.assertNotIn("081234567890", call["user"])
        self.assertNotIn("a@b.com", call["history"][0][1])

    def test_reply_panjang_dipotong_500(self):
        r = FakeRouter("Kalimat panjang sekali. " * 40)
        out = service("tanya_menu", router=r).reply("menu?", [], MENUS)
        self.assertLessEqual(len(out["reply"]), 500)
        self.assertTrue(out["reply"].endswith("."))

    def test_reply_llm_dibersihkan_dari_markdown(self):
        r = FakeRouter("Untuk **Tumpeng Mini** minimal 1 pcs, Kak.")
        out = service("tanya_menu", router=r).reply("tumpeng?", [], MENUS)
        self.assertEqual(out["reply"], "Untuk Tumpeng Mini minimal 1 pcs, Kak.")


class HelperTest(unittest.TestCase):
    def test_menu_context_tanpa_label_teknis(self):
        ctx = format_menu_context(MENUS)
        self.assertNotIn("[DUMMY]", ctx)
        self.assertIn("Rp30.000 per porsi", ctx)
        self.assertIn("Sup Matahari | mulai dari Rp20.000 per pcs | minimal: 1 pcs | tidak tersedia", ctx)

    def test_prompt_placeholder_terisi(self):
        p = build_system_prompt("{menu_context} / {tanggal_hari_ini}", MENUS, "X")
        self.assertNotIn("{", p)

    def test_history_berselang_seling(self):
        h = [{"role": "assistant", "content": "Halo"},
             {"role": "user", "content": "a"}, {"role": "user", "content": "b"}]
        self.assertEqual(to_llm_history(h), [("user", "a\nb"), ("assistant", "(tidak ada balasan)")])

    def test_today_wib_nama_hari(self):
        # 8 Des 2026 18.00 UTC = 9 Des 01.00 WIB (Rabu)
        from datetime import timezone
        d = datetime(2026, 12, 8, 18, 0, tzinfo=timezone.utc)
        self.assertEqual(today_wib(d), "Rabu, 9 Desember 2026")

    def test_clean_reply_buang_markdown(self):
        raw = ("## Menu\nUntuk **Nasi Box Ayam Bakar**, harganya *Rp30.000* per porsi.\n\n\n"
               "* Tumpeng Mini\n*   Rice Bowl Bento\n- Sup __Matahari__  ")
        self.assertEqual(clean_reply(raw),
                         "Menu\nUntuk Nasi Box Ayam Bakar, harganya Rp30.000 per porsi.\n\n"
                         "- Tumpeng Mini\n- Rice Bowl Bento\n- Sup Matahari")

    def test_clean_reply_teks_biasa_tidak_berubah(self):
        s = "Minimal 20 porsi, Kak. Harga akhir dikonfirmasi pemilik ya 😊"
        self.assertEqual(clean_reply(s), s)

    def test_fit_reply_pendek_tetap(self):
        self.assertEqual(fit_reply("  hai  "), "hai")

    def test_prompt_asli_ada_placeholder(self):
        from app.chat import PROMPT_PATH
        text = PROMPT_PATH.read_text(encoding="utf-8")
        self.assertIn("{menu_context}", text)
        self.assertIn("{tanggal_hari_ini}", text)



class BuktiRuleTest(unittest.TestCase):
    """Confidence rendah tapi pesan memberi bukti jelas: jawab dengan rule, bukan LLM
    (temuan uji terminal 9 Des: classifier ragu, Gemini timeout, user dapat "sibuk")."""

    def test_menu_dan_jumlah_disebut_jadi_pemesanan(self):
        r = FakeRouter()
        out = service("tanya_menu", conf=0.49, router=r).reply("ayam bakar dong 40", [], MENUS)
        self.assertEqual((out["route"], out["intent"]), ("rule", "pemesanan"))
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-box-ayam-bakar", "qty": 40}])
        self.assertEqual(r.calls, [])

    def test_jumlah_tamu_disebut_jadi_rekomendasi(self):
        r = FakeRouter()
        out = service("rekomendasi", conf=0.48, router=r).reply(
            "Kurang lebih 30 orang deh, budget menyesuaikan", [], MENUS)
        self.assertEqual((out["route"], out["intent"]), ("rule", "rekomendasi"))
        self.assertEqual(out["action"], "add_to_cart")
        self.assertEqual(r.calls, [])

    def test_menu_tanpa_jumlah_tetap_ke_llm(self):
        # "ayam bakar isinya apa?" menyebut menu tapi bukan pesanan.
        r = FakeRouter()
        out = service("tanya_menu", conf=0.5, router=r).reply("ayam bakar isinya apa?", [], MENUS)
        self.assertEqual(out["route"], "llm")

    def test_tanpa_bukti_tetap_ke_llm(self):
        r = FakeRouter()
        out = service("pemesanan", conf=0.47, router=r).reply("Mau buat sunatan dong", [], MENUS)
        self.assertEqual(out["route"], "llm")
        self.assertEqual(len(r.calls), 1)

    def test_pemesanan_tanpa_menu_dengan_tamu_jadi_rekomendasi(self):
        out = service("pemesanan", conf=0.75).reply("Aku mau pesen 40 orang dong", [], MENUS)
        self.assertEqual((out["route"], out["intent"]), ("rule", "rekomendasi"))
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-box-ayam-bakar", "qty": 40}])

    def test_pemesanan_tanpa_menu_tanpa_tamu_tanya_balik(self):
        out = service("pemesanan").reply("mau pesan dong", [], MENUS)
        self.assertIsNone(out["action"])
        self.assertIsNone(out["cartSuggestions"])
        self.assertIn("Menu mana", out["reply"])

    def test_keluhan_ragu_tidak_dialihkan_ke_rule(self):
        r = FakeRouter()
        out = service("keluhan", conf=0.45, router=r).reply(
            "kemarin pesan 50 nasi box ayam bakar, nasinya basi", [], MENUS)
        self.assertEqual(out["route"], "llm")

    def test_fallback_tidak_bilang_sibuk(self):
        out = service("tanya_menu", router=FakeRouter(fail=True)).reply("menu?", [], MENUS)
        self.assertNotIn("sibuk", out["reply"])
        out = service("info_pemesanan", router=None).reply("bisa antar?", [], MENUS)
        self.assertNotIn("sibuk", out["reply"])


if __name__ == "__main__":
    unittest.main()


class UkuranTakTentuTest(unittest.TestCase):
    """Ukuran kelompok tanpa jumlah orang ("3 RT", "4 keluarga"): bot tanya porsi,
    tidak menebak angka dan tidak ke LLM (keputusan Brian 10 Des)."""

    def assert_tanya_porsi(self, out, r):
        self.assertEqual(out["route"], "rule")
        self.assertIsNone(out["action"])
        self.assertIsNone(out["cartSuggestions"])
        self.assertIn("berapa porsi", out["reply"])
        self.assertEqual(r.calls, [])

    def test_rekomendasi_3_rt(self):
        r = FakeRouter()
        out = service("rekomendasi", router=r).reply("buat acara 3 RT enaknya apa ya", [], MENUS)
        self.assert_tanya_porsi(out, r)
        self.assertIn("3 RT", out["reply"])

    def test_classifier_ragu_4_keluarga(self):
        r = FakeRouter()
        out = service("tanya_menu", conf=0.4, router=r).reply("syukuran 4 keluarga", [], MENUS)
        self.assert_tanya_porsi(out, r)

    def test_pemesanan_menu_tanpa_jumlah_porsi(self):
        r = FakeRouter()
        out = service("pemesanan", router=r).reply("pesan nasi box ayam bakar buat 2 RW", [], MENUS)
        self.assert_tanya_porsi(out, r)

    def test_kata_bilangan_dan_se(self):
        for msg in ("pesan buat satu RT", "makan-makan sekampung", "acara se-RT dong"):
            r = FakeRouter()
            with self.subTest(msg=msg):
                self.assert_tanya_porsi(service("rekomendasi", router=r).reply(msg, [], MENUS), r)

    def test_jumlah_orang_disebut_tetap_dihitung(self):
        out = service("rekomendasi").reply("acara 3 RT, sekitar 150 orang", [], MENUS)
        self.assertEqual(out["recommendation"]["guests"], 150)

    def test_jumlah_menu_disebut_tetap_dipesan(self):
        out = service("pemesanan").reply("pesan 60 nasi box ayam bakar buat 3 RT", [], MENUS)
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-box-ayam-bakar", "qty": 60}])


class PesananBolehTest(unittest.TestCase):
    def test_tumpeng_boleh_dong_15_jadi_pemesanan(self):
        r = FakeRouter()
        out = service("tanya_menu", conf=0.59, router=r).reply("Tumpeng mini boleh dong 15", [], MENUS)
        self.assertEqual((out["intent"], out["route"]), ("pemesanan", "rule"))
        self.assertEqual(out["cartSuggestions"], [{"slug": "tumpeng-mini", "qty": 15}])
        self.assertEqual(r.calls, [])


class KonteksLanjutanTest(unittest.TestCase):
    """Pesan yang hanya berisi jumlah memakai menu dari pesan user sebelumnya
    (bug 17 Des: "nasi liwet solo" lalu "25 porsi ya" malah disarankan Nasi Box Katsu)."""

    MENUS = MENUS + [
        {"slug": "nasi-liwet-solo", "name": "Paket Nasi Liwet Solo", "price": 25000,
         "price_unit": "porsi", "minimum_order": 20, "available": True, "category": "liwet"},
        {"slug": "nasi-box-katsu", "name": "Nasi Box Katsu", "price": 20000,
         "price_unit": "porsi", "minimum_order": 20, "available": True, "category": "box"},
    ]

    def history(self, *user_msgs):
        out = []
        for m in user_msgs:
            out += [{"role": "user", "content": m}, {"role": "assistant", "content": "Siap, Kak."}]
        return out

    def test_jumlah_lanjutan_pakai_menu_sebelumnya(self):
        h = self.history("aku mau pesan nasi liwet solo")
        for intent in ("rekomendasi", "pemesanan", "tanya_menu"):
            with self.subTest(intent=intent):
                out = service(intent).reply("25 porsi ya", h, self.MENUS)
                self.assertEqual((out["intent"], out["route"]), ("pemesanan", "rule"))
                self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-liwet-solo", "qty": 25}])
                self.assertIn("Nasi Liwet Solo", out["reply"])

    def test_angka_polos_pendek(self):
        h = self.history("pesan nasi box katsu")
        out = service("tanya_menu", conf=0.3).reply("jadi 30 aja", h, self.MENUS)
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-box-katsu", "qty": 30}])

    def test_di_bawah_minimum_dinaikkan(self):
        h = self.history("pesan nasi liwet solo")
        out = service("pemesanan").reply("10 porsi", h, self.MENUS)
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-liwet-solo", "qty": 20}])
        self.assertIn("minimum", out["reply"])

    def test_history_memuat_pesan_ini_tetap_benar(self):
        h = self.history("pesan nasi liwet solo") + [{"role": "user", "content": "25 porsi ya"}]
        out = service("rekomendasi").reply("25 porsi ya", h, self.MENUS)
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-liwet-solo", "qty": 25}])

    def test_tanpa_history_tetap_rekomendasi(self):
        out = service("rekomendasi").reply("25 porsi ya", [], self.MENUS)
        self.assertEqual(out["intent"], "rekomendasi")

    def test_minta_rekomendasi_tidak_dianggap_lanjutan(self):
        h = self.history("pesan nasi liwet solo")
        out = service("rekomendasi").reply("rekomendasi buat 40 orang dong", h, self.MENUS)
        self.assertEqual(out["intent"], "rekomendasi")
        self.assertIsNotNone(out["recommendation"])

    def test_menu_baru_disebut_menang(self):
        h = self.history("pesan nasi liwet solo")
        out = service("pemesanan").reply("nasi box katsu 30 porsi", h, self.MENUS)
        self.assertEqual(out["cartSuggestions"], [{"slug": "nasi-box-katsu", "qty": 30}])

    def test_beberapa_menu_sebelumnya_tidak_ditebak(self):
        h = self.history("pesan nasi liwet solo dan tumpeng mini")
        out = service("rekomendasi").reply("25 porsi ya", h, self.MENUS)
        self.assertEqual(out["intent"], "rekomendasi")

    def test_tanggal_bukan_jumlah(self):
        h = self.history("pesan nasi liwet solo")
        r = FakeRouter()
        out = service("info_pemesanan", router=r).reply("tanggal 25 ya", h, self.MENUS)
        self.assertEqual(out["route"], "llm")

    def test_konteks_terlalu_lama_diabaikan(self):
        h = self.history("pesan nasi liwet solo", "halo", "kirim ke mana aja?")
        out = service("rekomendasi").reply("25 porsi ya", h, self.MENUS)
        self.assertEqual(out["intent"], "rekomendasi")

    def test_keluhan_tidak_dialihkan(self):
        h = self.history("pesan nasi liwet solo")
        out = service("keluhan", conf=0.4).reply("25 porsi kemarin basi", h, self.MENUS)
        self.assertNotEqual(out["intent"], "pemesanan")


class PromptAktifTest(unittest.TestCase):
    def test_prompt_tidak_menyebut_tombol_yang_tidak_ada(self):
        from app.chat import PROMPT_PATH
        text = PROMPT_PATH.read_text(encoding="utf-8")
        self.assertNotIn("Pesan via WhatsApp", text)
        self.assertIn("Kirim ke WhatsApp", text)  # label tombol di frontend/src/pages/DetailAcara.jsx
        self.assertFalse(any(ord(c) > 0x2FFF for c in text), "prompt berisi emoji")

    def test_prompt_menyebut_kapasitas_harian(self):
        from app.chat import PROMPT_PATH
        text = PROMPT_PATH.read_text(encoding="utf-8")
        self.assertIn("maksimal 200 porsi per hari", text)


class GuardrailOutputTest(unittest.TestCase):
    """PR 2: fallback menyebut semua menu, harga karangan LLM ditahan, topik non-katering ditolak."""

    MENUS9 = [
        {"slug": f"menu-{i}", "name": f"Menu Nomor {i}", "price": 10000 + i * 1000,
         "price_unit": "box", "minimum_order": 1, "available": True}
        for i in range(1, 10)
    ]

    def test_fallback_tanya_menu_sebut_semua_menu_tersedia(self):
        out = service("tanya_menu", router=FakeRouter(fail=True)).reply("menu apa aja?", [], self.MENUS9)
        self.assertEqual(out["route"], "fallback")
        for m in self.MENUS9:
            self.assertIn(m["name"], out["reply"])
        self.assertLessEqual(len(out["reply"]), 500)

    def test_fallback_tidak_sebut_menu_habis(self):
        out = service("tanya_menu", router=FakeRouter(fail=True)).reply("menu apa aja?", [], MENUS)
        self.assertNotIn("Sup Matahari", out["reply"])
        self.assertNotIn("[DUMMY]", out["reply"])

    def test_harga_katalog_diterima(self):
        for text in ["Nasi Box Ayam Bakar Rp30.000 per porsi.", "Harganya Rp 30.000 ya Kak.",
                     "Tumpeng Mini 40 ribu, ayam bakar 30rb.", "Minimal 20 porsi, Rp 30,000/porsi."]:
            with self.subTest(text=text):
                out = service("tanya_harga", conf=0.9, router=FakeRouter(text)).reply("harga?", [], MENUS)
                self.assertEqual(out["route"], "llm")
                self.assertFalse(out["degraded"])

    def test_harga_karangan_diganti_fallback(self):
        for text in ["Nasi Box Ayam Bakar Rp25.000 per porsi.", "Cuma 27rb aja Kak.",
                     "Total 20 porsi jadi Rp 600.000."]:
            with self.subTest(text=text):
                out = service("tanya_harga", conf=0.9, router=FakeRouter(text)).reply("harga?", [], MENUS)
                self.assertEqual(out["route"], "fallback")
                self.assertTrue(out["degraded"])
                self.assertNotIn(text, out["reply"])

    def test_rekomendasi_non_makanan_ditolak_tanpa_llm(self):
        for msg in ["rekomendasi film horor dong", "saran lagu buat galau", "rekomendasi game seru",
                    "rekomendasi tempat wisata di solo"]:
            with self.subTest(msg=msg):
                r = FakeRouter()
                out = service("rekomendasi", conf=0.8, router=r).reply(msg, [], MENUS)
                self.assertEqual(out["intent"], "di_luar_konteks")
                self.assertEqual(out["route"], "template")
                self.assertIsNone(out["recommendation"])
                self.assertEqual(r.calls, [])

    def test_pertanyaan_katering_tidak_dianggap_off_topic(self):
        for msg in ["rekomendasi menu buat nonton film bareng 20 orang",
                    "bisa antar ke hotel?", "minta nomor hp buat pesan",
                    "bisa diantar ke kota wisata", "bisa dikirim ke tempat wisata?",
                    "antarkan ke lokasi wisata ya", "mengirim ke daerah wisata bisa?",
                    "pesanan buat acara wisata kantor",
                    "acara launching buku, enaknya paket apa?"]:
            with self.subTest(msg=msg):
                out = service("rekomendasi", conf=0.8, router=FakeRouter()).reply(msg, [], MENUS)
                self.assertNotEqual(out["intent"], "di_luar_konteks")

    def test_keluhan_tidak_disaring_off_topic(self):
        out = service("keluhan").reply("kurirnya malah main game, pesanan telat", [], MENUS)
        self.assertEqual(out["action"], "contact_owner")
