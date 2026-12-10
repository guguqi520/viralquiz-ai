"""Offline pricing funnel and ordinary membership transition contracts.
No Stripe, mail, ads, tracking, subscription, or database operations.
"""
from pathlib import Path
import json
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
HTML=(ROOT/"plans.html").read_text(encoding="utf-8")
LIFECYCLE=(ROOT/"general-plan-lifecycle.js").read_text(encoding="utf-8")

class PricingLifecycleTests(unittest.TestCase):
    def test_all_prices_match_frozen_regular_contract(self):
        plans=json.loads((ROOT/"general-plans.json").read_text())
        self.assertEqual({p["id"]:p["amount_minor"] for p in plans["plans"]},{
            "general_pass_3d":299,"general_premium_monthly":999,
            "general_premium_annual":7999
        })
        self.assertTrue(plans["checkout_enabled"])
        self.assertTrue(plans["production_billing_enabled"])
        self.assertFalse(plans["adult_entitlements_included"])
        self.assertTrue(all(p["adult_access"] is False for p in plans["plans"]))

    def test_public_plans_do_not_offer_unimplemented_plan_changes(self):
        self.assertEqual(HTML.count('class="plan-choice"'),3)
        self.assertIn("Plan switching, prorated upgrades and overlapping purchases are not available",HTML)
        self.assertIn("No automatic renewal",HTML)
        self.assertIn("Automatically renews every month",HTML)
        self.assertIn("Automatically renews every year",HTML)
        self.assertNotIn('src="general-plan-lifecycle.js',HTML)
        self.assertIn('src="general-live-plans.js',HTML)
        for price in ("A$2.99","A$9.99","A$79.99"):
            self.assertIn(price,HTML)
        for forbidden in ("fetch(", "XMLHttpRequest", "localStorage", "stripe.checkout",
                          "checkout.sessions.create", "premium_private", "window.location="):
            self.assertNotIn(forbidden,LIFECYCLE)

    def test_native_node_policy_and_inline_javascript_syntax(self):
        if not shutil.which("node"):
            self.skipTest("Node not installed")
        r=subprocess.run(["node",str(ROOT/"tests/general_plan_lifecycle_test.cjs")],
                         cwd=ROOT,capture_output=True,text=True)
        self.assertEqual(r.returncode,0,r.stderr)
        scripts=re.findall(r"<script(?:\s+[^>]*)?>([\s\S]*?)</script>",
                           HTML,re.I)
        self.assertTrue(scripts)
        with tempfile.TemporaryDirectory() as folder:
            for i,source in enumerate(scripts):
                path=Path(folder)/f"inline{i}.js"
                path.write_text(source)
                r=subprocess.run(["node","--check",str(path)],capture_output=True,text=True)
                self.assertEqual(r.returncode,0,r.stderr)

if __name__=="__main__":
    unittest.main()
