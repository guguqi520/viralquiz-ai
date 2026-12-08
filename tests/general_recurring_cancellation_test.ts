import {recordVerifiedGeneralTestCancellation as reconcile,
  type TestCancellationSubscription,type TestCancellationCustomer,
  type CancellationStripeReads,type CancellationLedger,
} from "../supabase/functions/general-billing-test-webhook/recurring-cancellation-ingestion.ts";
const event={eventId:"evt_TESTCANCEL123",eventType:"customer.subscription.deleted",
  livemode:false,subscriptionId:"sub_TESTCANCEL123"};
const user="0ad0e1c7-6713-4b9d-bf88-0f8ffc2de244";
const customerId="cus_TESTCANCEL123";
const sub:TestCancellationSubscription={
 id:event.subscriptionId,livemode:false,status:"canceled",
 customerId,canceledAt:1796750000,cancelAtPeriodEnd:false,
 metadata:{viralquiz_user_id:user,viralquiz_scope:"general_audience_only",
   viralquiz_plan_id:"general_premium_monthly",adult_access:"false"},
 items:[{priceId:"price_1UkMGB6Y3OnFo1tHOvAEd9sB",
    productId:"prod_Vlu48jLEtwEKfp",quantity:1}],
};
const customer:TestCancellationCustomer={
 id:customerId,livemode:false,deleted:false,metadata:{
 environment:"test",viralquiz_user_id:user,
 viralquiz_scope:"general_audience_only",adult_access:"false",
 }};
type Changes={event?:Partial<typeof event>;account?:string;
  sub?:Partial<TestCancellationSubscription>;
  customer?:Partial<TestCancellationCustomer>;
  user?:string|null;record?:"recorded"|"already_recorded";fail?:string};
const assert=(x:unknown,msg:string)=>{if(!x)throw Error(msg)};
function fixture(changes:Changes={}){
 const calls={account:0,subscription:0,customer:0,bound:0,record:0};
 const fail=(where:string)=>{if(changes.fail===where)throw Error("unavailable")};
 const stripe:CancellationStripeReads={
  async accountId(){calls.account++;fail("account");return changes.account??"acct_1Ujciy6Y3OnFo1tH"},
  async subscription(){calls.subscription++;fail("subscription");return {...sub,...changes.sub}},
  async customer(){calls.customer++;fail("customer");return {...customer,...changes.customer}},
 };
 const ledger:CancellationLedger={
  async boundUser(){calls.bound++;fail("bound");return changes.user===undefined?user:changes.user},
  async record(){calls.record++;fail("record");return changes.record??"recorded"},
 };
 return {stripe,ledger,calls};
}
async function denied(changes:Changes,label:string){
 const f=fixture(changes);
 const r=await reconcile({...event,...changes.event},f.stripe,f.ledger);
 assert(r.status==="blocked"&&!r.acknowledge&&r.grantAccess===false&&
  r.adultAccess===false,label+" improperly acknowledged");
 assert(f.calls.record===0,label+" improperly wrote");
}
Deno.test("verified canceled TEST monthly is recorded but does not grant access",async()=>{
 const f=fixture();
 const r=await reconcile(event,f.stripe,f.ledger);
 assert(r.status==="recorded"&&r.acknowledge&&
   r.grantAccess===false&&r.adultAccess===false,"valid TEST cancellation");
 assert(f.calls.record===1&&f.calls.bound===1,"missing private proof");
});
Deno.test("verified duplicate event is idempotently acknowledged after DB confirmation",async()=>{
 const f=fixture({record:"already_recorded"});
 const r=await reconcile(event,f.stripe,f.ledger);
 assert(r.status==="already_recorded"&&r.acknowledge,"duplicate cancellation");
});
Deno.test("yearly TEST subscription uses its own approved price and no adult access",async()=>{
 const f=fixture({sub:{...sub,
 metadata:{...sub.metadata,viralquiz_plan_id:"general_premium_annual"},
 items:[{priceId:"price_1UkMGD6Y3OnFo1tHq0iZDVBn",
   productId:"prod_Vlu4V8z0z2f5Dm",quantity:1}]}});
 const r=await reconcile(event,f.stripe,f.ledger);
 assert(r.status==="recorded"&&r.acknowledge&&!r.adultAccess,"annual cancellation");
});
Deno.test("reject unsigned-like, wrong-type, live, or fake subscription identifiers",async()=>{
 for(const patch of [{livemode:true},{eventType:"customer.subscription.updated"},
   {eventId:"evt_short"},{subscriptionId:"sub_live_BOGUS"},
   {subscriptionId:"bad"}]) {
   const f=fixture();
   const r=await reconcile({...event,...patch},f.stripe,f.ledger);
   assert(r.status==="blocked"&&f.calls.account===0,"bad event "+JSON.stringify(patch));
 }
});
Deno.test("reject uncanceled, wrong account, plan and customer evidence",async()=>{
 await denied({account:"acct_OTHER"},"foreign account");
 for(const p of [
   {status:"active"},{status:"past_due"},{canceledAt:null},
   {livemode:true},{customerId:"cus_FOREIGN"},{id:"sub_OTHER"},
   {items:[]},{items:[...sub.items,...sub.items]},
   {items:[{...sub.items[0],priceId:"price_OTHER"}]},
   {metadata:{...sub.metadata,adult_access:"true"}},
   {metadata:{...sub.metadata,viralquiz_scope:"adult"}},
   {metadata:{...sub.metadata,viralquiz_user_id:"not-uuid"}},
 ] as Partial<TestCancellationSubscription>[])
   await denied({sub:p},"bad subscription "+JSON.stringify(p));
 for(const p of [
   {deleted:true},{livemode:true},{id:"cus_OTHER"},
   {metadata:{...customer.metadata,environment:"live"}},
   {metadata:{...customer.metadata,adult_access:"true"}},
   {metadata:{...customer.metadata,viralquiz_user_id:"not-a-user"}},
 ] as Partial<TestCancellationCustomer>[])
   await denied({customer:p},"bad customer "+JSON.stringify(p));
});
Deno.test("missing or mismatched verified owner and outages fail closed",async()=>{
 await denied({user:null},"no binding");
 await denied({user:"54f333d1-3a48-4824-8f2b-d0de9d969681"},"wrong binding");
 for(const fail of ["account","subscription","customer","bound","record"]){
   const f=fixture({fail});
   const r=await reconcile(event,f.stripe,f.ledger);
   assert(r.status==="blocked"&&!r.acknowledge,"outage "+fail);
 }
});
