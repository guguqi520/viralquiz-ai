"""Superseding owner-only v2 release cutover honours the deliberate CHECK(false) phase."""
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
M=(ROOT/"supabase/migrations/20261210_general_live_owner_gate_constraint_cutover_v2.sql").read_text()
R=(ROOT/"supabase/design/general-live-empty-customer-gates-rollback.sql").read_text()
P=(ROOT/"supabase/tests/20261210_general_live_empty_customer_gate_fixture.sql").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class ConstraintCutoverTests(unittest.TestCase):
 def test_requires_exact_prior_constraint_and_guards_before_conversion(self):
  expected=("current_user<>'postgres'","n_ok<>n_staged","n_appr<1000",
    "general_billing.live_membership_periods","general_billing.plan_catalog WHERE enabled",
    "general_billing.live_webhook_receipts","has_function_privilege('authenticated'",
    "pg_catalog.pg_get_constraintdef(oid)='CHECK ((enabled = false))'",
    "EXECUTE 'ALTER TABLE general_content.release_control DROP CONSTRAINT release_control_enabled_check'",
    "EXECUTE 'ALTER TABLE general_billing.release_control DROP CONSTRAINT release_control_enabled_check'",
    "UPDATE general_content.release_control SET enabled=true",
    "UPDATE general_billing.release_control SET enabled=true")
  for token in expected:self.assertIn(token,M)
  self.assertLess(M.index("pg_catalog.pg_get_constraintdef(oid)"),
                  M.index("UPDATE general_content.release_control SET enabled=true"))
  self.assertNotIn("UPDATE general_billing.plan_catalog",M)
  self.assertNotIn("UPDATE general_content.questions",M)
 def test_rollback_restores_hard_constraints_only_with_zero_paying_users(self):
  for s in ("live_membership_periods","live_checkout_reservations",
    "UPDATE general_content.release_control SET enabled=false",
    "UPDATE general_billing.release_control SET enabled=false",
    "ADD CONSTRAINT release_control_enabled_check CHECK (enabled=false)"):
   self.assertIn(s,R)
  self.assertIn("CONSTRAINT release_control_enabled_check CHECK(enabled=false)",P)
  self.assertIn("20261210_general_live_owner_gate_constraint_cutover_v2.sql",P)
 def test_ci_covers_guarded_conversion(self):
  self.assertIn("tests.test_general_live_constraint_cutover",WF)
if __name__=="__main__":
 unittest.main()
