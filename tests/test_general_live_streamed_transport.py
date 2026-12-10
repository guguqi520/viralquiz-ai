"""The deployed Live webhook must use the same strict byte-bound transport
that is tested with real Stripe SDK HMAC fixtures. No real delivery or charges.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
TRANSPORT=(ROOT/"supabase/functions/general-live-webhook/transport.ts").read_text()
CI=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class LiveStreamedTransportTests(unittest.TestCase):
 def test_main_webhook_uses_stream_bound_before_signature_validation(self):
  for needle in (
   'import {directLiveEvent,readSignedBody} from "./transport.ts"',
   "const signed=await readSignedBody(req)",
   "if(!signed.ok)return reply(",
   "const raw=signed.raw;",
   "constructEventAsync(raw,sig,secret",
   "!directLiveEvent(event)",
   'GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED'
  ):self.assertIn(needle,EDGE)
  self.assertLess(EDGE.index('readSignedBody(req)'),EDGE.index('constructEventAsync(raw,sig,secret'))
  for forbidden in (
   'req.text()', 'const len=Number(req.headers.get("content-length")',
   'new TextEncoder().encode(raw).length', 'const MAX=262144',
  ):self.assertNotIn(forbidden,EDGE)
 def test_stream_handler_bounds_real_bytes_without_modifying_signature_body(self):
  for needle in (
   'MAX_WEBHOOK_BYTES=262144','req.body.getReader()',
   'total>MAX_WEBHOOK_BYTES','new TextDecoder("utf-8",{fatal:true,ignoreBOM:true})',
   'if(total===0||(header!==null&&Number(header)!==total))',
   'return {ok:true,raw:',
   "e.livemode===true",
   "(e.context===undefined||e.context===null)",
  ):self.assertIn(needle,TRANSPORT)
  self.assertIn('tests.test_general_live_streamed_transport',CI)
  self.assertIn('general-live-webhook/transport_test.ts',CI)
 def test_live_cutover_and_billing_are_still_separate(self):
  for name in (
   "GENERAL_STRIPE_LIVE_WEBHOOK_SECRET",
   "launch.fulfillment_authorized!==true",
  ):self.assertIn(name,EDGE)
  self.assertNotIn('stripe.checkout.sessions.create(',EDGE)
  self.assertNotIn('stripe.charges.create(',EDGE)
if __name__=="__main__":unittest.main()
