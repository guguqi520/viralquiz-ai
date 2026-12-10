"""Ensure private publication staging cannot drift after human signoff.

No payment or public content writes. Actual production row checks occur
separately after migration.
"""
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_staged_snapshot_release_guard.sql").read_text()
class SignedReleaseGuardTests(unittest.TestCase):
 def test_strict_private_stage_and_editor_snapshot_equality(self):
  s=SQL.lower()
  for v in (
   "general_content.premium_release_staging_v1",
   "general_content.questions q",
   "general_content.editorial_signoffs s",
   "general_content.editorial_review_queue_v1 rq",
   "st.snapshot_sha256=s.question_snapshot_sha256",
   "st.snapshot_sha256=rq.current_snapshot_sha256",
   "st.reviewer_auth_user_id=s.reviewer_auth_user_id",
   "st.signed_at=s.approved_at",
   "rq.independent_answer_verified is true",
   "rq.editorial_duplicate_warning is false",
   "s.approval_source='authenticated_editor'",
   "s.fact_check='pass'", "s.answer_check='pass'",
   "s.translation_check='pass'","s.source_check='pass'",
   "s.play_value_check='pass'",
   "staged_count<>approved_count",
   "signed_stage_count<>staged_count",
   "'signed_private_staging_snapshot_mismatch'",
   "'private_staging_integrity_ok'",
  ):self.assertIn(v,s)
 def test_release_remains_closed_and_only_editor_can_get_preflight(self):
  s=SQL.lower()
  for needle in (
   "end $function$;", "'can_publish',false",
   "'publication_executed',false",
   "content_release_control_disabled",
   "live_billing_entitlements_disabled",
   "separate_production_launch_authorization_not_recorded",
   "revoke all on function public.vq_premium_release_preflight_v1(uuid)",
   "from public,anon,authenticated","to service_role;",
  ):self.assertIn(needle,s)
  for denied in (
   "update general_content.questions", "update general_content.release_control",
   "update general_billing.release_control", "delete from",
   "insert into general_billing.live_", "set is_published=true",
   "stripe.checkout.sessions.create", "grant execute to authenticated",
  ):self.assertNotIn(denied,s)
if __name__=="__main__":unittest.main()
