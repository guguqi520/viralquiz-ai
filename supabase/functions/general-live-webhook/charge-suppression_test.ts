import Stripe from "npm:stripe@22.0.0";
import {reconcileLiveChargeNegative,makeChargeNegativeReads,type ChargeNegativeReads} from "./charge-suppression.ts";
import {LIVE_ACCOUNT} from "./transport.ts";
import {reconcileLocatedLiveCharge} from "./charge-locator.ts";
import {PASS_PLAN,PASS_PRICE,PASS_PRODUCT} from "./pass-evidence.ts";
const U="12345678-1234-1234-1234-123456789abc",C="cus_Fixture",P="pi_Fixture",H="ch_Fixture",D="dp_Fixture",S="sub_Fixture",I="in_Fixture",K="cs_live_Fixture";
const NOW=1796850000;
function assert(x:unknown,msg="assertion failed"):asserts x{if(!x)throw Error(msg);}
function fixture(kind:"pass"|"monthly"|"annual"="pass",dispute=false){
 const plan=kind==="pass"?PASS_PLAN:kind==="monthly"?"general_premium_monthly":"general_premium_annual";
 const price=kind==="pass"?PASS_PRICE:kind==="monthly"?"price_1Ukjbn6Y3OnFo1tHtILgD77t":"price_1Ukjbp6Y3OnFo1tHLn93KS8w";
 const product=kind==="pass"?PASS_PRODUCT:kind==="monthly"?"prod_VmIBKMsCRI59Iw":"prod_VmICF9hA8gtdYN";
 const amount=kind==="pass"?299:kind==="monthly"?999:7999;
 const meta={content_bank:"general_content",adult_access:"false",environment:"live",viralquiz_user_id:U,viralquiz_plan_id:plan};
 const page=(v:unknown)=>({has_more:false,data:[v]});
 const charge={object:"charge",id:H,livemode:true,status:"succeeded",paid:true,captured:true,customer:C,payment_intent:P,currency:"aud",amount,amount_captured:amount,amount_refunded:dispute?0:1,disputed:dispute,created:NOW-100,payment_method_details:{type:"card"}};
 const d={object:"dispute",id:D,livemode:true,charge:H,payment_intent:P,currency:"aud",amount,created:NOW-10,status:"needs_response"};
 const values={account:{id:LIVE_ACCOUNT},charge,dispute:d,
 intent:{object:"payment_intent",id:P,livemode:true,status:"succeeded",customer:C,latest_charge:H,currency:"aud",amount,amount_received:amount},
 customer:{object:"customer",id:C,livemode:true,deleted:false,metadata:meta},
 binding:{user_id:U,stripe_customer_id:C,stripe_account_id:LIVE_ACCOUNT},
 reservation:{user_id:U,stripe_customer_id:C,stripe_checkout_id:K,plan_id:plan,stripe_price_id:price,adult_access:false},
 subscriptionBinding:{user_id:U,stripe_customer_id:C,stripe_subscription_id:S,stripe_checkout_id:K,plan_id:plan,stripe_price_id:price,adult_access:false},
 session:{object:"checkout.session",id:K,livemode:true,mode:"payment",status:"complete",customer:C,payment_intent:P,client_reference_id:U,metadata:meta,currency:"aud",amount_total:amount},
 sessionLines:page({price:{id:price,product},quantity:1,amount_total:amount}),
 invoice:{object:"invoice",id:I,livemode:true,status:"paid",customer:C,currency:"aud",amount_paid:amount,parent:{type:"subscription_details",subscription_details:{subscription:S}}},
 invoiceLines:page({livemode:true,parent:{type:"subscription_item_details",subscription_item_details:{subscription:S,proration:false}},pricing:{price_details:{price,product}},quantity:1,amount}),
 invoicePayments:page({livemode:true,invoice:I,status:"paid",currency:"aud",amount_paid:amount,payment:{type:"payment_intent",payment_intent:P}})};
 const event={id:"evt_Fixture",livemode:true,created:NOW-5,type:dispute?"charge.dispute.created":"charge.refunded",data:{object:structuredClone(dispute?d:charge)}};
 const read=(k:keyof typeof values)=>async()=>structuredClone(values[k]);
 const api:ChargeNegativeReads={account:read("account"),charge:read("charge"),dispute:read("dispute"),intent:read("intent"),customer:read("customer"),session:read("session"),sessionLines:read("sessionLines"),invoice:read("invoice"),invoiceLines:read("invoiceLines"),invoicePayments:read("invoicePayments")};
 const owner={binding:read("binding"),reservation:read("reservation"),subscriptionBinding:read("subscriptionBinding")};
 const locator=kind==="pass"?{checkout:K}:{invoice:I};
 return {event,values,api,owner,locator};
}
for(const kind of ["pass","monthly","annual"] as const)for(const dispute of [false,true]){
 Deno.test(kind+" "+(dispute?"dispute":"partial refund")+" exact object scope only",async()=>{
  const f=fixture(kind,dispute);
  const a=await reconcileLiveChargeNegative(f.event,f.api,f.owner,f.locator,NOW);
  const b=await reconcileLiveChargeNegative(f.event,f.api,f.owner,f.locator,NOW+1000);
  assert(a.status==="suppression_evidence_only",JSON.stringify(a));
  assert(JSON.stringify(a)===JSON.stringify(b));
  assert(a.args.p_user_id===U&&a.args.p_customer===C&&a.args.p_reason===(dispute?"dispute":"refund"));
  assert(a.args.p_checkout===(kind==="pass"?K:null)&&a.args.p_invoice===(kind==="pass"?null:I));
  assert(a.args.p_subscription===null&&a.args.p_plan===null&&!a.acknowledge&&!a.grantAccess&&!a.adultAccess);
 });
}
Deno.test("refund cannot poison a different checkout or invoice even for same customer",async()=>{
 const mutations:Array<(f:ReturnType<typeof fixture>)=>void>=[
 f=>{f.values.session.payment_intent="pi_Other"},
 f=>{f.values.reservation.user_id="other"},
 f=>{f.values.charge.amount_refunded=0},
 f=>{f.values.session.metadata.adult_access="true"},
 f=>{f.values.charge.livemode=false},
 f=>{f.values.account.id="acct_Other"},
 f=>{f.values.intent.latest_charge="ch_Other"},
 f=>{f.values.sessionLines.has_more=true},
 f=>{f.values.sessionLines.data=[{price:{id:"price_Other",product:PASS_PRODUCT},quantity:1,amount_total:299}]},
 ];
 for(const [n,mutate] of mutations.entries()){
  const f=fixture();mutate(f);
  const a=await reconcileLiveChargeNegative(f.event,f.api,f.owner,f.locator,NOW);
  assert(a.status==="blocked"&&!a.acknowledge,"pass mutation "+n);
 }
 const f=fixture("monthly");
 f.values.invoicePayments.data=[{livemode:true,invoice:I,status:"paid",currency:"aud",amount_paid:999,payment:{type:"payment_intent",payment_intent:"pi_Other"}}];
 assert((await reconcileLiveChargeNegative(f.event,f.api,f.owner,f.locator,NOW)).status==="blocked");
});
Deno.test("won or mismatched disputes do not produce stale revocation evidence",async()=>{
 for(const status of ["won","warning_needs_response","prevented"]){
  const f=fixture("annual",true);f.values.dispute.status=status;
  assert((await reconcileLiveChargeNegative(f.event,f.api,f.owner,f.locator,NOW)).status==="blocked");
 }
 const f=fixture("annual",true);f.values.dispute.charge="ch_Other";
 assert((await reconcileLiveChargeNegative(f.event,f.api,f.owner,f.locator,NOW)).status==="blocked");
});
Deno.test("Stripe SDK read-only adapter confirms charge dispute and recurring payment linkage",async()=>{
 const f=fixture("annual",true);
 const routes:Record<string,unknown>={"/v1/account":f.values.account,
 ["/v1/charges/"+H]:f.values.charge,["/v1/disputes/"+D]:f.values.dispute,
 ["/v1/payment_intents/"+P]:f.values.intent,["/v1/customers/"+C]:f.values.customer,
 ["/v1/invoices/"+I]:f.values.invoice,["/v1/invoices/"+I+"/lines"]:f.values.invoiceLines,
 "/v1/invoice_payments":f.values.invoicePayments};
 const visited:string[]=[];
 const fake:typeof fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url);
  assert(req.method==="GET"&&req.body===null&&url.hostname==="api.stripe.com");
  assert(routes[url.pathname]!==undefined,url.pathname);
  if(url.pathname==="/v1/invoice_payments")assert(url.searchParams.get("invoice")===I);
  visited.push(url.pathname);
  return new Response(JSON.stringify(routes[url.pathname]),{status:200,headers:{"content-type":"application/json","request-id":"req_OfflineFixture"}});
 };
 const stripe=new Stripe("sk_test_offline_adapter_fixture",{httpClient:Stripe.createFetchHttpClient(fake),maxNetworkRetries:0});
 const a=await reconcileLiveChargeNegative(f.event,makeChargeNegativeReads(stripe),f.owner,f.locator,NOW);
 assert(a.status==="suppression_evidence_only",JSON.stringify(a));
 assert(visited.length===8&&new Set(visited).size===8);
});

