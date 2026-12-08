"""Read-only contract for scheduled, bounded FREE-only draft generation."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
JOB = (ROOT / ".github/workflows/free-only-ai-draft.yml").read_text()
GENERATOR = (ROOT / "free_only_draft.py").read_text()

class FreeOnlyWorkflowContractTests(unittest.TestCase):
    def test_schedule_only_and_single_spend_call(self):
        self.assertIn("schedule:", JOB)
        self.assertIn("37 12 * * *", JOB)
        self.assertNotIn("workflow_dispatch:", JOB)
        self.assertEqual(JOB.count("free_only_draft.py generate --confirm-paid"), 1)
        self.assertIn("steps.reserve.outcome == 'success'", JOB)
        self.assertIn("FREE_DRAFT_RESERVATION_COMMIT", JOB)
        self.assertIn("OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}", JOB)

    def test_budget_is_persisted_before_request_and_no_automatic_retry(self):
        self.assertIn("python free_only_draft.py reserve", JOB)
        self.assertIn("git push origin HEAD:main", JOB)
        self.assertIn("steps.generate.outcome == 'failure'", JOB)
        self.assertIn("MAX_OUTPUT_TOKENS = 3500", GENERATOR)
        self.assertIn("RESERVATION_USD = 0.035", GENERATOR)
        self.assertIn("TOTAL_RESERVED_CAP_USD = 5.0", GENERATOR)
        self.assertIn("MONTHLY_RESERVED_CAP_USD = 0.70", GENERATOR)
        self.assertNotIn("--retry", JOB)

    def test_candidate_output_is_not_published_to_website(self):
        self.assertIn("actions/upload-artifact", JOB)
        self.assertIn("retention-days: 7", JOB)
        self.assertIn("free-ai-candidates-unreviewed", JOB)
        for forbidden in ("build_site.py build", "deploy-pages",
                          "adult-questions.json", "stripe.checkout",
                          "supabase db", "premium_private", "daily_ai.py run"):
            self.assertNotIn(forbidden, JOB)
        self.assertIn('"publication_authorized":False', GENERATOR)
        self.assertIn('"premium_or_adult_generation_allowed": False', GENERATOR)

if __name__=="__main__":
    unittest.main()
