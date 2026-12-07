"""Fast-track member-access status should never expose private questions
or present a test/legacy billing record as an unlocked entitlement.
No DB/network access.
"""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261207_member_access_fail_closed_v2.sql").read_text()
class TestMemberFailClosed(unittest.TestCase):
 def test_global_release_gate_and_no_auto_grant(self):
  self.assertIn("premium_private.release_control",SQL)
  self.assertIn("enabled=false",SQL)
  self.assertIn("'premium_access_allowed',false",SQL)
  self.assertIn("'entitlement_automation_ready',false",SQL)
  self.assertIn("coalesce(release_enabled,false)",SQL)
  self.assertNotIn("'premium_access_allowed', (billing_ok AND age_ok)",SQL)
 def test_preview_is_caller_only_and_auth_protected(self):
  self.assertIn("auth.uid()",SQL)
  self.assertIn("auth.role()",SQL)
  self.assertIn("SECURITY DEFINER",SQL)
  self.assertIn("SET search_path=''",SQL)
  self.assertIn("GRANT EXECUTE ON FUNCTION public.member_access_status()",SQL)
  self.assertIn("TO authenticated;",SQL)
  self.assertIn("FROM PUBLIC, anon, service_role;",SQL)
  self.assertNotIn("p_user_id",SQL)
 def test_does_not_change_paid_memberships_or_question_data(self):
  for forbidden in ("INSERT INTO premium_private.memberships",
    "UPDATE premium_private.memberships",
    "UPDATE premium_private.release_control",
    "DELETE FROM premium_private",
    "premium_private.questions q",
    "CREATE POLICY"):
   self.assertNotIn(forbidden,SQL)
if __name__=="__main__":unittest.main()
