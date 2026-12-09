function assertEquals(actual:unknown,expected:unknown):void {
 if(!Object.is(actual,expected))throw Error("assertEquals failed: "+String(actual)+" !== "+String(expected));
}
import {evaluateGeneralPremiumRead} from "../supabase/design/general-premium-read-policy.ts";

const user="3c03a9ab-66a5-4d5f-b7af-431da79c8157";
const now=Date.parse("2026-12-09T00:00:00Z");
const validPreview={
 environment:"stripe_test",billing_test_candidate:true,
 plan_id:"general_premium_annual",expires_at:"2027-12-08T15:35:34+00:00",
 membership_access_allowed:false,adult_access_allowed:false,
 release_enabled:false,paid_receipt_source:"private_verified_test_ledger_only",
};
const complete=()=>({
 verifiedUserId:user,requestedUserId:user,verifiedBillingSubjectId:user,
 ordinaryBillingPreview:validPreview,
 contentBank:"general_content",questionAudience:"general",
 questionEditorialStatus:"approved",questionPublished:true,
 generalReleaseEnabled:true,generalContentReleaseEnabled:true,
 separateOrdinaryAuthorizationApproved:true,nowMs:now,
});
const assertNeverGrants=(value:ReturnType<typeof evaluateGeneralPremiumRead>)=>{
 assertEquals(value.canRead,false);
 assertEquals(value.contentDelivered,false);
 assertEquals(value.adultAccess,false);
 assertEquals(value.entitlementGranted,false);
 assertEquals(value.mode,"design_only");
};
Deno.test("even all preconditions cannot grant a TEST billing candidate real Premium",()=>{
 const out=evaluateGeneralPremiumRead(complete());
 assertEquals(out.prerequisitesSatisfied,true);
 assertNeverGrants(out);
});
Deno.test("all absent, malformed and cross-user identities deny",()=>{
 for(const update of [
  {verifiedUserId:null},{verifiedUserId:"attacker"},{requestedUserId:"different"},
  {requestedUserId:"0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244"},
 ]){
  const out=evaluateGeneralPremiumRead({...complete(),...update});
  assertEquals(out.prerequisitesSatisfied,false);assertNeverGrants(out);
 }
});
Deno.test("only general content with independent editorial approval can pass preflight",()=>{
 for(const update of [
  {contentBank:"premium_private"},{contentBank:"adult"},
  {questionAudience:"adult"},{questionEditorialStatus:"pending_review"},
  {questionEditorialStatus:"rejected"},{questionPublished:false},
 ]){
  const out=evaluateGeneralPremiumRead({...complete(),...update});
  assertEquals(out.prerequisitesSatisfied,false);assertNeverGrants(out);
 }
});
Deno.test("expired, cancelled, forged or wrong-release receipts fail closed",()=>{
 for(const preview of [
  null,{...validPreview,billing_test_candidate:false,plan_id:null,expires_at:null},
  {...validPreview,expires_at:"2026-12-08T00:00:00Z"},
  {...validPreview,adult_access_allowed:true},
  {...validPreview,release_enabled:true},
  {...validPreview,paid_receipt_source:"browser"},
 ]){
  const out=evaluateGeneralPremiumRead({...complete(),ordinaryBillingPreview:preview});
  assertEquals(out.prerequisitesSatisfied,false);assertNeverGrants(out);
 }
});
Deno.test("all three release and authorization reviews must be affirmative",()=>{
 for(const field of ["generalReleaseEnabled","generalContentReleaseEnabled",
                     "separateOrdinaryAuthorizationApproved"] as const){
  for(const value of [false,null,"true",undefined]){
   const out=evaluateGeneralPremiumRead({...complete(),[field]:value});
   assertEquals(out.prerequisitesSatisfied,false);assertNeverGrants(out);
  }
 }
});
Deno.test("three-day, monthly and annual receipts are billing-only, not content access",()=>{
 for(const id of ["general_pass_3d","general_premium_monthly","general_premium_annual"]){
  const out=evaluateGeneralPremiumRead({...complete(),
   ordinaryBillingPreview:{...validPreview,plan_id:id}});
  assertEquals(out.prerequisitesSatisfied,true);
  assertNeverGrants(out);
 }
});

Deno.test("a valid annual preview for a different or missing ledger subject cannot pass preflight",()=>{
 for(const subject of [undefined,null,"",42,"0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244"]){
  const out=evaluateGeneralPremiumRead({...complete(),verifiedBillingSubjectId:subject});
  assertEquals(out.prerequisitesSatisfied,false);assertNeverGrants(out);
 }
 const out=evaluateGeneralPremiumRead({...complete(),verifiedBillingSubjectId:user.toUpperCase()});
 assertEquals(out.prerequisitesSatisfied,true);assertNeverGrants(out);
});
