"""TEST Stripe customer mapping must be authenticated, atomic, and disabled.

Offline structural tests only; no Stripe customer, DB connection, or payment.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SOURCE=(ROOT/"supabase/functions/stripe-premium-test-checkout/test-customer.ts").read_text()
HANDLER=(ROOT/"supabase/functions/stripe-premium-test-checkout/index.ts").read_text()

class TestCustomerBinding(unittest.TestCase):
    def test_server_authenticated_user_only(self):
        self.assertIn('ctx.userClaims.id', HANDLER)
        self.assertIn('prepareTestCustomer(', HANDLER)
        self.assertIn('auth: "user"', HANDLER)
        self.assertIn('typeof ctx.userClaims.email === "string"', HANDLER)
        self.assertNotIn("p_user_id: req", HANDLER)

    def test_explicit_test_only_guard(self):
        self.assertIn('STRIPE_TEST_CUSTOMER_BINDING_ENABLED', SOURCE)
        self.assertIn('STRIPE_TEST_CUSTOMER_BINDING_ENABLED', HANDLER)
        self.assertIn('key.startsWith("sk_test_")', SOURCE)
        self.assertIn('price.livemode', SOURCE)
        self.assertIn('customer.livemode !== false', SOURCE)
        self.assertIn('priceId !== EXPECTED_PRICE', SOURCE)
        self.assertIn('price.unit_amount !== 999', SOURCE)
        self.assertIn('price.recurring?.interval !== "month"', SOURCE)
        self.assertIn('SYDNEY_POOLER', SOURCE)
        self.assertIn('vq_stripe_test_worker.trfnodkchvztuomvvtkm', SOURCE)

    def test_atomic_mapping_and_customer_validation(self):
        self.assertIn('sql.begin(async tx =>', SOURCE)
        self.assertIn('premium_private.test_reserve_customer_creation(', SOURCE)
        self.assertIn('premium_private.test_complete_customer_creation(', SOURCE)
        self.assertLess(SOURCE.index('test_reserve_customer_creation('),SOURCE.index('stripe.customers.create('))
        self.assertLess(SOURCE.index('stripe.customers.create('),SOURCE.index('test_complete_customer_creation('))
        self.assertIn('premium_private.test_customer_lookup(', SOURCE)
        self.assertNotIn('FROM premium_private.stripe_customers', SOURCE)
        self.assertIn('stripe.customers.retrieve(', SOURCE)
        self.assertIn('stripe.customers.create(', SOURCE)
        self.assertIn('idempotencyKey:', SOURCE)
        self.assertIn('manual reconciliation',SOURCE)
        self.assertIn('reservation[0]?.outcome !== "reserved"',SOURCE)
        self.assertIn('premium_private.test_bind_customer(', SOURCE)
        self.assertIn('Invalid existing TEST customer mapping', SOURCE)
        self.assertIn('Existing Stripe customer mapping mismatch', SOURCE)
        self.assertIn('bound_without_membership', SOURCE)

    def test_never_charges_or_unlocks(self):
        self.assertIn('checkout_created: false', HANDLER)
        self.assertIn('premium_access_granted: false', HANDLER)
        self.assertNotIn('checkout.sessions.create(', SOURCE)
        self.assertNotIn('premium_private.memberships', SOURCE)
        self.assertNotIn('UPDATE premium_private.release_control', SOURCE)
        self.assertNotIn('sk_live_', SOURCE)
        self.assertNotIn('STRIPE_SHADOW_DB_URL', (ROOT/"member-login.js").read_text())

    def test_flag_off_prevents_side_effects(self):
        self.assertLess(HANDLER.index('Deno.env.get("STRIPE_TEST_CUSTOMER_BINDING_ENABLED")'),
                        HANDLER.index('await prepareTestCustomer('))
        self.assertLess(SOURCE.index('Deno.env.get("STRIPE_TEST_CUSTOMER_BINDING_ENABLED")'),
                        SOURCE.index('stripe.customers.create('))

if __name__=="__main__":
    unittest.main()
