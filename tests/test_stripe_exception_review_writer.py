"""Stage 44 TEST financial exception writer safety/atomicity invariants."""
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261207_stripe_test_exception_review_writer.sql").read_text()
WEBHOOK=(ROOT/"supabase/functions/stripe-premium-webhook/index.ts").read_text()
SHADOW=(ROOT/"supabase/functions/stripe-premium-webhook/sync-test.ts").read_text()

class Stage44ExceptionReviewWriter(unittest.TestCase):
 def test_restricted_role_and_private_schema(self):
  self.assertIn("SECURITY DEFINER SET search_path=''",SQL)
  self.assertIn("session_user <> 'vq_stripe_test_worker'",SQL)
  self.assertIn("current_user <> 'postgres'",SQL)
  self.assertIn("enabled=false",SQL)
  self.assertIn("REVOKE ALL ON FUNCTION",SQL)
  self.assertIn("FROM PUBLIC,anon,authenticated,service_role",SQL)
  self.assertIn("GRANT EXECUTE ON FUNCTION",SQL)
  self.assertIn("TO vq_stripe_test_worker",SQL)
  self.assertNotIn("GRANT INSERT ON",SQL)
 def test_atomic_receipt_and_duplicate_record(self):
  self.assertIn("BEGIN;",SQL)
  self.assertIn("COMMIT;",SQL)
  self.assertIn("ON CONFLICT (stripe_event_id) DO NOTHING",SQL)
  self.assertIn("GET DIAGNOSTICS v_receipt_rows=ROW_COUNT",SQL)
  self.assertIn("RETURN 'duplicate_pending_review'",SQL)
  self.assertIn("RETURN 'recorded_pending_review'",SQL)
  self.assertIn("Conflicting Stripe event identity",SQL)
  self.assertIn("Receipt exists without matching exception review",SQL)
  self.assertIn("FROM premium_private.stripe_customers",SQL)
  self.assertIn("stripe_customer_id=p_customer_id AND livemode=false",SQL)
  self.assertIn("Unverified TEST subscription ownership",SQL)
  self.assertIn("'pending_review'",SQL)
  self.assertNotIn("RETURN 'resolved'",SQL)
 def test_all_event_categories(self):
  for event in (
    "invoice.payment_failed","invoice.finalization_failed",
    "invoice.marked_uncollectible","invoice.voided",
    "charge.refunded","refund.created","refund.updated",
    "charge.dispute.created","charge.dispute.updated",
    "charge.dispute.closed",
  ):
   self.assertIn(event,SQL)
 def test_no_live_or_entitlement_changes_or_webhook_wiring(self):
  for content in (SQL,WEBHOOK,SHADOW):
   self.assertNotIn("UPDATE premium_private.memberships",content)
   self.assertNotIn("UPDATE premium_private.release_control",content)
   self.assertNotIn("INSERT INTO premium_private.memberships",content)
  self.assertNotIn("test_record_exception_review(",WEBHOOK)
  self.assertNotIn("test_record_exception_review(",SHADOW)
  self.assertNotIn("stripe.checkout.sessions.create(",SQL)
  self.assertNotIn("sk_live_",SQL)
  self.assertNotIn("whsec_",SQL)
if __name__=="__main__":
 unittest.main()
