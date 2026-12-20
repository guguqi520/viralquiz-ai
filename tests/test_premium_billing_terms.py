"""Released Premium consumer disclosures and server-authorized checkout boundary."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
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
        self.metas=[]
        self.scripts=[]
        self.inline_scripts=[]
        self.in_script=False
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if tag=="a" and "href" in a:
            self.hrefs.append(a["href"])
        if tag=="meta":
            self.metas.append(a)
        if tag=="script":
            self.scripts.append(a.get("src", ""))
            self.in_script=True
    def handle_endtag(self, tag):
        if tag=="script":
            self.in_script=False
    def handle_data(self, data):
        if self.in_script and data.strip():
            self.inline_scripts.append(data)

class ConsumerBillingTermsTests(unittest.TestCase):
    def test_public_billing_disclosures_are_present_and_linked(self):
        self.assertTrue(build_site.public_file(ROOT/"premium-billing-terms.html"))
        self.assertIn("premium-billing-terms.html",build_site.VERIFY_FILES)
        page=Links(); page.feed(TERMS)
        self.assertTrue(any(m.get('name')=='robots' and m.get('content')=='noindex,follow' for m in page.metas))
        self.assertIn("Review your price and renewal terms before paying.",TERMS)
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
        self.assertIn("mailto:admin@playviralquiz.com",TERMS)
        self.assertIn("refund-handling process",TERMS)
        self.assertIn("premium-billing-terms.html",PLANS)
        self.assertIn("premium-billing-terms.html",PRIVACY)
        self.assertIn("Continue to secure Stripe Checkout",PLANS)

    def test_confirmed_seller_and_tax_copy_preserve_gross_prices_and_consumer_rights(self):
        self.assertIn("ROLY-POLIES PTY LTD",TERMS)
        self.assertIn("ABN 63 619 779 378",TERMS)
        self.assertNotIn("ROLY POLIES PTY LTD",TERMS)
        self.assertIn("final advertised prices in Australian dollars",TERMS)
        self.assertIn("not added on top of the advertised price",TERMS)
        self.assertNotIn("10% GST on all",TERMS)
        self.assertIn("Stripe Checkout displays",TERMS)
        self.assertIn("This does not limit any consumer guarantee",TERMS)
        self.assertIn("rights under applicable law",TERMS)

    def test_terms_never_embed_keys_or_claim_success_redirect_grants_access(self):
        bad=("sk_live_","rk_live_","whsec_","cs_live_","price_1Ukj", "buy.stripe.com",
             "checkout.stripe.com", "No refunds", "no refunds under any circumstances",
             "terms approved for launch")
        for word in bad:
            with self.subTest(word=word):
                self.assertNotIn(word,TERMS)
        self.assertNotIn("<form",TERMS.lower())
        page=Links(); page.feed(TERMS)
        self.assertFalse(page.inline_scripts, 'Billing terms must not execute inline payment code')
        self.assertEqual({urlsplit(src).path for src in page.scripts},
                         {'i18n-new-locales.js', 'i18n.js', 'i18n-core.js', 'i18n-pages.js'})
        self.assertTrue(all(not urlsplit(src).scheme and not urlsplit(src).netloc for src in page.scripts))
        self.assertNotIn("prelaunch",TERMS.lower())
        self.assertNotIn("purchases remain unavailable",TERMS.lower())
        self.assertIn("browser payment-success redirect alone never grants access",TERMS)
        self.assertIn("Manage billing or cancel renewal",TERMS)
        self.assertTrue(CATALOG["checkout_enabled"])
        self.assertTrue(CATALOG["production_billing_enabled"])

    def test_all_local_terms_links_exist(self):
        for content in (TERMS, PLANS, PRIVACY):
            p=Links();p.feed(content)
            for href in p.hrefs:
                if href.startswith(("https:", "mailto:", "tel:", "#")) or href=="./":
                    continue
                self.assertTrue((ROOT / href.split("?",1)[0].split("#",1)[0]).is_file(),href)

if __name__=="__main__":
    unittest.main()
