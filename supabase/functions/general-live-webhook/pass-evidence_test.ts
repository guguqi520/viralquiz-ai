import Stripe from "npm:stripe@22.0.0";
import {makeLivePassReads,reconcileLivePassEvidence,PASS_PLAN,PASS_PRICE,PASS_PRODUCT,type LivePassReads,type PrivatePassOwnership} from "./pass-evidence.ts";
import {LIVE_ACCOUNT} from "./transport.ts";
const USER="12345678-1234-1234-1234-123456789abc";
const OTHER="87654321-1234-1234-1234-123456789abc";
const T=1796820000,SESSION="cs_live_Fixture1",CUSTOMER="cus_Fixture1",INTENT="pi_Fixture1",CHARGE="ch_Fixture1";
function assert(v:unknown,reason="assertion failed"):asserts v{if(!v)throw new Error(reason);}
function fixture(){
 const scope={content_bank:"general_content",adult_access:"false"};
 const plan={...scope,viralquiz_plan_id:PASS_PLAN};
 const snapshot={object:"checkout.session",id:SESSION,livemode:true,mode:"payment",payment_status:"paid",
  customer:CUSTOMER,payment_intent:INTENT};
 const event={id:"evt_Fixture1",type:"checkout.session.completed",livemode:true,created:T+5,data:{object:snapshot}};
 const values={
  account:{id:LIVE_ACCOUNT},
  session:{...snapshot,status:"complete",client_reference_id:USER,metadata:{...plan,environment:"live"},
   amount_subtotal:299,amount_total:299,currency:"aud",total_details:{amount_discount:0,amount_tax:27,amount_shipping:0},
   automatic_tax:{enabled:true,status:"complete",liability:{type:"self"}}},
  lines:{has_more:false,data:[{price:{id:PASS_PRICE,product:PASS_PRODUCT},quantity:1,currency:"aud",amount_subtotal:299,
   amount_total:299,amount_discount:0,amount_tax:27}]},
  price:{id:PASS_PRICE,livemode:true,active:true,product:PASS_PRODUCT,type:"one_time",recurring:null,billing_scheme:"per_unit",
   tax_behavior:"inclusive",currency:"aud",unit_amount:299,metadata:plan},
  product:{id:PASS_PRODUCT,livemode:true,active:true,metadata:plan},
  customer:{id:CUSTOMER,livemode:true,deleted:false,metadata:{...scope,environment:"live",viralquiz_user_id:USER}},
  intent:{id:INTENT,livemode:true,status:"succeeded",customer:CUSTOMER,capture_method:"automatic",
   amount:299,amount_received:299,currency:"aud",latest_charge:CHARGE},
  charge:{id:CHARGE,livemode:true,status:"succeeded",paid:true,captured:true,refunded:false,disputed:false,
   amount_refunded:0,amount:299,amount_captured:299,currency:"aud",customer:CUSTOMER,payment_intent:INTENT,
   payment_method_details:{type:"card"},created:T},
  binding:{user_id:USER,stripe_customer_id:CUSTOMER,stripe_account_id:LIVE_ACCOUNT},
  reservation:{user_id:USER,stripe_customer_id:CUSTOMER,stripe_checkout_id:SESSION,plan_id:PASS_PLAN,
   stripe_price_id:PASS_PRICE,adult_access:false},
 };
 const read=(key:keyof typeof values)=>async()=>structuredClone(values[key]);
 const provider:LivePassReads={account:read("account"),session:read("session"),lines:read("lines"),price:read("price"),
  product:read("product"),customer:read("customer"),intent:read("intent"),charge:read("charge")};
 const owner:PrivatePassOwnership={binding:read("binding"),reservation:read("reservation")};
 return {event,values,provider,owner};
}
Deno.test("verified card receipt maps exactly to non-authorizing atomic staging inputs",async()=>{
 const f=fixture();
 const first=await reconcileLivePassEvidence(f.event,f.provider,f.owner,T+10);
 const replay=await reconcileLivePassEvidence(f.event,f.provider,f.owner,T+10*86400);
 assert(first.status==="evidence_only");
 assert(replay.status==="evidence_only");
 assert(JSON.stringify(first)===JSON.stringify(replay),"replay must not extend the paid interval");
 assert(!first.acknowledge&&!first.grantAccess&&!first.adultAccess);
 assert(first.args.p_user_id===USER&&first.args.p_price===PASS_PRICE&&first.args.p_checkout===SESSION);
 assert(first.args.p_invoice===null&&first.args.p_subscription===null&&first.args.p_reason===null);
 assert(Date.parse(first.args.p_end)-Date.parse(first.args.p_start)===72*3600000);
 assert(Date.parse(first.args.p_start)===T*1000);
});
Deno.test("foreign account, wrong mode, unpaid snapshot and delayed events denied before provider calls",async()=>{
 for(const mutate of [
  (f:ReturnType<typeof fixture>)=>{f.event.livemode=false;},
  (f:ReturnType<typeof fixture>)=>{Object.assign(f.event,{account:"acct_Other"});},
  (f:ReturnType<typeof fixture>)=>{Object.assign(f.event,{context:"ctx_Other"});},
  (f:ReturnType<typeof fixture>)=>{f.event.type="checkout.session.async_payment_succeeded";},
  (f:ReturnType<typeof fixture>)=>{f.event.data.object.payment_status="unpaid";},
  (f:ReturnType<typeof fixture>)=>{f.event.data.object.id="cs_test_Fixture";},
  (f:ReturnType<typeof fixture>)=>{f.event.created=T+200;},
 ]){
  const f=fixture();mutate(f);let calls=0;
  f.provider.account=async()=>{calls++;return {id:LIVE_ACCOUNT};};
  const decision=await reconcileLivePassEvidence(f.event,f.provider,f.owner,T+10);
  assert(decision.status==="blocked"&&calls===0&&!decision.acknowledge);
 }
});
Deno.test("every independent merchant, checkout, ownership, catalog and payment mismatch fails closed",async()=>{
 const mutations:Array<[string,(f:ReturnType<typeof fixture>)=>void]>=[
  ["merchant",f=>{f.values.account.id="acct_Other";}],
  ["provider test mode",f=>{f.values.session.livemode=false;}],
  ["checkout payment",f=>{f.values.session.payment_status="unpaid";}],
  ["checkout customer",f=>{f.values.session.customer="cus_Other";}],
  ["checkout amount",f=>{f.values.session.amount_total=298;}],
  ["discount",f=>{f.values.session.total_details.amount_discount=1;}],
  ["tax mismatch",f=>{f.values.session.total_details.amount_tax=28;}],
  ["tax incomplete",f=>{f.values.session.automatic_tax.status="requires_location_inputs";}],
  ["tax disabled",f=>{f.values.session.automatic_tax.enabled=false;}],
  ["exclusive price",f=>{f.values.price.tax_behavior="exclusive";}],
  ["metadata scope",f=>{f.values.session.metadata.content_bank="other";}],
  ["private binding",f=>{f.values.binding.user_id=OTHER;}],
  ["private reservation",f=>{f.values.reservation.stripe_checkout_id="cs_live_Other";}],
  ["reservation price",f=>{f.values.reservation.stripe_price_id="price_Other";}],
  ["adult reservation",f=>{f.values.reservation.adult_access=true;}],
  ["pagination",f=>{f.values.lines.has_more=true;}],
  ["quantity",f=>{f.values.lines.data[0].quantity=2;}],
  ["old price",f=>{f.values.lines.data[0].price.id="price_Other";}],
  ["old product",f=>{f.values.price.product="prod_Other";}],
  ["inactive price",f=>{f.values.price.active=false;}],
  ["inactive product",f=>{f.values.product.active=false;}],
  ["product scope",f=>{f.values.product.metadata.adult_access="true";}],
  ["foreign customer",f=>{f.values.customer.metadata.viralquiz_user_id=OTHER;}],
  ["deleted customer",f=>{f.values.customer.deleted=true;}],
  ["intent owner",f=>{f.values.intent.customer="cus_Other";}],
  ["manual capture",f=>{f.values.intent.capture_method="manual";}],
  ["partial amount",f=>{f.values.intent.amount_received=100;}],
  ["partial refund",f=>{f.values.charge.amount_refunded=1;}],
  ["refund",f=>{f.values.charge.refunded=true;}],
  ["dispute",f=>{f.values.charge.disputed=true;}],
  ["not captured",f=>{f.values.charge.captured=false;}],
  ["non-card",f=>{f.values.charge.payment_method_details.type="au_becs_debit";}],
  ["future charge",f=>{f.values.charge.created=T+20;}],
  ["wrong charge intent",f=>{f.values.charge.payment_intent="pi_Other";}],
 ];
 for(const [label,mutate] of mutations){
  const f=fixture();mutate(f);
  const decision=await reconcileLivePassEvidence(f.event,f.provider,f.owner,T+10);
  assert(decision.status==="blocked"&&!decision.acknowledge&&!decision.grantAccess&&!decision.adultAccess,label);
 }
});
Deno.test("unavailable or incomplete provider and private reads are not paid evidence",async()=>{
 for(const key of ["account","session","lines","price","product","customer","intent","charge"] as const){
  const f=fixture();f.provider[key]=async()=>{throw new Error("unavailable");};
  assert((await reconcileLivePassEvidence(f.event,f.provider,f.owner,T+10)).status==="blocked",key);
 }
 for(const key of ["binding","reservation"] as const){
  const f=fixture();f.owner[key]=async()=>null;
  assert((await reconcileLivePassEvidence(f.event,f.provider,f.owner,T+10)).status==="blocked",key);
 }
});

