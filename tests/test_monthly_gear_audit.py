import json
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import monthly_gear_audit as audit  # noqa: E402


class MonthlyGearAuditTests(unittest.TestCase):
    def test_call_ollama_json_disables_thinking_and_strips_think_tags(self):
        captured = {}

        def fake_generate(payload, timeout):
            captured["payload"] = payload
            captured["timeout"] = timeout
            return '<think>reasoning</think>\n{"accept": true, "section": "clubs"}'

        with mock.patch.object(audit, "generate_local", side_effect=fake_generate):
            result = audit.call_ollama_json("test prompt", model="qwen3.5:9b")

        self.assertEqual(result, {"accept": True, "section": "clubs"})
        self.assertEqual(captured["timeout"], 150)
        self.assertIs(captured["payload"]["think"], False)
        self.assertEqual(captured["payload"]["keep_alive"], "30s")
        self.assertEqual(captured["payload"]["format"], "json")
        self.assertEqual(captured["payload"]["options"]["num_predict"], 1400)

    def test_call_ollama_json_retries_once_on_transient_timeout(self):
        calls = {"count": 0}

        def flaky(payload, timeout):
            calls["count"] += 1
            if calls["count"] == 1:
                raise TimeoutError("timed out")
            return json.dumps({"accept": False})

        with mock.patch.object(audit, "generate_local", side_effect=flaky), mock.patch.object(
            audit.time, "sleep"
        ):
            result = audit.call_ollama_json("test prompt", model="qwen3.5:9b")

        self.assertEqual(calls["count"], 2)
        self.assertEqual(result, {"accept": False})

    def test_load_existing_fingerprints_includes_expanded_models(self):
        existing_ids, corpus = audit.load_existing_fingerprints()
        self.assertTrue(len(existing_ids) > 0)
        # Expanded models catalog entries (from expandedModels.json) must be present in dedup corpus.
        self.assertIn("wilson staff dynapwr carbon", corpus)
        self.assertTrue(audit.model_already_exists("Wilson Staff DYNAPWR Carbon", existing_ids, corpus))
        # Newer generations in an existing line must NOT falsely collide on brand+series prefix.
        self.assertFalse(audit.model_already_exists("ECCO BIOM H99 Golf Shoe", existing_ids, corpus))
        self.assertFalse(audit.model_already_exists("Cobra 3DP Z99 Irons", existing_ids, corpus))
        self.assertTrue(audit.model_already_exists("Titleist GT2 Driver", existing_ids, corpus))

    def test_build_entry_clamps_stale_model_year_to_pub_date(self):
        fake_response = {
            "accept": True,
            "section": "shoes",
            "idSlug": "ecco-biom-h99",
            "year": 2024,
            "nameEn": "ECCO BIOM H99 Golf Shoe",
            "name": "爱步 BIOM H99",
            "launchPriceCny": "¥2,680",
            "brand": "ECCO (爱步)",
            "categoryOrUse": "spikeless",
            "tagline": "测试卖点文案",
            "models": ["ECCO BIOM H99"],
            "techHighlights": ["测试亮点"],
        }
        article = {
            "title": "ECCO BIOM H99 Golf Shoe Review",
            "excerpt": "Review excerpt.",
            "pubDate": "2027-01-01",
        }
        with mock.patch.object(audit, "call_ollama_json", return_value=fake_response):
            built = audit.build_entry_via_ollama(article, None, "qwen3.5:9b", 2027)
        self.assertIsNotNone(built)
        section, entry = built
        self.assertEqual(section, "shoes")
        self.assertEqual(entry["year"], 2027)
        self.assertEqual(entry["releasedAt"], "2027-01-01")
        self.assertRegex(entry["addedAt"], r"^\d{4}-\d{2}-\d{2}$")

    def test_monthly_gear_sync_shell_syntax_and_worktree_isolation(self):
        script = ROOT / "scripts" / "monthly_gear_sync.sh"
        res = subprocess.run(["/bin/bash", "-n", str(script)], capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        body = script.read_text(encoding="utf-8")
        self.assertIn("git worktree add --detach", body)
        self.assertIn("magazine_idle.lock", body)
        self.assertNotIn("git pull --rebase --autostash", body)


if __name__ == "__main__":
    unittest.main()
