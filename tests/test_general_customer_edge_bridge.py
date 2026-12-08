"""Safety contracts for general-only JWT/Stripe TEST customer service-role bridge."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261208_general_test_customer_rpc_bridge.sql").read_text()
EDGE=(ROOT/"supabase/functions/general-billing-test-customer/index.ts").read_text()
STATEMENTS="\n".join(s.split("--",1)[0] for s in SQL.splitlines()).upper()

class GeneralTestCustomerEdgeBridge(unittest.TestCase):
    def test_database_role_scoped_and_client_execute_denied(self):
        self.assertEqual(STATEMENTS.count("SECURITY INVOKER"),5)
        self.assertNotIn("SECURITY DEFINER",STATEMENTS)
        self.assertEqual(STATEMENTS.count("CURRENT_USER NOT IN ('POSTGRES','SERVICE_ROLE')"),2)
        self.assertIn("GRANT USAGE ON SCHEMA GENERAL_BILLING TO SERVICE_ROLE",STATEMENTS)
        self.assertIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_CUSTOMER_RESERVE(UUID) TO SERVICE_ROLE",STATEMENTS)
        self.assertIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_CUSTOMER_LOOKUP(UUID) TO SERVICE_ROLE",STATEMENTS)
        self.assertIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_CUSTOMER_COMPLETE(UUID,TEXT) TO SERVICE_ROLE",STATEMENTS)
        self.assertIn("FROM PUBLIC,ANON,AUTHENTICATED;",STATEMENTS)
        self.assertNotIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_CUSTOMER_RESERVE(UUID) TO AUTHENTICATED",STATEMENTS)
        self.assertNotIn("GRANT EXECUTE ON FUNCTION PUBLIC.GENERAL_TEST_CUSTOMER_RESERVE(UUID) TO ANON",STATEMENTS)
        self.assertNotIn("PREMIUM_PRIVATE.",STATEMENTS)
        self.assertNotIn("UPDATE GENERAL_BILLING.RELEASE_CONTROL",STATEMENTS)
        self.assertNotIn("GRANT INSERT ON GENERAL_BILLING.TEST_PURCHASE_EVENTS",STATEMENTS)

    def test_restrict_to_one_authenticated_user_and_server_settings(self):
        self.assertIn('withSupabase({ auth:"user" }',EDGE)
        self.assertIn("ctx.userClaims?.id",EDGE)
        self.assertIn('GENERAL_TEST_ALLOWED_USER_ID',EDGE)
        self.assertIn('GENERAL_TEST_CUSTOMER_CREATE_ENABLED',EDGE)
        self.assertIn('GENERAL_STRIPE_TEST_SECRET_KEY',EDGE)
        self.assertIn('key.startsWith("sk_test_")',EDGE)
        self.assertIn('req.headers.get("origin") !== site',EDGE)
        self.assertIn('currentAccount.id !== STRIPE_ACCOUNT',EDGE)
        self.assertIn('ctx.supabaseAdmin',EDGE)

    def test_stripe_creation_is_limited_to_customer_and_not_payment(self):
        self.assertIn('stripe.customers.create({metadata},{idempotencyKey})',EDGE)
        self.assertIn('stripe.customers.retrieve(customerId)',EDGE)
        self.assertIn('prepareGeneralTestCustomer(',EDGE)
        self.assertIn('general_test_customer_reserve',EDGE)
        self.assertIn('general_test_customer_lookup',EDGE)
        self.assertIn('general_test_customer_complete',EDGE)
        for banned in (
            'stripe.checkout.sessions.create(', 'stripe.subscriptions.create(',
            'stripe.paymentIntents.create(', 'stripe.charges.create(',
            'general_billing.test_purchase_events', 'premium_private.',
            'premium_access_granted: true', 'adultAccess:true',
        ): self.assertNotIn(banned,EDGE)
        self.assertIn('checkoutCreated:false',EDGE)
        self.assertIn('entitlementGranted:false',EDGE)
        self.assertIn('adultAccess:false',EDGE)

if __name__=="__main__":
    unittest.main()
