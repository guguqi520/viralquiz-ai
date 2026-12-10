"""Ensure public payment/privacy claims agree with disabled checkout config."""
import json
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]

class PausedPaymentPrivacyTest(unittest.TestCase):
    def test_supporter_tips_are_not_advertised_as_open(self):
        policy=(ROOT/"privacy.html").read_text(encoding="utf-8")
        config=json.loads((ROOT/"monetization-config.json").read_text(encoding="utf-8"))
        plans=(ROOT/"plans.html").read_text(encoding="utf-8")
        self.assertFalse(config["support"]["enabled"])
        self.assertEqual(config["support"]["url"],"")
        self.assertIn("paused_pending_explicit_live_payment_authorization",
                      config["support"]["status"])
        self.assertIn(
            "Neither supporter tips nor Premium purchases are currently offered through this website.",
            policy)
        self.assertNotIn("visitors may choose to open an optional one-time A$5",policy)
        self.assertIn("A previously issued optional A$5 supporter link",policy)
        self.assertIn("Purchases are not enabled.",plans)
        self.assertIn("not available to buy yet.",plans)
        self.assertNotIn("buy.stripe.com",policy.lower())
        self.assertNotIn("buy.stripe.com",plans.lower())
    def test_developer_docs_cannot_authorize_customer_charges(self):
        catalog=json.loads((ROOT/"general-plans.json").read_text(encoding="utf-8"))
        self.assertIs(catalog["production_billing_enabled"],False)
        self.assertIs(catalog["checkout_enabled"],False)

if __name__=="__main__":
    unittest.main()
