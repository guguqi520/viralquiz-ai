"""Bound Premium reader POST body before authenticated member RPC."""
from pathlib import Path
import unittest
ROOT=Path(__file__).resolve().parents[1]
EDGE=(ROOT/"supabase/functions/general-premium-content-read/index.ts").read_text()
WF=(ROOT/".github/workflows/general-billing-contract.yml").read_text()
class PremiumReaderBodySecurity(unittest.TestCase):
 def test_stream_bound_and_no_unbounded_json_body(self):
  for token in (
   "req.body.getReader()", "size+=next.value.byteLength", "if(size>256)",
   "reader.cancel().catch(()=>{})", "size!==Number(lengthHeader)",
   'new TextDecoder("utf-8",{fatal:true})',
   'return deny("request_too_large",413)',
   "vq_general_premium_question_read_v1"
  ):self.assertIn(token,EDGE)
  self.assertLess(EDGE.index("req.body.getReader()"),EDGE.index('const header=req.headers.get("authorization")'))
  self.assertNotIn("req.json()",EDGE)
  self.assertNotIn("req.text()",EDGE)
 def test_still_server_only_and_closed_without_verified_live_membership(self):
  for token in ("verifyWithProjectAuth","readFromVerifiedLiveDatabase",
                "read(id,questionId)",'return deny("premium_service_unavailable",503)'):
   self.assertIn(token,EDGE)
  self.assertIn("tests.test_premium_reader_body_security",WF)
if __name__=="__main__":unittest.main()
