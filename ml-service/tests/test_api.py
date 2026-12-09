"""Tes endpoint FastAPI. Dilewati kalau fastapi/httpx belum terpasang.

Tidak memanggil Gemini: env LLM dikosongkan, jadi route LLM jatuh ke fallback.
"""
import os
import unittest

try:
    from fastapi.testclient import TestClient
except ImportError:  # pragma: no cover
    TestClient = None

KEY = "test-internal-key"
MENU = [{"slug": "nasi-box-ayam-bakar", "name": "Nasi Box Ayam Bakar", "price": 30000,
         "price_unit": "porsi", "minimum_order": 20, "available": True}]


@unittest.skipIf(TestClient is None, "fastapi/httpx belum terpasang")
class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # setdefault di load_dotenv tidak menimpa nilai ini, jadi .env lokal tidak dipakai.
        cls._env = {k: os.environ.get(k) for k in ("INTERNAL_API_KEY", "LLM_API_KEY", "LLM_MODEL")}
        os.environ.update({"INTERNAL_API_KEY": KEY, "LLM_API_KEY": "", "LLM_MODEL": ""})
        from app.main import app
        cls.ctx = TestClient(app)
        cls.client = cls.ctx.__enter__()  # jalankan lifespan

    @classmethod
    def tearDownClass(cls):
        cls.ctx.__exit__(None, None, None)
        for k, v in cls._env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def post(self, path, body, key=KEY):
        headers = {"X-Internal-Key": key} if key else {}
        return self.client.post(path, json=body, headers=headers)

    def test_health(self):
        r = self.client.get("/health")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "ok")
        self.assertTrue(r.json()["model_loaded"])

    def test_tanpa_key_401(self):
        r = self.post("/v1/chat", {"message": "halo"}, key=None)
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.json()["error"]["code"], "unauthorized")

    def test_key_salah_401(self):
        self.assertEqual(self.post("/v1/intent", {"text": "halo"}, key="salah").status_code, 401)

    def test_validasi_400(self):
        r = self.post("/v1/chat", {"message": ""})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["error"]["code"], "validation_error")
        self.assertIn("message", r.json()["error"]["fields"])

    def test_history_lebih_dari_10_ditolak(self):
        hist = [{"role": "user", "content": "x"}] * 11
        self.assertEqual(self.post("/v1/chat", {"message": "a", "history": hist}).status_code, 400)

    def test_intent(self):
        r = self.post("/v1/intent", {"text": "halo kak"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()["scores"]), 7)

    def test_menu_category_diterima(self):
        menu = [{**MENU[0], "category": "box"}]
        self.assertEqual(self.post("/v1/chat", {"message": "halo", "menu_context": menu}).status_code, 200)

    def test_menu_category_tak_dikenal_ditolak(self):
        menu = [{**MENU[0], "category": "minuman"}]
        self.assertEqual(self.post("/v1/chat", {"message": "halo", "menu_context": menu}).status_code, 400)

    def test_chat_skema_respons(self):
        r = self.post("/v1/chat", {"message": "menu apa aja yang ada?", "menu_context": MENU})
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(set(body), {"reply", "intent", "confidence", "route", "action",
                                     "recommendation", "cartSuggestions", "degraded", "latency_ms"})
        self.assertIn(body["route"], {"template", "rule", "fallback"})  # LLM tidak dikonfigurasi
        if body["route"] == "fallback":
            self.assertTrue(body["degraded"])


if __name__ == "__main__":
    unittest.main()
