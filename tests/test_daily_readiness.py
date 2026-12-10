"""Read-only public release readiness checks for the current ViralQuiz site."""
from pathlib import Path
import json
import unittest

ROOT=Path(__file__).resolve().parents[1]

class ReadinessTests(unittest.TestCase):
    def test_disabled_generator_remains_disabled(self):
        config=json.loads((ROOT/"daily-ai-config.json").read_text(encoding="utf-8"))
        self.assertIs(config["enabled"],False)
        self.assertNotIn("adult_per_day",config)
        self.assertNotIn("adult_active_limit",config)

    def test_read_only_general_publication(self):
        questions=json.loads((ROOT/"daily-questions.json").read_text(encoding="utf-8"))
        status=json.loads((ROOT/"daily-status.json").read_text(encoding="utf-8"))
        self.assertEqual(questions["schema_version"],2)
        self.assertEqual(status["schema_version"],2)
        self.assertEqual(status["counts"],{"general":5})
        self.assertEqual(len(questions["general"]),5)
        self.assertEqual(questions["publication_id"],status["publication_id"])

    def test_retired_automation_paths_not_present(self):
        self.assertFalse((ROOT/".github/workflows/daily-ai.yml").exists())
        self.assertFalse((ROOT/".github/workflows/generate.yml").exists())

    def test_new_general_site_release_requires_review(self):
        source=(ROOT/".github/workflows/pages.yml").read_text(encoding="utf-8")
        self.assertIn("tests.test_general_only_site",source)
        self.assertIn("general_daily_publication_test.cjs",source)
        self.assertIn("tests.test_premium_browser_gate",source)

if __name__=="__main__":
    unittest.main()
