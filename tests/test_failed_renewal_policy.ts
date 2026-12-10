import {verifyFailedRenewal,type FailedRenewalEvidence} from "../supabase/functions/general-billing-test-webhook/failed-renewal-policy.ts";
import {strictEqual as assertEquals} from "node:assert/strict";
const base:FailedRenewalEvidence={
 eventId:"evt_QaVerified20261210",invoiceId:"in_QaFailed20261210",
 invoiceLive:false,invoiceStatus:"open",invoicePaid:false,
 reason:"subscription_cycle",collection:"charge_automatically",
 currency:"aud",amountDue:999,amountPaid:0,remaining:999,
 customerId:"cus_QaVerified20261210",subscriptionId:"sub_QaVerified20261210",
 subscriptionLive:false,subscriptionStatus:"past_due",
 subscriptionCustomer:"cus_QaVerified20261210",
 subscriptionMetadata:{viralquiz_plan_id:"general_premium_monthly",
  viralquiz_scope:"general_audience_only",adult_access:"false",
  viralquiz_user_id:"a8b0d264-dad3-47d6-a84b-a91e9a3e1e91"},
 itemPrice:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",
 itemProduct:"prod_Vlu48jLEtwEKfp",quantity:1,
 customerLive:false,customerDeleted:false,
 customerMetadata:{environment:"test",viralquiz_scope:"general_audience_only",
  adult_access:"false",viralquiz_user_id:"a8b0d264-dad3-47d6-a84b-a91e9a3e1e91"},
 verifiedUser:"a8b0d264-dad3-47d6-a84b-a91e9a3e1e91"
};
Deno.test("valid renewal failure verifies ownership without granting access",()=>{
 assertEquals(verifyFailedRenewal(base).ok,true);
});
Deno.test("late paid event must not become failed renewal",()=>{
 assertEquals(verifyFailedRenewal({...base,invoiceStatus:"paid",invoicePaid:true}).ok,false);
});
Deno.test("initial invoice failure cannot be labeled renewal",()=>{
 assertEquals(verifyFailedRenewal({...base,reason:"subscription_create"}).ok,false);
});
Deno.test("another customer's invoice is rejected",()=>{
 assertEquals(verifyFailedRenewal({...base,subscriptionCustomer:"cus_Other20261210"}).ok,false);
});
Deno.test("wrong plan and price are rejected",()=>{
 assertEquals(verifyFailedRenewal({...base,itemPrice:"price_Other"}).ok,false);
});
Deno.test("wrong user binding is rejected",()=>{
 assertEquals(verifyFailedRenewal({...base,verifiedUser:"1adce75b-cf59-43f2-85ee-4ea680ff7408"}).ok,false);
});
Deno.test("live event or invoice is rejected",()=>{
 assertEquals(verifyFailedRenewal({...base,invoiceLive:true}).ok,false);
});
Deno.test("invalid amount and partial settlement are rejected",()=>{
 assertEquals(verifyFailedRenewal({...base,amountPaid:100,remaining:899}).ok,false);
});
Deno.test("TEST annual renewal requires annual amount and price",()=>{
 const row={...base,amountDue:7999,remaining:7999,
  itemPrice:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",itemProduct:"prod_Vlu4V8z0z2f5Dm",
  subscriptionMetadata:{...base.subscriptionMetadata,viralquiz_plan_id:"general_premium_annual"}};
 assertEquals(verifyFailedRenewal(row).ok,true);
});
