"""Verify proposed ordinary pricing remains independently usable without adult content or checkout."""
from pathlib import Path
import json
import unittest
import build_site

ROOT = Path(__file__).resolve().parents[1]


class GeneralPlanIsolationTests(unittest.TestCase):
    def test_general_tiers_are_never_adult_bundles(self):
        cfg = json.loads((ROOT / "general-plans.json").read_text())
        self.assertEqual(cfg["currency"], "AUD")
        self.assertEqual(cfg["status"], "planned_not_for_sale")
        self.assertIs(cfg["checkout_enabled"], False)
        self.assertIs(cfg["production_billing_enabled"], False)
        self.assertIs(cfg["adult_entitlements_included"], False)
        self.assertEqual([p["id"] for p in cfg["plans"]], [
            "general_pass_3d", "general_premium_monthly", "general_premium_annual"])
        self.assertEqual([p["amount_minor"] for p in cfg["plans"]], [299, 999, 7999])
        self.assertTrue(all(p["adult_access"] is False for p in cfg["plans"]))
        self.assertEqual(cfg["plans"][0]["billing"], "one_time")
        self.assertEqual(cfg["plans"][0]["duration_days"], 3)
        self.assertTrue(all(p["billing"] == "recurring" for p in cfg["plans"][1:]))
        self.assertNotIn("stripe_price_id", json.dumps(cfg))

    def test_pricing_preview_is_public_but_never_checkout(self):
        html = (ROOT / "plans.html").read_text()
        self.assertIn("Plans are not on sale yet.", html)
        self.assertIn("A$2.99", html)
        self.assertIn("A$9.99", html)
        self.assertIn("A$79.99", html)
        self.assertEqual(html.count("<button disabled"), 3)
        self.assertNotIn("checkout.stripe.com", html)
        self.assertNotIn("18+", html)
        self.assertNotIn("adult", html.lower())
        self.assertTrue(build_site.public_file(ROOT / "plans.html"))
        self.assertTrue(build_site.public_file(ROOT / "general-plans.json"))

    def test_homepage_promotes_only_regular_premium(self):
        home = (ROOT / "index.html").read_text()
        self.assertIn("Explore planned Premium passes", home)
        self.assertNotIn("Adult education is now Premium-only", home)
        self.assertNotIn("18+ 成人题目已归入会员专区", home)
        self.assertTrue("plans.html" in build_site.VERIFY_FILES)
        self.assertTrue("general-plans.json" in build_site.VERIFY_FILES)


if __name__ == "__main__":
    unittest.main()
