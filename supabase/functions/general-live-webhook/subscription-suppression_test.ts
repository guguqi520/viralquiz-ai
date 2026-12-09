import Stripe from "npm:stripe@22.0.0";
import {reconcileLiveSubscriptionNegative,makeLiveSubscriptionNegativeReads,type LiveSubscriptionNegativeReads} from "./subscription-suppression.ts";
import {LIVE_ACCOUNT} from "./transport.ts";
const U="12345678-1234-1234-1234-123456789abc",C="cus_Fixture",S="sub_Fixture",I="in_Fixture";
const NOW=1796850000;
function assert(x:unknown,msg="assertion failed"):asserts x{if(!x)throw Error(msg);}
function fixture(cancel=false,annual=false){
 const p=annual?"general_premium_annual":"general_premium_monthly",
 price=annual?"price_1Ukjbp6Y3OnFo1tHLn93KS8w":"price_1Ukjbn6Y3OnFo1tHtILgD77t",
 product=annual?"prod_VmICF9hA8gtdYN":"prod_VmIBKMsCRI59Iw",amount=annual?7999:999;
 const meta={content_bank:"general_content",adult_access:"false",environment:"live",viralquiz_user_id:U};
 const subscription={object:"subscription",id:S,livemode:true,customer:C,status:cancel?"canceled":"past_due",
 ended_at:cancel?NOW-10:null,latest_invoice:I,metadata:{...meta,viralquiz_plan_id:p},
 items:{has_more:false,data:[{price:{id:price,product},quantity:1}]}};
 const invoice={object:"invoice",id:I,livemode:true,customer:C,status:"open",billing_reason:"subscription_cycle",
 parent:{type:"subscription_details",subscription_details:{subscription:S}},
 collection_method:"charge_automatically",currency:"aud",amount_due:amount,amount_paid:0,amount_remaining:amount,attempted:true,attempt_count:1};
 const values={account:{id:LIVE_ACCOUNT},subscription,invoice,customer:{object:"customer",id:C,livemode:true,deleted:false,metadata:meta},
 binding:{user_id:U,stripe_customer_id:C,stripe_account_id:LIVE_ACCOUNT},
 subBinding:{user_id:U,stripe_customer_id:C,stripe_subscription_id:S,stripe_price_id:price,plan_id:p,adult_access:false,stripe_checkout_id:"cs_live_Fixture"}};
 const event={id:"evt_Fixture",livemode:true,created:NOW-5,type:cancel?"customer.subscription.deleted":"invoice.payment_failed",
 data:{object:structuredClone(cancel?subscription:invoice)}};
 const read=(k:keyof typeof values)=>async()=>structuredClone(values[k]);
 const api:LiveSubscriptionNegativeReads={account:read("account"),subscription:read("subscription"),invoice:read("invoice"),customer:read("customer")};
 const owner={binding:read("binding"),subscriptionBinding:read("subBinding")};
 return {event,values,api,owner};
}
for(const cancel of [true,false])for(const annual of [false,true]){
 Deno.test((cancel?"canceled":"failed renewal")+" "+(annual?"annual":"monthly")+" deterministic ordinary suppression candidate only",async()=>{
  const f=fixture(cancel,annual);
  const a=await reconcileLiveSubscriptionNegative(f.event,f.api,f.owner,NOW);
  const b=await reconcileLiveSubscriptionNegative(f.event,f.api,f.owner,NOW+100);
  assert(a.status==="suppression_evidence_only");
  assert(JSON.stringify(a)===JSON.stringify(b));
  assert(a.args.p_reason===(cancel?"cancellation":"failed_renewal"));
  assert(a.args.p_subscription===S&&a.args.p_user_id===U&&a.args.p_customer===C&&a.args.p_invoice===null);
  assert(a.args.p_plan===null&&a.args.p_start===null&&!a.acknowledge&&!a.grantAccess&&!a.adultAccess);
 });
}
Deno.test("stale or recovered failed invoices never become permanent subscription suppressions",async()=>{
 const bad:Array<(f:ReturnType<typeof fixture>)=>void>=[
 f=>{f.values.subscription.status="active"},
 f=>{f.values.subscription.latest_invoice="in_Newer"},
 f=>{f.values.invoice.status="paid"},
 f=>{f.values.invoice.amount_paid=1},
 f=>{f.values.invoice.billing_reason="subscription_create"},
 f=>{f.values.invoice.attempt_count=0},
 f=>{f.values.invoice.amount_remaining=0},
 f=>{f.values.invoice.parent.subscription_details.subscription="sub_Other"},
 f=>{f.values.invoice.customer="cus_Other"},
 f=>{f.values.invoice.livemode=false},
 f=>{f.values.invoice.amount_due=1},
 ];
 for(const [i,mutate] of bad.entries()){
  const f=fixture();mutate(f);
  const d=await reconcileLiveSubscriptionNegative(f.event,f.api,f.owner,NOW);
  assert(d.status==="blocked"&&!d.acknowledge&&!d.grantAccess,"failed mutation "+i);
 }
});
Deno.test("unverified ownership, catalog, cancellation, merchant and errors stay blocked",async()=>{
 const bad:Array<(f:ReturnType<typeof fixture>)=>void>=[
 f=>{f.event.livemode=false},f=>{Object.assign(f.event,{account:"acct_Other"})},
 f=>{f.values.account.id="acct_Other"},f=>{f.values.subscription.status="active"},
 f=>{f.values.subscription.ended_at=null},f=>{f.values.subscription.ended_at=NOW-9},
 f=>{f.values.subscription.items.has_more=true},
 f=>{f.values.subscription.items.data[0].price.id="price_Other"},
 f=>{f.values.subscription.metadata.adult_access="true"},
 f=>{f.values.customer.metadata.viralquiz_user_id="other"},
 f=>{f.values.subBinding.stripe_checkout_id="cs_test_Fixture"},
 f=>{f.values.subBinding.stripe_subscription_id="sub_Other"},
 f=>{f.values.binding.user_id="other"},
 f=>{f.values.subBinding.adult_access=true},
 f=>{f.owner.subscriptionBinding=async()=>{throw Error("read unavailable")}},
 ];
 for(const [i,mutate] of bad.entries()){
  const f=fixture(true);mutate(f);
  const d=await reconcileLiveSubscriptionNegative(f.event,f.api,f.owner,NOW);
  assert(d.status==="blocked"&&!d.acknowledge&&!d.grantAccess&&!d.adultAccess,"cancellation mutation "+i);
 }
});
Deno.test("actual Stripe SDK v22 adapter uses only four GET routes",async()=>{
 const f=fixture();
 const routes:Record<string,unknown>={"/v1/account":f.values.account,
 ["/v1/subscriptions/"+S]:f.values.subscription,["/v1/customers/"+C]:f.values.customer,["/v1/invoices/"+I]:f.values.invoice};
 const visited:string[]=[];
 const fake:typeof fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url);
  assert(req.method==="GET"&&req.body===null&&url.hostname==="api.stripe.com");
  assert(routes[url.pathname]!==undefined);visited.push(url.pathname);
  return new Response(JSON.stringify(routes[url.pathname]),{status:200,headers:{"content-type":"application/json","request-id":"req_OfflineFixture"}});
 };
 const stripe=new Stripe("sk_test_offline_adapter_fixture",{httpClient:Stripe.createFetchHttpClient(fake),maxNetworkRetries:0});
 const result=await reconcileLiveSubscriptionNegative(f.event,makeLiveSubscriptionNegativeReads(stripe),f.owner,NOW);
 assert(result.status==="suppression_evidence_only"&&!result.acknowledge);
 assert(visited.length===4&&new Set(visited).size===4);
});
