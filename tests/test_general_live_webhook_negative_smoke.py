"""Versioned LIVE webhook negative-transport smoke contract.

Only forged local payloads; no Stripe API calls, webhook secrets or charges.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SMOKE=(ROOT/".github/workflows/general-edge-smoke.yml").read_text()
HANDLER=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
class LiveWebhookNegativeSmokeTests(unittest.TestCase):
 def test_real_deployed_endpoint_does_not_accept_unsigned_or_forged(self):
  for needle in (
   "LIVE webhook denies unsigned and forged signatures",
   "https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-live-webhook",
   'for variant in unsigned forged;',
   "Stripe-Signature: t=",
   "status\" != \"400\" && \"$status\" != \"503\"",
   "--data '{\"id\":\"evt_invalid_offline_fixture\"",
  ):
   self.assertIn(needle,SMOKE)
  self.assertIn("supabase/functions/general-live-webhook/**",SMOKE)
  self.assertNotIn("sk_live_",SMOKE)
  self.assertNotIn("whsec_",SMOKE)
 def test_live_handler_signature_is_required_before_processing(self):
  self.assertIn('if(!sig)return reply("Signature missing",400)',HANDLER)
  self.assertIn("constructEventAsync(raw,sig,secret",HANDLER)
  self.assertIn('return reply("Bad Stripe signature",400)',HANDLER)
  self.assertIn('return reply("Live billing intake disabled",503)',HANDLER)
  self.assertIn("GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED",HANDLER)
  self.assertNotIn("stripe.checkout.sessions.create(",HANDLER)
if __name__=="__main__": unittest.main()
