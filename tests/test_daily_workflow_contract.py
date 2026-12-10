"""Ensure retired automated generation cannot be executed from this repository."""
from pathlib import Path
import json
import unittest

ROOT=Path(__file__).resolve().parents[1]

class WorkflowSafetyTests(unittest.TestCase):
    def test_retired_workflows_absent(self):
        self.assertFalse((ROOT/".github/workflows/generate.yml").exists())
        self.assertFalse((ROOT/".github/workflows/daily-ai.yml").exists())

    def test_combined_generation_not_enabled(self):
        config=json.loads((ROOT/"daily-ai-config.json").read_text(encoding="utf-8"))
        self.assertIs(config["enabled"],False)
        self.assertNotIn("adult_per_day",config)
        self.assertNotIn("adult_active_limit",config)

    def test_general_site_build_keeps_independent_checks(self):
        workflow=(ROOT/".github/workflows/pages.yml").read_text(encoding="utf-8")
        self.assertIn("tests.test_general_only_site",workflow)
        self.assertIn("tests.test_premium_browser_gate",workflow)
        self.assertIn("tests.test_general_entitlement_policy",workflow)
        self.assertIn("tests/general_daily_publication_test.cjs",workflow)
        self.assertNotIn("daily_ai.py run --confirm-paid",workflow)

if __name__=="__main__":
    unittest.main()
