"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const engine=require("../general-plan-lifecycle.js");
const source=JSON.parse(fs.readFileSync(path.join(__dirname,"../general-plans.json"),"utf8"));
const [pass,monthly,annual]=source.plans.map(p=>p.id);
assert.deepEqual([pass,monthly,annual],[
 "general_pass_3d","general_premium_monthly","general_premium_annual"
]);
for(const plan of source.plans){
 assert.equal(engine.AMOUNTS[plan.id],plan.amount_minor);
 assert.equal(plan.adult_access,false);
}
const quote=(current,target,extra={})=>engine.previewTransition(current,target,{
 status:current==="free"?"free":"active",...extra});
const blocked=q=>{
 assert.equal(q.checkoutEnabled,false);
 assert.equal(q.offerActive,false);
 assert.equal(q.discountGranted,false);
 assert.equal(q.subscriptionChanged,false);
 assert.equal(q.requiresVerifiedServerQuote,true);
 assert.equal(q.adultAccess,false);
 assert.equal(q.environment,"planning_only");
};
for(const target of [pass,monthly,annual]){
 const q=quote("free",target);
 assert.equal(q.allowed,true);
 blocked(q);
}
for(const target of [monthly,annual]){
 const q=quote(pass,target,{
  trialReceiptVerified:true,trialCreditAlreadyUsed:false,daysSincePurchase:2
 });
 assert.equal(q.illustrativeCreditMinor,299);
 assert.equal(q.illustrativeFirstChargeMinor,engine.AMOUNTS[target]-299);
 blocked(q);
 for(const extra of [
  {trialReceiptVerified:false},{trialCreditAlreadyUsed:true},
  {daysSincePurchase:8},{daysSincePurchase:-1},
  {daysSincePurchase:2.3},{daysSincePurchase:"2"},
  {status:"expired"},{refunded:true},{disputed:true},
  {paymentFailed:true},{suppressed:true}
 ]){
  const result=quote(pass,target,{trialReceiptVerified:true,
    trialCreditAlreadyUsed:false,daysSincePurchase:2,...extra});
  assert.equal(result.illustrativeCreditMinor,0);
  blocked(result);
 }
}
const anonymousPreview=engine.previewTransition(pass,annual,{status:"unknown"});
assert.equal(anonymousPreview.allowed,true);
assert.equal(anonymousPreview.action,"new_subscription");
assert.equal(anonymousPreview.illustrativeCreditMinor,0);
assert.equal(anonymousPreview.discountGranted,false);
blocked(anonymousPreview);
const yearToMonth=quote(annual,monthly);
assert.equal(yearToMonth.action,"schedule_change");
assert.equal(yearToMonth.timing,"period_end");
blocked(yearToMonth);
const monthToYear=quote(monthly,annual);
assert.equal(monthToYear.action,"change_subscription");
assert.equal(monthToYear.illustrativeFirstChargeMinor,null);
blocked(monthToYear);
assert.equal(quote(monthly,pass).allowed,false);
assert.equal(quote(annual,pass).allowed,false);
assert.equal(quote(monthly,"free").action,"manage_existing");
assert.equal(quote(annual,annual).action,"manage_existing");
for(const invalid of ["adult","premium_private",null,{},[]]){
 blocked(quote(invalid,annual));
 assert.equal(quote(invalid,annual).allowed,false);
}
// A canceled or expired recurring plan is never an active plan change.
for(const status of ["canceled","expired"]){
 for(const current of [monthly,annual]){
  for(const target of [monthly,annual]){
   const q=quote(current,target,{status});
   assert.equal(q.action,"review_then_new_subscription");
   assert.equal(q.reason,"new_checkout_after_reconciliation");
   assert.equal(q.illustrativeFirstChargeMinor,null);
   blocked(q);
  }
  const ended=quote(current,"free",{status});
  assert.equal(ended.action,"none");
  assert.equal(ended.reason,"subscription_already_ended");
  blocked(ended);
  assert.equal(quote(current,pass,{status}).allowed,false);
  const disputed=quote(current,annual,{status,disputed:true});
  assert.equal(disputed.allowed,false);
  blocked(disputed);
 }
}
// Unknown or inconsistent recurring status is not an active subscription.
for(const status of ["unknown","free"]){
 for(const current of [monthly,annual]){
  for(const target of ["free",pass,monthly,annual]){
   const q=quote(current,target,{status});
   assert.equal(q.allowed,false);
   assert.equal(q.reason,"verify_subscription_status");
   assert.equal(q.action,"none");
   assert.equal(q.illustrativeFirstChargeMinor,null);
   blocked(q);
  }
 }
}
for(const status of ["active","unknown","expired","canceled"]){
 const q=quote(pass,pass,{status});
 assert.equal(q.reason,"repeated_trial_not_automatic");
 assert.equal(q.action,"none");
 blocked(q);
}
const expectedSavings=999*12-7999;
assert.equal(engine.annualSavingMinor,expectedSavings);
assert.equal(quote("free",annual).annualSavingsPercent,33);
assert.equal(source.checkout_enabled,false);
assert.equal(source.production_billing_enabled,false);
assert.equal(source.adult_entitlements_included,false);
console.log("All membership lifecycle and illustrative upgrade quotes passed; no charges or entitlement grants.");
