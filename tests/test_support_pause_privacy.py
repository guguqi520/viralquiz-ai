"""Optional one-time support stays separate from authenticated Premium purchases."""
import json
from pathlib import Path
import subprocess
import unittest
from tests.html_assertions import DocumentElements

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
        self.assertIn("account-bound Stripe Checkout",policy)
        document=DocumentElements(policy)
        scripts=[attrs.get("src","").split("?")[0] for tag,attrs in document.elements if tag=="script"]
        self.assertIn("i18n-pages.js",scripts)
        self.assertIn("training-copy.js",scripts)
        catalog=json.loads(subprocess.check_output(["node","-e",r'''
const fs=require("node:fs"),vm=require("node:vm");const catalog={};
const context={VQLocale:{register:(namespace,value)=>{catalog[namespace]=value;}}};
context.window=context;
for(const file of ["i18n-pages.js","i18n-account.js","i18n-age.js","training-copy.js","question-feedback-copy.js","daily-habit-copy.js","traffic-privacy.js","web-ads-privacy.js"])
    vm.runInNewContext(fs.readFileSync(file,"utf8"),context);
process.stdout.write(JSON.stringify(catalog));
'''],cwd=ROOT,text=True))
        keys=[attrs.get("data-i18n-html") or attrs.get("data-i18n") for _,attrs in document.elements]
        chinese=" ".join(catalog[namespace]["zh-CN"][message]
                         for key in keys if key
                         for namespace,message in [key.split(".",1)])
        self.assertIn("自愿一次性支持5澳元",chinese)
        self.assertIn("不会开通订阅",chinese)
        self.assertIn("不提供高级会员权限、商品或任何额外权益",chinese)
        self.assertIn("与账户绑定的独立 Stripe 结账页面购买",chinese)
        self.assertNotIn("A previously issued optional A$5 supporter link",policy)
        self.assertIn("Continue to secure Stripe Checkout",plans)
        self.assertIn("It gives no Premium access or additional benefits",plans)
        self.assertNotIn("buy.stripe.com",policy.lower())
        self.assertNotIn("buy.stripe.com",plans.lower())
    def test_support_copy_does_not_promise_premium_or_open_sponsorship(self):
        script=(ROOT/"monetization.js").read_text(encoding="utf-8")
        config=json.loads((ROOT/"monetization-config.json").read_text(encoding="utf-8"))
        self.assertIn("The free quiz section stays free.",script)
        self.assertIn("Tips do not include Premium access or any additional benefits",script)
        self.assertIn("do not start a subscription",script)
        self.assertIn("支持款不提供会员权限或任何额外权益",script)
        self.assertNotIn("All quizzes remain free",script)
        self.assertNotIn("Sponsor a challenge",script)
        self.assertFalse(config["sponsorship"]["enabled"])
        self.assertEqual(config["sponsorship"]["contact_url"],"")
        self.assertFalse(config["adsense"]["enabled"])
    def test_authorized_public_catalog_uses_authenticated_checkout(self):
        catalog=json.loads((ROOT/"general-plans.json").read_text(encoding="utf-8"))
        self.assertIs(catalog["production_billing_enabled"],True)
        self.assertIs(catalog["checkout_enabled"],True)

if __name__=="__main__":
    unittest.main()