Deno.test("real Stripe v22 SDK adapter performs GET-only reconciliation across provider objects",async()=>{
 const f=fixture();
 const routes:Record<string,unknown>={
  "/v1/account":f.values.account,
  ["/v1/checkout/sessions/"+SESSION]:f.values.session,
  ["/v1/checkout/sessions/"+SESSION+"/line_items"]:{object:"list",...f.values.lines},
  ["/v1/prices/"+PASS_PRICE]:f.values.price,
  ["/v1/products/"+PASS_PRODUCT]:f.values.product,
  ["/v1/customers/"+CUSTOMER]:f.values.customer,
  ["/v1/payment_intents/"+INTENT]:f.values.intent,
  ["/v1/charges/"+CHARGE]:f.values.charge,
 };
 const visited:string[]=[];
 const fixtureFetch:typeof fetch=async(input,init)=>{
  const req=new Request(input,init),url=new URL(req.url);
  assert(req.method==="GET"&&req.body===null,"adapter attempted a write");
  assert(url.hostname==="api.stripe.com","unexpected provider host");
  assert(routes[url.pathname]!==undefined,"unexpected Stripe SDK route: "+url.pathname);
  if(url.pathname.endsWith("/line_items"))assert(url.searchParams.get("limit")==="10");
  visited.push(url.pathname);
  return new Response(JSON.stringify(routes[url.pathname]),{status:200,headers:{
   "content-type":"application/json","request-id":"req_OfflineFixture",
  }});
 };
 // This fabricated key cannot charge. The SDK transport is intercepted locally;
 // CI grants no network access. No actual account credentials are loaded.
 const stripe=new Stripe("sk_test_offline_adapter_fixture",{
  httpClient:Stripe.createFetchHttpClient(fixtureFetch),maxNetworkRetries:0,
 });
 const decision=await reconcileLivePassEvidence(f.event,makeLivePassReads(stripe),f.owner,T+10);
 assert(decision.status==="evidence_only"&&!decision.acknowledge&&!decision.grantAccess);
 assert(visited.length===8&&new Set(visited).size===8,"all eight provider objects must be independently read");
});
