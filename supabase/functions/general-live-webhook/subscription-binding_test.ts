import Stripe from "npm:stripe@22.0.0";
import {reconcileSubscriptionBinding,makeBindingReads,type BindingReads} from "./subscription-binding.ts";
import {LIVE_ACCOUNT} from "./transport.ts";
const U="12345678-1234-1234-1234-123456789abc",C="cus_Fixture",S="sub_Fixture",Q="cs_live_Fixture",T=1796850000;
function assert(x:unknown,msg="assertion failed"):asserts x{if(!x)throw Error(msg);}
function fixture(annual=false){
 const p=annual?"general_premium_annual":"general_premium_monthly";
 const price=annual?"price_1Ukjbp6Y3OnFo1tHLn93KS8w":"price_1Ukjbn6Y3OnFo1tHtILgD77t";
 const product=annual?"prod_VmICF9hA8gtdYN":"prod_VmIBKMsCRI59Iw",amount=annual?7999:999,tax=annual?727:91;
 const meta={content_bank:"general_content",adult_access:"false",environment:"live",viralquiz_user_id:U,viralquiz_plan_id:p};
 const ref={id:price,product};
 const snap={id:Q,object:"checkout.session",mode:"subscription",status:"complete",payment_status:"paid",livemode:true,customer:C,subscription:S,client_reference_id:U};
 const event={id:"evt_Fixture",type:"checkout.session.completed",livemode:true,created:T,data:{object:snap}};
 const binding={user_id:U,stripe_customer_id:C,stripe_checkout_id:Q,stripe_subscription_id:S,stripe_price_id:price,plan_id:p,adult_access:false};
 const values={
 account:{id:LIVE_ACCOUNT},
 session:{...snap,metadata:meta,currency:"aud",amount_subtotal:amount,amount_total:amount,total_details:{amount_discount:0,amount_tax:tax,amount_shipping:0},automatic_tax:{enabled:true,status:"complete",liability:{type:"self"}}},
 lines:{has_more:false,data:[{quantity:1,currency:"aud",amount_total:amount,amount_subtotal:amount,amount_discount:0,amount_tax:tax,price:ref}]},
 subscription:{id:S,object:"subscription",livemode:true,customer:C,status:"active",collection_method:"charge_automatically",pause_collection:null,metadata:meta,items:{has_more:false,data:[{id:"si_Fixture",quantity:1,price:ref}]}},
 customer:{id:C,object:"customer",livemode:true,deleted:false,metadata:meta},
 price:{...ref,livemode:true,active:false,currency:"aud",unit_amount:amount,type:"recurring",billing_scheme:"per_unit",tax_behavior:"inclusive",recurring:{interval:annual?"year":"month",interval_count:1,usage_type:"licensed"},metadata:meta},
 product:{id:product,livemode:true,active:false,metadata:meta},
 binding:{user_id:U,stripe_customer_id:C,stripe_account_id:LIVE_ACCOUNT},
 reservation:{user_id:U,stripe_customer_id:C,stripe_checkout_id:Q,stripe_price_id:price,plan_id:p,adult_access:false},
 existing:null as unknown,
 };
 const read=(k:keyof typeof values)=>async()=>structuredClone(values[k]);
 const api:BindingReads={account:read("account"),session:read("session"),lines:read("lines"),subscription:read("subscription"),customer:read("customer"),price:read("price"),product:read("product")};
 const owner={binding:read("binding"),reservation:read("reservation"),subscriptionBinding:read("existing")};
 return {event,values,api,owner,binding};
}
for(const annual of [false,true]){
 Deno.test((annual?"annual":"monthly")+" checkout establishes deterministic binding evidence without granting",async()=>{
  const f=fixture(annual);
  const a=await reconcileSubscriptionBinding(f.event,f.api,f.owner,T+10);
  assert(a.status==="binding_evidence_only");
  assert(JSON.stringify(a.binding)===JSON.stringify(f.binding)||Object.entries(f.binding).every(([k,v])=>(a.binding as Record<string,unknown>)[k]===v));
  assert(!a.acknowledge&&!a.grantAccess&&!a.adultAccess);
  f.values.existing=f.binding;
  assert(JSON.stringify(await reconcileSubscriptionBinding(f.event,f.api,f.owner,T+100))===JSON.stringify(a));
 });
 Deno.test((annual?"annual":"monthly")+" forged checkout, cross-user and conflicting binding remain blocked",async()=>{
  const bad:Array<(f:ReturnType<typeof fixture>)=>void>=[
   f=>{f.event.livemode=false},f=>{Object.assign(f.event,{account:"acct_Wrong"})},
   f=>{f.values.account.id="acct_Wrong"},f=>{f.event.data.object.mode="payment"},
   f=>{f.event.data.object.subscription="sub_Other"},f=>{f.event.data.object.client_reference_id="other"},
   f=>{f.values.session.payment_status="unpaid"},f=>{f.values.session.amount_total=0},
   f=>{f.values.session.total_details.amount_tax=1},f=>{f.values.lines.has_more=true},
   f=>{f.values.session.automatic_tax.status="failed"},f=>{f.values.session.automatic_tax.enabled=false},
   f=>{f.values.price.tax_behavior="exclusive"},
   f=>{f.values.lines.data[0].quantity=2},f=>{f.values.subscription.status="incomplete"},
   f=>{f.values.subscription.items.data[0].price.id="price_Wrong"},
   f=>{f.values.binding.user_id="other"},f=>{f.values.reservation.stripe_checkout_id="cs_live_Other"},
   f=>{f.values.reservation.stripe_price_id="price_Wrong"},f=>{f.values.reservation.adult_access=true},
   f=>{f.values.customer.metadata.environment="test"},f=>{f.values.price.recurring.interval_count=2},
   f=>{f.values.existing={...f.binding,stripe_checkout_id:"cs_live_Other"}},
   f=>{f.values.existing=undefined},f=>{f.owner.subscriptionBinding=async()=>{throw Error("unavailable")}},
  ];
  for(const [i,mutate] of bad.entries()){
   const f=fixture(annual);mutate(f);
   const r=await reconcileSubscriptionBinding(f.event,f.api,f.owner,T+10);
   assert(r.status==="blocked"&&!r.acknowledge&&!r.grantAccess&&!r.adultAccess,"mutation "+i);
  }
 });
}
Deno.test("Stripe v22 adapter performs only seven exact GET requests",async()=>{
 const f=fixture();
 const routes:Record<string,unknown>={
  "/v1/account":f.values.account,
  ["/v1/checkout/sessions/"+Q]:f.values.session,
  ["/v1/checkout/sessions/"+Q+"/line_items"]:{object:"list",...f.values.lines},
  ["/v1/subscriptions/"+S]:f.values.subscription,
  ["/v1/customers/"+C]:f.values.customer,
  ["/v1/prices/"+f.values.price.id]:f.values.price,
  ["/v1/products/"+f.values.product.id]:f.values.product,
 };
 const seen:string[]=[];
 const transport:typeof fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url);
  assert(req.method==="GET"&&req.body===null&&url.hostname==="api.stripe.com");
  assert(routes[url.pathname]!==undefined);
  if(url.pathname.endsWith("/line_items"))assert(url.searchParams.get("limit")==="10");
  seen.push(url.pathname);
  return new Response(JSON.stringify(routes[url.pathname]),{status:200,headers:{"content-type":"application/json","request-id":"req_Fixture"}});
 };
 const s=new Stripe("sk_test_offline_fixture",{httpClient:Stripe.createFetchHttpClient(transport),maxNetworkRetries:0});
 const result=await reconcileSubscriptionBinding(f.event,makeBindingReads(s),f.owner,T+10);
 assert(result.status==="binding_evidence_only"&&seen.length===7&&new Set(seen).size===7&&!result.grantAccess);
});
