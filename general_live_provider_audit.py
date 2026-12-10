"""Read-only evidence audit of separately observed Stripe LIVE catalog.

Input is an operator/connector-observed snapshot, not a Stripe API call.
It is NEVER sufficient to authorize paid checkout or unlock membership.
No source of truth is inferred from configuration alone.
"""
from __future__ import annotations
import json
from pathlib import Path
from general_live_merchant_preflight import evaluate_account_capabilities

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
PRODUCT_TAX_CODE="txcd_10000000"
# Exact observed provider preview results, not a tax calculator or global rate.
PREVIEW_TOTALS={
 ("AU","general_pass_3d"):(299,272,27,"standard_rated"),
 ("AU","general_premium_monthly"):(999,908,91,"standard_rated"),
 ("AU","general_premium_annual"):(7999,7272,727,"standard_rated"),
 ("NZ","general_pass_3d"):(299,299,0,"not_collecting"),
}

def _tax_evidence_errors(observed:dict)->list[str]:
 errors=[]
 operator=observed.get("operator_tax_confirmation")
 if not isinstance(operator,dict) or not (
  operator.get("legal_entity")=="ROLY-POLIES PTY LTD"
  and operator.get("abn")=="63619779378"
  and operator.get("gst_registered") is True
  and operator.get("gst_registered_since")=="2021-02-01"
  and operator.get("advertised_prices_final") is True
  and operator.get("customer_price_behavior")=="inclusive"
  and operator.get("source")=="explicit_operator_confirmation_and_official_abr"
 ):
  errors.append("confirmed_company_gst_evidence_missing")
 prices=observed.get("prices")
 if not isinstance(prices,list) or len(prices)!=3:
  errors.append("premium_product_tax_evidence_incomplete")
 for p in prices if isinstance(prices,list) else []:
  if not isinstance(p,dict):
   errors.append("premium_product_tax_evidence_incomplete");continue
  plan=p.get("plan_id")
  if not isinstance(plan,str):continue
  if p.get("tax_behavior")!="inclusive":
   errors.append("live_tax_behavior_not_inclusive_"+plan)
  if p.get("product_tax_code")!=PRODUCT_TAX_CODE:
   errors.append("live_product_tax_code_mismatch_"+plan)
 tax=observed.get("stripe_tax_observation")
 if not isinstance(tax,dict):return errors+["missing_stripe_tax_observation"]
 head_office=tax.get("head_office")
 if (tax.get("status")!="active" or tax.get("head_office_configured") is not True
     or not isinstance(head_office,dict) or head_office.get("country")!="AU"
     or tax.get("product_tax_code")!=PRODUCT_TAX_CODE):
  errors.append("stripe_tax_settings_mismatch")
 registrations=tax.get("registrations")
 if (not isinstance(registrations,list) or len(registrations)!=1
     or type(tax.get("registrations_count")) is not int
     or tax.get("registrations_count")!=1 or tax.get("registrations_has_more") is not False):
  errors.append("au_standard_tax_registration_unverified")
 else:
  registration=registrations[0]
  if not isinstance(registration,dict) or not (
   registration.get("id")=="taxreg_1Ul8At6Y3OnFo1tHIreoLxM6"
   and registration.get("country")=="AU"
   and registration.get("status")=="active"
   and registration.get("livemode") is True
   and registration.get("country_options")=={"au":{"type":"standard"}}
  ):
   errors.append("au_standard_tax_registration_unverified")
 preview=tax.get("invoice_preview_observation")
 if not isinstance(preview,dict) or not (
  preview.get("source")=="connected_stripe_live_invoice_preview"
  and preview.get("kind")=="sanitized_live_invoice_previews_no_invoice_or_payment_created"
  and preview.get("actual_invoice_created") is False
  and preview.get("actual_payment_created") is False
 ):
  return errors+["invoice_preview_source_unverified"]
 rows=preview.get("rows")
 if not isinstance(rows,list) or len(rows)!=len(PREVIEW_TOTALS):
  return errors+["invoice_preview_coverage_incomplete"]
 seen=set()
 for row in rows:
  if not isinstance(row,dict):
   errors.append("malformed_invoice_preview");continue
  country,plan=row.get("country"),row.get("plan_id")
  if not isinstance(country,str) or not isinstance(plan,str):
   errors.append("unknown_or_duplicate_invoice_preview");continue
  key=(country,plan)
  if key not in PREVIEW_TOTALS or key in seen:
   errors.append("unknown_or_duplicate_invoice_preview");continue
  seen.add(key)
  gross,net,tax_amount,reason=PREVIEW_TOTALS[key]
  product,price,*_=CATALOG[plan]
  expected={
   "gross_total_minor":gross,"invoice_subtotal_minor":gross,"net_total_minor":net,
   "tax_minor":tax_amount,"line_amount_minor":gross,"line_subtotal_minor":net,
   "line_tax_minor":tax_amount,"quantity":1,"discount_minor":0,"shipping_minor":0,
  }
  valid=(
   row.get("price_id")==price and row.get("product_id")==product
   and row.get("automatic_tax_enabled") is True
   and row.get("automatic_tax_status")=="complete"
   and row.get("automatic_tax_disabled_reason") is None
   and row.get("currency")=="aud" and row.get("tax_behavior")=="inclusive"
   and row.get("taxability_reason")==reason
   and all(type(row.get(k)) is int and row[k]==v for k,v in expected.items())
  )
  if not valid:errors.append("invoice_preview_mismatch_"+country+"_"+plan)
 if seen!=set(PREVIEW_TOTALS):errors.append("invoice_preview_coverage_incomplete")
 return errors

def evaluate(observed:object,gate:object)->dict:
 errors=[]
 if not isinstance(observed,dict) or not isinstance(gate,dict):
  return {"decision":"BLOCKED","issues":["invalid_evidence"],"stripe_live_config_ready":False,
          "catalog_and_webhook_config_verified":False,"stripe_tax_config_verified":False,
          "company_verification_complete":False,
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
   if p.get("active") is not True or p.get("product_active") is not True:
    errors.append("live_price_inactive_"+plan)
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
 catalog_and_webhook_ready=len(errors)==0
 tax_errors=_tax_evidence_errors(observed)
 errors.extend(tax_errors)
 merchant=evaluate_account_capabilities(observed,gate)
 errors.extend(merchant["blockers"])
 # A real nonbilling signed probe exists. Provider configuration and tax
 # previews still do not establish paid fulfillment or LIVE refund/revocation.
 return {
  "decision":"BLOCKED",
  "source":"read_only_observed_stripe_snapshot",
  "stripe_live_config_ready":len(errors)==0,
  "catalog_and_webhook_config_verified":catalog_and_webhook_ready,
  "stripe_tax_config_verified":len(tax_errors)==0,
  "company_verification_complete":merchant["company_verification_complete"],
  "observed_on":observed.get("observed_on"),
  "issues":sorted(set(errors)),
  "unverified_separate_requirements":[
   "paid_billing_webhook_delivery_and_fulfillment",
   "real_paid_membership_fulfillment",
   "refund_expiration_and_failed_renewal_end_to_end",
   "actual_live_payout_success",
   "production_release_acceptance_record"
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
