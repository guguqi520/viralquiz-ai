"""Signed, non-fulfilling Stripe Live transport may never acknowledge paid events."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
FILE=ROOT/"supabase/functions/general-live-webhook/index.ts"

class LiveWebhookShellTests(unittest.TestCase):
 def test_signed_live_only_no_web_unauthorized_checkout(self):
  s=FILE.read_text(encoding="utf-8")
  for token in ('"sk_live_"','"whsec_"','"stripe-signature"',
                'constructEventAsync','event.livemode!==true',
                'stripe.accounts.retrieve(null)','merchantId!==accountId',
                '"GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED"',
                'if(event.type==="customer.created"','event.type==="customer.created"&&',
                'return result("Live fulfillment worker not enabled; retry event",503)'):
   self.assertIn(token,s)
  self.assertNotIn('status:200,entitlementGranted:true',s)
  self.assertNotIn('general_billing.live_membership_periods',s)
  self.assertNotIn('live_checkout_enabled=true',s)
 def test_config_exception_is_only_for_signature_based_external_webhook(self):
  cfg=(ROOT/"supabase/config.toml").read_text(encoding="utf-8")
  self.assertIn("[functions.general-live-webhook]\nverify_jwt = false",cfg)

if __name__=="__main__":unittest.main()