Deno.test("discovered destinations still require independent private ownership and full payment evidence",async()=>{
 for(const kind of ["pass","monthly","annual"] as const){
  const f=fixture(kind,kind==="annual");
  const routes:Record<string,unknown>={"/v1/account":f.values.account,
   ["/v1/charges/"+H]:f.values.charge,["/v1/disputes/"+D]:f.values.dispute,
   ["/v1/payment_intents/"+P]:f.values.intent,["/v1/customers/"+C]:f.values.customer,
   ["/v1/checkout/sessions/"+K]:f.values.session,
   ["/v1/checkout/sessions/"+K+"/line_items"]:f.values.sessionLines,
   ["/v1/invoices/"+I]:f.values.invoice,["/v1/invoices/"+I+"/lines"]:f.values.invoiceLines};
  const fake:typeof fetch=async(input,init)=>{
   const req=new Request(input,init),url=new URL(req.url);
   assert(req.method==="GET"&&req.body===null&&url.hostname==="api.stripe.com");
   let value=routes[url.pathname];
   if(url.pathname==="/v1/checkout/sessions"){
    assert(url.searchParams.get("payment_intent")===P);
    value={object:"list",has_more:false,data:kind==="pass"?[{...f.values.session,payment_status:"paid"}]:[]};
   }else if(url.pathname==="/v1/invoice_payments"){
    if(url.searchParams.get("payment[payment_intent]")===P){
     value={object:"list",has_more:false,data:kind==="pass"?[]:f.values.invoicePayments.data.map(p=>({...p as Record<string,unknown>,object:"invoice_payment",id:"inpay_Fixture"}))};
    }else{
     assert(url.searchParams.get("invoice")===I);
     value=f.values.invoicePayments;
    }
   }
   assert(value!==undefined,url.pathname);
   return new Response(JSON.stringify(value),{status:200,headers:{"content-type":"application/json"}});
  };
  const stripe=new Stripe("sk_test_offline_fixture",{httpClient:Stripe.createFetchHttpClient(fake),maxNetworkRetries:0});
  const ok=await reconcileLocatedLiveCharge(f.event,stripe,f.owner,NOW);
  assert(ok.status==="suppression_evidence_only",JSON.stringify(ok));
  assert(ok.args.p_checkout===(kind==="pass"?K:null)&&ok.args.p_invoice===(kind==="pass"?null:I));
  assert(!ok.acknowledge&&!ok.grantAccess&&!ok.adultAccess);
  f.values.binding.user_id="another_user";
  const denied=await reconcileLocatedLiveCharge(f.event,stripe,f.owner,NOW);
  assert(denied.status==="blocked"&&!denied.acknowledge);
 }
});
