"""Regression gates for owner-only atomic general TEST ledger writer."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
SQL = (ROOT / "supabase/migrations/20261208_general_atomic_test_ledger_writer.sql").read_text()
STMT = "\n".join(line.split("--", 1)[0] for line in SQL.splitlines()).upper()

class GeneralAtomicWriterTests(unittest.TestCase):
    def test_owner_only_invoker_and_no_web_rpc_grant(self):
        self.assertIn("SECURITY INVOKER", STMT)
        self.assertIn("CURRENT_USER <> 'POSTGRES'", STMT)
        self.assertIn("SET SEARCH_PATH = ''", STMT)
        self.assertIn("REVOKE ALL ON FUNCTION GENERAL_BILLING.RECORD_RECONCILED_TEST_EVENT(", STMT)
        self.assertIn("FROM PUBLIC, ANON, AUTHENTICATED, SERVICE_ROLE", STMT)
        for forbidden in ("SECURITY DEFINER", "GRANT EXECUTE", "GRANT USAGE", "PREMIUM_PRIVATE.", "UPDATE GENERAL_BILLING.RELEASE_CONTROL"):
            self.assertNotIn(forbidden, STMT)

    def test_durable_atomic_duplicate_detection(self):
        self.assertIn("ON CONFLICT (PROVIDER,EVENT_ID) DO NOTHING", STMT)
        self.assertIn("RETURNING ID INTO V_RECORDED_ID", STMT)
        self.assertIn("RETURN 'RECORDED'", STMT)
        self.assertIn("RETURN 'ALREADY_RECORDED'", STMT)
        self.assertIn("CONFLICTING DUPLICATE STRIPE TEST EVENT", STMT)
        for column in ("USER_ID","PLAN_ID","STRIPE_ACCOUNT_ID","PROVIDER_CUSTOMER_ID","PROVIDER_PURCHASE_ID","EVENT_TYPE","FINANCIAL_STATUS","PERIOD_STARTS_AT","PERIOD_ENDS_AT","LIVEMODE"):
            self.assertIn("V_EXISTING."+column+" IS DISTINCT FROM", STMT)

    def test_customer_is_prebound_and_only_test_records_allowed(self):
        self.assertIn("GENERAL_BILLING.TEST_PURCHASE_EVENTS", STMT)
        self.assertIn("'STRIPE_TEST'", STMT)
        self.assertIn("P_STRIPE_ACCOUNT_ID", STMT)
        self.assertIn("P_STRIPE_CUSTOMER_ID", STMT)
        self.assertIn("'GENERAL_PASS_3D'", STMT)
        self.assertIn("'GENERAL_PREMIUM_MONTHLY'", STMT)
        self.assertIn("'GENERAL_PREMIUM_ANNUAL'", STMT)
        self.assertIn("P_PERIOD_ENDS_AT <> P_PERIOD_STARTS_AT + INTERVAL '3 DAYS'", STMT)
        self.assertNotIn("GRANTS_ADULT_ACCESS = TRUE", STMT)
        self.assertNotIn("UPDATE GENERAL_BILLING.PLAN_CATALOG", STMT)

if __name__ == "__main__":
    unittest.main()
