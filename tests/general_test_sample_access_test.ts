import {decideSandboxSample as decide}
 from "../supabase/functions/general-billing-test-sample/policy.ts";
const now=Date.parse("2026-12-08T15:30:00Z");
const approved={environment:"stripe_test",billing_test_candidate:true,
 plan_id:"general_premium_annual",expires_at:"2027-12-08T15:30:00Z",
 membership_access_allowed:false,adult_access_allowed:false,
 release_enabled:false,paid_receipt_source:"private_verified_test_ledger_only"};
const cancelled={...approved,billing_test_candidate:false,plan_id:null,expires_at:null};
const assert=(v:unknown,m:string)=>{if(!v)throw Error(m)};
const allow={featureEnabled:true,allowedUser:true};
Deno.test("active verified annual permits only all-age Sandbox sample",()=>{
 const x=decide(approved,now,allow);
 assert(x.sampleAvailable&&x.planId==="general_premium_annual","annual test sample");
 assert(!x.entitlementGranted&&!x.adultAccess,"privilege isolation");
});
Deno.test("cancelled monthly test member remains denied",()=>{
 const x=decide(cancelled,now,allow);
 assert(!x.sampleAvailable&&!x.entitlementGranted&&!x.adultAccess,"cancel denial");
});
Deno.test("gate remains locked without both explicit server controls",()=>{
 for(const opts of [{featureEnabled:false,allowedUser:true},
                    {featureEnabled:true,allowedUser:false},
                    {featureEnabled:false,allowedUser:false}]){
  assert(!decide(approved,now,opts).sampleAvailable,"flag or allowlist bypass");
 }
});
Deno.test("expired, LIVE, adult or forged payment previews never grant sample",()=>{
 for(const patch of [
  {environment:"live"},{billing_test_candidate:false,plan_id:null,expires_at:null},
  {adult_access_allowed:true},{membership_access_allowed:true},
  {release_enabled:true},{paid_receipt_source:"client_redirect"},
  {plan_id:"adult"},{expires_at:"2026-12-01T00:00:00Z"},
  {expires_at:null},{billing_test_candidate:"true"},
 ]){
  const x=decide({...approved,...patch},now,allow);
  assert(!x.sampleAvailable&&!x.entitlementGranted&&!x.adultAccess,
     "malformed preview "+JSON.stringify(patch));
 }
});
Deno.test("three-day and monthly verified TEST plan can use only sample when approved",()=>{
 for(const plan_id of ["general_pass_3d","general_premium_monthly"]){
  const x=decide({...approved,plan_id},now,allow);
  assert(x.sampleAvailable&&x.planId===plan_id&&!x.entitlementGranted&&!x.adultAccess,plan_id);
 }
});
