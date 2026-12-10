"""Production preflight must describe remaining LIVE reader acceptance truthfully."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_reader_preflight_evidence_v2.sql").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
NEW_SQL=(ROOT/"supabase/migrations/20261210_general_reader_preflight_casefold_v3.sql").read_text()
class ReaderPreflightEvidenceTests(unittest.TestCase):
 def test_real_private_rpc_and_permissions_are_checked(self):
  for token in (
   "member_reader_rpc_wired",
   "pg_catalog.pg_get_functiondef(proc.oid)",
   "pg_catalog.has_function_privilege('service_role',proc.oid,'EXECUTE')",
   "NOT pg_catalog.has_function_privilege('anon',proc.oid,'EXECUTE')",
   "NOT pg_catalog.has_function_privilege('authenticated',proc.oid,'EXECUTE')",
   "general_billing.live_general_entitlement_check_v1",
   "'is_published is true'",
   "'paid_member_content_reader_e2e_not_verified'",
   "'member_reader_rpc_not_verifiably_wired'",
   "'release_blocker_count',jsonb_array_length(problems)",
   "'member_reader_verified',false",
   "'can_publish',false"
  ):self.assertIn(token,SQL)
  self.assertNotIn("paid_member_content_reader_still_hard_denied",SQL)
 def test_upgraded_preflight_casefolds_published_predicate_without_opening_access(self):
  self.assertIn("pg_catalog.lower(pg_catalog.pg_get_functiondef(proc.oid))",NEW_SQL)
  self.assertIn("'is_published is true'",NEW_SQL)
  self.assertIn("'paid_member_content_reader_e2e_not_verified'",NEW_SQL)
  self.assertIn("'member_reader_rpc_not_verifiably_wired'",NEW_SQL)
  self.assertIn("'can_publish',false",NEW_SQL)
  self.assertNotIn("update general_content.release_control",NEW_SQL.lower())
  self.assertNotIn("update general_billing.release_control",NEW_SQL.lower())
  self.assertNotIn("update general_content.questions",NEW_SQL.lower())
  self.assertIn("TO service_role;",NEW_SQL)
 def test_no_release_and_cannot_self_authorize(self):
  s=SQL.lower()
  for forbidden in (
   "update general_content.release_control",
   "update general_billing.release_control",
   "update general_content.questions",
   "insert into general_billing.live_",
   "set is_published=true",
   "grant execute on function public.vq_premium_release_preflight_v1(uuid) to authenticated",
  ):self.assertNotIn(forbidden,s)
  self.assertIn("from public,anon,authenticated",s)
  self.assertIn("to service_role;",s)
  self.assertIn("tests.test_general_reader_preflight_evidence",WF)
if __name__=="__main__":unittest.main()
