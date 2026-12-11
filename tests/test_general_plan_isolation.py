"""Verify released ordinary pricing uses authenticated checkout without retired content."""
from pathlib import Path
import json
import unittest
import textwrap
from unittest.mock import patch
import build_site
from tests.html_assertions import DocumentElements

ROOT = Path(__file__).resolve().parents[1]


class GeneralPlanIsolationTests(unittest.TestCase):
    def test_general_tiers_are_never_adult_bundles(self):
        cfg = json.loads((ROOT / "general-plans.json").read_text())
        self.assertEqual(cfg["currency"], "AUD")
        self.assertEqual(cfg["status"], "available")
        self.assertIs(cfg["checkout_enabled"], True)
        self.assertIs(cfg["production_billing_enabled"], True)
        self.assertIs(cfg["adult_entitlements_included"], False)
        self.assertEqual([p["id"] for p in cfg["plans"]], [
            "general_pass_3d", "general_premium_monthly", "general_premium_annual"])
        self.assertEqual([p["amount_minor"] for p in cfg["plans"]], [299, 999, 7999])
        self.assertTrue(all(p["adult_access"] is False for p in cfg["plans"]))
        self.assertEqual(cfg["plans"][0]["billing"], "one_time")
        self.assertEqual(cfg["plans"][0]["duration_days"], 3)
        self.assertTrue(all(p["billing"] == "recurring" for p in cfg["plans"][1:]))
        self.assertNotIn("stripe_price_id", json.dumps(cfg))

    def test_public_prices_use_authentication_and_explicit_checkout_choice(self):
        html = (ROOT / "plans.html").read_text()
        code = (ROOT / "general-live-plans.js").read_text()
        for price in ("A$2.99", "A$9.99", "A$79.99"):
            self.assertIn(price, html)
        self.assertEqual(html.count('class="plan-choice"'), 3)
        for plan in ("general_pass_3d", "general_premium_monthly", "general_premium_annual"):
            self.assertIn(f'data-plan="{plan}"', html)
        self.assertIn('src="general-live-plans.js?v=1"', html)
        document=DocumentElements(html)
        consent_tag,consent=document.by_id("checkout-terms")
        submit_tag,submit=document.by_id("checkout-submit")
        self.assertEqual(consent_tag,"input")
        self.assertEqual(consent.get("type"),"checkbox")
        self.assertIn("required",consent)
        self.assertNotIn("checked",consent)
        self.assertEqual(submit_tag,"button")
        self.assertEqual(submit.get("type"),"submit")
        self.assertIn("disabled",submit)
        self.assertIn('"/functions/v1/general-live-checkout"', code)
        self.assertIn('"Authorization":"Bearer "+bearer', code)
        self.assertNotIn("buy.stripe.com", html+code)
        self.assertNotIn("18+", html)
        self.assertNotIn("adult", html.lower())
        self.assertTrue(build_site.public_file(ROOT / "plans.html"))
        self.assertTrue(build_site.public_file(ROOT / "general-plans.json"))
        self.assertTrue(build_site.public_file(ROOT / "general-live-plans.js"))
        self.assertIn("general-live-plans.js", build_site.VERIFY_FILES)

    def test_homepage_promotes_only_regular_premium(self):
        home = (ROOT / "index.html").read_text()
        self.assertIn("还敢升级挑战", home)
        self.assertNotIn("Adult education is now Premium-only", home)
        self.assertNotIn("18+ 成人题目已归入会员专区", home)
        self.assertTrue("plans.html" in build_site.VERIFY_FILES)
        self.assertTrue("general-plans.json" in build_site.VERIFY_FILES)

    def test_pages_push_covers_all_public_json(self):
        workflow = (ROOT / ".github/workflows/pages.yml").read_text()
        push = workflow.split("  push:", 1)[1].split("  workflow_dispatch:", 1)[0]
        for name in build_site.PUBLIC_JSON:
            self.assertIn(f"      - '{name}'", push)

    def test_pages_stale_guard_allows_progress_docs_only(self):
        workflow = (ROOT / ".github/workflows/pages.yml").read_text()
        step = workflow.split("      - name: Stop if newer public code or questions reached main", 1)[1]
        script = textwrap.dedent(step.split("python - <<'PY'\n", 1)[1].split("\n          PY", 1)[0])
        for paths in (["USER_ACTIONS_BATCH_ZH.md"], ["PRODUCT_WEB_FIRST_APP_ROADMAP.md", ".ai-state/ledger.json"]):
            with self.subTest(paths=paths), patch("subprocess.check_output", return_value=("\0".join(paths) + "\0").encode()):
                exec(script, {})
        for paths in (["general-plans.json"], ["index.html", "USER_ACTIONS_BATCH_ZH.md"], ["build_site.py"], ["tests/test_general_plan_isolation.py"]):
            with self.subTest(paths=paths), patch("subprocess.check_output", return_value=("\0".join(paths) + "\0").encode()):
                with self.assertRaises(SystemExit):
                    exec(script, {})


if __name__ == "__main__":
    unittest.main()
