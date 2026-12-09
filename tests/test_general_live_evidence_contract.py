"""Regression suite for ordinary Live payment evidence; never bills users."""
from datetime import datetime,timedelta,timezone
import unittest
import json
from pathlib import Path
from general_live_evidence_contract import examine, LIVE_IDS
NOW=datetime(2026,12,9,tzinfo=timezone.utc)
def evidence(plan="general_premium_monthly"):
 recurring=plan!="general_pass_3d"
 return dict(verified_stripe_api=True,verified_event_signature=True,livemode=True,
  account="acct_1Ujciy6Y3OnFo1tH",owner_user_id="user-a",plan_id=plan,
  price_active=True,currency="aud",product_id=LIVE_IDS[plan][0],price_id=LIVE_IDS[plan][1],
  quantity=1,content_bank="general_content",
  amount_minor={"general_pass_3d":299,"general_premium_monthly":999,"general_premium_annual":7999}[plan],
  billing="subscription" if recurring else "one_time",
  interval={"general_pass_3d":None,"general_premium_monthly":"month","general_premium_annual":"year"}[plan],
  status="paid",adult_access=False,event_id="evt_confirmed123",customer_id="cus_confirmed123",
  period_start=NOW-timedelta(days=1),period_end=NOW+timedelta(days=2),
  suppression_ledger_complete=True,
  **(dict(subscription_id="sub_live123",invoice_id="in_live123",
   subscription_status="active",invoice_status="paid") if recurring
   else dict(checkout_id="cs_live_confirmed123",checkout_payment_status="paid")))
def check(p,negative=None,plan="general_premium_monthly",user="user-a"):
 return examine(user_id=user,plan_id=plan,proof=p,suppressions=[] if negative is None else negative,now=NOW)
class BillingEvidenceTests(unittest.TestCase):
 def test_three_catalog_plans_never_grant_access(self):
  for plan in ("general_pass_3d","general_premium_monthly","general_premium_annual"):
   value=check(evidence(plan),plan=plan)
   self.assertTrue(value["verified_paid_period"])
   self.assertFalse(value["access_granted"])
   self.assertFalse(value["adult_access"])
 def test_ownership_and_provider_proofs_fail_closed(self):
  for key,bad in (("verified_stripe_api",False),("verified_event_signature",False),
      ("livemode",False),("account","acct_other"),("price_active",False),
      ("status","unpaid"),("currency","usd"),("amount_minor",299),
      ("owner_user_id","someone_else"),("suppression_ledger_complete",False),
      ("subscription_status","past_due"),("invoice_status","open")):
   p=evidence();p[key]=bad
   self.assertFalse(check(p)["verified_paid_period"],key)
  self.assertFalse(check(evidence(),user="user-other")["verified_paid_period"])
 def test_refund_cancellation_dispute_and_failed_payment(self):
  for reason in ("refund","dispute","cancellation","payment_failed","chargeback","expired","unknown"):
   p=evidence()
   rev=[{"customer_id":p["customer_id"],"subscription_id":p["subscription_id"],"reason":reason}]
   self.assertFalse(check(p,rev)["verified_paid_period"],reason)
 def test_exact_live_catalog_matches_verified_configuration(self):
  gate=json.loads((Path(__file__).resolve().parents[1]/"supabase/general-live-launch-gate.json").read_text())
  self.assertEqual(LIVE_IDS,{row["plan_id"]:(row["product_id"],row["price_id"]) for row in gate["live_prices"]})
  for key,bad in (("product_id","prod_legacy"),("price_id","price_sameAmountOtherProduct"),
      ("quantity",2),("quantity",True),("content_bank","premium_private"),
      ("event_id","evt_"),("customer_id","cus_invalid!")):
   p=evidence();p[key]=bad
   self.assertFalse(check(p)["verified_paid_period"],key)
  p=evidence();p["product_id"],p["price_id"]=LIVE_IDS["general_premium_annual"]
  self.assertFalse(check(p)["verified_paid_period"])
 def test_other_subscription_suppression_does_not_match_missing_checkout(self):
  p=evidence()
  rev={"customer_id":p["customer_id"],"subscription_id":"sub_other123","reason":"refund"}
  self.assertTrue(check(p,[rev])["verified_paid_period"])
  rev["subscription_id"]=p["subscription_id"]
  self.assertFalse(check(p,[rev])["verified_paid_period"])
  rev["customer_id"]="cus_conflicting"
  self.assertFalse(check(p,[rev])["verified_paid_period"])
 def test_invoice_scope_and_unreadable_suppression_fail_closed(self):
  p=evidence()
  for rev in ({"customer_id":p["customer_id"],"invoice_id":p["invoice_id"],"reason":"refund"},
      {"customer_id":p["customer_id"],"reason":"refund"},
      {"customer_id":p["customer_id"],"subscription_id":"sub_","reason":"refund"},
      {"customer_id":p["customer_id"],"subscription_id":"sub_other123","reason":None},
      {"subscription_id":"sub_other123","reason":"refund"}):
   self.assertFalse(check(p,[rev])["verified_paid_period"])
 def test_three_day_duration_must_be_exact(self):
  p=evidence("general_pass_3d")
  p["period_end"]=NOW+timedelta(days=1)
  self.assertFalse(check(p,plan="general_pass_3d")["verified_paid_period"])
 def test_expired_and_bad_checkout(self):
  p=evidence("general_pass_3d");p["period_end"]=NOW-timedelta(seconds=1)
  self.assertFalse(check(p,plan="general_pass_3d")["verified_paid_period"])
  p=evidence("general_pass_3d");p["checkout_payment_status"]="unpaid"
  self.assertFalse(check(p,plan="general_pass_3d")["verified_paid_period"])
  p=evidence("general_pass_3d");p["period_end"]=NOW+timedelta(days=4)
  self.assertFalse(check(p,plan="general_pass_3d")["verified_paid_period"])
 def test_malformed_ledger_is_not_a_bypass(self):
  p=evidence()
  for value in (None,"none",[None],{"status":"ok"}):
   self.assertFalse(examine(user_id="user-a",plan_id="general_premium_monthly",proof=p,suppressions=value,now=NOW)["verified_paid_period"])
if __name__=="__main__":unittest.main()
