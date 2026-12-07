"""Stage 24 uses only read-only aggregate permissions checks."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SQL = (ROOT/"supabase/tests/20261207_stripe_restricted_worker_security_audit.sql").read_text()

class RestrictedWorkerAuditTests(unittest.TestCase):
    def test_audit_reads_role_and_function_permissions(self):
        for term in (
            "pg_catalog.pg_roles", "pg_catalog.pg_auth_members",
            "pg_catalog.has_table_privilege", "pg_catalog.has_function_privilege",
            "pg_catalog.pg_proc", "pg_catalog.pg_namespace",
            "unapproved_private_function_execute",
            "generic_binder_callable", "generic_snapshot_callable",
            "six_function_owners_and_definers_ok", "course_release_enabled",
        ):
            self.assertIn(term,SQL)

    def test_expected_fail_closed_results(self):
        self.assertIn("Expected: true, true, true, 0, 0, 0, true, true, false, false, false.",SQL)
        self.assertIn("Do not enable LOGIN or set worker credentials",SQL)

    def test_no_privilege_mutation_or_customer_data_output(self):
        for forbidden in (
            "GRANT EXECUTE ON", "ALTER ROLE ", "CREATE ROLE ",
            "INSERT INTO ", "UPDATE premium_private.", "DELETE FROM ",
            "password =", "stripe_customer_id AS", "SELECT * FROM premium_private",
        ):
            self.assertNotIn(forbidden,SQL)

if __name__=="__main__":
    unittest.main()
