"""Regression: signed three-day TEST receipts appear in private status output.

This is a code-contract test; production data verification occurs separately.
No Stripe/API calls, payment creation, content grants, or release writes.
"""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SQL = (ROOT / "supabase/migrations/20261210_general_test_three_day_receipt_status.sql").read_text()

class ThreeDayReceiptStatusTests(unittest.TestCase):
 def test_service_only_read_only_and_existing_contract_preserved(self):
  u = SQL.lower()
  for needle in (
     "security definer", "set search_path to 'pg_catalog'",
     "current_user <> 'postgres'", "server role required",
     "revoke all on function public.vq_general_test_receipt_status_v1(uuid)",
     "from public, anon, authenticated", "to service_role;",
     "'production_membership_granted',false",
     "'production_checkout_enabled',false",
     "general_billing.test_member_preview(p_user_id)",
     "'test_candidate_eligible'",
     "jsonb_agg(candidate.receipt",
  ):
   self.assertIn(needle,u)
  for forbidden in (
     "insert into", "delete from", "update general_billing.",
     "update general_content.", "stripe.checkout", "create table",
     "grant execute on function public.vq_general_test_receipt_status_v1(uuid) to authenticated",
  ):
   self.assertNotIn(forbidden,u)

 def test_three_day_receipt_requires_paid_signed_event_and_same_owner(self):
  u = SQL.lower()
  for needle in (
    "general_billing.test_purchase_events",
    "general_billing.test_checkout_reservations",
    "general_billing.test_customer_bindings",
    "r.user_id=e.user_id",
    "r.stripe_session_id=e.provider_purchase_id",
    "b.stripe_customer_id=e.provider_customer_id",
    "b.verified_source='stripe_test_api_independent_lookup'",
    "e.user_id=p_user_id", "e.stripe_account_id='acct_1ujciy6y3onfo1th'",
    "e.provider='stripe_test'", "e.event_type='checkout.session.completed'",
    "e.financial_status='paid'", "e.plan_id='general_pass_3d'",
    "e.livemode=false", "r.state='recorded'",
    "r.stripe_price_id='price_1ukmg96y3onfo1th4lewpqpe'",
    "e.period_ends_at=e.period_starts_at+interval '3 days'",
    "general_billing.test_pass_suppressions",
    "s.stripe_session_id=e.provider_purchase_id",
    "'has_negative_event'",
  ):
   self.assertIn(needle,u)

 def test_recurring_receipt_logic_remains_account_isolated(self):
  u=SQL.lower()
  for needle in (
    "general_billing.test_subscription_invoice_receipts",
    "general_billing.test_membership_suppressions",
    "t.user_id=p_user_id", "t.livemode=false", "t.currency='aud'",
    "general_premium_monthly", "general_premium_annual",
    "and t.period_ends_at>t.period_starts_at",
    "and r.plan_id=t.plan_id",
  ):
   self.assertIn(needle,u)

if __name__ == "__main__":
 unittest.main()
