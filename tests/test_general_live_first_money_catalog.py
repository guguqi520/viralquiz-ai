"""3-day Live pilot catalog may not make monthly/yearly sellable."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_live_first_money_3day_only_catalog.sql").read_text()
ROLL=(ROOT/"supabase/design/general-live-first-money-3day-only-rollback.sql").read_text()
WF=(ROOT/".github/workflows/general-live-atomic-staging.yml").read_text()
BILL=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class ThreeDayFirstMoneyCatalogTest(unittest.TestCase):
 def test_atomic_gate_and_price_checks_before_plan_activation(self):
  for text in (
   "current_user<>'postgres'",
   "pg_catalog.pg_advisory_xact_lock(867541,20261210)",
   "general_billing.live_checkout_reservations",
   "general_billing.live_customer_bindings",
   "general_billing.live_membership_periods",
   "general_billing.live_webhook_receipts",
   "general_content.editorial_signoffs",
   "n_signed<1000",
   "plan_catalog_enabled_check",
   "pg_catalog.pg_get_constraintdef(oid)='CHECK ((enabled = false))'",
   "has_table_privilege('service_role'",
   "plan_catalog_canary_only_enabled_check",
   "plan_id=''general_pass_3d''",
   "UPDATE general_billing.plan_catalog SET enabled=true",
   "WHERE plan_id='general_pass_3d'",
  ):self.assertIn(text,SQL)
  self.assertNotIn("UPDATE general_content.release_control",SQL)
  self.assertNotIn("UPDATE general_billing.release_control",SQL)
  self.assertNotIn("UPDATE general_content.questions",SQL)
  self.assertNotIn("stripe.checkout.sessions.create",SQL)
 def test_only_one_plan_and_no_subscription_renewal(self):
  self.assertIn("enabled IS FALSE OR (enabled IS TRUE AND plan_id=''general_pass_3d''",SQL)
  self.assertNotIn("WHERE plan_id='general_premium_monthly' AND enabled=false",SQL)
  self.assertNotIn("WHERE plan_id='general_premium_annual' AND enabled=false",SQL)
  self.assertIn("Cannot roll back after customer/payment activity",ROLL)
  self.assertIn("ADD CONSTRAINT plan_catalog_enabled_check CHECK (enabled=false)",ROLL)
 def test_ci_and_disposable_sql(self):
  self.assertIn("20261210_general_live_first_money_3day_catalog_fixture.sql",WF)
  self.assertIn("tests.test_general_live_first_money_catalog",BILL)
if __name__=="__main__":unittest.main()
