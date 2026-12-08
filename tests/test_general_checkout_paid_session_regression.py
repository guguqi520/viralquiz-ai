"""Regression: real Stripe TEST Checkout receipts must be accepted by DB ID guard.

The previous pattern incorrectly rejected cs_test_<id> because it allowed only
one underscore after "cs". Keep all verified worker, refund and release
protections unchanged.
"""
from pathlib import Path
import re
import unittest

ROOT=Path(__file__).resolve().parents[1]
LEGACY=(ROOT/"supabase/migrations/20261208_general_paid_pass_webhook_ledger_bridge.sql").read_text()
PATCH=(ROOT/"supabase/migrations/20261208_general_test_checkout_receipt_session_id_fix.sql").read_text()
OLD="p_purchase_id !~ '^(sub_|cs_|pi_)[A-Za-z0-9]+$'"
FIXED="p_purchase_id !~ '^(sub_[A-Za-z0-9]+|cs_test_[A-Za-z0-9]+|pi_[A-Za-z0-9]+)$'"

def writer(source: str,stop: str)->str:
    start=source.index("CREATE OR REPLACE FUNCTION general_billing.record_reconciled_test_event(")
    end=source.index(stop,start)
    return source[start:end].strip()

class TestGeneralCheckoutPaidSessionRegression(unittest.TestCase):
    def test_accept_real_test_checkout_and_regular_subscription_intent_ids(self):
        pattern=r"(sub_[A-Za-z0-9]+|cs_test_[A-Za-z0-9]+|pi_[A-Za-z0-9]+)"
        for value in (
            "cs_test_a0FFNhNaGHwBTuXfjAhMKpGobOYaTB7CxC8yfFudDPvT43ufcPXTYQ0k8d",
            "cs_test_VALID789", "sub_TEST12345678", "pi_TEST12345678",
        ):
            self.assertIsNotNone(re.fullmatch(pattern,value))
        for value in (
            "cs_live_ABCD", "cs_ABCD", "cs_test_INVALID-ID",
            "cs_test_extra_underscore", "sub_live_bad_ID",
            "cus_1234", "pi_test_ABCD!",
        ):
            self.assertIsNone(re.fullmatch(pattern,value))

    def test_sql_changes_only_purchase_id_gate_not_any_ledger_logic(self):
        self.assertIn(OLD,LEGACY)
        self.assertIn(FIXED,PATCH)
        self.assertNotIn(OLD,PATCH)
        first=writer(LEGACY,"GRANT SELECT ON general_billing.plan_catalog TO service_role;")
        next=writer(PATCH,"-- Preserve restricted SECURITY INVOKER worker role privileges.")
        self.assertEqual(first.replace(OLD,FIXED),next)
        self.assertIn("SECURITY INVOKER",PATCH)
        self.assertIn("current_user NOT IN ('postgres','service_role')",PATCH)
        self.assertIn("ON CONFLICT (provider,event_id) DO NOTHING",PATCH)
        self.assertIn("v_existing.provider_purchase_id IS DISTINCT FROM p_purchase_id",PATCH)
        self.assertIn("pc.grants_adult_access = false",PATCH)
        self.assertIn("pc.enabled = false",PATCH)
        self.assertNotIn("UPDATE general_billing.release_control",PATCH)
        self.assertNotIn("premium_private.",PATCH)
        self.assertNotIn("SECURITY DEFINER",PATCH)
        self.assertIn("FROM PUBLIC,anon,authenticated;",PATCH)
        self.assertIn("TO service_role;",PATCH)

if __name__=="__main__":
    unittest.main()
