"""User-approved ViralQuiz customer-service address is consistent across public pages.

Contact information can be published before any Live charge. This test does
not imply the merchant's separate Stripe account details were updated.
"""
from pathlib import Path
import json
import unittest

ROOT=Path(__file__).resolve().parents[1]
ADDR="admin@playviralquiz.com"
CONT=(ROOT/"contact.html").read_text()
COPY=(ROOT/"question-feedback-copy.js").read_text()
TERMS=(ROOT/"premium-billing-terms.html").read_text()
PRIVACY=(ROOT/"privacy.html").read_text()
PLANS=(ROOT/"plans.html").read_text()
MEMBER=(ROOT/"member-login.html").read_text()
GATE=json.loads((ROOT/"supabase/general-live-launch-gate.json").read_text())
CATALOG=json.loads((ROOT/"general-plans.json").read_text())

class CustomerSupportContactTests(unittest.TestCase):
 def test_confirmed_company_and_abn_match_across_customer_disclosures(self):
  for name,page in (("contact",CONT),("terms",TERMS),("privacy",PRIVACY)):
   with self.subTest(page=name):
    self.assertIn("ROLY-POLIES PTY LTD",page)
    self.assertIn("ABN 63 619 779 378",page)
    self.assertNotIn("ROLY POLIES PTY LTD",page)
    self.assertNotIn("not registered for Australian GST",page)
 def test_authorized_private_contact_is_easy_to_find(self):
  for name,page in [
   ("contact",CONT),("terms",TERMS),("privacy",PRIVACY),
   ("plans",PLANS),("member",MEMBER)
  ]:
   with self.subTest(page=name):
    self.assertIn('href="mailto:'+ADDR+'"',page)
  self.assertIn("billing, subscription cancellation, refund requests",CONT)
  self.assertIn("Customer and billing support",TERMS)
  self.assertIn("privacy questions",CONT)
  self.assertIn("credit-card numbers",COPY)
  self.assertNotIn("github.com/guguqi520/viralquiz-ai/issues",CONT)
  self.assertIn('id="contact-form"',CONT)
  self.assertIn('href="account-deletion.html"',CONT)
 def test_customer_mailbox_is_consistent_across_locales_and_store_copy(self):
  for path in (
   "about.html","account-deletion.html","contact.html","privacy.html","plans.html",
   "premium-billing-terms.html","member-login.html","member-login.js","general-live-plans.js",
   "i18n-pages.js","i18n-account.js","i18n-new-locales.js","question-feedback.js",
   "question-feedback-copy.js","mobile/native/web/native-billing-terms.html",
   "mobile/store-listing/data-safety-draft.json",
  ):
   with self.subTest(path=path):
    copy=(ROOT/path).read_text(encoding="utf-8")
    self.assertIn(ADDR,copy)
    self.assertNotIn("viralquizai@gmail.com",copy.lower())
    self.assertNotIn("admin@viralquiz.com",copy.lower())
  store=ROOT/"mobile/store-listing"
  for file,field in (("listings.json","full_description"),("ios-app-store-draft.json","description")):
   draft=json.loads((store/file).read_text(encoding="utf-8"))
   if "operator" in draft:
    self.assertEqual(draft["operator"]["support_email"],ADDR)
   for locale,entry in draft["listings"].items():
    with self.subTest(file=file,locale=locale):
     self.assertIn(ADDR,entry[field])
     self.assertNotIn("viralquizai@gmail.com",entry[field].lower())
 def test_public_contact_does_not_claim_browser_payment_or_expose_secrets(self):
  self.assertTrue(CATALOG["checkout_enabled"])
  self.assertTrue(CATALOG["production_billing_enabled"])
  self.assertIn('href="member-login.html"',CONT)
  self.assertIn('href="premium-billing-terms.html#refund-requests"',CONT)
  self.assertIn("server verifies successful payment",PLANS)
  self.assertIn("Stripe Checkout displays",TERMS)
  for page in (CONT,TERMS,PRIVACY,PLANS,MEMBER):
   self.assertNotIn("sk_live_",page)
   self.assertNotIn("whsec_",page)
 def test_business_sponsorship_does_not_become_auto_approved(self):
  self.assertIn("Private sponsorship enquiries are not open yet.",CONT)
  self.assertIn("purchasing overlapping paid access",TERMS)

if __name__=="__main__":
 unittest.main()
