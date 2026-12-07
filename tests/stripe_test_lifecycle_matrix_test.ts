// TEST-only lifecycle assertions. Never grants membership, unlocks lessons or calls Stripe.
import {assessTestBillingWithoutGrant,type TestEntitlementInput} from "../supabase/functions/stripe-premium-webhook/test-entitlement-policy.ts";
const now=1790000000;
const base:TestEntitlementInput={customerMatched:true,modeIsTest:true,priceMatches:true,stripeStatus:"active",periodEndSeconds:now+3600,nowSeconds:now,refundPending:false,disputePending:false,ageIndependentlyVerified:false,courseReleaseEnabled:false};
function assertState(label:string,patch:Partial<TestEntitlementInput>,eligible:boolean) {
 const actual=assessTestBillingWithoutGrant({...base,...patch});
 if(actual.billingCurrentlyEligible!==eligible)throw Error(label+": invalid test billing state");
 if(actual.mayGrantPremium!==false||actual.mayReleasePrivateAnswers!==false)throw Error(label+": TEST granted private access");
}
Deno.test("pending payment, successful payment, canceled, expired and recovery",()=>{
 for(const [label,patch,expected] of [
 ["incomplete",{stripeStatus:"incomplete"},false],
 ["active",{stripeStatus:"active"},true],
 ["canceled",{stripeStatus:"canceled"},false],
 ["expired",{periodEndSeconds:now-1},false],
 ["past due",{stripeStatus:"past_due"},false],
 ["unpaid",{stripeStatus:"unpaid"},false],
 ["recovered",{stripeStatus:"active",periodEndSeconds:now+7200},true]
 ] as const) assertState(label,patch,expected);
});
Deno.test("refund, dispute, cross-customer, wrong price, wrong mode deny",()=>{
 for(const [label,patch] of [
 ["refund",{refundPending:true}],
 ["dispute",{disputePending:true}],
 ["cross-account",{customerMatched:false}],
 ["wrong price",{priceMatches:false}],
 ["live mode",{modeIsTest:false}]
 ] as const)assertState(label,patch,false);
});
Deno.test("age and release flags never grant TEST premium",()=>{
 for(const ageIndependentlyVerified of [false,true])
  for(const courseReleaseEnabled of [false,true])
   assertState("age/release",{ageIndependentlyVerified,courseReleaseEnabled},true);
});
Deno.test("period expiry boundary and invalid timestamps",()=>{
 for(const periodEndSeconds of [null,-1,0,now,NaN,Infinity])
  assertState("expired/invalid",{periodEndSeconds},false);
 assertState("just expired",{nowSeconds:now+3600},false);
 assertState("one second left",{nowSeconds:now+3599},true);
});
