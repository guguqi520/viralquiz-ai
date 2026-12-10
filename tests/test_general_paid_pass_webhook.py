"""Ensure signed, independently rechecked Stripe TEST receipts cannot unlock courses."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261208_general_paid_pass_webhook_ledger_bridge.sql").read_text()
EDGE=(ROOT/"supabase/functions/general-billing-test-webhook/index.ts").read_text()
PURE=(ROOT/"supabase/functions/general-billing-test-webhook/paid-pass-ingestion.ts").read_text()
ADAPTER=(ROOT/"supabase/functions/general-billing-test-webhook/paid-pass-db-adapter.ts").read_text()
HTTP=(ROOT/"supabase/functions/general-billing-test-webhook/paid-pass-http.ts").read_text()

class GeneralPaidPassWebhookTests(unittest.TestCase):
    def test_restricted_rpc_and_no_release_or_live_charge(self):
        executable="\n".join(line.split("--",1)[0] for line in SQL.splitlines()).upper()
        self.assertIn("SECURITY INVOKER",executable)
        self.assertNotIn("SECURITY DEFINER",executable)
        self.assertIn("FROM PUBLIC,ANON,AUTHENTICATED",executable)
        self.assertIn("TO SERVICE_ROLE",executable)
        self.assertIn("CURRENT_USER NOT IN ('POSTGRES','SERVICE_ROLE')",executable)
        self.assertIn("ON CONFLICT (PROVIDER,EVENT_ID) DO NOTHING",executable)
        self.assertIn("V_EXISTING.PERIOD_STARTS_AT IS DISTINCT FROM",executable)
        self.assertIn("R.STRIPE_PRICE_ID='PRICE_1UKMG96Y3ONFO1TH4LEWPQPE'",executable)
        self.assertIn("R.STATE='RECORDED' AND R.STRIPE_SESSION_ID=P_SESSION_ID",executable)
        for bad in ("UPDATE GENERAL_BILLING.RELEASE_CONTROL",
                    "UPDATE PREMIUM_PRIVATE.", "GRANT EXECUTE TO AUTHENTICATED"):
            self.assertNotIn(bad,executable)
        for rpc in ("general_test_paid_pass_reservation_matches",
                    "general_test_bound_user_for_customer",
                    "general_test_record_verified_paid_pass"):
            self.assertIn(rpc,SQL)

    def test_webhook_signs_before_processing_and_defaults_off(self):
        self.assertIn("constructEventAsync(",EDGE)
        self.assertLess(EDGE.index("constructEventAsync("),EDGE.index("recordSignedThreeDayTestReceipt("))
        self.assertIn("GENERAL_TEST_PAID_PASS_INGEST_ENABLED",EDGE)
        self.assertIn("GENERAL_STRIPE_TEST_SECRET_KEY",EDGE)
        self.assertIn("GENERAL_STRIPE_TEST_WEBHOOK_SECRET",EDGE)
        self.assertIn('key.startsWith("sk_test_")',EDGE)
        self.assertIn('signingSecret.startsWith("whsec_")',EDGE)
        self.assertIn('status: 503',EDGE)
        self.assertNotIn('status: 200',EDGE)

    def test_negative_lifecycle_events_stay_retryable_until_suppression_worker(self):
        # A signed refund/cancellation alone must not be acknowledged before
        # independently verified durable suppression is implemented.
        negative=(
            "charge.refunded", "charge.dispute.created",
            "charge.dispute.closed", "invoice.payment_failed",
            "customer.subscription.deleted", "customer.subscription.updated",
            "checkout.session.async_payment_failed",
        )
        for event in negative:
            self.assertIn('"'+event+'"', EDGE)
        self.assertIn('negativeEventTypes.has(event.type)', EDGE)
        self.assertIn('status:503,headers:{...headers,"Retry-After":"3600"}', EDGE)
        self.assertLess(EDGE.index('negativeEventTypes.has(event.type)'),
                        EDGE.index('GENERAL_TEST_STRIPE_API_READONLY_ENABLED'))
        self.assertNotIn("GENERAL_TEST_SUPPRESSION_INGEST_ENABLED", EDGE)

    def test_checkout_mode_routes_without_false_paid_pass_ingestion(self):
        self.assertIn('checkoutMode=event.type==="checkout.session.completed"',EDGE)
        self.assertIn('checkoutMode==="payment"',EDGE)
        self.assertIn('checkoutMode==="subscription"',EDGE)
        self.assertIn('Subscription Checkout awaits verified invoice',EDGE)
        self.assertLess(EDGE.index('checkoutMode==="payment"'),
                        EDGE.index('recordSignedThreeDayTestReceipt('))
        self.assertLess(EDGE.index('Subscription Checkout awaits verified invoice'),
                        EDGE.index('recordSignedRecurringTestInvoice('))
        self.assertIn('const secret=privateServerKey();',EDGE)
        self.assertNotIn('const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";',EDGE)

    def test_single_qa_checkout_requires_signed_exact_session_and_verified_receipt(self):
        self.assertIn('const oneShotCheckout=event.type==="checkout.session.completed"',EDGE)
        self.assertIn('cs_test_a0pRoHPlW51asVL3sSLi7WWsIZjhlvXxkOUIJDsUmCYNzHUmXoFIFpCWru',EDGE)
        self.assertIn('(event.data.object as {mode?:unknown})?.mode==="payment"',EDGE)
        self.assertIn('if(intakeDisabled&&!oneShotCheckout)',EDGE)
        self.assertIn('return paidPassHttpResponse(receipt,headers)',EDGE)
        self.assertLess(EDGE.index('constructEventAsync('),EDGE.index('const oneShotCheckout='))
        self.assertNotIn('checkout.sessions.create(',EDGE)

    def test_no_direct_browser_or_adult_access_grant(self):
        for value in ("general_test_bound_user_for_customer",
                      "general_test_paid_pass_reservation_matches",
                      "general_test_record_verified_paid_pass"):
            self.assertIn(value,ADAPTER)
        self.assertIn('privateServerKey()',ADAPTER)
        self.assertIn('SUPABASE_URL',ADAPTER)
        self.assertIn('general_pass_3d',PURE)
        self.assertIn('checkout.session.completed',PURE)
        self.assertIn('grantAccess:false',PURE)
        self.assertIn('adultAccess:false',PURE)
        self.assertIn('return new Response(',HTTP)
        self.assertIn('status:committed?200:503',HTTP)
        self.assertNotIn('checkout.sessions.create(',EDGE)
        self.assertNotIn('premium_private.',EDGE)
        self.assertNotIn('stripe.charges.create(',EDGE)

if __name__=="__main__":
    unittest.main()
