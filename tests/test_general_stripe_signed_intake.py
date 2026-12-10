"""Static gates for the isolated general TEST Stripe webhook transport."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
ENTRY=(ROOT/"supabase/functions/general-billing-test-webhook/index.ts").read_text()
CONFIG=(ROOT/"supabase/config.toml").read_text()

class GeneralSignedStripeIntakeTests(unittest.TestCase):
    def test_signature_and_test_secret_required(self):
        self.assertIn('req.headers.get("stripe-signature")',ENTRY)
        self.assertIn('readSignedTestBody(req)',ENTRY)
        self.assertIn('./bounded-raw-body.ts',ENTRY)
        self.assertNotIn('req.text()',ENTRY)
        self.assertNotIn('const maxBytes = 262144',ENTRY)
        self.assertIn('constructEventAsync(',ENTRY)
        self.assertIn('Stripe.createSubtleCryptoProvider()',ENTRY)
        self.assertIn('key.startsWith("sk_test_")',ENTRY)
        self.assertIn('signingSecret.startsWith("whsec_")',ENTRY)
        self.assertIn('event = await stripe.webhooks.constructEventAsync',ENTRY)

    def test_disabled_by_default_and_unprocessed_events_are_retryable(self):
        self.assertIn('GENERAL_TEST_WEBHOOK_DIAGNOSTICS_ENABLED',ENTRY)
        self.assertIn('status: 503',ENTRY)
        self.assertNotIn('status: 200',ENTRY)
        self.assertNotIn('supabase.from(',ENTRY)
        self.assertNotIn('premium_private.',ENTRY)
        self.assertNotIn('general_billing.',ENTRY)
        self.assertNotIn('premium_access_granted',ENTRY)

    def test_external_webhook_requires_signature_not_jwt(self):
        self.assertIn('[functions.general-billing-test-webhook]',CONFIG)
        self.assertIn('[functions.general-billing-test-webhook]\nverify_jwt = false',CONFIG)

if __name__ == "__main__": unittest.main()
