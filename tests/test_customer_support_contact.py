"""User-approved ViralQuiz customer-service address is consistent across public pages.

Contact information can be published before any Live charge. This test does
not imply the merchant's separate Stripe account details were updated.
"""
from pathlib import Path
import json
import unittest

ROOT=Path(__file__).resolve().parents[1]
ADDR="viralquizai@gmail.com"
CONT=(ROOT/"contact.html").read_text()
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
  self.assertIn("credit-card numbers",CONT)
  self.assertIn("GitHub issues are public",CONT)
 def test_contact_publication_does_not_invent_launch_or_card_processing(self):
  self.assertFalse(CATALOG["checkout_enabled"])
  self.assertFalse(CATALOG["production_billing_enabled"])
  self.assertEqual(GATE["status"],"blocked")
  self.assertFalse(GATE["launch_approved"])
  self.assertFalse(GATE["checklist"]["privacy_terms_refund_consent_reviewed"])
  self.assertIn("Not available for purchase yet.",TERMS)
  self.assertIn("Purchases are not enabled.",PLANS)
  for page in (CONT,TERMS,PRIVACY,PLANS,MEMBER):
   self.assertNotIn("sk_live_",page)
   self.assertNotIn("whsec_",page)
 def test_business_sponsorship_does_not_become_auto_approved(self):
  self.assertIn("Private sponsorship enquiries are not open yet.",CONT)
  self.assertIn("not yet available",TERMS)

if __name__=="__main__":
 unittest.main()
