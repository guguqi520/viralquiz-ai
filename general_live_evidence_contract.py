"""Offline contract for reconciling ordinary Premium LIVE proof.

This module is never an entitlement service. It refuses checkout-only claims,
requires verified provider evidence, and has no database/network permissions.
Use it for regression tests before implementing a protected production worker.
"""
from __future__ import annotations
from datetime import datetime,timezone
from typing import Mapping,Sequence

PRICES={
 "general_pass_3d":("one_time",299,None),
 "general_premium_monthly":("subscription",999,"month"),
 "general_premium_annual":("subscription",7999,"year"),
}
DENY={"refund","dispute","cancellation","payment_failed","chargeback","expired"}
def _time(v):
 if not isinstance(v,datetime) or v.tzinfo is None:return None
 try:return v.astimezone(timezone.utc)
 except (ValueError,TypeError,OverflowError):return None

def examine(*,user_id,plan_id,proof,suppressions,now):
 """Return a non-authorizing evidence assessment, never a customer access token."""
 result={"verified_paid_period":False,"access_granted":False,
         "adult_access":False,"source":"offline_live_contract_not_authorization"}
 now=_time(now)
 if not now or not isinstance(user_id,str) or not user_id.strip() or plan_id not in PRICES:
  return result
 if not isinstance(proof,Mapping) or not isinstance(suppressions,Sequence) or isinstance(suppressions,(str,bytes)):
  return result
 expected_mode,expected_minor,expected_interval=PRICES[plan_id]
 if (proof.get("verified_stripe_api") is not True or
     proof.get("verified_event_signature") is not True or
     proof.get("livemode") is not True or
     proof.get("account")!="acct_1Ujciy6Y3OnFo1tH" or
     proof.get("owner_user_id")!=user_id or
     proof.get("plan_id")!=plan_id or
     proof.get("price_active") is not True or
     proof.get("currency")!="aud" or
     type(proof.get("amount_minor")) is not int or
     proof.get("amount_minor")!=expected_minor or
     proof.get("billing")!=expected_mode or
     proof.get("interval")!=expected_interval or
     proof.get("status")!="paid" or
     proof.get("adult_access") is not False or
     not isinstance(proof.get("event_id"),str) or
     not proof["event_id"].startswith("evt_") or
     not isinstance(proof.get("customer_id"),str) or
     not proof["customer_id"].startswith("cus_")):
  return result
 start,end=_time(proof.get("period_start")),_time(proof.get("period_end"))
 if not start or not end or not start<=now<end:return result
 if expected_mode=="subscription":
  if (not isinstance(proof.get("subscription_id"),str) or
      not proof["subscription_id"].startswith("sub_") or
      not isinstance(proof.get("invoice_id"),str) or
      not proof["invoice_id"].startswith("in_") or
      proof.get("subscription_status")!="active" or
      proof.get("invoice_status")!="paid"):
   return result
 else:
  if (not isinstance(proof.get("checkout_id"),str) or
      not proof["checkout_id"].startswith("cs_live_") or
      proof.get("checkout_payment_status")!="paid" or
      end-start>__import__("datetime").timedelta(days=3)):
   return result
 # A missing/failed suppression-ledger read never indicates absence of revocation.
 if not proof.get("suppression_ledger_complete") is True:return result
 for negative in suppressions:
  if not isinstance(negative,Mapping):return result
  # Never ignore an unknown suppression type for this paid object.
  if negative.get("customer_id")==proof["customer_id"] and (
       negative.get("subscription_id")==proof.get("subscription_id") or
       negative.get("checkout_id")==proof.get("checkout_id") or
       negative.get("event_id")==proof.get("event_id")):
   if negative.get("reason") in DENY or negative.get("reason") not in (None,""):
    return result
 result["verified_paid_period"]=True
 return result
