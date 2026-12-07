"""Stage 37 TEST-only shadow-ledger preflight must be read-only."""
from pathlib import Path
import unittest
SQL=(Path(__file__).resolve().parents[1]/
     "supabase/tests/20261207_stripe_shadow_preflight.sql").read_text()
class ShadowLedgerPreflight(unittest.TestCase):
 def test_accounting_checks(self):
  for name in ("course_release_enabled","test_customer_mappings",
    "bound_test_reservations","pending_test_reservations",
    "test_subscription_snapshots","test_webhook_receipts",
    "pending_webhook_receipts","test_writer_callable",
    "generic_writer_callable","direct_receipt_table_access",
    "direct_subscription_table_access"):
   self.assertIn(name,SQL)
 def test_no_writes_or_sensitive_outputs(self):
  upper=SQL.upper()
  for bad in ("INSERT INTO ","UPDATE PREMIUM_PRIVATE.","DELETE FROM ",
    "ALTER ROLE ","GRANT EXECUTE ","CREATE TABLE ","DROP TABLE ",
    "COMMIT;","SELECT * FROM"):
   self.assertNotIn(bad,upper)
  self.assertNotIn("stripe_customer_id AS",SQL)
  self.assertIn("test_writer_callable=true",SQL)
  self.assertIn("generic_writer_callable=false",SQL)
if __name__=="__main__": unittest.main()
