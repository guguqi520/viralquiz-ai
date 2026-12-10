"""Premium consumer disclosure prelaunch checks: no published charge routes."""
from pathlib import Path
from html.parser import HTMLParser
import json
import unittest

import build_site

ROOT=Path(__file__).resolve().parents[1]
TERMS=(ROOT/"premium-billing-terms.html").read_text(encoding="utf-8")
PLANS=(ROOT/"plans.html").read_text(encoding="utf-8")
PRIVACY=(ROOT/"privacy.html").read_text(encoding="utf-8")
GATE=json.loads((ROOT/"supabase/general-live-launch-gate.json").read_text(encoding="utf-8"))
CATALOG=json.loads((ROOT/"general-plans.json").read_text(encoding="utf-8"))

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs=[]
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag=="a" and "href" in a:
            self.hrefs.append(a["href"])

class ConsumerBillingTermsTests(unittest.TestCase):
    def test_public_prelaunch_disclosures_are_present_and_linked(self):
        self.assertTrue(build_site.public_file(ROOT/"premium-billing-terms.html"))
        self.assertIn("premium-billing-terms.html",build_site.VERIFY_FILES)
        self.assertIn('name="robots" content="noindex,follow"',TERMS)
        self.assertIn("Not available for purchase yet.",TERMS)
        self.assertIn("A$2.99",TERMS)
        self.assertIn("A$9.99 per month",TERMS)
        self.assertIn("A$79.99 per year",TERMS)
        self.assertIn("72 hours",TERMS)
        self.assertIn("no automatic renewal",TERMS)
        self.assertIn("Automatically renews",TERMS)
        self.assertIn("cancelled",TERMS)
        self.assertIn("Australian Consumer Law",TERMS)
        self.assertIn("is registered for Australian GST",TERMS)
        self.assertIn("Australian GST is included where applicable",TERMS)
        self.assertNotIn("not registered for Australian GST",TERMS)
        self.assertIn("Customer and billing support:",TERMS)
        self.assertIn("mailto:viralquizai@gmail.com",TERMS)
        self.assertIn("refund-handling process",TERMS)
        self.assertIn("premium-billing-terms.html",PLANS)
        self.assertIn("premium-billing-terms.html",PRIVACY)
        self.assertIn("Purchases are not enabled.",PLANS)

    def test_confirmed_seller_and_tax_copy_preserve_gross_prices_and_consumer_rights(self):
        self.assertIn("ROLY-POLIES PTY LTD",TERMS)
        self.assertIn("ABN 63 619 779 378",TERMS)
        self.assertNotIn("ROLY POLIES PTY LTD",TERMS)
        self.assertIn("final advertised prices in Australian dollars",TERMS)
        self.assertIn("not added on top of the advertised price",TERMS)
        self.assertNotIn("10% GST on all",TERMS)
        self.assertIn("Premium purchases remain unavailable",TERMS)
        self.assertIn("This does not limit any consumer guarantee",TERMS)
        self.assertIn("rights under applicable law",TERMS)

    def test_no_live_buy_route_or_false_legal_approval(self):
        bad=("sk_live_","rk_live_","whsec_","cs_live_","price_1Ukj", "buy.stripe.com",
             "checkout.stripe.com", "No refunds", "no refunds under any circumstances",
             "terms approved for launch")
        for word in bad:
            with self.subTest(word=word):
                self.assertNotIn(word,TERMS)
        self.assertNotIn("<form",TERMS.lower())
        self.assertNotIn("<script",TERMS.lower())
        self.assertIn("not yet available",TERMS.lower())
        self.assertIn("prelaunch",TERMS.lower())
        self.assertFalse(CATALOG["checkout_enabled"])
        self.assertFalse(CATALOG["production_billing_enabled"])
        self.assertEqual(GATE["status"],"blocked")
        self.assertFalse(GATE["launch_approved"])
        self.assertFalse(GATE["checklist"]["privacy_terms_refund_consent_reviewed"])
        self.assertFalse(GATE["live_checkout_enabled"])
        self.assertFalse(GATE["live_webhook_enabled"])

    def test_all_local_terms_links_exist(self):
        for content in (TERMS, PLANS, PRIVACY):
            p=Links();p.feed(content)
            for href in p.hrefs:
                if href.startswith(("https:", "mailto:", "tel:", "#")) or href=="./":
                    continue
                self.assertTrue((ROOT / href).is_file(),href)

if __name__=="__main__":
    unittest.main()
