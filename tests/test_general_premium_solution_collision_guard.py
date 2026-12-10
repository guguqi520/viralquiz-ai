"""Static security contract for private ordinary Premium collision guard.

Full transactional behaviour is verified separately by the rollback-only
supabase/tests/20261210_general_premium_solution_collision_probe.sql.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
MIGRATION=ROOT/"supabase/migrations/20261210_general_premium_solution_collision_warning.sql"
PROBE=ROOT/"supabase/tests/20261210_general_premium_solution_collision_probe.sql"

class PrivatePremiumExactSolutionGuard(unittest.TestCase):
    def test_private_restricted_non_definer_implementation(self):
        sql=MIGRATION.read_text(encoding="utf-8")
        self.assertIn("SECURITY INVOKER",sql)
        self.assertIn("SET search_path = pg_catalog",sql)
        self.assertIn("REVOKE ALL ON FUNCTION",sql)
        self.assertIn("FROM PUBLIC, anon, authenticated",sql)
        self.assertNotIn("SECURITY DEFINER",sql)
        self.assertIn("BEFORE INSERT OR UPDATE OF editorial_duplicate_warning",sql)
        self.assertIn("ON general_content.independent_answer_checks",sql)
        self.assertIn("NEW.editorial_duplicate_warning := true",sql)
        self.assertIn("other.question_data -> 'options' = current_payload -> 'options'",sql)
        self.assertIn("other.question_data -> 'explanation' = current_payload -> 'explanation'",sql)
        self.assertIn("other.question_data -> 'correct' = current_payload -> 'correct'",sql)
        self.assertNotIn("CREATE POLICY",sql)
        self.assertNotIn("GRANT SELECT",sql)
        self.assertNotIn("UPDATE general_content.questions",sql)
        self.assertNotIn("UPDATE general_content.release_control",sql)
        self.assertNotIn("UPDATE general_billing.release_control",sql)

    def test_rollback_only_test_never_persists_synthetic_puzzles(self):
        sql=PROBE.read_text(encoding="utf-8")
        self.assertTrue(sql.strip().endswith("ROLLBACK;"))
        self.assertIn("BEGIN;",sql)
        self.assertIn("premium_collision_probe_dec10",sql)
        self.assertIn("warning_count<>1 OR clean_count<>1",sql)
        self.assertIn("editorial_duplicate_warning",sql)
        self.assertIn("general_content.editorial_candidates",sql)
        self.assertIn("general_content.independent_answer_checks",sql)
        self.assertNotIn("COMMIT;",sql)

if __name__=="__main__":
    unittest.main()
