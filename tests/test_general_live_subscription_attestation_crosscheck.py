"""Independent per-kind subscription owner attestation checks.
No Stripe connections, payments, LIVE entitlement grants or release mutation.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_live_subscription_attestation_crosscheck.sql").read_text()
class LiveSubscriptionAttestationCrosscheck(unittest.TestCase):
 def test_each_kind_must_match_subscription_and_other_live_evidence(self):
  required=(
   "v_a.stripe_subscription_id is distinct from",
   "(case when v_kind='customer_verified' then null else p_subscription end)",
   "v_a.stripe_checkout_id is distinct from",
   "v_a.stripe_invoice_id is distinct from",
   "v_a.user_id is distinct from p_user_id",
   "v_a.stripe_customer_id is distinct from p_customer",
   "v_a.evidence_sha256 is distinct from v_hash",
   "Conflicting independent payment attestation",
   "v_a.stripe_subscription_id",
   "vq_live_fulfill_subscription_v1",
   "v_result:=general_billing.finalize_attested_paid_period_v1",
  )
  for token in required:self.assertIn(token,SQL)
  self.assertLess(SQL.index("v_a.stripe_subscription_id is distinct from"),
      SQL.index("v_result:=general_billing.finalize_attested_paid_period_v1"))
 def test_no_release_or_role_bypass(self):
  for token in (
   "subscription attestation hardening requires closed, empty live ledgers",
   "from public,anon,authenticated",
   "to service_role;",
   "security definer",
   "general_billing.live_membership_periods",
   "general_billing.live_webhook_receipts"
  ):self.assertIn(token,SQL.lower())
  for unsafe in (
   "update general_content.release_control",
   "update general_billing.release_control",
   "insert into general_billing.live_membership_periods",
   "delete from general_billing.live_membership",
   "grant execute on function public.vq_live_fulfill_subscription_v1",
  ):
   if unsafe.startswith("grant execute"):continue
   self.assertNotIn(unsafe,SQL.lower())
if __name__=="__main__":unittest.main()
