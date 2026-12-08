"""Static guards around a separately deployed JWT-only Stripe TEST catalog diagnostic."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
ENTRY = (ROOT / "supabase/functions/general-billing-test-readiness/index.ts").read_text()
AUD = (ROOT / "supabase/functions/general-billing-test-readiness/audit.ts").read_text()
AUDIT = (ROOT / "supabase/functions/general-billing-test-readiness/audit.ts").read_text()
CONFIG = (ROOT / "supabase/config.toml").read_text()

class GeneralTestReadinessGuards(unittest.TestCase):
    def test_jwt_and_exact_admin_identity_required(self):
        self.assertIn('withSupabase({auth:"user"}',ENTRY)
        self.assertIn('ctx.userClaims?.id',ENTRY)
        self.assertIn('GENERAL_TEST_ALLOWED_USER_ID',ENTRY)
        self.assertIn('userId.toLowerCase() !== allowed.toLowerCase()',ENTRY)
        self.assertIn('req.headers.get("origin") !== site',ENTRY)
        self.assertIn('[functions.general-billing-test-readiness]\nverify_jwt = true',CONFIG)

    def test_stripe_calls_read_only_disabled_by_default(self):
        self.assertIn('GENERAL_TEST_CATALOG_AUDIT_ENABLED',ENTRY)
        self.assertIn('GENERAL_STRIPE_TEST_SECRET_KEY',ENTRY)
        self.assertIn('secret.startsWith("sk_test_")',ENTRY)
        for operation in (
            "stripe.accounts.retrieve(null)", "stripe.products.retrieve(",
            "stripe.prices.retrieve(",
        ): self.assertIn(operation,ENTRY)
        for forbidden in (
            "stripe.products.create(", "stripe.prices.create(",
            "stripe.checkout.sessions.create(", "stripe.customers.create(",
            "stripe.paymentIntents.create(", "stripe.charges.create(",
            "supabaseAdmin.rpc(", "pg.", "postgres(",
        ): self.assertNotIn(forbidden,ENTRY)

    def test_never_returns_purchasable_or_adult_plan(self):
        self.assertIn('checkoutCreated:false',ENTRY)
        self.assertIn('customerCreated:false',ENTRY)
        self.assertIn('paymentCreated:false',ENTRY)
        self.assertIn('entitlementGranted:false',ENTRY)
        self.assertIn('product.active !== false',AUD)
        self.assertIn('price.active !== false',AUD)
        self.assertIn('product.livemode !== false',AUD)
        self.assertIn('price.livemode !== false',AUD)
        self.assertIn('"general_audience_only"',AUD)
        self.assertIn('"test_not_for_sale"',AUD)
        self.assertIn('price.tax_behavior !== "unspecified"',AUD)

if __name__=="__main__":
    unittest.main()
