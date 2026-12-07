"""Stage 25 SQL audit is rollback-only and verifies real role denials."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/tests/20261207_stripe_worker_runtime_denials.sql").read_text()

class TestRestrictedWorkerRuntimeDenials(unittest.TestCase):
    def test_transactional_role_simulation_and_correct_dollar_quotes(self):
        self.assertIn("BEGIN;",SQL)
        self.assertIn("SET LOCAL ROLE vq_stripe_test_worker;",SQL)
        self.assertIn("DO $audit_precheck$",SQL)
        self.assertIn("END $audit_precheck$;",SQL)
        self.assertIn("DO $runtime_denials$",SQL)
        self.assertIn("END $runtime_denials$;",SQL)
        self.assertIn("ROLLBACK;",SQL)
        self.assertIn("session_user <> 'postgres'",SQL)

    def test_covers_private_data_and_sensitive_operations(self):
        for target in (
            "premium_private.stripe_customers",
            "premium_private.stripe_subscriptions",
            "premium_private.stripe_webhook_receipts",
            "premium_private.memberships",
            "premium_private.learning_progress",
            "premium_private.questions",
            "premium_private.age_eligibility",
            "auth.users",
            "premium_private.release_control",
            "premium_private.bind_verified_stripe_customer",
            "premium_private.record_verified_subscription_snapshot"
        ):
            self.assertIn(target,SQL)

    def test_failure_is_loud_and_no_real_write_requested(self):
        self.assertIn("WHEN insufficient_privilege THEN",SQL)
        self.assertIn("SECURITY FAIL:",SQL)
        self.assertIn("WHERE false",SQL)
        self.assertIn("LIMIT 0",SQL)
        self.assertIn("13 prohibited operations rejected",SQL)
        self.assertNotIn("CREATE ROLE ",SQL)
        self.assertNotIn("ALTER ROLE ",SQL)
        self.assertNotIn("GRANT EXECUTE ON",SQL)
        self.assertNotIn("INSERT INTO premium_private",SQL)
        self.assertNotIn("COMMIT;",SQL)
        self.assertNotIn("SET ROLE postgres",SQL)

if __name__=="__main__":
    unittest.main()
