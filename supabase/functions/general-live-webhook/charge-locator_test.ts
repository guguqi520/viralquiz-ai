import Stripe from "npm:stripe@22.0.0";
import {locateLiveCharge,makeChargeLocatorReads} from "./charge-locator.ts";
import type {ChargeLocatorReads} from "./charge-locator.ts";
import {LIVE_ACCOUNT} from "./transport.ts";
const assert=(ok:unknown,msg="assertion failed")=>{if(!ok)throw Error(msg);};
const list=(data:unknown[],has_more=false)=>({object:"list",data,has_more});
const charge={object:"charge",id:"ch_abc",livemode:true,customer:"cus_abc",payment_intent:"pi_abc"};
const checkout={object:"checkout.session",id:"cs_live_abc",livemode:true,mode:"payment",
 status:"complete",payment_status:"paid",customer:"cus_abc",payment_intent:"pi_abc"};
const payment={object:"invoice_payment",id:"inpay_abc",livemode:true,status:"paid",
 invoice:"in_abc",payment:{type:"payment_intent",payment_intent:"pi_abc"}};
const refund={id:"evt_refund",type:"charge.refunded",livemode:true,data:{object:charge}};
const dispute={id:"evt_dispute",type:"charge.dispute.created",livemode:true,
 data:{object:{object:"dispute",id:"dp_abc",livemode:true,charge:"ch_abc",payment_intent:"pi_abc"}}};
function api(s:unknown=list([checkout]),p:unknown=list([])):ChargeLocatorReads{
 return {account:()=>Promise.resolve({id:LIVE_ACCOUNT}),charge:id=>{
  assert(id==="ch_abc");return Promise.resolve(charge);
 },sessions:id=>{assert(id==="pi_abc");return Promise.resolve(s);},
 invoicePayments:id=>{assert(id==="pi_abc");return Promise.resolve(p);}};
}
Deno.test("exact one-time checkout and invoice discovery never authorizes access",async()=>{
 for(const e of [refund,dispute]){
  const a=await locateLiveCharge(e,api());
  assert(a.status==="locator_only"&&a.locator.checkout===checkout.id);
  const b=await locateLiveCharge(e,api(list([]),list([payment])));
  assert(b.status==="locator_only"&&b.locator.invoice==="in_abc");
  for(const r of [a,b])assert(!r.acknowledge&&!r.grantAccess&&!r.adultAccess);
 }
});
Deno.test("both destinations, duplicates, missing, truncated and malformed lists fail closed",async()=>{
 for(const [s,p] of [[list([checkout]),list([payment])],[list([]),list([])],
 [list([checkout,checkout]),list([])],[list([checkout],true),list([])],
 [list([]),list([payment],true)],[{data:[checkout]},list([])],
 [list([checkout]),{object:"list",data:[]}],[list([]),list([payment,payment])]]){
  assert((await locateLiveCharge(refund,api(s,p))).status==="blocked");
 }
});
Deno.test("wrong live ownership, intent, checkout type, or unpaid invoice cannot locate",async()=>{
 for(const s of [{...checkout,customer:"cus_other"},{...checkout,payment_intent:"pi_other"},
 {...checkout,mode:"subscription"},{...checkout,livemode:false},{...checkout,payment_status:"unpaid"},
 {...checkout,id:"cs_test_abc"}])assert((await locateLiveCharge(refund,api(list([s])))).status==="blocked");
 for(const p of [{...payment,status:"open"},{...payment,livemode:false},
 {...payment,payment:{type:"payment_intent",payment_intent:"pi_other"}},
 {...payment,payment:{type:"charge",charge:"ch_abc"}}])
  assert((await locateLiveCharge(refund,api(list([]),list([p])))).status==="blocked");
});
Deno.test("bad merchant, foreign event, inconsistent reference and provider failure stop discovery",async()=>{
 const bad=api();bad.account=()=>Promise.resolve({id:"acct_other"});
 assert((await locateLiveCharge(refund,bad)).status==="blocked");
 const fail=api();fail.sessions=()=>Promise.reject(Error("network unavailable"));
 assert((await locateLiveCharge(refund,fail)).status==="blocked");
 for(const e of [{...refund,livemode:false},{...refund,account:"acct_other"},
 {...refund,context:"org_other"},{...refund,type:"refund.created"},
 {...refund,data:{object:{...charge,payment_intent:"pi_other"}}}])
  assert((await locateLiveCharge(e,api())).status==="blocked");
});
Deno.test("SDK performs only bounded GET requests by exact payment intent",async()=>{
 const calls:string[]=[];
 const handler:typeof fetch=async(input,init)=>{
  const u=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
  assert((init?.method??"GET")==="GET");
  calls.push(u.pathname);
  let data:unknown;
  if(u.pathname==="/v1/account")data={id:LIVE_ACCOUNT};
  else if(u.pathname==="/v1/charges/ch_abc")data=charge;
  else if(u.pathname==="/v1/checkout/sessions"){
   assert(u.searchParams.get("payment_intent")==="pi_abc"&&u.searchParams.get("limit")==="2");data=list([]);
  }else if(u.pathname==="/v1/invoice_payments"){
   assert(u.searchParams.get("payment[type]")==="payment_intent"&&
    u.searchParams.get("payment[payment_intent]")==="pi_abc"&&u.searchParams.get("limit")==="2");
   data=list([payment]);
  }else throw Error("Unexpected request "+u.pathname);
  return new Response(JSON.stringify(data),{status:200,headers:{"content-type":"application/json"}});
 };
 const stripe=new Stripe("sk_live_offline_fixture",{httpClient:Stripe.createFetchHttpClient(handler),maxNetworkRetries:0});
 const r=await locateLiveCharge(refund,makeChargeLocatorReads(stripe));
 assert(r.status==="locator_only"&&r.locator.invoice==="in_abc",JSON.stringify(r));
 assert(calls.length===4&&new Set(calls).size===4);
});
