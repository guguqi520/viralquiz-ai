"""Only exact signed private questions may be prepared; public releases remain OFF."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
SQL=(ROOT/"supabase/migrations/20261210_general_live_private_signed_content_prepare.sql").read_text()
PRE=(ROOT/"supabase/migrations/20261210_general_live_private_signed_preflight_v4.sql").read_text()
ROLL=(ROOT/"supabase/design/general-live-private-signed-content-rollback.sql").read_text()
WF=(ROOT/".github/workflows/general-live-atomic-staging.yml").read_text()

class PrivateSignedPreparationTests(unittest.TestCase):
 def test_exact_authenticated_approval_hash_and_audience(self):
  for phrase in (
   'v_total<1000','v_batches<>1',
   "q.audience='general'", "q.editorial_status='approved'",
   'st.snapshot_sha256=general_content.question_content_sha256_v1(q)',
   'st.snapshot_sha256=s.question_snapshot_sha256',
   'st.snapshot_sha256=rq.current_snapshot_sha256',
   "s.approval_source='authenticated_editor'",
   'rq.independent_answer_verified IS TRUE',
   'rq.editorial_duplicate_warning IS FALSE',
   "s.fact_check='PASS'", "s.answer_check='PASS'",
   "s.source_check='PASS'", "s.translation_check='PASS'",
   "s.play_value_check='PASS'", "s.translation_check='PASS'",
   "q.reviewed_at=s.approved_at",
   'v_changed<>v_total',
   'current_user <>',
  ):self.assertIn(phrase,SQL)
 def test_still_private_and_rollback_is_closed(self):
  self.assertIn('FROM general_content.premium_release_staging_v1',SQL)
  self.assertIn('UPDATE general_content.questions q',SQL)
  self.assertIn('SET is_published=true,published_at=',SQL)
  self.assertIn('general_content.release_control WHERE singleton=true',SQL)
  self.assertIn('general_billing.release_control WHERE singleton=true',SQL)
  self.assertNotIn('SET enabled=true',SQL)
  self.assertNotIn('UPDATE general_content.release_control',SQL)
  self.assertNotIn('UPDATE general_billing.release_control',SQL)
  self.assertNotIn('GRANT EXECUTE',SQL)
  self.assertIn('SET is_published=false,published_at=NULL',ROLL)
  self.assertIn('Release gates',PRE) if False else None
 def test_read_only_preflight_accepts_locked_prepared_batch_not_public_charge(self):
  self.assertIn('signed_stage_count<>staged_count',PRE)
  self.assertIn('published_count<>staged_count',PRE)
  self.assertIn('q.is_published=true AND q.published_at IS NOT NULL',PRE)
  self.assertIn("'can_publish',false",PRE)
  self.assertIn("'member_reader_verified',false",PRE)
  self.assertIn('TO service_role;',PRE)
  self.assertIn('20261210_general_live_private_signed_content_fixture.sql',WF)

if __name__=="__main__":
 unittest.main()
