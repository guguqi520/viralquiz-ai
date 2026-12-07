"""Stage 50 deployment preflight: isolated TEST exception receiver cannot
silently reuse the subscription webhook or become an open payment endpoint.
No Stripe, Supabase, or network calls; static repository checks only.
"""
import re
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
CONFIG=(ROOT/"supabase/config.toml").read_text()
NEW=(ROOT/"supabase/functions/stripe-premium-test-exception-webhook/index.ts").read_text()
HANDLER=(ROOT/"supabase/functions/stripe-premium-test-exception-webhook/handler.ts").read_text()
ADAPTER=(ROOT/"supabase/functions/stripe-premium-webhook/ingest-test-invoice-exception.ts").read_text()
EXISTING=(ROOT/"supabase/functions/stripe-premium-webhook/index.ts").read_text()

class TestStage50Isolation(unittest.TestCase):
    def test_function_auth_config_and_existing_checks_unchanged(self):
        self.assertRegex(CONFIG,r"(?m)^\[functions\.stripe-premium-test-exception-webhook\]\nverify_jwt = false$")
        self.assertRegex(CONFIG,r"(?m)^\[functions\.stripe-premium-webhook\]\nverify_jwt = false$")
        self.assertRegex(CONFIG,r"(?m)^\[functions\.stripe-premium-test-checkout\]\nverify_jwt = true$")
    def test_receiver_requires_all_off_by_default_switches(self):
        for flag in ("STRIPE_EXCEPTION_RECEIVER_ENABLED",
                     "STRIPE_EXCEPTION_INGEST_ENABLED",
                     "STRIPE_SHADOW_SYNC_ENABLED"):
            self.assertIn(flag,NEW)
        self.assertIn('==="true"',NEW)
        self.assertIn('secretKey.startsWith("sk_test_")',NEW)
        self.assertIn('STRIPE_EXCEPTION_WEBHOOK_SECRET',NEW)
        self.assertNotIn('Deno.env.get("STRIPE_WEBHOOK_SECRET")',NEW)
        self.assertIn("constructEventAsync",NEW)
        self.assertIn("raw,header,signingSecret",NEW)
        self.assertIn("handleTestExceptionRequest",NEW)
    def test_only_atomic_database_ack_and_no_entitlements(self):
        self.assertIn("recordVerifiedTestInvoiceException",NEW)
        self.assertIn('"recorded_pending_review"',HANDLER)
        self.assertIn('"duplicate_pending_review"',HANDLER)
        self.assertIn('status:200',HANDLER)
        self.assertIn('status:503',HANDLER)
        self.assertIn("test_record_exception_review(",ADAPTER)
        self.assertNotIn("stripe-premium-test-exception-webhook",EXISTING)
        self.assertNotIn("recordVerifiedTestInvoiceException",EXISTING)
        for code in (NEW,HANDLER,ADAPTER):
            for forbidden in ("premium_private.memberships",
                              "UPDATE premium_private.release_control",
                              "checkout.sessions.create(",
                              "sk_live_", "STRIPE_TEST_CUSTOMER_BINDING_ENABLED=true"):
                self.assertNotIn(forbidden,code)
    def test_no_secrets_in_docs_or_static_site(self):
        self.assertNotIn("whsec_Synthetic",NEW)
        self.assertNotIn("sk_test_",CONFIG)
        self.assertNotIn("whsec_",CONFIG)

if __name__=="__main__":
    unittest.main()
