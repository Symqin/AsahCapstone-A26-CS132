"""Tes klien LLM tanpa jaringan. Jalankan dari ml-service/:
    python -m unittest discover -s tests
(pytest juga bisa menjalankannya.)"""
import unittest

from app.llm import (AllProvidersFailed, GeminiProvider, LLMError, LLMRouter,
                     classify_http, router_from_env)


class FakeClock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def ok(text):
    return {"candidates": [{"content": {"parts": [{"text": text}]}, "finishReason": "STOP"}]}


class FakeTransport:
    """Respons per model, diambil berurutan. Item berupa dict (sukses) atau LLMError."""

    def __init__(self, clock, script, cost_s=1.0):
        self.clock, self.script, self.cost_s = clock, script, cost_s
        self.calls = []  # (model, timeout)

    def __call__(self, url, body, headers, timeout):
        model = url.split("/models/")[1].split(":")[0]
        self.calls.append((model, timeout))
        assert "x-goog-api-key" in headers
        self.clock.t += min(self.cost_s, timeout)
        item = self.script[model].pop(0)
        if isinstance(item, LLMError):
            raise item
        return item


def make(script, budget=10.0, cost_s=1.0):
    clock = FakeClock()
    tr = FakeTransport(clock, script, cost_s)
    router = LLMRouter([GeminiProvider("primary", "flash", "k", tr),
                        GeminiProvider("backup", "lite", "k", tr)],
                       total_budget_s=budget, clock=clock)
    return router, tr, clock


class RouterTest(unittest.TestCase):
    def test_primary_ok(self):
        r, tr, _ = make({"flash": [ok("halo")]})
        res = r.generate("sys", "user")
        self.assertEqual((res.text, res.provider), ("halo", "primary"))
        self.assertEqual(len(tr.calls), 1)

    def test_fallback_on_transient_errors(self):
        for err in (LLMError("rate_limit", 429), LLMError("daily_quota", 429),
                    LLMError("server", 503), LLMError("timeout"), LLMError("network"),
                    LLMError("empty")):
            with self.subTest(kind=err.kind):
                r, _, _ = make({"flash": [err], "lite": [ok("cadangan")]})
                self.assertEqual(r.generate("s", "u").provider, "backup")

    def test_bad_request_not_passed_on(self):
        r, tr, _ = make({"flash": [LLMError("bad_request", 400)], "lite": [ok("x")]})
        with self.assertRaises(AllProvidersFailed) as ctx:
            r.generate("s", "u")
        self.assertEqual([c[0] for c in tr.calls], ["flash"])
        self.assertIn(("primary", "bad_request"), ctx.exception.errors)

    def test_all_fail_raises(self):
        r, _, _ = make({"flash": [LLMError("server", 503)], "lite": [LLMError("timeout")]})
        with self.assertRaises(AllProvidersFailed) as ctx:
            r.generate("s", "u")
        self.assertEqual(ctx.exception.errors, [("primary", "server"), ("backup", "timeout")])

    def test_budget_split_leaves_time_for_backup(self):
        # Primary memakan seluruh timeout-nya (timeout), backup tetap kebagian waktu.
        r, tr, _ = make({"flash": [LLMError("timeout")], "lite": [ok("x")]}, cost_s=99)
        r.generate("s", "u")
        (_, t1), (_, t2) = tr.calls
        self.assertAlmostEqual(t1, 6.0)
        self.assertAlmostEqual(t2, 4.0)
        self.assertLessEqual(t1 + t2, 10.0)

    def test_circuit_breaker_skips_primary_after_429(self):
        r, tr, clock = make({"flash": [LLMError("rate_limit", 429), ok("pulih")],
                             "lite": [ok("a"), ok("b")]})
        self.assertEqual(r.generate("s", "u").provider, "backup")
        self.assertEqual(r.generate("s", "u").provider, "backup")  # primary dilewati
        self.assertEqual([c[0] for c in tr.calls], ["flash", "lite", "lite"])
        clock.t += 61  # cooldown 60 detik lewat
        self.assertEqual(r.generate("s", "u").provider, "primary")

    def test_daily_quota_cooldown_longer(self):
        r, tr, clock = make({"flash": [LLMError("daily_quota", 429)],
                             "lite": [ok("a"), ok("b")]})
        r.generate("s", "u")
        clock.t += 120
        r.generate("s", "u")
        self.assertEqual([c[0] for c in tr.calls], ["flash", "lite", "lite"])

    def test_both_circuits_open(self):
        r, tr, _ = make({"flash": [LLMError("rate_limit", 429)],
                         "lite": [LLMError("rate_limit", 429)]})
        with self.assertRaises(AllProvidersFailed):
            r.generate("s", "u")
        with self.assertRaises(AllProvidersFailed) as ctx:
            r.generate("s", "u")
        self.assertEqual(len(tr.calls), 2)  # panggilan kedua tidak menyentuh jaringan
        self.assertEqual(ctx.exception.errors, [("primary", "circuit_open"), ("backup", "circuit_open")])


class ClassifyTest(unittest.TestCase):
    def test_classify(self):
        self.assertEqual(classify_http(429, '"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"').kind,
                         "daily_quota")
        self.assertEqual(classify_http(429, "per minute").kind, "rate_limit")
        self.assertEqual(classify_http(503, "").kind, "server")
        self.assertEqual(classify_http(400, "").kind, "bad_request")
        self.assertEqual(classify_http(403, "").kind, "auth")

    def test_empty_answer_is_error(self):
        clock = FakeClock()
        tr = FakeTransport(clock, {"flash": [{"candidates": [{"finishReason": "SAFETY"}]}]})
        with self.assertRaises(LLMError) as ctx:
            GeminiProvider("p", "flash", "k", tr).generate("s", "u", 5)
        self.assertEqual(ctx.exception.kind, "empty")


class EnvTest(unittest.TestCase):
    def test_from_env(self):
        r = router_from_env({"LLM_API_KEY": "k", "LLM_MODEL": "flash",
                             "LLM_MODEL_BACKUP": "lite", "LLM_TIMEOUT_MS": "8000"})
        self.assertEqual([p.model for p in r.providers], ["flash", "lite"])
        self.assertEqual(r.providers[1].api_key, "k")
        self.assertEqual(r.total_budget_s, 8.0)

    def test_backup_optional_and_key_not_in_repr(self):
        r = router_from_env({"LLM_API_KEY": "rahasia", "LLM_MODEL": "flash"})
        self.assertEqual(len(r.providers), 1)
        self.assertNotIn("rahasia", repr(r.providers[0]))

    def test_missing_required(self):
        with self.assertRaises(ValueError):
            router_from_env({"LLM_MODEL": "flash"})


if __name__ == "__main__":
    unittest.main()
