"""Read-only evidence audit of separately observed Stripe LIVE catalog.

Input is an operator/connector-observed snapshot, not a Stripe API call.
It is NEVER sufficient to authorize paid checkout or unlock membership.
No source of truth is inferred from configuration alone.
"""
from __future__ import annotations
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parent
ACCOUNT="acct_1Ujciy6Y3OnFo1tH"
WEBHOOK="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-live-webhook"
CATALOG={
 "general_pass_3d":("prod_VmIBZ66BrEcaJe","price_1Ukjbl6Y3OnFo1tHua6zVpMY",299,"one_time",None),
 "general_premium_monthly":("prod_VmIBKMsCRI59Iw","price_1Ukjbn6Y3OnFo1tHtILgD77t",999,"recurring","month"),
 "general_premium_annual":("prod_VmICF9hA8gtdYN","price_1Ukjbp6Y3OnFo1tHLn93KS8w",7999,"recurring","year"),
}
REQUIRED_EVENTS=frozenset({
 "customer.created","checkout.session.completed",
 "checkout.session.async_payment_succeeded","invoice.paid",
 "invoice.payment_failed","customer.subscription.deleted",
 "charge.refunded","charge.dispute.created"
})

def evaluate(observed:object,gate:object)->dict:
 errors=[]
 if not isinstance(observed,dict) or not isinstance(gate,dict):
  return {"decision":"BLOCKED","issues":["invalid_evidence"],"stripe_live_config_ready":False,
          "permission_to_charge":False,"public_access_granted":False}
 if observed.get("source")!="connected_stripe_read_only" or observed.get("environment")!="live":
  errors.append("unverified_observation_source")
 if observed.get("stripe_account_id")!=ACCOUNT or observed.get("livemode") is not True:
  errors.append("merchant_or_mode_mismatch")
 if gate.get("status")!="blocked" or gate.get("launch_approved") is not False:
  errors.append("launch_gate_not_closed")
 for key in ("live_checkout_enabled","live_webhook_enabled","live_entitlement_enabled"):
  if gate.get(key) is not False:errors.append("unexpected_launch_switch_"+key)
 prices=observed.get("prices")
 if not isinstance(prices,list) or len(prices)!=3:
  errors.append("wrong_live_price_count")
 else:
  seen=set()
  for p in prices:
   if not isinstance(p,dict):
    errors.append("malformed_price");continue
   plan=p.get("plan_id")
   if not isinstance(plan,str) or plan not in CATALOG or plan in seen:
    errors.append("unknown_or_duplicate_plan");continue
   seen.add(plan)
   product,id,amount,kind,interval=CATALOG[plan]
   if (p.get("product_id"),p.get("price_id"),p.get("unit_amount"),
       p.get("type"),p.get("interval"))!=(product,id,amount,kind,interval):
    errors.append("live_price_identity_or_amount_mismatch_"+plan)
   if p.get("currency")!="aud" or p.get("livemode") is not True:
    errors.append("live_price_currency_or_mode_mismatch_"+plan)
   if p.get("active") is not True:
    errors.append("live_price_inactive_"+plan)
   if p.get("tax_behavior")=="unspecified":
    errors.append("live_tax_behavior_requires_review_"+plan)
   elif p.get("tax_behavior") not in ("inclusive","exclusive"):
    errors.append("live_tax_behavior_unknown_"+plan)
  if seen!=set(CATALOG):errors.append("missing_live_plan")
 webhook=observed.get("webhook")
 if not isinstance(webhook,dict):
  errors.append("missing_webhook")
 else:
  if webhook.get("url")!=WEBHOOK or webhook.get("livemode") is not True:
   errors.append("webhook_identity_or_mode_mismatch")
  if webhook.get("status")!="enabled":
   errors.append("live_webhook_disabled")
  events=webhook.get("enabled_events")
  if not isinstance(events,list) or any(not isinstance(e,str) for e in events):
   errors.append("invalid_webhook_events")
  elif "*" not in events and not REQUIRED_EVENTS.issubset(set(events)):
   errors.append("missing_required_webhook_events")
 # Provider configuration alone does not verify signed delivery, fulfillment
 # or LIVE refund/revocation. Never mark launch ready from this audit.
 return {
  "decision":"BLOCKED",
  "source":"read_only_observed_stripe_snapshot",
  "stripe_live_config_ready":len(errors)==0,
  "observed_on":observed.get("observed_on"),
  "issues":sorted(set(errors)),
  "unverified_separate_requirements":[
   "independent_signed_live_webhook_delivery",
   "real_paid_membership_fulfillment",
   "refund_expiration_and_failed_renewal_end_to_end",
   "operator_tax_and_consumer_terms_review",
   "separate_explicit_live_launch_authorization"
  ],
  "permission_to_charge":False,
  "public_access_granted":False,
  "live_checkout_enabled":False
 }

def local_report(root:Path=ROOT)->dict:
 return evaluate(
  json.loads((root/"supabase/general-live-provider-observation.json").read_text()),
  json.loads((root/"supabase/general-live-launch-gate.json").read_text()),
 )

if __name__=="__main__":
 print(json.dumps(local_report(),indent=2,ensure_ascii=False))
