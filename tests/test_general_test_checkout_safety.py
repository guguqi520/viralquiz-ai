"""Safety checks for general-only one-shot Stripe TEST Checkout (never LIVE)."""
from pathlib import Path
import unittest
import build_site

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261208_general_one_shot_test_checkout.sql").read_text()
EDGE=(ROOT/"supabase/functions/general-billing-test-checkout/index.ts").read_text()
STMT="\n".join(line.split("--",1)[0] for line in SQL.splitlines()).upper()

class GeneralTestCheckoutSafetyTests(unittest.TestCase):
    def test_private_atomic_reservation_rejects_retries_and_wrong_price(self):
        self.assertIn("CREATE TABLE GENERAL_BILLING.TEST_CHECKOUT_RESERVATIONS",STMT)
        self.assertIn("PRIMARY KEY (USER_ID,STRIPE_ACCOUNT_ID)",STMT)
        self.assertIn("ON CONFLICT(USER_ID,STRIPE_ACCOUNT_ID) DO NOTHING",STMT)
        self.assertIn("RETURN 'REQUIRES_REVIEW'",STMT)
        self.assertIn("FOR UPDATE",STMT)
        self.assertIn("STRIPE_SESSION_ID TEXT UNIQUE",STMT)
        for expected in ("PRICE_1UKMG96Y3ONFO1TH4LEWPQPE",
                         "PRICE_1UKMGB6Y3ONFO1THOVAED9SB",
                         "PRICE_1UKMGD6Y3ONFO1THQ0IZDVBN"):
            self.assertIn(expected,STMT)

    def test_rpc_is_invoker_only_and_client_denied(self):
        self.assertEqual(STMT.count("SECURITY INVOKER"),4)
        self.assertIn("CURRENT_USER NOT IN ('POSTGRES','SERVICE_ROLE')",STMT)
        self.assertIn("REVOKE ALL ON FUNCTION PUBLIC.GENERAL_TEST_CHECKOUT_RESERVE",STMT)
        self.assertIn("REVOKE ALL ON FUNCTION PUBLIC.GENERAL_TEST_CHECKOUT_COMPLETE",STMT)
        self.assertIn("FROM PUBLIC,ANON,AUTHENTICATED;",STMT)
        self.assertNotIn("SECURITY DEFINER",STMT)
        self.assertNotIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_CHECKOUT_RESERVE(UUID,TEXT,TEXT) TO AUTHENTICATED",STMT)
        self.assertNotIn("UPDATE PREMIUM_PRIVATE",STMT)
        self.assertNotIn("UPDATE GENERAL_BILLING.RELEASE_CONTROL",STMT)

    def test_edge_jwt_allowlist_and_multi_layer_checkout_switches(self):
        for required in (
          'withSupabase({auth:"user"}', "ctx.userClaims?.id",
          '"GENERAL_TEST_ALLOWED_USER_ID"', '"GENERAL_TEST_CHECKOUT_ENABLED"',
          '"GENERAL_STRIPE_TEST_SECRET_KEY"', 'key.startsWith("sk_test_")',
          'stripe.accounts.retrieve(null)', 'account.id!==ACCOUNT',
          'stripe.products.retrieve(', 'stripe.prices.retrieve(',
          'stripe.customers.retrieve(', 'stripe.subscriptions.list(',
          'stripe.checkout.sessions.list(', 'general_test_customer_lookup',
          'general_test_checkout_reserve', 'general_test_checkout_complete',
          'stripe.checkout.sessions.create(', 'idempotencyKey:',
          'client_reference_id:userId', 'automatic_tax:{enabled:false}',
          'entitlementGranted:false', 'adultAccess:false',
        ):
            self.assertIn(required,EDGE)
        self.assertLess(EDGE.index('admin.rpc("general_test_checkout_reserve"'),
                        EDGE.index('stripe.checkout.sessions.create('))
        self.assertLess(EDGE.index('stripe.checkout.sessions.create('),
                        EDGE.index('admin.rpc("general_test_checkout_complete"'))
        self.assertNotIn('premium_private.',EDGE)
        self.assertNotIn('stripe.paymentIntents.create(',EDGE)
        self.assertNotIn('stripe.customers.create(',EDGE)
        self.assertNotIn('stripe.charges.create(',EDGE)

    def test_site_has_no_public_checkout(self):
        self.assertIn("checkout_enabled", (ROOT/"general-plans.json").read_text())
        self.assertNotIn("start_test_checkout",(ROOT/"plans.html").read_text())
        self.assertNotIn("stripe_checkout_url",(ROOT/"plans.html").read_text())
        self.assertFalse(build_site.public_file(
            ROOT/"supabase/functions/general-billing-test-checkout/index.ts"))

if __name__=="__main__":
    unittest.main()
