"""Production LIVE webhook must remain signed, gated and non-public until release.

Static safety checks on the same entrypoint used by the deployed service.
Tests never open Stripe payments or change production grants.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
FILE=ROOT/"supabase/functions/general-live-webhook/index.ts"

class LiveWebhookSourceTests(unittest.TestCase):
    def test_live_account_and_signed_event_required(self):
        s=FILE.read_text(encoding="utf-8")
        for token in (
            "npm:stripe@22.0.0", "stripe-signature", "constructEventAsync",
            "event.livemode!==true", "GENERAL_STRIPE_LIVE_WEBHOOK_SECRET",
            "GENERAL_STRIPE_LIVE_SECRET_KEY", "GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED",
            "acct_1Ujciy6Y3OnFo1tH", "stripe.accounts.retrieve",
        ):
            self.assertIn(token,s)
        self.assertNotIn("checkout.sessions.create(",s)
        self.assertNotIn("prices.create(",s)

    def test_fulfillment_is_explicitly_gated_and_server_verified(self):
        s=FILE.read_text(encoding="utf-8")
        self.assertIn('launch.fulfillment_authorized!==true',s)
        self.assertIn('vq_live_pending_order_lookup_v1',s)
        self.assertIn('vq_live_public_fulfill_subscription_v1',s)
        self.assertIn('vq_live_public_fulfill_3day_v1',s)
        self.assertIn('vq_live_staging_gateway_v1',s)
        self.assertIn('vq_live_order_binding_lookup_v1',s)
        self.assertNotIn("live_checkout_enabled=true",s)
        self.assertNotIn("UPDATE general_billing.live_membership_periods",s)

    def test_anonymous_delivery_uses_signature_instead_of_jwt(self):
        cfg=(ROOT/"supabase/config.toml").read_text(encoding="utf-8")
        self.assertIn("[functions.general-live-webhook]\nverify_jwt = false",cfg)

if __name__=="__main__":
    unittest.main()
