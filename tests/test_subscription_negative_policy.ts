import {strictEqual as eq} from "node:assert/strict";
import {verifySubscriptionNegative,type SubscriptionNegativeEvidence} from "../supabase/functions/general-billing-test-webhook/subscription-negative-policy.ts";
const user="a8b0d264-dad3-47d6-a84b-a91e9a3e1e91";
const baseline:SubscriptionNegativeEvidence={
 eventId:"evt_QaDisputeTest20261210",eventType:"charge.refunded",eventLive:false,
 chargeId:"ch_QaPaid20261210",chargeLive:false,chargePaid:true,chargeStatus:"succeeded",
 chargeAmount:999,chargeCurrency:"aud",chargeRefundedAmount:100,chargeDisputed:false,
 chargeIntent:"pi_QaPaid20261210",chargeCustomer:"cus_QaLinked20261210",
 intentId:"pi_QaPaid20261210",intentLive:false,intentStatus:"succeeded",
 intentAmount:999,intentCustomer:"cus_QaLinked20261210",intentCharge:"ch_QaPaid20261210",
 invoiceId:"in_QaPaid20261210",invoiceLive:false,invoiceStatus:"paid",
 invoiceAmountPaid:999,invoiceCurrency:"aud",invoiceCustomer:"cus_QaLinked20261210",
 invoiceSubscription:"sub_QaLinked20261210",invoicePaymentStatus:"paid",
 subscriptionId:"sub_QaLinked20261210",subscriptionLive:false,
 subscriptionCustomer:"cus_QaLinked20261210",subscriptionPrice:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",
 subscriptionProduct:"prod_Vlu48jLEtwEKfp",subscriptionQuantity:1,
 subscriptionMetadata:{viralquiz_plan_id:"general_premium_monthly",viralquiz_scope:"general_audience_only",adult_access:"false",viralquiz_user_id:user},
 customerId:"cus_QaLinked20261210",customerLive:false,
 customerMetadata:{viralquiz_scope:"general_audience_only",environment:"test",adult_access:"false",viralquiz_user_id:user},
 boundUserId:user,priorVerifiedInvoice:true
};
Deno.test("refund verifies exact paid invoice and original owner",()=>eq(verifySubscriptionNegative(baseline).ok,true));
Deno.test("dispute requires independently verified flag",()=>{
 eq(verifySubscriptionNegative({...baseline,eventType:"charge.dispute.created"}).ok,false);
 eq(verifySubscriptionNegative({...baseline,eventType:"charge.dispute.created",chargeDisputed:true}).ok,true);
});
Deno.test("partial refund is still a negative event",()=>eq(verifySubscriptionNegative({...baseline,chargeRefundedAmount:1}).ok,true));
Deno.test("missing original verified invoice rejected",()=>eq(verifySubscriptionNegative({...baseline,priorVerifiedInvoice:false}).ok,false));
Deno.test("another account cannot claim payment",()=>eq(verifySubscriptionNegative({...baseline,boundUserId:"7a0a640a-2eeb-4205-9fbc-6935a953af5f"}).ok,false));
Deno.test("invoice and subscription must match",()=>eq(verifySubscriptionNegative({...baseline,invoiceSubscription:"sub_Other20261210"}).ok,false));
Deno.test("unpaid and mismatched charge refused",()=>eq(verifySubscriptionNegative({...baseline,chargePaid:false}).ok,false));
Deno.test("LIVE artifacts always refused",()=>eq(verifySubscriptionNegative({...baseline,eventLive:true}).ok,false));
Deno.test("annual requires annual price and amount",()=>{
 const x:SubscriptionNegativeEvidence={...baseline,chargeAmount:7999,intentAmount:7999,invoiceAmountPaid:7999,
 subscriptionPrice:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",subscriptionProduct:"prod_Vlu4V8z0z2f5Dm",
 subscriptionMetadata:{...baseline.subscriptionMetadata,viralquiz_plan_id:"general_premium_annual"}};
 eq(verifySubscriptionNegative(x).ok,true);
});
