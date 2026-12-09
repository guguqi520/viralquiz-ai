"""Offline browser review UI is never a publisher or remote client."""
from pathlib import Path
import re
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
FILE=ROOT/"tools/private-premium-review.html"


class PrivateReviewerSafetyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html=FILE.read_text(encoding="utf-8")
        match=re.search(r"<script>\s*(.*?)\s*</script>",cls.html,re.S)
        if not match:
            raise ValueError("Private editorial reviewer script missing")
        cls.js=match.group(1)

    def test_standalone_ui_is_never_published_or_networked(self):
        import build_site
        self.assertNotIn("tools/private-premium-review.html",build_site.VERIFY_FILES)
        self.assertNotIn("<script src=",self.html)
        self.assertNotIn("<link rel=\"stylesheet\"",self.html)
        self.assertIn('content="noindex,nofollow"',self.html)
        for pattern in ("fetch(", "XMLHttpRequest", "WebSocket(", "sendBeacon(",
                        "localStorage", "sessionStorage", "supabase.co",
                        "checkout.stripe.com", "innerHTML", "eval("):
            self.assertNotIn(pattern,self.js)

    def test_local_read_only_and_manual_decisions(self):
        self.assertIn("file.text()",self.js)
        self.assertIn("URL.createObjectURL(blob)",self.js)
        self.assertIn('item.decision="PENDING"',self.js)
        self.assertIn('item.decision==="APPROVE"',self.js)
        self.assertIn('item.decision==="REJECT"',self.js)
        for check in ("fact_check","translation_check","answer_check",
                      "source_check","play_value_check"):
            self.assertIn(check,self.js)
        self.assertIn('"general_content"',self.js)
        self.assertIn("questions.length>=1&&questions.length<=50",self.js)
        self.assertIn("review.reviews.length===questions.length",self.js)
        self.assertIn("textContent",self.js)

    def test_private_hint_preview_does_not_auto_approve(self):
        self.assertIn('id="hint-review" hidden', self.html)
        self.assertIn('id="hint-steps"', self.html)
        self.assertIn('q.hints.length===3', self.js)
        self.assertIn('el("hint-review").hidden=!tiered', self.js)
        self.assertIn('item.decision="PENDING"', self.js)
        self.assertNotIn('fetch(', self.js)
        self.assertNotIn('localStorage', self.js)

    def test_editor_must_not_approve_shallow_premium_content(self):
        self.assertIn('item.decision==="APPROVE"&&(!ladders||!deep)',self.js)
        self.assertIn('q.hints.length===3',self.js)
        self.assertIn('q.explanation[0].trim().length>=120',self.js)
        self.assertIn('q.explanation[1].trim().length>=45',self.js)
        self.assertIn('item.decision="PENDING"',self.js)

    def test_unreferenced_premium_questions_can_never_be_approved(self):
        self.assertIn('q.sources.length>=1',self.js)
        self.assertIn('item.decision==="APPROVE"&&!validSources',self.js)
        self.assertIn('item.decision="PENDING"',self.js)

    def test_duplicate_warning_is_visible_and_blocks_approval(self):
        self.assertIn('id="novelty-warning"', self.html)
        self.assertIn('item.decision==="APPROVE"&&hasNoveltyWarning(q)', self.js)
        self.assertIn('r.decision==="APPROVE"&&hasNoveltyWarning(questions[i])', self.js)
        helper = self.js.split("function hasNoveltyWarning(q){", 1)[1].split("\n}", 1)[0]
        code = "function hasNoveltyWarning(q){" + helper + "\n}"
        code += '\nif (!hasNoveltyWarning({editorial_novelty_warning:"synthetic warning"}) || !hasNoveltyWarning({editorial_duplicate_warning:true}) || hasNoveltyWarning({}) || hasNoveltyWarning({editorial_duplicate_warning:false})) process.exit(1);'
        result = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_browser_hash_matches_python_and_rejects_stale_or_reordered_review(self):
        import json
        from general_private_import_preflight import fingerprint
        row = {"question": ["Synthetic test", "测试"], "correct": 0,
               "metadata": {"\U0001f600": True, "\ue000": ["a\\nb", 2], "10": None, "2": 1}}
        other = {**row, "correct": 1}
        records = [{"candidate_sha256": fingerprint(q),
                    "question_id": "gq-" + fingerprint(q)[:24]} for q in (row, other)]
        helpers = self.js.split("function canonicalCandidate(value){", 1)[1].split("function hasNoveltyWarning(q){", 1)[0]
        code = "globalThis.crypto = require('node:crypto').webcrypto;\nfunction canonicalCandidate(value){" + helpers
        code += "\nconst rows=" + json.dumps([row, other], ensure_ascii=False) + ";const records=" + json.dumps(records) + ";"
        code += """
(async()=>{
 await validateCandidateIdentity(rows,records);
 for(const [r,t] of [
   [[rows[1],rows[0]],records],
   [[{...rows[0],correct:2},rows[1]],records],
   [rows,[records[0],{...records[1],question_id:records[0].question_id}]],
   [rows,[records[0],{...records[1],question_id:"gq-valid-but-altered"}]],
   [[rows[0],rows[0]],[records[0],{...records[0],question_id:records[1].question_id}]]
 ]){
   let rejected=false;
   try{await validateCandidateIdentity(r,t)}catch(e){rejected=true}
   if(!rejected)throw Error("stale or duplicate review accepted");
 }
})().catch(e=>{console.error(e);process.exitCode=1});
"""
        result = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("await validateCandidateIdentity(questions,review.reviews)",self.js)

    def test_script_parses_in_node_without_running(self):
        with tempfile.TemporaryDirectory() as temp:
            script=Path(temp)/"private-review-inline.js"
            script.write_text(self.js,encoding="utf-8")
            result=subprocess.run(["node","--check",str(script)],
                                  capture_output=True,text=True,check=False)
            self.assertEqual(result.returncode,0,result.stderr)

if __name__=="__main__":
    unittest.main()
