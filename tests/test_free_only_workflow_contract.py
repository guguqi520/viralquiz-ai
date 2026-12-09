"""Read-only contract for scheduled, bounded FREE-only draft generation."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
JOB = (ROOT / ".github/workflows/free-only-ai-draft.yml").read_text()
GENERATOR = (ROOT / "free_fifty_draft.py").read_text()

class FreeOnlyWorkflowContractTests(unittest.TestCase):
    def test_schedule_only_and_bounded_five_calls(self):
        self.assertIn("schedule:", JOB)
        self.assertIn("37 12 * * *", JOB)
        self.assertNotIn("workflow_dispatch:", JOB)
        self.assertEqual(JOB.count("free_fifty_draft.py generate --confirm-paid"), 1)
        self.assertIn("steps.reserve.outcome == 'success'", JOB)
        self.assertIn("FREE_FIFTY_RESERVATION_COMMIT", JOB)
        self.assertIn("OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}", JOB)

    def test_offline_preflight_precedes_durable_budget_reservation(self):
        self.assertIn("python free_fifty_draft.py inspect", JOB)
        self.assertIn("free_fifty_draft.preflight()", JOB)
        self.assertIn("OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}", JOB)
        self.assertIn("steps.safe_preflight.outputs.ready == 'true'", JOB)
        self.assertLess(JOB.index("Verify key, request schema"),JOB.index("Commit a durable"))
        self.assertIn("api_key_missing_or_invalid", GENERATOR)
        self.assertIn("request_or_public_bank_invalid", GENERATOR)

    def test_budget_is_persisted_before_request_and_no_automatic_retry(self):
        self.assertIn("python free_fifty_draft.py reserve", JOB)
        self.assertIn("git push origin HEAD:main", JOB)
        self.assertIn("steps.generate.outcome == 'failure'", JOB)
        self.assertIn("MAX_TOKENS = 6500", GENERATOR)
        self.assertIn("RESERVED_DAY_USD = 0.18", GENERATOR)
        self.assertIn("CAP_TOTAL_USD = 5.00", GENERATOR)
        self.assertIn("CAP_MONTH_USD = 4.50", GENERATOR)
        self.assertNotIn("--retry", JOB)
        self.assertIn("BATCH_COUNT = 5", GENERATOR)
        self.assertIn("TARGET = QUESTIONS_PER_BATCH * BATCH_COUNT", GENERATOR)

    def test_paid_drafts_survive_separate_ledger_write_conflicts(self):
        self.assertEqual(JOB.count("if: steps.generate.outcome == 'success'"), 2)
        self.assertNotIn("if: steps.generate.outcome == 'success' && steps.persist.outcome", JOB)
        self.assertIn("FREE_FIFTY_RESERVATION_COMMIT", JOB)
        self.assertIn("git fetch origin main", JOB)
        self.assertIn("free_fifty_draft.perth_day()", JOB)
        self.assertIn("drafts/free-fifty-${DAY}.json", JOB)
        self.assertNotIn("date -u +%Y-%m-%d", JOB)

    def test_incomplete_paid_batches_are_recoverable_but_never_published(self):
        self.assertIn("free-fifty-partial-recovery-unreviewed", JOB)
        self.assertIn("drafts/free-fifty-recovery-*.json", JOB)
        self.assertIn("steps.generate.outcome == 'failure'", JOB)
        self.assertIn("if-no-files-found: ignore", JOB)
        self.assertIn("INCOMPLETE_FREE_AI_DRAFT_RECOVERY_NOT_PUBLISHABLE", GENERATOR)
        self.assertIn('"requires_manual_recovery_review": True', GENERATOR)
        self.assertIn('"publication_authorized": False', GENERATOR)
        self.assertIn("recovery.unlink(missing_ok=True)", GENERATOR)
        review=(ROOT/"free_ai_draft_review_export.py").read_text()
        self.assertIn('source.name not in ("free-daily-ai-"', review)
        self.assertNotIn('free-fifty-recovery-', review)

    def test_candidate_output_is_not_published_to_website(self):
        self.assertIn("actions/upload-artifact", JOB)
        self.assertIn("retention-days: 7", JOB)
        self.assertIn("free-fifty-ai-candidates-unreviewed", JOB)
        for forbidden in ("build_site.py build", "deploy-pages",
                          "adult-questions.json", "stripe.checkout",
                          "supabase db", "premium_private", "daily_ai.py run"):
            self.assertNotIn(forbidden, JOB)
        self.assertIn('"publication_authorized": False', GENERATOR)
        self.assertIn('"adult_or_premium_content_allowed": False', GENERATOR)

if __name__=="__main__":
    unittest.main()
