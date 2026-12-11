"""Normal Premium browser access must be verified on the server.

Static code checks; never requires a real paid account or Stripe charge.
"""
from pathlib import Path
import subprocess
import unittest
from tests.html_assertions import DocumentElements

ROOT = Path(__file__).resolve().parents[1]


class PremiumBrowserGateTests(unittest.TestCase):
    def test_authenticated_server_gateway_and_fail_closed(self):
        code = (ROOT / "premium-library.js").read_text(encoding="utf-8")
        self.assertIn("general-premium-game", code)
        self.assertIn("viralquiz_auth_tab_session", code)
        self.assertIn('"Authorization":"Bearer "+jwt', code)
        self.assertIn('if(result.r.status===401&&READ_ONLY_ACTIONS.has(action))',code)
        self.assertIn('const READ_ONLY_ACTIONS=new Set(["list","get"])',code)
        self.assertIn('key=await renewMemberSession()',code)
        self.assertIn('if(!result.r.ok||result.data?.ok!==true)',code)
        result=subprocess.run(["node","tests/premium_browser_gate_runtime_test.cjs"],cwd=ROOT,
                              capture_output=True,text=True,timeout=20)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)
        self.assertIn('request("list")', code)
        self.assertIn('request("get"', code)
        self.assertIn('request("answer"', code)

    def test_retired_course_calls_are_absent(self):
        page = (ROOT / "premium-library.html").read_text(encoding="utf-8")
        code = (ROOT / "premium-library.js").read_text(encoding="utf-8")
        document=DocumentElements(page)
        _,locked=document.by_id("locked")
        _,courses=document.by_id("courses")
        self.assertNotIn("hidden",locked.get("class","").split())
        self.assertNotIn("hidden",locked)
        self.assertIn("hidden",courses.get("class","").split())
        self.assertNotIn("premium_course_", code)
        self.assertNotIn("premium_private", code)
        self.assertNotIn("checkout.session", code)

    def test_no_browser_side_membership_bypass(self):
        code = (ROOT / "premium-library.js").read_text(encoding="utf-8")
        self.assertNotIn("localStorage.setItem('premium_access_allowed'", code)
        self.assertNotIn('sessionStorage.setItem("premium_access_allowed"', code)
        self.assertNotIn("correct_index", code)
        self.assertIn("No payment is taken on this page.", code)
        self.assertNotIn('READ_ONLY_ACTIONS=new Set(["list","get","answer"])', code)


if __name__ == "__main__":
    unittest.main()
