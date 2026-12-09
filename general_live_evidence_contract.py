"""Offline contract for reconciling ordinary Premium LIVE proof.

This module is never an entitlement service. It refuses checkout-only claims,
requires verified provider evidence, and has no database/network permissions.
Use it for regression tests before implementing a protected production worker.
"""
from __future__ import annotations
from datetime import datetime,timedelta,timezone
import re
from typing import Mapping,Sequence

PRICES={
 "general_pass_3d":("one_time",299,None),
 "general_premium_monthly":("subscription",999,"month"),
 "general_premium_annual":("subscription",7999,"year"),
}
# Exact independently verified ordinary Live IDs, not inferred from a price amount.
LIVE_IDS={
 "general_pass_3d":("prod_VmIBZ66BrEcaJe","price_1Ukjbl6Y3OnFo1tHua6zVpMY"),
 "general_premium_monthly":("prod_VmIBKMsCRI59Iw","price_1Ukjbn6Y3OnFo1tHtILgD77t"),
 "general_premium_annual":("prod_VmICF9hA8gtdYN","price_1Ukjbp6Y3OnFo1tHLn93KS8w"),
}
def _id(value,prefix):
 return isinstance(value,str) and re.fullmatch(re.escape(prefix)+r"[A-Za-z0-9]+",value) is not None

def _suppression_clear(proof, rows):
 """Reject malformed/incomplete ledgers and never compare missing IDs as equal.
 A known suppression on the same paid object blocks regardless of event order.
 Recovery from failed renewals/disputes requires separate verified reconciliation.
 """
 scope={"subscription_id":"sub_","checkout_id":"cs_live_","invoice_id":"in_","event_id":"evt_"}
 for row in rows:
  if not isinstance(row,Mapping) or not _id(row.get("customer_id"),"cus_"):
   return False
  supplied={key:row[key] for key in scope if row.get(key) is not None}
  if not supplied or any(not _id(value,scope[key]) for key,value in supplied.items()):
   return False
  # An explicit object match with a different customer is inconsistent data.
  if any(proof.get(key) is not None and proof[key]==value for key,value in supplied.items()):
   return False
  # A malformed reason indicates a corrupt/unreadable ledger, not an absence of suppression.
  if not isinstance(row.get("reason"),str) or not row["reason"].strip():
   return False
 return True
def _time(v):
 if not isinstance(v,datetime) or v.tzinfo is None:return None
 try:return v.astimezone(timezone.utc)
 except (ValueError,TypeError,OverflowError):return None

def examine(*,user_id,plan_id,proof,suppressions,now):
 """Return a non-authorizing evidence assessment, never a customer access token."""
 result={"verified_paid_period":False,"access_granted":False,
         "adult_access":False,"source":"offline_live_contract_not_authorization"}
 now=_time(now)
 if not now or not isinstance(user_id,str) or not user_id.strip() or not isinstance(plan_id,str) or plan_id not in PRICES:
  return result
 if not isinstance(proof,Mapping) or not isinstance(suppressions,Sequence) or isinstance(suppressions,(str,bytes)):
  return result
 expected_mode,expected_minor,expected_interval=PRICES[plan_id]
 expected_product,expected_price=LIVE_IDS[plan_id]
 if (proof.get("verified_stripe_api") is not True or
     proof.get("verified_event_signature") is not True or
     proof.get("livemode") is not True or
     proof.get("account")!="acct_1Ujciy6Y3OnFo1tH" or
     proof.get("owner_user_id")!=user_id or
     proof.get("plan_id")!=plan_id or
     proof.get("price_active") is not True or
     proof.get("product_id")!=expected_product or
     proof.get("price_id")!=expected_price or
     type(proof.get("quantity")) is not int or proof["quantity"]!=1 or
     proof.get("content_bank")!="general_content" or
     proof.get("currency")!="aud" or
     type(proof.get("amount_minor")) is not int or
     proof.get("amount_minor")!=expected_minor or
     proof.get("billing")!=expected_mode or
     proof.get("interval")!=expected_interval or
     proof.get("status")!="paid" or
     proof.get("adult_access") is not False or
     not _id(proof.get("event_id"),"evt_") or
     not _id(proof.get("customer_id"),"cus_")):
  return result
 start,end=_time(proof.get("period_start")),_time(proof.get("period_end"))
 if not start or not end or not start<=now<end:return result
 if expected_mode=="subscription":
  if (not _id(proof.get("subscription_id"),"sub_") or
      not _id(proof.get("invoice_id"),"in_") or
      proof.get("subscription_status")!="active" or
      proof.get("invoice_status")!="paid"):
   return result
 else:
  if (not _id(proof.get("checkout_id"),"cs_live_") or
      proof.get("checkout_payment_status")!="paid" or
      end-start!=timedelta(days=3)):
   return result
 # A missing/failed suppression-ledger read never indicates absence of revocation.
 if not proof.get("suppression_ledger_complete") is True:return result
 if not _suppression_clear(proof,suppressions):return result
 result["verified_paid_period"]=True
 return result
