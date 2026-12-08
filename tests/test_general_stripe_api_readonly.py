"""Verify Stripe TEST read-only API preflight remains nonpaying and gated."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
INDEX=(ROOT/"supabase/functions/general-billing-test-webhook/index.ts").read_text()
PRE=(ROOT/"supabase/functions/general-billing-test-webhook/test-stripe-api-preflight.ts").read_text()
ADAPTER=(ROOT/"supabase/functions/general-billing-test-webhook/test-stripe-api-adapter.ts").read_text()

class TestGeneralStripeApiReadOnly(unittest.TestCase):
    def test_signed_webhook_gate_and_no_acknowledgement(self):
        self.assertLess(INDEX.index("constructEventAsync("), INDEX.index("inspectThreeDayPassCheckout("))
        self.assertIn('GENERAL_TEST_STRIPE_API_READONLY_ENABLED', INDEX)
        self.assertIn('GENERAL_TEST_WEBHOOK_DIAGNOSTICS_ENABLED', INDEX)
        self.assertIn('GENERAL_TEST_PASS_CUSTOMER_ID', INDEX)
        self.assertIn('GENERAL_TEST_PASS_PRICE_ID', INDEX)
        self.assertNotIn('status: 200',INDEX)
        self.assertIn('status: 503',INDEX)
    def test_stripe_resources_read_with_no_api_mutations(self):
        for operation in (
            "stripe.checkout.sessions.retrieve(",
            "stripe.checkout.sessions.listLineItems(",
            "stripe.paymentIntents.retrieve(",
            "stripe.charges.retrieve(",
        ): self.assertIn(operation,ADAPTER)
        for disallowed in ("sessions.create(", "paymentIntents.create(", "charges.create(",
                           "refunds.create(", "supabase.", "memberships", "premium_private."):
            self.assertNotIn(disallowed, ADAPTER)
    def test_payment_and_refund_status_are_checked(self):
        for field in ("session.payment_status", "session.amount_total",
                      "session.customer", "session.livemode",
                      "intent.amount_received", "intent.status",
                      "charge.refunded", "charge.disputed",
                      "charge.amount_refunded", "charge.payment_intent"):
            self.assertIn(field, PRE)
        self.assertIn("acknowledged: false", PRE)
        self.assertIn("entitlementGranted: false", PRE)
        self.assertNotIn("premium_access_granted: true",PRE)

if __name__=="__main__":
    unittest.main()
