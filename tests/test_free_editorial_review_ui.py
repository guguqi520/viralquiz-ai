"""Verify the offline Free CSV editor does not leak, publish or alter candidate columns."""
from pathlib import Path
import re
import shutil
import subprocess
import unittest
import tempfile

ROOT=Path(__file__).resolve().parents[1]
UI=ROOT/"tools/free-editorial-review.html"

class FreeEditorReviewUITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        html=UI.read_text(encoding="utf-8")
        match=re.search(r"<script>\s*(.*?)\s*</script>",html,re.S)
        if not match:
            raise AssertionError("Offline CSV editor JavaScript missing")
        cls.html=html
        cls.script=match.group(1)

    def test_offline_only_and_no_public_deployment_path(self):
        import build_site
        self.assertFalse(build_site.public_file(UI))
        self.assertNotIn("tools/free-editorial-review.html",build_site.VERIFY_FILES)
        self.assertIn('content="noindex,nofollow"',self.html)
        self.assertNotIn("<script src=",self.html)
        for unexpected in ("fetch(", "XMLHttpRequest", "WebSocket(", "sendBeacon(",
                           "localStorage", "sessionStorage", "supabase.co",
                           "checkout.stripe.com", "innerHTML", "eval("):
            self.assertNotIn(unexpected,self.script)

    def test_only_editable_fields_and_no_auto_approval(self):
        for field in ("fact_check","translation_check","play_value_check",
                      "editor_decision","editor_notes"):
            self.assertIn(field,self.script)
        self.assertIn('q.editor_decision==="APPROVE"',self.script)
        self.assertIn('q.editor_decision="PENDING"',self.script)
        self.assertIn('q.editor_decision==="REJECT"',self.script)
        self.assertIn("if(q[k]!==v)",self.script)
        self.assertIn("URL.createObjectURL(blob)",self.script)
        self.assertIn("file.text()",self.script)
        self.assertIn("toCsv(grid)",self.script)
        self.assertIn("parseCsv(await file.text())",self.script)

    def test_csv_parser_roundtrip_with_quoted_multilingual_cells(self):
        node=shutil.which("node")
        if not node:self.skipTest("Node not installed")
        fixture = r"""
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(process.argv[2], 'utf8');
const match = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
assert(match);
let source = match[1];
assert(source.includes('})();'));
const index=source.lastIndexOf('})();');
source=source.slice(0,index)+'globalThis.__tests={parseCsv,toCsv,validate,FIELDS};})();';
const context=vm.createContext({document:{getElementById(){return {addEventListener(){}};}}, URL, Blob, setTimeout});
vm.runInContext(source,context);
const {parseCsv,toCsv,validate,FIELDS}=context.__tests;
assert.equal(FIELDS.length,23);
const rows=[FIELDS];
for(let i=0;i<174;i++){
 const row=Object.fromEntries(FIELDS.map(key=>[key,'']));
 Object.assign(row,{
  candidate_id: String(i).padStart(16,'0'),
  source_batch:'sample'+i+'.json',position:String(i+1),
  category:'logic',difficulty:'medium',
  question_en: 'A special CSV test, with "quotes" and a newline\nnext line '+i+'?',
  question_zh: '中文“测试”，第'+i+'题',
  suggested_correct_option:'B',fact_check:'PENDING',
  translation_check:'PENDING',play_value_check:'PENDING',
  editor_decision:'PENDING'
 });
 rows.push(FIELDS.map(f=>row[f]));
}
const encoded=toCsv(rows);
const parsed=parseCsv(encoded);
assert.equal(JSON.stringify(parsed),JSON.stringify(rows));
assert.equal(validate(parsed).length,174);
const fewer=parsed.slice(0,3);
assert.equal(validate(fewer).length,2);
const badHeader=parsed.map(r=>[...r]);badHeader[0][0]='changed';
assert.throws(()=>validate(badHeader));
const badId=parsed.map(r=>[...r]);badId[2][0]=badId[1][0];
assert.throws(()=>validate(badId));
const badDecision=parsed.map(r=>[...r]);badDecision[2][21]='PUBLISH';
assert.throws(()=>validate(badDecision));
assert.throws(()=>parseCsv('"unclosed'));
console.log('Offline editorial UI CSV roundtrip: 174 multilingual rows, quote/newline handling and reject cases passed');
"""
        with tempfile.TemporaryDirectory() as d:
            file=Path(d)/"review-test.cjs"
            file.write_text(fixture,encoding="utf-8")
            result=subprocess.run([node,str(file),str(UI)],capture_output=True,text=True)
        self.assertEqual(result.returncode,0,result.stderr)

if __name__=="__main__":
    unittest.main()
