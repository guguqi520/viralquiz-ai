"""Protect the daily workflow from accidental paid manual dispatch.

Static tests only: no GitHub dispatch, budget reservation, API calls or writes.
"""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github" / "workflows" / "daily-ai.yml"


class DailyWorkflowContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = WORKFLOW.read_text(encoding="utf-8")
        cls.diagnostic = cls.source.split("  diagnostics:", 1)[1].split("\n  generate:", 1)[0]
        cls.generate = cls.source.split("\n  generate:", 1)[1].split("\n  deploy:", 1)[0]

    def test_manual_dispatch_is_read_only(self):
        self.assertIn("workflow_dispatch:", self.source)
        self.assertIn("github.event_name == 'workflow_dispatch'", self.diagnostic)
        self.assertIn("contents: read", self.diagnostic)
        self.assertIn("python daily_readiness.py", self.diagnostic)
        self.assertIn("test_daily*.py", self.diagnostic)
        for unsafe in ("contents: write", "OPENAI_API_KEY", "--confirm-paid",
                       "daily_ai.py prepare", "daily_ai.py run",
                       "git push", "stripe", "STRIPE_SECRET_KEY"):
            self.assertNotIn(unsafe, self.diagnostic)

    def test_scheduled_job_excludes_manual_and_preserves_budget_gate(self):
        self.assertRegex(self.generate,
                         r"if: github.event_name == 'schedule' && github.ref")
        self.assertIn("DAILY_AI_PAUSED", self.generate)
        self.assertIn("&& false", self.generate, "Legacy mixed adult/free generator must remain paused")
        self.assertIn("Persist reservation before any paid request", self.generate)
        self.assertIn("DAILY_RESERVATION_COMMIT", self.generate)
        self.assertIn("daily_ai.py run --confirm-paid", self.generate)
        self.assertIn("max", (ROOT / "daily-ai-config.json").read_text())

    def test_deployment_still_requires_persisted_approved_publication(self):
        deploy = self.source.split("\n  deploy:", 1)[1]
        self.assertIn("needs.generate.outputs.deploy == 'true'", deploy)
        self.assertIn("needs.generate.outputs.persisted == 'true'", deploy)
        self.assertIn("expected_commit:", deploy)
        self.assertIn("actions: read", deploy)


if __name__ == "__main__":
    unittest.main()
