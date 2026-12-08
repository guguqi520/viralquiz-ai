import {safeTestEntitlementPreview as review} from
  "../supabase/functions/general-billing-test-access/policy.ts";
const now=Date.parse("2026-12-08T11:00:00.000Z");
const base={
  environment:"stripe_test",
  billing_test_candidate:true,
  plan_id:"general_pass_3d",
  expires_at:"2026-12-10T11:00:00.000Z",
  membership_access_allowed:false,
  adult_access_allowed:false,
  release_enabled:false,
  paid_receipt_source:"private_verified_test_ledger_only",
};
function check(ok:unknown,message:string){if(!ok)throw Error(message);}
Deno.test("valid three-day receipt is only a test billing candidate",()=>{
 const result=review(base,now);
 check(result.billingTestCandidate,"missing billing candidate");
 check(result.planId==="general_pass_3d","wrong plan");
 check(result.expiresAt===base.expires_at,"wrong expiration");
 check(result.entitlementGranted===false&&result.adultAccess===false,
       "test receipt must not unlock puzzles");
});
Deno.test("monthly and yearly preview remain non-authorizing",()=>{
 for(const plan of ["general_premium_monthly","general_premium_annual"]){
   const result=review({...base,plan_id:plan},now);
   check(result.billingTestCandidate&&result.planId===plan,"wrong plan");
   check(!result.entitlementGranted&&!result.adultAccess,"access bypass");
 }
});
Deno.test("expired, past-due and invalid expiry fails closed",()=>{
 for(const expiresAt of [
   "2026-12-08T10:59:59.999Z",
   "2026-12-08T11:00:00.000Z",
   "not-a-date",
   null,
   "2026-12-07T00:00:00Z",
 ]){
   const result=review({...base,expires_at:expiresAt},now);
   check(!result.billingTestCandidate&&!result.entitlementGranted,
         "expired invoice incorrectly active: "+expiresAt);
 }
});
Deno.test("cancellation refund or duplicate fail-closed preview cannot confer access",()=>{
 const suppressed={...base,billing_test_candidate:false,plan_id:null,
   expires_at:null};
 const result=review(suppressed,now);
 check(!result.billingTestCandidate&&result.planId===null,"not suppressed");
 check(!result.adultAccess&&!result.entitlementGranted,"suppression bypass");
});
Deno.test("any live, adult, released, unknown source or manipulated payload is blocked",()=>{
 for(const patch of [
   {environment:"live"},
   {adult_access_allowed:true},
   {membership_access_allowed:true},
   {release_enabled:true},
   {paid_receipt_source:"browser_return_url"},
   {plan_id:"legacy_adult"},
   {plan_id:"general_free"},
   {billing_test_candidate:"true"},
   {expires_at:42},
   {expires_at:undefined},
 ]){
   const result=review({...base,...patch},now);
   check(result.billingTestCandidate===false&&result.entitlementGranted===false&&
      result.adultAccess===false,"forged state: "+JSON.stringify(patch));
 }
});
Deno.test("invalid objects or fake time do not confer access",()=>{
 for(const raw of [null,false,undefined,[],{},true,"paid"]){
   const result=review(raw,now);
   check(!result.billingTestCandidate&&!result.entitlementGranted,"bad raw");
 }
 for(const time of [NaN,Infinity,-Infinity,1.2]){
   check(!review(base,time).billingTestCandidate,"bad clock");
 }
});

Deno.test("ambiguous or impossible future expiry is not billing evidence",()=>{
 for(const expires_at of [
   "2027-12-10",
   "2027-12-10T11:00:00",
   "2027-02-29T11:00:00Z",
   "2027-04-31T11:00:00+00:00",
   "2027-12-10T24:00:00Z",
 ]){
   check(!review({...base,expires_at},now).billingTestCandidate,
         "invalid expiry accepted: "+expires_at);
 }
});
Deno.test("valid explicit offsets and Postgres fractional seconds remain supported",()=>{
 for(const expires_at of [
   "2026-12-10T19:00:00+08:00",
   "2026-12-10T11:00:00.123456+00:00",
   "2028-02-29T11:00:00Z",
 ]){
   check(review({...base,expires_at},now).billingTestCandidate,
         "valid expiry denied: "+expires_at);
 }
});
