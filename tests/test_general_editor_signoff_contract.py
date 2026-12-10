"""Security regression for ordinary Premium editor signature before release.

No real editor account is assigned, no private content is in this repository,
and all write-path tests run in a disposable rollback-only database probe.
"""
from pathlib import Path
import unittest

BASE=Path(__file__).resolve().parents[1]
MIGRATION=BASE/"supabase/migrations/20261210_general_editor_signoff_and_approval_v1.sql"
PROBE=BASE/"supabase/tests/20261210_general_editor_signoff_rollback_probe.sql"


class VerifiedPremiumEditorialSignoffTests(unittest.TestCase):
    def test_approval_is_cryptographically_bound_to_actual_content(self):
        sql=MIGRATION.read_text(encoding="utf-8")
        self.assertIn("question_snapshot_sha256",sql)
        self.assertIn("general_content.question_content_sha256_v1",sql)
        self.assertIn("q.question_en,q.question_zh,q.options_en,q.options_zh",sql)
        self.assertIn("q.hints_en,q.hints_zh,q.source_urls",sql)
        self.assertIn("p_expected_snapshot_sha256 IS DISTINCT FROM fingerprint",sql)
        self.assertIn("s.approved_at=NEW.reviewed_at",sql)
        self.assertIn("CREATE TRIGGER trg_general_require_editorial_signoff_v1",sql)

    def test_reviewer_role_is_server_managed_and_full_checks_required(self):
        sql=MIGRATION.read_text(encoding="utf-8")
        self.assertIn("auth.users",sql)
        self.assertIn("raw_app_meta_data",sql)
        self.assertIn("premium_editor",sql)
        self.assertNotIn("raw_user_meta_data",sql)
        for field in ("fact_check","translation_check","answer_check",
                      "source_check","play_value_check"):
            self.assertIn("p_checks->>'"+field+"'",sql)
        self.assertIn("Substantive editorial notes are required",sql)
        self.assertIn("Trusted authenticated editor role missing",sql)

    def test_private_no_customer_or_publishing_privileges(self):
        sql=MIGRATION.read_text(encoding="utf-8")
        self.assertIn("SECURITY INVOKER",sql)
        self.assertNotIn("SECURITY DEFINER",sql)
        self.assertIn("FORCE ROW LEVEL SECURITY",sql)
        self.assertIn("FROM PUBLIC,anon,authenticated,service_role",sql)
        self.assertIn("is_published=false",sql)
        self.assertNotIn("GRANT EXECUTE",sql)
        self.assertNotIn("GRANT SELECT",sql)
        self.assertNotIn("premium_private.questions",sql)
        self.assertNotIn("UPDATE general_billing",sql)

    def test_approval_needs_canonical_cross_source_machine_qa(self):
        sql=MIGRATION.read_text(encoding="utf-8")
        for text in (
            "independent_answer_verified=true",
            "v.editorial_duplicate_warning=false",
            "v.question_stem_sha256=encode",
            "q.options_en=(SELECT jsonb_agg",
            "q.hints_en=(SELECT jsonb_agg",
            "q.explanation_zh=c.question_data",
            "Duplicate exact solution still exists",
            "question_en=c.question_data",
        ):
            self.assertIn(text,sql)

    def test_batches_are_atomic_and_are_not_live_public_approval(self):
        sql=MIGRATION.read_text(encoding="utf-8")
        self.assertIn("record_verified_editorial_approvals_batch_v1",sql)
        self.assertIn("jsonb_array_length(p_reviews) NOT BETWEEN 1 AND 100",sql)
        self.assertIn("record_verified_editorial_approval_v1(",sql)
        self.assertIn("REVOKE ALL ON FUNCTION general_content.record_verified_editorial_approvals_batch_v1",sql)
        self.assertIn("Batch must contain 1 to 100 reviewed questions",sql)
        self.assertNotIn("GRANT EXECUTE",sql)
        probe=PROBE.read_text(encoding="utf-8")
        self.assertIn("Bad: unsigned batch became approved",probe)
        self.assertIn("Bad: empty batch was accepted",probe)

    def test_private_queue_uses_caller_rls_and_has_no_answer_data(self):
        sql=MIGRATION.read_text(encoding="utf-8")
        self.assertIn("CREATE VIEW general_content.editorial_review_queue_v1",sql)
        self.assertIn("security_invoker=true",sql)
        self.assertIn("current_snapshot_sha256",sql)
        self.assertIn("machine_preflight_clear",sql)
        self.assertIn("REVOKE ALL ON general_content.editorial_review_queue_v1",sql)
        self.assertNotIn("GRANT SELECT",sql)

    def test_probe_is_rollback_only_and_cannot_approve(self):
        sql=PROBE.read_text(encoding="utf-8")
        self.assertTrue(sql.rstrip().endswith("ROLLBACK;"))
        self.assertIn("BEGIN;",sql)
        self.assertIn("Bad: unauthenticated SQL became approved",sql)
        self.assertIn("Bad: forged editor became approved",sql)
        self.assertIn("general_content.editorial_signoffs",sql)
        self.assertNotIn("COMMIT;",sql)


if __name__=="__main__":
    unittest.main()
