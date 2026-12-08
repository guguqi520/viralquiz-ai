import {
 recordSignedThreeDayTestReceipt as ingest,
 type VerifiedPassReads,type PaidPassLedger,type PassSession,type PassCharge,
 type PassLine,type PassIntent,type PassPrice,type PassProduct,type PassCustomer,
} from "../supabase/functions/general-billing-test-webhook/paid-pass-ingestion.ts";
import {paidPassHttpResponse}
 from "../supabase/functions/general-billing-test-webhook/paid-pass-http.ts";

const now=Date.parse("2026-12-08T11:00:00Z");
const created=Math.floor(now/1000)-3600;
const event={id:"evt_TESTPASS001",type:"checkout.session.completed",livemode:false,
 sessionId:"cs_test_TESTPASS001"};
const user="de8bf95f-3efd-40fd-9d34-bb9c6e84746e";
const customerId="cus_TESTPASS001", intentId="pi_TESTPASS001", chargeId="ch_TESTPASS001";
const priceId="price_1UkMG96Y3OnFo1tH4LEWPqpE";
const productId="prod_Vlu3UZcYijI6NF";
const session:PassSession={id:event.sessionId,status:"complete",livemode:false,
 mode:"payment",paymentStatus:"paid",customerId,
 paymentIntentId:intentId,clientReferenceId:user,
 metadata:{viralquiz_scope:"general_audience_only",viralquiz_plan_id:"general_pass_3d",
  adult_access:"false",environment:"test"},
 currency:"aud",amountSubtotal:299,amountTotal:299,discount:0,tax:0,shipping:0};
const item:PassLine={priceId,quantity:1,currency:"aud",amount:299};
const intent:PassIntent={id:intentId,livemode:false,customerId,
 status:"succeeded",amountReceived:299,currency:"aud",chargeId};
const charge:PassCharge={id:chargeId,livemode:false,status:"succeeded",
 paid:true,refunded:false,disputed:false,amount:299,amountRefunded:0,
 currency:"aud",intentId,createdSeconds:created};
const customer:PassCustomer={id:customerId,livemode:false,deleted:false,
 metadata:{viralquiz_user_id:user,viralquiz_scope:"general_audience_only",
  environment:"test",adult_access:"false"}};
const price:PassPrice={id:priceId,productId,livemode:false,type:"one_time",
 currency:"aud",amount:299,taxBehavior:"unspecified",
 metadata:{viralquiz_plan_id:"general_pass_3d",adult_access:"false"}};
const product:PassProduct={id:productId,livemode:false,
 metadata:{viralquiz_product_scope:"general_audience_only",
  viralquiz_plan_id:"general_pass_3d",adult_access:"false",catalog_version:"general_v1"}};
