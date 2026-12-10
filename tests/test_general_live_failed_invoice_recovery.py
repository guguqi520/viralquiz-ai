"""Live paid recovery is strictly invoice-scoped and append-only.

Tests inspect the deployed-source migration without invoking Stripe or issuing
membership entitlements. An isolated PG integration fixture verifies behavior.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_live_failed_invoice_recovery_v1.sql").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class InvoiceRecoveryMigrationTests(unittest.TestCase):
 def test_only_signed_paid_invoice_matches_same_suppression(self):
  s=SQL.lower()
  for needle in (
   "live_failed_invoice_recoveries",
   "stripe_failed_event_id text primary key references",
   "stripe_paid_event_id text not null references",
   "force row level security",
   "stripe_invoice_id=v_p.stripe_invoice_id",
   "s.suppression_reason='failed_renewal'",
   "e.event_type='invoice.paid'",
   "e.processing_state='verified'",
   "a.kind='paid'",
   "a.evidence_sha256=e.evidence_sha256",
   "e.provider_object_id=p.stripe_invoice_id",
   "on conflict (stripe_failed_event_id) do nothing",
   "membership has revocation evidence",
   "suppressed membership cannot be enabled",
   "create or replace function general_billing.guard_live_verification_transition",
   "e.processing_state in ('pending_verification','verified')",
   "prevent_live_failed_invoice_recovery_mutation",
  ):
   self.assertIn(needle,s)
 def test_no_release_or_refund_bypass_and_no_public_access(self):
  s=SQL.lower()
  for needle in (
   "release_control where singleton=true",
   "is distinct from false",
   "or exists (select 1 from general_billing.live_membership_periods)",
   "from public,anon,authenticated,service_role",
   "to service_role;",
   "suppression_reason='failed_renewal'",
  ):self.assertIn(needle,s)
  for forbidden in (
   "delete from general_billing.live_membership_suppressions",
   "update general_billing.live_membership_suppressions",
   "update general_billing.release_control",
   "update general_content.release_control",
   "update general_content.questions",
   "insert into general_billing.live_membership_periods",
  ):self.assertNotIn(forbidden,s)
  self.assertIn("tests.test_general_live_failed_invoice_recovery",WF)
if __name__=="__main__":unittest.main()
