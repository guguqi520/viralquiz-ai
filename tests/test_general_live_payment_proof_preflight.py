"""Ensure Live preflight does not confuse event transport with paid membership.
No payment, database or network writes. Validate the read-only production gate.
"""
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_live_paid_proof_preflight.sql").read_text()

class LivePaymentProofPreflightTests(unittest.TestCase):
 def test_plpgsql_body_is_statement_terminated_before_acl(self):
  self.assertTrue(SQL.split("END $function$;",1)[1].lstrip().startswith("REVOKE ALL"))

 def test_paid_period_and_receipt_and_attestation_all_required(self):
  s=SQL.lower()
  for required in (
   "general_billing.live_webhook_receipts e",
   "general_billing.live_membership_periods p",
   "general_billing.live_fulfillment_attestations a",
   "p.payment_verified is true",
   "p.access_eligible is true",
   "e.processing_state='verified'",
   "e.verified_livemode is true",
   "a.kind='paid'",
   "a.stripe_event_id=e.stripe_event_id",
   "a.evidence_sha256=e.evidence_sha256",
   "a.stripe_invoice_id is not distinct from p.stripe_invoice_id",
   "a.stripe_checkout_id is not distinct from p.stripe_checkout_id",
   "e.event_type='invoice.paid'",
   "'checkout.session.completed'",
   "'checkout.session.async_payment_succeeded'",
   "'verified_live_payment_events',live_events_count",
  ):
   self.assertIn(required,s)
  self.assertNotIn("where verified_livemode=true;",s)
 def test_live_cutover_and_public_access_remain_blocked(self):
  s=SQL.lower()
  for required in (
   "'can_publish',false", "'publication_executed',false",
   "'separate_production_launch_authorization_not_recorded'",
   "'refund_and_expiration_revocation_not_end_to_end_verified'",
   "'no_verified_live_payment_event'",
   "release_control where singleton=true",
   "is distinct from false",
   "revoke all on function public.vq_premium_release_preflight_v1",
   "from public, anon, authenticated",
   "to service_role;",
  ):
   self.assertIn(required,s)
  for forbidden in (
   "update general_content.questions",
   "update general_content.release_control",
   "update general_billing.release_control",
   "insert into general_billing.live_membership_periods",
   "delete from general_billing.live_membership_periods",
   "create table public.",
   "stripe.checkout.sessions.create",
  ):
   self.assertNotIn(forbidden,s)
if __name__=="__main__": unittest.main()