const check=(x:unknown,msg:string)=>{if(!x)throw Error(msg)};
type Changes={
 account?:string; session?:Partial<PassSession>; lines?:PassLine[];
 intent?:Partial<PassIntent>;charge?:Partial<PassCharge>;
 customer?:Partial<PassCustomer>;price?:Partial<PassPrice>;
 product?:Partial<PassProduct>; userId?:string|null; reservation?:boolean;
 output?:"recorded"|"already_recorded"; fail?:string;
};
function fixture(changes:Changes={}){
 const calls={account:0,session:0,lines:0,intent:0,charge:0,
  customer:0,price:0,product:0,user:0,reservation:0,record:0};
 const maybe=(where:string)=>{if(changes.fail===where)throw Error(where+" unavailable");};
 const api:VerifiedPassReads={
  async accountId(){calls.account++;maybe("account");return changes.account??"acct_1Ujciy6Y3OnFo1tH"},
  async session(){calls.session++;maybe("session");return {...session,...changes.session}},
  async lines(){calls.lines++;maybe("lines");return changes.lines??[item]},
  async intent(){calls.intent++;maybe("intent");return {...intent,...changes.intent}},
  async charge(){calls.charge++;maybe("charge");return {...charge,...changes.charge}},
  async customer(){calls.customer++;maybe("customer");return {...customer,...changes.customer}},
  async price(){calls.price++;maybe("price");return {...price,...changes.price}},
  async product(){calls.product++;maybe("product");return {...product,...changes.product}},
 };
 const ledger:PaidPassLedger={
  async userForCustomer(){calls.user++;maybe("user");return changes.userId===undefined?user:changes.userId},
  async reservationValid(){calls.reservation++;maybe("reservation");return changes.reservation??true},
  async record(){calls.record++;maybe("record");return changes.output??"recorded"},
 };
 return {api,ledger,calls};
}
async function denied(c:Changes,label:string){
 const x=fixture(c);
 const r=await ingest(event,x.api,x.ledger,now);
 check(r.status==="blocked"&&!r.acknowledge&&!r.grantAccess&&!r.adultAccess,label);
 check(x.calls.record===0,label+" wrote an unverified receipt");
 const http=paidPassHttpResponse(r,{"Content-Type":"text/plain"});
 check(http.status===503,label+" falsely acknowledged");
}
Deno.test("verified Stripe TEST pass can record once but cannot grant access",async()=>{
 const f=fixture();
 const outcome=await ingest(event,f.api,f.ledger,now);
 check(outcome.status==="recorded"&&outcome.acknowledge,"verified receipt");
 check(outcome.grantAccess===false&&outcome.adultAccess===false,"access leak");
 check(f.calls.record===1&&f.calls.user===1&&f.calls.reservation===1,"missing checks");
 const http=paidPassHttpResponse(outcome,{"Content-Type":"text/plain"});
 check(http.status===200,"committed receipt must be acknowledged");
});
Deno.test("exact Stripe event retry is idempotently acknowledged only after commit",async()=>{
 const f=fixture({output:"already_recorded"});
 const r=await ingest(event,f.api,f.ledger,now);
 check(r.status==="already_recorded"&&r.acknowledge,"retry rejected");
 check(paidPassHttpResponse(r,{}).status===200,"replay of equal receipt");
});
Deno.test("non-TEST, wrong event and malformed session are blocked without API calls",async()=>{
 for(const e of [
  {...event,livemode:true},{...event,type:"charge.refunded"},
  {...event,sessionId:"cs_live_UNKNOWN"},{...event,id:"bad"},
 ]){
  const f=fixture();const r=await ingest(e,f.api,f.ledger,now);
  check(r.status==="blocked"&&f.calls.account===0&&f.calls.record===0,JSON.stringify(e));
 }
});
Deno.test("wrong account and checkout fields never reach private ledger",async()=>{
 await denied({account:"acct_WRONG"},"wrong account");
 for(const patch of [
  {id:"cs_test_OTHER"},{status:"open"},{livemode:true},
  {mode:"subscription"},{paymentStatus:"unpaid"},{customerId:"cus_WRONG"},
  {paymentIntentId:"pi_WRONG"},{clientReferenceId:"not-user-id"},
  {currency:"usd"},{amountSubtotal:0},{amountTotal:999},
  {discount:1},{tax:1},{shipping:1},
  {metadata:{...session.metadata,adult_access:"true"}},
  {metadata:{...session.metadata,viralquiz_plan_id:"general_premium_monthly"}},
  {metadata:{...session.metadata,environment:"live"}},
 ] as Partial<PassSession>[]){await denied({session:patch},"checkout "+JSON.stringify(patch))}
});
Deno.test("wrong line items, price, product or tax flags are blocked",async()=>{
 for(const lines of [[],[item,item],[{...item,priceId:"price_WRONG"}],
  [{...item,quantity:2}],[{...item,amount:999}],[{...item,currency:"usd"}]]){
  await denied({lines},"line items "+JSON.stringify(lines));
 }
 for(const patch of [
  {productId:"prod_OTHER"},{livemode:true},{amount:999},{currency:"usd"},
  {type:"recurring"},{taxBehavior:"exclusive"},
  {metadata:{...price.metadata,adult_access:"true"}},
 ] as Partial<PassPrice>[]){await denied({price:patch},"price "+JSON.stringify(patch))}
 for(const patch of [
  {livemode:true},{id:"prod_OTHER"},
  {metadata:{...product.metadata,viralquiz_product_scope:"adult"}},
  {metadata:{...product.metadata,adult_access:"true"}},
 ] as Partial<PassProduct>[]){await denied({product:patch},"product "+JSON.stringify(patch))}
});
Deno.test("customer, intent, refunds, disputes and expired periods deny receipts",async()=>{
 for(const patch of [
  {id:"cus_OTHER"},{deleted:true},{livemode:true},
  {metadata:{...customer.metadata,viralquiz_user_id:"other"}},
  {metadata:{...customer.metadata,adult_access:"true"}},
 ] as Partial<PassCustomer>[]){await denied({customer:patch},"customer "+JSON.stringify(patch))}
 for(const patch of [
  {livemode:true},{status:"requires_payment_method"},{customerId:"cus_WRONG"},
  {amountReceived:0},{currency:"usd"},{chargeId:"ch_WRONG"},
 ] as Partial<PassIntent>[]){await denied({intent:patch},"intent "+JSON.stringify(patch))}
 for(const patch of [
  {livemode:true},{status:"failed"},{paid:false},{refunded:true},{disputed:true},
  {amountRefunded:1},{amount:0},{currency:"usd"},{intentId:"pi_OTHER"},
  {createdSeconds:Math.floor(now/1000)-4*86400},
  {createdSeconds:Math.floor(now/1000)+1000},
 ] as Partial<PassCharge>[]){await denied({charge:patch},"charge "+JSON.stringify(patch))}
});
Deno.test("missing binding, wrong user or absent Checkout reservation reject",async()=>{
 await denied({userId:null},"unbound customer");
 await denied({userId:"54f333d1-3a48-4824-8f2b-d0de9d969681"},"other user");
 await denied({reservation:false},"unmatched reservation");
});
Deno.test("any Stripe or database API outage remains retryable, without 200",async()=>{
 for(const fail of ["account","session","lines","price","product",
  "customer","intent","charge","user","reservation","record"]){
  const f=fixture({fail});
  const r=await ingest(event,f.api,f.ledger,now);
  check(!r.acknowledge&&r.status==="blocked"&&
   paidPassHttpResponse(r,{}).status===503,fail+" outage");
 }
});
