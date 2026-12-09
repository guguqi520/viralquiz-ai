/* ViralQuiz ordinary Premium lifecycle and pricing previews.
 * Pure, offline, public planning calculator. NEVER a Stripe quote, entitlement,
 * redeemable coupon, invoice, age check or authorization to charge.
 */
(function(root){
"use strict";
const AMOUNTS=Object.freeze({
  free:0,general_pass_3d:299,general_premium_monthly:999,
  general_premium_annual:7999
});
const PLANS=new Set(Object.keys(AMOUNTS));
const monthlyAnnual=12*AMOUNTS.general_premium_monthly;
const annualSaving=monthlyAnnual-AMOUNTS.general_premium_annual;
const safeResult=(reason)=>({
  allowed:false,reason,action:"none",timing:"none",
  currentAmountMinor:null,targetAmountMinor:null,
  illustrativeCreditMinor:0,illustrativeFirstChargeMinor:null,
  annualSavingMinor:annualSaving,annualSavingsPercent:Math.round(annualSaving/monthlyAnnual*100),
  environment:"planning_only",checkoutEnabled:false,
  offerActive:false,discountGranted:false,subscriptionChanged:false,
  requiresVerifiedServerQuote:true,adultAccess:false
});
function previewTransition(current,target,opts){
  if(typeof current!=="string"||typeof target!=="string"||
     !PLANS.has(current)||!PLANS.has(target))return safeResult("invalid_plan");
  if(!opts||typeof opts!=="object"||Array.isArray(opts))
    return safeResult("invalid_options");
  const status=typeof opts.status==="string"?opts.status:"unknown";
  if(!new Set(["free","active","expired","canceled","unknown"]).has(status))
    return safeResult("invalid_status");
  if(opts.refunded===true||opts.disputed===true||
     opts.paymentFailed===true||opts.suppressed===true)
    return safeResult("billing_exception_requires_review");
  // Ended recurring plans cannot be changed or scheduled as if they were live.
  // Reconciliation is required even when the customer chooses the same plan.
  const recurring=new Set(["general_premium_monthly","general_premium_annual"]);
  if(recurring.has(current)&&(status==="expired"||status==="canceled")){
    if(target==="free")return safeResult("subscription_already_ended");
    if(recurring.has(target))return {...safeResult("new_checkout_after_reconciliation"),
      allowed:true,action:"review_then_new_subscription",timing:"customer_selects",
      currentAmountMinor:AMOUNTS[current],targetAmountMinor:AMOUNTS[target]};
  }
  // Unknown recurring status must not be presented as an active change.
  if(recurring.has(current)&&status!=="active")
    return safeResult("verify_subscription_status");
  if(current==="general_pass_3d"&&target==="general_pass_3d")
    return safeResult("repeated_trial_not_automatic");
  if(current===target)return {...safeResult("same_plan"),action:"manage_existing"};
  if(target==="free")return {...safeResult("cancel_or_expire"),action:"manage_existing",
     timing:"existing_period_respected"};
  if(current==="general_premium_annual"&&target==="general_premium_monthly"){
    return {...safeResult("annual_to_monthly_at_renewal"),allowed:true,
      action:"schedule_change",timing:"period_end",
      currentAmountMinor:AMOUNTS[current],targetAmountMinor:AMOUNTS[target],
      illustrativeFirstChargeMinor:AMOUNTS[target]};
  }
  if(current==="general_premium_monthly"&&target==="general_pass_3d"||
     current==="general_premium_annual"&&target==="general_pass_3d")
    return safeResult("cannot_convert_subscription_to_one_time_pass");
  if(current==="general_premium_monthly"&&target==="general_premium_annual"){
    return {...safeResult("monthly_to_annual_customer_confirmed"),allowed:true,
      action:"change_subscription",timing:"customer_selects",
      currentAmountMinor:AMOUNTS[current],targetAmountMinor:AMOUNTS[target],
      // Stripe calculates any proration, do NOT state a payable amount.
      illustrativeFirstChargeMinor:null};
  }
  if((current==="free"||current==="general_pass_3d") &&
     (target==="general_premium_monthly"||target==="general_premium_annual")){
    const eligibleForIllustration=current==="general_pass_3d"&&
      opts.trialReceiptVerified===true &&
      opts.trialCreditAlreadyUsed===false &&
      Number.isSafeInteger(opts.daysSincePurchase) &&
      opts.daysSincePurchase>=0&&opts.daysSincePurchase<=7&&
      status==="active";
    const credit=eligibleForIllustration?299:0;
    return {...safeResult("new_subscription_requires_customer_checkout"),allowed:true,
      action:"new_subscription",timing:"after_explicit_opt_in",
      currentAmountMinor:AMOUNTS[current],targetAmountMinor:AMOUNTS[target],
      illustrativeCreditMinor:credit,
      illustrativeFirstChargeMinor:AMOUNTS[target]-credit};
  }
  if(current==="free"&&target==="general_pass_3d"){
    return {...safeResult("one_time_pass_requires_checkout"),allowed:true,
      action:"one_time_purchase",timing:"after_explicit_opt_in",
      currentAmountMinor:0,targetAmountMinor:299,
      illustrativeFirstChargeMinor:299};
  }
  if(status==="expired"||status==="canceled"){
    return {...safeResult("new_checkout_after_reconciliation"),allowed:true,
      action:"review_then_new_subscription",timing:"customer_selects",
      currentAmountMinor:AMOUNTS[current],targetAmountMinor:AMOUNTS[target]};
  }
  return safeResult("unsupported_transition");
}
const exportObject=Object.freeze({previewTransition,AMOUNTS,
 monthlyEquivalentAnnualMinor:AMOUNTS.general_premium_annual/12,
 annualSavingMinor:annualSaving});
if(typeof module!=="undefined"&&module.exports)module.exports=exportObject;
else root.VQPlanPreview=exportObject;
})(typeof window!=="undefined"?window:{});
