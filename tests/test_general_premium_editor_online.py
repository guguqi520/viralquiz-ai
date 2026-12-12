"""ViralQuiz online Premium editor web & private gateway fail-closed contracts.

The public GitHub page contains no question text, no service credential and
never makes a direct private database request. SQL is not executed in CI.
"""
from pathlib import Path
import re
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[1]
SQL=ROOT/"supabase/migrations/20261210_general_premium_online_editor_gateway.sql"
HTML=ROOT/"premium-editor.html"
JS=ROOT/"premium-editor.js"
EDGE=ROOT/"supabase/functions/general-premium-editor/index.ts"


class PremiumOnlineEditorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html=HTML.read_text(encoding="utf-8")
        cls.js=JS.read_text(encoding="utf-8")
        cls.sql=SQL.read_text(encoding="utf-8")
        cls.edge=EDGE.read_text(encoding="utf-8")

    def test_only_public_static_shell_is_deployed(self):
        import build_site
        self.assertIn("premium-editor.html",build_site.PUBLIC_TEXT)
        self.assertIn("premium-editor.js",build_site.VERIFY_FILES)
        self.assertIn("premium-editor.html",build_site.VERIFY_FILES)
        self.assertIn('content="noindex,nofollow,noarchive"',self.html)
        self.assertIn('script-src \'self\'',self.html)
        self.assertIn('connect-src https://trfnodkchvztuomvvtkm.supabase.co',self.html)
        self.assertRegex(self.html, r'src="premium-editor\.js\?v=[A-Za-z0-9_-]+"')
        for forbidden in ("service_role", "sb_secret_", "SUPABASE_DB_URL",
                          "questions.json", "private-candidates", "adult-questions"):
            self.assertNotIn(forbidden,self.html)
            self.assertNotIn(forbidden,self.js)
        self.assertNotIn("innerHTML",self.js)

    def test_actual_editor_login_is_user_verified(self):
        self.assertIn('/auth/v1/otp',self.js)
        self.assertIn('create_user:false',self.js)
        self.assertIn('/auth/v1/verify',self.js)
        self.assertIn('/auth/v1/user',self.js)
        self.assertIn('viralquiz_auth_tab_session',self.js)
        self.assertIn('/functions/v1/general-premium-editor',self.js)
        self.assertNotIn('/rest/v1',self.js)
        self.assertNotIn('publish(',self.js)
        self.assertIn('if(!ALLOWED.has(origin))',self.edge)
        self.assertIn('await deps.verifyUser(jwt)',self.edge)
        self.assertIn('auth/v1/user',self.edge)
        self.assertIn('SUPABASE_SECRET_KEYS',self.edge)
        self.assertIn('request_too_large',self.edge)
        self.assertIn('editor_permission_or_review_denied',self.edge)
        self.assertNotIn('premium_private',self.edge)

    def test_five_manual_review_checks_never_autoapprove(self):
        for k in ("fact_check","translation_check","answer_check",
                  "source_check","play_value_check"):
            self.assertIn('data-check="'+k+'"',self.html)
            self.assertIn(k,self.js)
            self.assertIn(k,self.edge)
        self.assertIn('notes.length<20',self.js)
        self.assertIn('window.confirm(',self.js)
        self.assertIn('staged.set(record.question_id',self.js)
        self.assertIn('staged.size===0',self.js)
        self.assertIn('snapshot_sha256',self.js)
        self.assertIn('content_sha256',self.js)
        self.assertIn('CHECKS.every',self.edge)
        self.assertIn('(r.checks as Record<string,unknown>)[k]==="PASS"',self.edge)
        self.assertNotIn('defaultChecked',self.html)
        self.assertNotIn('checked>',self.html)

    def test_gateway_cannot_be_called_by_normal_browser_or_anon(self):
        self.assertIn('SECURITY DEFINER',self.sql)
        self.assertIn('SET search_path=pg_catalog',self.sql)
        self.assertIn('REVOKE ALL ON FUNCTION public.vq_premium_editor_gateway_v1',self.sql)
        self.assertIn('FROM PUBLIC,anon,authenticated,service_role',self.sql)
        self.assertIn('TO service_role',self.sql)
        self.assertNotIn('TO authenticated;',self.sql)
        self.assertNotIn('TO anon;',self.sql)
        self.assertNotIn('GRANT SELECT ON general_content',self.sql)
        self.assertIn('auth.users u',self.sql)
        self.assertIn('raw_app_meta_data',self.sql)
        self.assertNotIn('raw_user_meta_data',self.sql)
        self.assertIn('email_confirmed_at IS NOT NULL',self.sql)
        self.assertIn('question_content_sha256_v1',self.sql)
        self.assertIn('record_verified_editorial_approvals_batch_v1',self.sql)
        self.assertIn("selected.is_published",self.sql)
        self.assertNotIn("SET is_published=true",self.sql)
        self.assertIn('FORCE ROW LEVEL SECURITY',self.sql)

    def test_web_scripts_parse_with_node_without_executing(self):
        r=subprocess.run(["node","--check",str(JS)],capture_output=True,text=True,check=False)
        self.assertEqual(r.returncode,0,r.stderr)

    def test_editor_otp_formats_and_permissions(self):
        r=subprocess.run(["node","tests/premium_editor_otp_test.cjs"],cwd=ROOT,
                         capture_output=True,text=True,check=False)
        self.assertEqual(r.returncode,0,r.stdout+r.stderr)

    def test_batch_qa_is_explicit_owner_attestation_and_never_auto_publish(self):
        html=self.html
        script=self.js
        for marker in ('id="bulk-panel"', 'id="bulk-page"', 'id="bulk-all"',
                       'id="bulk-clear"', 'id="bulk-sign"', 'id="bulk-note"',
                       'id="bulk-attest"', 'id="bulk-summary"'):
            self.assertIn(marker,html)
        for key in ("fact_check","translation_check","answer_check",
                    "source_check","play_value_check"):
            self.assertIn('data-bulk-check="'+key+'"',html)
        self.assertIn("const BULK_MAX=1000;",script)
        self.assertIn("cursor<BULK_MAX",script)
        self.assertIn("i+=100",script)
        self.assertIn("window.confirm(",script)
        self.assertIn("batchChecked()",script)
        self.assertIn("notes",script)
        self.assertIn("审核结论",script)
        self.assertIn("content_sha256:q.snapshot_sha256",script)
        self.assertIn("bulkSelected.delete(q.question_id)",script)
        self.assertNotIn("setInterval(",script)
        self.assertNotIn("innerHTML",script)

    def test_bulk_review_discloses_parameterised_repetition(self):
        script=self.js
        self.assertIn("function approximateQuestionTemplate(stem)",script)
        self.assertIn('templates.set(key,(templates.get(key)||0)+1)',script)
        self.assertIn("const parameterVariants=all.length-templates.size",script)
        self.assertIn("const topTemplateCopies=",script)
        self.assertIn("模板重复不能仅靠正确答案验算证明原创",script)
        self.assertIn("人工",script)
        self.assertNotIn("autoApprove",script)

    def test_pending_review_blocked_count_does_not_include_approved_questions(self):
        sql=(ROOT/"supabase/migrations/20261210_general_premium_editor_pending_count_fix.sql").read_text(encoding="utf-8")
        self.assertEqual(sql.count("count(*) FILTER(WHERE NOT machine_preflight_clear AND editorial_status='pending_review')"),2)
        self.assertIn("CREATE OR REPLACE FUNCTION public.vq_premium_editor_gateway_v1",sql)
        self.assertIn("CREATE OR REPLACE FUNCTION public.vq_premium_release_preflight_v1",sql)
        self.assertIn("GRANT EXECUTE ON FUNCTION public.vq_premium_editor_gateway_v1(uuid,text,jsonb) TO service_role",sql)
        self.assertIn("GRANT EXECUTE ON FUNCTION public.vq_premium_release_preflight_v1(uuid) TO service_role",sql)
        self.assertNotIn("TO authenticated;",sql)
        self.assertNotIn("TO anon;",sql)

    def test_member_launch_requires_server_side_preflight_not_a_frontend_flag(self):
        from pathlib import Path
        sql=(ROOT/"supabase/migrations/20261210_general_premium_release_preflight_ui.sql").read_text(encoding="utf-8")
        self.assertIn('id="release-panel"',self.html)
        self.assertIn('id="release-check"',self.html)
        self.assertIn('id="publish-premium" type="button" disabled',self.html)
        self.assertIn('action:"release_status"',self.js)
        self.assertIn('data.can_publish!==false',self.js)
        self.assertIn('$("publish-premium").disabled=true',self.js)
        self.assertIn("SECURITY DEFINER",sql)
        self.assertIn("can_publish',false",sql)
        self.assertIn("publication_executed',false",sql)
        self.assertIn("FROM PUBLIC,anon,authenticated,service_role",sql)
        self.assertIn("TO service_role",sql)
        self.assertIn("premium_editor",sql)
        self.assertNotIn("UPDATE general_content.questions",sql)
        self.assertNotIn("GRANT EXECUTE ON FUNCTION public.vq_premium_release_preflight_v1(uuid)\n TO authenticated",sql)

    def test_private_reject_ledger_and_question_status_remain_hidden(self):
        self.assertIn('CREATE TABLE general_content.editorial_rejections_v1',self.sql)
        self.assertIn('REVOKE ALL ON general_content.editorial_rejections_v1',self.sql)
        self.assertIn("selected.editorial_status<>'pending_review'",self.sql)
        self.assertIn('current_hash IS DISTINCT FROM expected_hash',self.sql)
        self.assertIn("SET editorial_status='rejected'",self.sql)
        self.assertIn("record_verified_editorial_approvals_batch_v1",self.sql)
        self.assertNotIn("SET editorial_status='approved'",self.sql)

if __name__=="__main__":
    unittest.main()
