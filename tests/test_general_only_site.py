"""Current general-audience website and production-locked Premium regression checks."""
from __future__ import annotations
import json
from pathlib import Path
import unittest

import build_site
from general_daily_publication import validate_general_publication

ROOT = Path(__file__).resolve().parents[1]


class GeneralSiteReleaseTests(unittest.TestCase):
    def test_daily_publication_is_general_only(self):
        status = json.loads((ROOT / "daily-status.json").read_text(encoding="utf-8"))
        questions = json.loads((ROOT / "daily-questions.json").read_text(encoding="utf-8"))
        self.assertEqual(status["schema_version"], 2)
        self.assertEqual(questions["schema_version"], 2)
        self.assertEqual(status["counts"], {"general": 5})
        self.assertEqual(len(questions["general"]), 5)
        self.assertFalse(any(k.endswith("_ids") for k in questions if k != "general_ids"))
        validate_general_publication(ROOT, status)

    def test_public_build_validation(self):
        self.assertEqual(build_site.validate_public_files(ROOT, "3.6"), "3.6")

    def test_browser_uses_general_premium_gateways(self):
        account = (ROOT / "member-login.js").read_text(encoding="utf-8")
        game = (ROOT / "premium-library.js").read_text(encoding="utf-8")
        homepage = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn("general-premium-game", account)
        self.assertIn("general-premium-game", game)
        self.assertIn("sessionStorage", account)
        self.assertIn("sessionStorage", game)
        self.assertNotIn("premium_course_", game)
        self.assertNotIn("premium_course_", account)
        self.assertNotIn("adultvisual", homepage)
        self.assertNotIn("adultvideo", homepage)

    def test_retired_combined_generation_is_inactive(self):
        cfg = json.loads((ROOT / "daily-ai-config.json").read_text(encoding="utf-8"))
        self.assertIs(cfg["enabled"], False)
        self.assertEqual(cfg["general_per_day"], 5)
        self.assertNotIn("adult_per_day", cfg)
        self.assertNotIn("adult_active_limit", cfg)


if __name__ == "__main__":
    unittest.main()
