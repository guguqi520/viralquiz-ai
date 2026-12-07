// TEST-only policy matrix. No payments, network, keys, database or grants.
import {assessTestBillingWithoutGrant, type TestEntitlementInput}
  from "../supabase/functions/stripe-premium-webhook/test-entitlement-policy.ts";
function ensure(ok:unknown,msg:string):asserts ok {if(!ok)throw Error(msg);}
const now=1790000000;
const active:TestEntitlementInput={
  customerMatched:true, modeIsTest:true,priceMatches:true,
  stripeStatus:"active",periodEndSeconds:now+3600,nowSeconds:now,
  refundPending:false,disputePending:false,
  ageIndependentlyVerified:false,courseReleaseEnabled:false,
};
Deno.test("active TEST billing can be recognized but never grants Premium",()=>{
  for(const age of [false,true]) for(const release of [false,true]) {
    const r=assessTestBillingWithoutGrant({...active,
      ageIndependentlyVerified:age,courseReleaseEnabled:release});
    ensure(r.billingCurrentlyEligible,"valid test billing not recognized");
    ensure(r.mayGrantPremium===false && r.mayReleasePrivateAnswers===false,
      "A TEST subscription granted private content");
  }
});
Deno.test("all nonactive statuses deny TEST billing eligibility",()=>{
  for(const status of ["canceled","past_due","unpaid","incomplete",
    "incomplete_expired","trialing","paused"] as const) {
    const r=assessTestBillingWithoutGrant({...active,stripeStatus:status});
    ensure(!r.billingCurrentlyEligible && !r.mayGrantPremium,
      status+" incorrectly accepted");
  }
});
Deno.test("expired and invalid periods deny",()=>{
  for(const periodEndSeconds of [null,0,now,now-1,NaN,Infinity,now+0.5]) {
    const r=assessTestBillingWithoutGrant({...active,periodEndSeconds});
    ensure(!r.billingCurrentlyEligible,"expired/invalid period accepted");
  }
});
Deno.test("untrusted mode/price/customer and incidents always deny",()=>{
  const cases=[
    {customerMatched:false},{priceMatches:false},{modeIsTest:false},
    {refundPending:true},{disputePending:true},
  ];
  for(const extra of cases) {
    const r=assessTestBillingWithoutGrant({...active,...extra});
    ensure(!r.billingCurrentlyEligible && !r.mayGrantPremium &&
      !r.mayReleasePrivateAnswers,"unsafe status accepted");
  }
});
