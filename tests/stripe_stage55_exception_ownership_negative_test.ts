// Stage55: NEGATIVE real-event ownership simulation; no Stripe network or DB.
// A Stripe CLI-generated invoice is not automatically a ViralQuiz subscription.
// Correctly signed but unrelated TEST invoices MUST NOT receive a review write.
import { exerciseOfflineInvoiceException } from
  "../supabase/functions/stripe-premium-webhook/offline-invoice-exception-flow.ts";
import type { OfflineInvoiceDeps } from
  "../supabase/functions/stripe-premium-webhook/offline-invoice-exception-flow.ts";

function check(v:unknown,msg:string):asserts v {if(!v)throw Error(msg);}
const raw = JSON.stringify({
  id:"evt_S55Synthetic", type:"invoice.payment_failed",
  created:1790000000, livemode:false,
  data:{object:{id:"in_S55Synthetic",object:"invoice"}},
});
const fixtureEvent = JSON.parse(raw);
const price = "price_Stage55Synthetic";
function subscription(customer="cus_TrustedS55"){
  return {id:"sub_TrustedS55",livemode:false,customer,
    items:{data:[{price:{id:price,currency:"aud",unit_amount:999,
      recurring:{interval:"month",interval_count:1}}}]}};
}
function base(){
  let writes=0;
  const deps:OfflineInvoiceDeps={
    approvedTestPrice:price,
    verifySignedPayload:async(_raw,sig)=>{
      if(sig!=="synthetic-verified")throw Error("bad test signature");
      return fixtureEvent;
    },
    getFreshInvoice:async()=>({
      id:"in_S55Synthetic",livemode:false,billing_reason:"subscription_cycle",
      customer:"cus_TrustedS55",
      parent:{subscription_details:{subscription:"sub_TrustedS55"}},
    }),
    getFreshSubscription:async()=>subscription(),
    recordPendingReview:async()=>{writes++;return "recorded_pending_review";},
  };
  return {deps,writes:()=>writes};
}
Deno.test("invoice without subscription reference is never enqueued",async()=>{
 const a=base();
 a.deps.getFreshInvoice=async()=>({
   id:"in_S55Synthetic",livemode:false,customer:"cus_TrustedS55",
   parent:{subscription_details:{}},
 });
 const r=await exerciseOfflineInvoiceException(raw,"synthetic-verified",a.deps);
 check(r.status===503 && a.writes()===0,"orphan invoice accepted");
});
Deno.test("invoice linked to another Customer is rejected",async()=>{
 const a=base();
 a.deps.getFreshInvoice=async()=>({
   id:"in_S55Synthetic",livemode:false,customer:"cus_UnrelatedS55",
   parent:{subscription_details:{subscription:"sub_TrustedS55"}},
 });
 const r=await exerciseOfflineInvoiceException(raw,"synthetic-verified",a.deps);
 check(r.status===503 && a.writes()===0,"foreign invoice queued");
});
Deno.test("incomplete or conflicting subscription links are denied",async()=>{
 for(const fn of [
   () => ({id:"in_S55Synthetic",livemode:false,customer:"cus_TrustedS55",
      parent:{subscription_details:{subscription:"sub_UnrelatedS55"}}}),
   () => ({id:"in_S55Synthetic",livemode:false,customer:"cus_TrustedS55",
      parent:{subscription_details:{subscription:"sub_TrustedS55"}},
      subscription:"sub_UnrelatedS55"}),
 ]) {
   const a=base();
   a.deps.getFreshInvoice=async()=>fn();
   const r=await exerciseOfflineInvoiceException(raw,"synthetic-verified",a.deps);
   check(r.status===503 && a.writes()===0,"untrusted subscription queued");
 }
});
Deno.test("matching TEST invoice may be queued only pending review",async()=>{
 const a=base();
 const r=await exerciseOfflineInvoiceException(raw,"synthetic-verified",a.deps);
 check(r.status===200 && r.outcome==="recorded_pending_review" &&
    r.grantsAccess===false && a.writes()===1,"review-only contract failed");
});
