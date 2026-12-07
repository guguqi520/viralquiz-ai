"""Admin-only private draft preview/review safety checks; no database access."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
PREVIEW=(ROOT/"supabase/tests/20261207_private_ai_draft_admin_preview.sql").read_text()
REVIEW=(ROOT/"supabase/migrations/20261207_private_ai_admin_review_gate.sql").read_text()

class TestPrivateDraftReview(unittest.TestCase):
 def test_preview_is_select_only(self):
  self.assertIn("current_user <> 'postgres'",PREVIEW)
  self.assertIn("FROM premium_private.question_drafts d",PREVIEW)
  self.assertIn("LIMIT 12",PREVIEW)
  self.assertIn("WHERE d.review_state='pending_review'",PREVIEW)
  for forbidden in ("UPDATE premium_private.","INSERT INTO premium_private.",
                    "DELETE FROM premium_private.","GRANT EXECUTE","CREATE POLICY"):
   self.assertNotIn(forbidden,PREVIEW)
 def test_review_requires_admin_and_explicit_decision(self):
  self.assertIn("SECURITY INVOKER",REVIEW)
  self.assertIn("session_user <> 'postgres'",REVIEW)
  self.assertIn("current_user <> 'postgres'",REVIEW)
  self.assertIn("enabled=false",REVIEW)
  self.assertIn("p_decision NOT IN ('approved','rejected')",REVIEW)
  self.assertIn("WHERE id=p_draft_id AND review_state='pending_review'",REVIEW)
  self.assertIn("RETURN 'review_recorded_not_published'",REVIEW)
  self.assertIn("FROM PUBLIC,anon,authenticated,service_role,vq_stripe_test_worker",REVIEW)
  self.assertNotIn("GRANT EXECUTE",REVIEW)
 def test_no_course_release_or_question_copy(self):
  for text in (PREVIEW,REVIEW):
   for forbidden in ("INSERT INTO premium_private.questions",
                     "UPDATE premium_private.questions",
                     "UPDATE premium_private.release_control",
                     "UPDATE premium_private.memberships",
                     "checkout.sessions.create("):
    self.assertNotIn(forbidden,text)

if __name__=="__main__":
 unittest.main()
