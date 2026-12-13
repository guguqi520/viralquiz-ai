"""Three-day LIVE membership starts at verified payment event, not checkout open.

This is an offline code contract. No customer, Stripe request, membership or
real payment is created. The two server paths must share the exact start.
"""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
WEBHOOK=(ROOT/"supabase/functions/general-live-webhook/index.ts").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()

class ThreeDayLivePeriodTests(unittest.TestCase):
 def test_signed_paid_event_starts_entire_72_hours(self):
  self.assertIn('if(snapshot.mode==="payment"&&snapshot.payment_status!=="paid")',WEBHOOK)
  self.assertIn('session.payment_status!=="paid"',WEBHOOK)
  self.assertIn('from=event.created;\n    to=from+72*3600;',WEBHOOK)
  self.assertIn('p_period_start:new Date(from*1000).toISOString()',WEBHOOK)
  self.assertNotIn('event.type==="checkout.session.async_payment_succeeded"?event.created:session.created',WEBHOOK)
  self.assertNotIn('event.type==="checkout.session.async_payment_succeeded"?event.created:from',WEBHOOK)
  self.assertIn('vq_live_public_fulfill_3day_v1',WEBHOOK)
  self.assertIn('p_event_created:new Date(event.created*1000).toISOString()',WEBHOOK)
  self.assertIn('passPaidAmount=await checkoutPaidCents(session,items.data[0],299)',WEBHOOK)
  self.assertIn('if(verifiedInclusiveCheckoutTax(session,line,gross))return gross',WEBHOOK)
  self.assertIn('session.amount_total!==passPaidAmount',WEBHOOK)
 def test_ci_and_live_safety_guards(self):
  self.assertIn('tests.test_general_live_three_day_period',WF)
  self.assertIn('launch.fulfillment_authorized!==true',WEBHOOK)
  self.assertIn('GENERAL_LIVE_WEBHOOK_DIAGNOSTICS_ENABLED',WEBHOOK)
  self.assertIn('constructEventAsync(raw,sig,secret',WEBHOOK)
  self.assertNotIn('stripe.checkout.sessions.create(',WEBHOOK)
  self.assertNotIn('stripe.refunds.create(',WEBHOOK)
if __name__=="__main__":unittest.main()
