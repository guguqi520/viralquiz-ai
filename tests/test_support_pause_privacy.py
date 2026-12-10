"""Optional one-time support is open while Premium purchase gates stay closed."""
import json
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]

class OptionalSupportPrivacyTest(unittest.TestCase):
    def test_authorized_support_link_is_separate_from_premium(self):
        policy=(ROOT/"privacy.html").read_text(encoding="utf-8")
        config=json.loads((ROOT/"monetization-config.json").read_text(encoding="utf-8"))
        plans=(ROOT/"plans.html").read_text(encoding="utf-8")
        self.assertTrue(config["support"]["enabled"])
        self.assertEqual(config["support"]["url"],
                         "https://buy.stripe.com/dRmaEQeS31778Hoa3K2sM00")
        self.assertEqual(config["support"]["provider"],"stripe")
        self.assertEqual(config["support"]["currency"],"AUD")
        self.assertEqual(config["support"]["amount"],5)
        self.assertEqual(config["support"]["status"],
                         "active_optional_one_time_support")
        self.assertIn(
            "Optional one-time A$5 supporter tips are available through a separate Stripe-hosted payment page.",
            policy)
        self.assertIn("do not provide Premium access, goods or any additional benefits",policy)
        self.assertIn("they do not start a subscription",policy)
        self.assertIn("Premium purchases are not currently offered through this website.",policy)
        self.assertIn("一次性支持免费区 A$5",policy)
        self.assertIn("不会开通订阅",policy)
        self.assertIn("不提供 Premium 会员权限、商品或任何额外权益",policy)
        self.assertNotIn("A previously issued optional A$5 supporter link",policy)
        self.assertIn("Purchases are not enabled.",plans)
        self.assertIn("not available to buy yet.",plans)
        self.assertNotIn("buy.stripe.com",policy.lower())
        self.assertNotIn("buy.stripe.com",plans.lower())
    def test_support_copy_does_not_promise_premium_or_open_sponsorship(self):
        script=(ROOT/"monetization.js").read_text(encoding="utf-8")
        config=json.loads((ROOT/"monetization-config.json").read_text(encoding="utf-8"))
        self.assertIn("The free quiz section stays free.",script)
        self.assertIn("Tips do not include Premium access or any additional benefits",script)
        self.assertIn("do not start a subscription",script)
        self.assertIn("支持款不提供 Premium 会员权限或任何额外权益",script)
        self.assertNotIn("All quizzes remain free",script)
        self.assertNotIn("Sponsor a challenge",script)
        self.assertFalse(config["sponsorship"]["enabled"])
        self.assertEqual(config["sponsorship"]["contact_url"],"")
        self.assertFalse(config["adsense"]["enabled"])
    def test_developer_docs_cannot_authorize_customer_charges(self):
        catalog=json.loads((ROOT/"general-plans.json").read_text(encoding="utf-8"))
        self.assertIs(catalog["production_billing_enabled"],False)
        self.assertIs(catalog["checkout_enabled"],False)

if __name__=="__main__":
    unittest.main()
