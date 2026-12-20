"""Fail-closed requirements for future LIVE Checkout legal consent.

Pure source inspection; no Stripe network requests or paid sessions created.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
CHECKOUT=(ROOT/"supabase/functions/general-live-checkout/index.ts").read_text()
WEBHOOK=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
TERMS=(ROOT/"premium-billing-terms.html").read_text()
GATE=(ROOT/"supabase/general-live-launch-gate.json").read_text()
WORKFLOW=(ROOT/".github/workflows/general-billing-contract.yml").read_text()

class CheckoutConsentTest(unittest.TestCase):
    def test_future_live_checkout_rejects_unapproved_merchant_policies(self):
        for snippet in (
            'const TERMS_URL=ORIGIN+"/premium-billing-terms.html";',
            'const PRIVACY_URL=ORIGIN+"/privacy.html";',
            'launch.checkout_authorized!==true',
            'launch.consumer_terms_approved!==true',
            'launch.terms_url!==TERMS_URL',
            'launch.privacy_url!==PRIVACY_URL',
            'merchant.business_profile?.support_email',
            'merchant_billing_terms_not_approved',
            'consent_collection:{terms_of_service:"required"}',
            'session.consent_collection?.terms_of_service!=="required"',
            'stripe.checkout.sessions.create(',
        ):
            with self.subTest(value=snippet):
                self.assertIn(snippet,CHECKOUT)
        self.assertLess(CHECKOUT.index('launch.checkout_authorized!==true'),
                        CHECKOUT.index('launch.consumer_terms_approved!==true'))
        self.assertLess(CHECKOUT.index('launch.consumer_terms_approved!==true'),
                        CHECKOUT.index('stripe.checkout.sessions.create('))
        self.assertEqual(CHECKOUT.count('stripe.checkout.sessions.create('),1)
        self.assertNotIn('Deno.env.get("GENERAL_STRIPE_TEST_',CHECKOUT)

    def test_every_paid_fulfillment_checks_original_signed_consent(self):
        self.assertIn('Signed subscription Checkout terms acceptance absent',WEBHOOK)
        self.assertIn('One-time Checkout legal consent unverified',WEBHOOK)
        self.assertIn('Original paid subscription consent not verified',WEBHOOK)
        self.assertIn('Checkout payment identity or legal consent mismatch',WEBHOOK)
        self.assertIn('const agreed=await stripe.checkout.sessions.retrieve(original.id)',WEBHOOK)
        self.assertGreaterEqual(WEBHOOK.count('consent_collection?.terms_of_service!=="required"'),4)
        self.assertGreaterEqual(WEBHOOK.count('consent?.terms_of_service!=="accepted"'),4)
        self.assertLess(WEBHOOK.index('stripe.webhooks.constructEventAsync('),
                        WEBHOOK.index('Signed subscription Checkout terms acceptance absent'))
        # Legal consent gates must not delay a legitimate cancellation/refund.
        self.assertIn('if(event.type==="charge.refunded"||event.type==="charge.dispute.created")',WEBHOOK)
        self.assertIn('if(event.type==="customer.subscription.deleted")',WEBHOOK)

    def test_published_terms_distinguish_access_from_browser_return(self):
        self.assertIn('Review your price and renewal terms before paying.',TERMS)
        self.assertIn('Customer and billing support:',TERMS)
        self.assertIn('mailto:admin@playviralquiz.com',TERMS)
        self.assertIn('receiving a browser payment-success redirect alone never grants access',TERMS)
        self.assertIn('"real_paid_member_acceptance_verified": false',GATE)
        self.assertIn('"status": "authorized_with_live_e2e_deferred"',GATE)
        self.assertIn('tests.test_general_checkout_terms_consent',WORKFLOW)

if __name__=="__main__":
    unittest.main()
