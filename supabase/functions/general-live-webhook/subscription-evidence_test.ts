import {reconcileLiveInvoice,makeLiveInvoiceReads,type LiveInvoiceReads,type PrivateInvoiceOwnership} from "./subscription-evidence.ts";
import Stripe from "npm:stripe@22.0.0";
import {LIVE_ACCOUNT} from "./transport.ts";
const USER="12345678-1234-1234-1234-123456789abc",C="cus_Fixture",S="sub_Fixture",I="in_Fixture",PI="pi_Fixture",CH="ch_Fixture";
const START=Date.parse("2026-12-01T00:00:00Z")/1000;
function assert(v:unknown,msg="assertion failed"):asserts v{if(!v)throw Error(msg);}
function fixture(annual=false){
 const p=annual?"general_premium_annual":"general_premium_monthly",price=annual?"price_1Ukjbp6Y3OnFo1tHLn93KS8w":"price_1Ukjbn6Y3OnFo1tHtILgD77t";
 const product=annual?"prod_VmICF9hA8gtdYN":"prod_VmIBKMsCRI59Iw",amount=annual?7999:999,tax=annual?727:91;
 const end=Date.parse(annual?"2027-12-01T00:00:00Z":"2027-01-01T00:00:00Z")/1000;
 const scope={content_bank:"general_content",adult_access:"false"},meta={...scope,viralquiz_plan_id:p};
 const parent={type:"subscription_details",subscription_details:{subscription:S}};
 const snapshot={object:"invoice",id:I,livemode:true,status:"paid",customer:C,parent};
 const event={id:"evt_Fixture",type:"invoice.paid",livemode:true,created:START+5,data:{object:snapshot}};
 const priceRef={id:price,product};
 const values={
 account:{id:LIVE_ACCOUNT},
 invoice:{...snapshot,collection_method:"charge_automatically",billing_reason:"subscription_cycle",currency:"aud",
 amount_due:amount,amount_paid:amount,amount_remaining:0,amount_overpaid:0,subtotal:amount,total:amount,total_taxes:[{amount:tax,tax_behavior:"inclusive"}],total_discount_amounts:[],amount_shipping:0,total_excluding_tax:amount-tax,subtotal_excluding_tax:amount-tax,automatic_tax:{enabled:true,status:"complete",liability:{type:"self"}}},
 subscription:{id:S,livemode:true,status:"active",customer:C,canceled_at:null,cancel_at_period_end:false,pause_collection:null,
 metadata:{...meta,environment:"live",viralquiz_user_id:USER},items:{has_more:false,data:[{id:"si_Fixture",price:priceRef,quantity:1,current_period_start:START,current_period_end:end}]}},
 customer:{id:C,livemode:true,deleted:false,metadata:{...scope,environment:"live",viralquiz_user_id:USER}},
 binding:{user_id:USER,stripe_customer_id:C,stripe_account_id:LIVE_ACCOUNT},
 subBinding:{user_id:USER,stripe_customer_id:C,stripe_subscription_id:S,stripe_price_id:price,plan_id:p,adult_access:false,stripe_checkout_id:"cs_live_Fixture"},
 lines:{has_more:false,data:[{livemode:true,amount,quantity:1,currency:"aud",discount_amounts:[],taxes:[{amount:tax,tax_behavior:"inclusive"}],period:{start:START,end},
 pricing:{price_details:{price,product}},parent:{type:"subscription_item_details",subscription_item_details:{subscription:S,subscription_item:"si_Fixture",proration:false}}}]},
 payments:{has_more:false,data:[{livemode:true,invoice:I,status:"paid",amount_paid:amount,currency:"aud",payment:{type:"payment_intent",payment_intent:PI}}]},
 intent:{id:PI,livemode:true,status:"succeeded",customer:C,capture_method:"automatic",currency:"aud",amount,amount_received:amount,latest_charge:CH},
 charge:{id:CH,livemode:true,status:"succeeded",paid:true,captured:true,refunded:false,disputed:false,amount_refunded:0,amount,amount_captured:amount,currency:"aud",customer:C,payment_intent:PI,payment_method_details:{type:"card"},created:START},
 price:{...priceRef,livemode:true,active:false,type:"recurring",billing_scheme:"per_unit",currency:"aud",unit_amount:amount,tax_behavior:"inclusive",recurring:{interval:annual?"year":"month",interval_count:1,usage_type:"licensed"},metadata:meta},
 product:{id:product,livemode:true,active:false,metadata:meta}
 };
 const read=(k:keyof typeof values)=>async()=>structuredClone(values[k]);
 const api:LiveInvoiceReads={account:read("account"),invoice:read("invoice"),lines:read("lines"),payments:read("payments"),subscription:read("subscription"),customer:read("customer"),intent:read("intent"),charge:read("charge"),price:read("price"),product:read("product")};
 const owner:PrivateInvoiceOwnership={binding:read("binding"),subscriptionBinding:read("subBinding")};
 return {event,values,api,owner,p,price,end};
}
for(const annual of [false,true]){
 Deno.test((annual?"annual":"monthly")+" exact paid interval, archived catalog and deterministic replay; no grant",async()=>{
  const f=fixture(annual);
  const a=await reconcileLiveInvoice(f.event,f.api,f.owner,START+10);
  const b=await reconcileLiveInvoice(f.event,f.api,f.owner,START+100);
  assert(a.status==="evidence_only");assert(JSON.stringify(a)===JSON.stringify(b));
  assert(a.args.p_plan===f.p&&a.args.p_price===f.price&&a.args.p_invoice===I&&a.args.p_subscription===S);
  assert(Date.parse(a.args.p_start)===START*1000&&Date.parse(a.args.p_end)===f.end*1000);
  assert(!a.acknowledge&&!a.grantAccess&&!a.adultAccess);
 });
 Deno.test((annual?"annual":"monthly")+" independent mismatches block and retry",async()=>{
  const bad:Array<(f:ReturnType<typeof fixture>)=>void>=[
   f=>{f.event.livemode=false},f=>{Object.assign(f.event,{account:"acct_Other"})},
   f=>{f.values.account.id="acct_Other"},f=>{f.values.invoice.amount_paid=0},
   f=>{f.values.invoice.billing_reason="manual"},f=>{Object.assign(f.values.invoice,{total_taxes:[{amount:1}]})},
   f=>{f.values.invoice.automatic_tax.status="failed"},f=>{f.values.invoice.automatic_tax.enabled=false},
   f=>{f.values.price.tax_behavior="exclusive"},
   f=>{Object.assign(f.values.invoice,{total_discount_amounts:null})},
   f=>{f.values.subBinding.stripe_checkout_id="cs_test_Fixture"},f=>{f.values.subBinding.stripe_subscription_id="sub_Other"},
   f=>{f.values.binding.user_id="other"},f=>{f.values.customer.metadata.viralquiz_user_id="other"},
   f=>{f.values.subscription.metadata.adult_access="true"},f=>{f.values.subscription.status="past_due"},
   f=>{f.values.subscription.cancel_at_period_end=true},f=>{f.values.lines.has_more=true},
   f=>{f.values.lines.data[0].parent.subscription_item_details.proration=true},
   f=>{f.values.lines.data[0].parent.subscription_item_details.subscription_item="si_Other"},
   f=>{f.values.lines.data[0].period.end+=86400},f=>{f.values.lines.data[0].pricing.price_details.price="price_Other"},
   f=>{f.values.payments.data[0].amount_paid=0},f=>{f.values.payments.data[0].payment.type="charge"},
   f=>{f.values.price.recurring.interval_count=2},f=>{f.values.product.metadata.adult_access="true"},
   f=>{f.values.intent.capture_method="manual"},f=>{f.values.charge.refunded=true},
   f=>{f.values.charge.amount_refunded=1},f=>{f.values.charge.disputed=true},
   f=>{f.values.charge.customer="cus_Other"},f=>{f.values.charge.created=START+6},
   f=>{f.owner.subscriptionBinding=async()=>{throw Error("unavailable")}},
  ];
  for(const [i,mutate] of bad.entries()){
   const f=fixture(annual);mutate(f);
   const d=await reconcileLiveInvoice(f.event,f.api,f.owner,START+10);
   assert(d.status==="blocked"&&!d.acknowledge&&!d.grantAccess&&!d.adultAccess,"mismatch "+i);
  }
 });
}
Deno.test("real SDK v22 adapter reads ten independent provider objects via intercepted GETs",async()=>{
 const f=fixture();
 const routes:Record<string,unknown>={
  "/v1/account":f.values.account,
  ["/v1/invoices/"+I]:f.values.invoice,
  ["/v1/invoices/"+I+"/lines"]:{object:"list",...f.values.lines},
  "/v1/invoice_payments":{object:"list",...f.values.payments},
  ["/v1/subscriptions/"+S]:f.values.subscription,
  ["/v1/customers/"+C]:f.values.customer,
  ["/v1/payment_intents/"+PI]:f.values.intent,
  ["/v1/charges/"+CH]:f.values.charge,
  ["/v1/prices/"+f.price]:f.values.price,
  ["/v1/products/"+f.values.product.id]:f.values.product,
 };
 const visited:string[]=[];
 const fixtureFetch:typeof fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url);
  assert(req.method==="GET"&&req.body===null,"unexpected write");
  assert(url.hostname==="api.stripe.com","unexpected host");
  assert(routes[url.pathname]!==undefined,"unknown route "+url.pathname);
  if(url.pathname==="/v1/invoice_payments")assert(url.searchParams.get("invoice")===I&&url.searchParams.get("limit")==="10");
  if(url.pathname.endsWith("/lines"))assert(url.searchParams.get("limit")==="10");
  visited.push(url.pathname);
  return new Response(JSON.stringify(routes[url.pathname]),{status:200,headers:{"content-type":"application/json","request-id":"req_OfflineFixture"}});
 };
 const stripe=new Stripe("sk_test_offline_adapter_fixture",{httpClient:Stripe.createFetchHttpClient(fixtureFetch),maxNetworkRetries:0});
 const result=await reconcileLiveInvoice(f.event,makeLiveInvoiceReads(stripe),f.owner,START+10);
 assert(result.status==="evidence_only"&&!result.acknowledge&&!result.grantAccess);
 assert(visited.length===10&&new Set(visited).size===10,"all provider reads required");
});
