"""Stage 26 verifies real restricted role without privileged role switching."""
from pathlib import Path
import unittest

SQL=(Path(__file__).resolve().parents[1]/
  "supabase/tests/20261207_stripe_worker_actual_login_denials.sql").read_text()

class ActualWorkerRuntimeTest(unittest.TestCase):
  def test_psql_only_and_transaction_rollback(self):
    self.assertIn(r"\set ON_ERROR_STOP on",SQL)
    self.assertIn("BEGIN;",SQL)
    self.assertIn("ROLLBACK;",SQL)
    self.assertNotIn("COMMIT;",SQL)
    self.assertNotIn("\\nSET ROLE ",SQL)
    self.assertNotIn("\\nSET LOCAL ROLE ",SQL)
    self.assertIn("session_user <> 'vq_stripe_test_worker'",SQL)
    self.assertIn("current_user <> 'vq_stripe_test_worker'",SQL)
    self.assertIn("test_worker_readiness() IS DISTINCT FROM true",SQL)
  def test_dollar_quotes_and_denial_count(self):
    for tag in ("vq_session","vq_ready","vq_denials"):
      self.assertIn(f"DO ${tag}$",SQL)
      self.assertIn(f"${tag}$;",SQL)
    self.assertIn("WHEN insufficient_privilege THEN",SQL)
    self.assertIn("passed <> 13",SQL)
    self.assertIn("SECURITY FAIL:",SQL)
    self.assertIn("13 denied operations",SQL)
  def test_no_privileges_or_data_written(self):
    for forbidden in ("CREATE ROLE ", "ALTER ROLE ", "GRANT EXECUTE",
      "INSERT INTO premium_private", "UPDATE premium_private.memberships SET status='active'",
      "SELECT * FROM premium_private", "sk_test_", "sk_live_", "password ="):
      self.assertNotIn(forbidden,SQL)
    self.assertIn("WHERE false",SQL)
    self.assertIn("LIMIT 0",SQL)

if __name__=="__main__":
  unittest.main()
