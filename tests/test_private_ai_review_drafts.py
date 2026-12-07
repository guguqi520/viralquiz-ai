"""Security checks for isolated AI review queue; no connection or API use."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261207_private_ai_review_drafts.sql").read_text()
PY=(ROOT/"premium_generate.py").read_text()
class ReviewDraftSafety(unittest.TestCase):
 def test_isolated_table_and_strict_denials(self):
  self.assertIn("CREATE TABLE IF NOT EXISTS premium_private.question_drafts",SQL)
  self.assertIn("DEFAULT 'pending_review'",SQL)
  self.assertIn("ENABLE ROW LEVEL SECURITY",SQL)
  self.assertIn("FORCE ROW LEVEL SECURITY",SQL)
  self.assertIn("FROM PUBLIC,anon,authenticated,service_role,vq_stripe_test_worker",SQL)
  self.assertNotIn("GRANT SELECT",SQL)
  self.assertNotIn("CREATE POLICY",SQL)
  self.assertNotIn("SECURITY DEFINER",SQL)
 def test_no_course_publish_or_entitlement_effect(self):
  self.assertIn("INSERT INTO premium_private.question_drafts",PY)
  self.assertNotIn("INSERT INTO premium_private.questions",PY)
  self.assertNotIn("UPDATE premium_private.release_control",SQL)
  self.assertNotIn("UPDATE premium_private.memberships",SQL)
  self.assertNotIn("premium_private.questions\n                        (id,module_id",PY)
  self.assertIn("'pending_review'",PY)
  self.assertIn("Private draft staging changed during generation",PY)
 def test_only_in_sql_editor_admin(self):
  self.assertIn("current_user <> 'postgres'",SQL)
  self.assertIn("enabled=false",SQL)
if __name__=="__main__":unittest.main()
