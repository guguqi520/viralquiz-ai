import {evaluateLivePremiumRead} from "../supabase/functions/general-premium-content-read/live-access-policy.ts";

const USER="3c03a9ab-66a5-4d5f-b7af-431da79c8157";
const OTHER="a6b1e1c7-6713-4b9d-bf88-0f8ffc2de244";
const NOW=Date.parse("2026-12-10T00:00:00.000Z");
const START=NOW-60*60*1000;
const END=NOW+47*60*60*1000;
const PLANS={
 general_pass_3d:["prod_VmIBZ66BrEcaJe","price_1Ukjbl6Y3OnFo1tHua6zVpMY",299,"one_time","paid"],
 general_premium_monthly:["prod_VmIBKMsCRI59Iw","price_1Ukjbn6Y3OnFo1tHtILgD77t",999,"month","active"],
 general_premium_annual:["prod_VmICF9hA8gtdYN","price_1Ukjbp6Y3OnFo1tHLn93KS8w",7999,"year","active"],
} as const;
type Plan=keyof typeof PLANS;
function proof(plan:Plan="general_pass_3d"){
 const [productId,priceId,amountMinor,interval,paymentState]=PLANS[plan];
 return {
  authProvenance:"supabase_auth_user_verified" as const,
  verifiedUserId:USER,
  nowMs:NOW,
  release:{
   provenance:"private_release_control_db" as const,
   ordinaryContentEnabled:true,ordinaryBillingEnabled:true,
   adultEnabled:false,productionLaunchReviewed:true,
  },
  question:{
   provenance:"private_general_content_db" as const,
   questionId:"gq-original-00001",audience:"general",editorialStatus:"approved",
   isPublished:true,reviewedAt:START-60*60*1000,publishedAt:START,
  },
  membership:{
   provenance:"server_signed_stripe_live_and_private_ledger" as const,
   providerMode:"live",stripeAccount:"acct_1Ujciy6Y3OnFo1tH",
   ownerUserId:USER,verifiedCustomerOwner:true,ledgerOwnershipVerified:true,
   signedEventVerified:true,receiptId:"pi_synthetic12345",customerId:"cus_synthetic12345",
   planId:plan,productId,priceId,amountMinor,currency:"aud",interval,paymentState,
   periodStartMs:START,periodEndMs:plan==="general_pass_3d"?START+72*60*60*1000:END,
   refunded:false,disputed:false,suppressed:false,canceledOrExpired:false,
  },
 };
}
function assert(pass:boolean,message:string){if(!pass)throw Error(message);}
function denied(s:ReturnType<typeof evaluateLivePremiumRead>,reason?:string){
 assert(s.eligible===false,"must deny");
 assert(s.contentDelivered===false && s.entitlementGranted===false && s.adultAccess===false,
        "a pure simulation must never deliver content or grant an entitlement");
 if(reason)assert(s.reason===reason,"wrong reason "+s.reason+" vs "+reason);
}
Deno.test("all three genuine-looking LIVE plans are only eligible in the OFFLINE contract",()=>{
 for(const plan of Object.keys(PLANS) as Plan[]){
  const decision=evaluateLivePremiumRead(proof(plan));
  assert(decision.eligible===true,"expected offline eligible "+plan);
  assert(decision.contentDelivered===false && decision.entitlementGranted===false,
         "never deliver or grant live member access in offline contract");
 }
});
Deno.test("invalid or unverified auth never passes",()=>{
 for(const value of [undefined,null,"","person",0]){
  const s=proof();
  const input={...s,verifiedUserId:value};
  denied(evaluateLivePremiumRead(input as never),"unverified_principal");
 }
 const different=proof();
 different.verifiedUserId=OTHER;
 denied(evaluateLivePremiumRead(different),"live_payment_identity_unverified");
});
Deno.test("release controls must both be true, adult off and launch reviewed",()=>{
 for(const [key,bad] of [
  ["ordinaryContentEnabled",false],["ordinaryBillingEnabled",false],
  ["ordinaryContentEnabled","true"],["adultEnabled",true],
  ["productionLaunchReviewed",false],["provenance","browser"],
 ] as const){
  const s=proof();(s.release as Record<string,unknown>)[key]=bad;
  denied(evaluateLivePremiumRead(s as never),"release_not_verified");
 }
});
Deno.test("only approved published normal questions with real review times",()=>{
 for(const [key,value] of [
  ["editorialStatus","pending_review"],["isPublished",false],["audience","adult"],
  ["provenance","private_adult_content"],["reviewedAt",null],
  ["publishedAt",NOW+100],["questionId","adult-1"],
  ["reviewedAt",NOW+100],
 ] as const){
  const s=proof();(s.question as Record<string,unknown>)[key]=value;
  denied(evaluateLivePremiumRead(s as never),"question_not_reviewed_and_released");
 }
});
Deno.test("TEST receipt, fabricated customer and mismatched user fail",()=>{
 for(const [key,value] of [
  ["providerMode","test"],["provenance","browser_json"],
  ["stripeAccount","acct_other"],["ownerUserId",OTHER],
  ["verifiedCustomerOwner",false],["ledgerOwnershipVerified",false],
  ["signedEventVerified",false],["receiptId","forged"],["customerId","customer"],
 ] as const){
  const s=proof();(s.membership as Record<string,unknown>)[key]=value;
  denied(evaluateLivePremiumRead(s as never),"live_payment_identity_unverified");
 }
});
Deno.test("wrong price, plan, amount and payment status fail",()=>{
 for(const [key,value] of [
  ["planId","legacy_premium"],["productId","prod_old"],["priceId","price_fake"],
  ["amountMinor",0],["currency","usd"],["interval","year"],
  ["paymentState","canceled"],["paymentState","unpaid"],
 ] as const){
  const s=proof();(s.membership as Record<string,unknown>)[key]=value;
  denied(evaluateLivePremiumRead(s as never));
 }
});
Deno.test("refund, dispute, suppression and cancelled members fail immediately",()=>{
 for(const key of ["refunded","disputed","suppressed","canceledOrExpired"] as const){
  const s=proof();s.membership[key]=true;
  denied(evaluateLivePremiumRead(s),"payment_revoked_or_suppressed");
 }
});
Deno.test("expired, future, malformed and reversed periods fail",()=>{
 for(const [start,end] of [
  [START,NOW],[NOW+1,NOW+1000],[NOW-1,NOW-2],
  [null,NOW+100],[START,Infinity],[-1,NOW+100],
 ] as const){
  const s=proof();s.membership.periodStartMs=start as number;
  s.membership.periodEndMs=end as number;
  denied(evaluateLivePremiumRead(s),"inactive_payment_period");
 }
});
Deno.test("three-day access must cover exactly 72 elapsed hours",()=>{
 const s=proof();s.membership.periodEndMs=START+71*60*60*1000;
 denied(evaluateLivePremiumRead(s),"invalid_three_day_duration");
});
Deno.test("release of legacy adult and test receipts never becomes an ordinary grant",()=>{
 const s=proof("general_premium_monthly");
 s.release.adultEnabled=true;
 s.membership.providerMode="test";
 s.question.audience="adult";
 denied(evaluateLivePremiumRead(s));
});
