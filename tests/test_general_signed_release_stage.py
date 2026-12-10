"""Only approved, independently checked private snapshots can be staged.

Static migration checks: no Stripe calls, public release, or content mutation.
Production cardinality and row-level checks are verified after migration.
"""
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_private_premium_staging_v1.sql").read_text()

class SignedReleaseStageTests(unittest.TestCase):
 def test_preserves_closed_release_and_signed_approvals(self):
  s=SQL.lower()
  for needle in (
    "general_content.release_control", "general_billing.release_control",
    "is distinct from false", "editorial_signoffs",
    "approval_source='authenticated_editor'",
    "question_snapshot_sha256=r.current_snapshot_sha256",
    "r.independent_answer_verified is true",
    "r.editorial_duplicate_warning is false",
    "s.fact_check='pass'", "s.answer_check='pass'",
    "s.translation_check='pass'", "s.source_check='pass'",
    "s.play_value_check='pass'",
    "v_eligible <> v_approved", "v_signed <> v_approved",
    "v_staged <> v_approved", "v_staged < 1000",
    "premium_release_staging_v1",
  ):
   self.assertIn(needle,s)
  for banned in (
    "update general_content.questions", "update general_content.release_control",
    "update general_billing.release_control", "insert into general_content.editorial_signoffs",
    "create table public.", "stripe.", "grant execute to authenticated",
    "update general_billing.live_membership_periods"
  ):
   self.assertNotIn(banned,s)
 def test_staging_is_private_and_immutable_pending_release(self):
  s=SQL.lower()
  self.assertIn("force row level security",s)
  self.assertIn("enable row level security",s)
  self.assertIn("from public, anon, authenticated, service_role",s)
  self.assertIn("private_pending_live_verification",s)
  self.assertIn("references general_content.questions(question_id)",s)
  self.assertIn("snapshot_sha256 text not null check",s)
  self.assertIn("question_id text primary key",s)
  self.assertNotIn("create policy",s)
  self.assertNotIn("on conflict do update",s)
  self.assertNotIn("is_published=true",s.split("insert into general_content.premium_release_staging_v1",1)[1])

if __name__=="__main__": unittest.main()
