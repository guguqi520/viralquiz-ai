import {readBoundedCheckoutBody} from "./bounded-body.ts";
import Stripe from "npm:stripe@22.0.0";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ORIGIN="https://playviralquiz.com";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const TERMS_URL=ORIGIN+"/premium-billing-terms.html";
const PRIVACY_URL=ORIGIN+"/privacy.html";
const PRICES:Record<string,string>={
 "general_pass_3d":"price_1Ukjbl6Y3OnFo1tHua6zVpMY",
 "general_premium_monthly":"price_1Ukjbn6Y3OnFo1tHtILgD77t",
 "general_premium_annual":"price_1Ukjbp6Y3OnFo1tHLn93KS8w"
};
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const headers={"Content-Type":"application/json","Cache-Control":"private, no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Vary":"Origin"};
const answer=(status:number,reason:string,other:Record<string,unknown>={})=>Response.json({ok:status===200,reason,liveCheckoutCreated:status===200,adultAccess:false,...other},{status,headers});
function serviceKey(){
 try{const a=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");if(typeof a.default==="string"&&a.default.startsWith("sb_secret_"))return a.default;}catch{}
 const old=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(old.startsWith("eyJ"))return old;
 throw Error("service credential absent");
}
async function rpc(payload:Record<string,unknown>){
 const key=serviceKey();
 const r=await fetch(BASE+"/rest/v1/rpc/vq_live_checkout_control_v1",{
  method:"POST",cache:"no-store",redirect:"error",
  headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify(payload)});
 if(!r.ok)throw Error("checkout_db_control_failed");
 return await r.json() as Record<string,unknown>;
}
Deno.serve(async(req:Request)=>{
 if(req.headers.get("origin")!==ORIGIN)return answer(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return answer(405,"method_not_allowed");
 const token=(req.headers.get("authorization")??"").replace(/^Bearer /,"");
 if(token.length<20||token.length>8192||token.split(".").length!==3)return answer(401,"login_required");
 const parsed=await readBoundedCheckoutBody(req);
 if(!parsed.ok)return answer(parsed.status,parsed.reason);
 const data=parsed.value;
 if(Object.keys(data).length!==1||typeof data.plan_id!=="string"||!Object.hasOwn(PRICES,data.plan_id))
  return answer(400,"invalid_plan");
 let user:{id:string;email:string};
 try{
  const u=await fetch(BASE+"/auth/v1/user",{headers:{"apikey":PUB,"Authorization":"Bearer "+token},cache:"no-store",redirect:"error"});
  if(!u.ok)return answer(401,"login_required");
  const json=await u.json();
  if(typeof json.id!=="string"||!UUID.test(json.id)||typeof json.email!=="string"||!json.email)
   return answer(401,"verified_account_required");
  // First-money pilot is for the server-authenticated editor only.
  // raw_app_meta_data / app_metadata is operator-controlled, not user-editable.
  // No public customer and no recurring subscription can enter this path until
  // independent successful Live 3-day payment + refund/readback acceptance.
  if(json.app_metadata?.premium_editor!==true)
   return answer(403,"verified_editor_pilot_only");
  if(data.plan_id!=="general_pass_3d")
   return answer(403,"initial_live_pilot_3day_only");
  user={id:json.id,email:json.email};
 }catch{return answer(503,"authentication_unavailable")}
 // The explicit cutover secret is additional to DB release gates and active Stripe price.
 if(Deno.env.get("GENERAL_LIVE_CHECKOUT_CUTOVER_ENABLED")!=="true")return answer(503,"live_checkout_not_released");
 let ready:Record<string,unknown>;
 try{ready=await rpc({p_user_id:user.id,p_plan_id:data.plan_id,p_customer_id:null,p_checkout_id:null});}
 catch{return answer(503,"checkout_preflight_unavailable")}
 if(ready.ok!==true||ready.price_id!==PRICES[data.plan_id])return answer(503,"plan_or_release_unavailable");
 const key=Deno.env.get("GENERAL_STRIPE_LIVE_SECRET_KEY")??"";
 if(!(key.startsWith("sk_live_")||key.startsWith("rk_live_")))return answer(503,"stripe_live_not_configured");
 try{
  const stripe=new Stripe(key);
  const merchant=await stripe.accounts.retrieve(null);
  if(merchant.id!==ACCOUNT)return answer(503,"wrong_stripe_account");
  // Checkout may only collect payments once real support details and final
  // terms have been explicitly reviewed and configured on Stripe.
  if(Deno.env.get("GENERAL_LIVE_CONSUMER_TERMS_APPROVED")!=="true"||
     merchant.charges_enabled!==true||merchant.payouts_enabled!==true||
     Deno.env.get("GENERAL_LIVE_TERMS_URL")!==TERMS_URL||
     Deno.env.get("GENERAL_LIVE_PRIVACY_URL")!==PRIVACY_URL||
     typeof merchant.business_profile?.support_email!=="string"||
     merchant.business_profile.support_email.trim().length<6)
   return answer(503,"merchant_billing_terms_not_approved");
  // A first real payment cannot already have paid-fulfillment evidence.
  // Permit an *explicitly separately authorized* FIRST-MONEY canary while the
  // fully attested production fulfillment flag is still false. Authenticated
  // premium_editor + ONLY the one-time A$2.99 plan were enforced above.
  // Webhook signed delivery, final consumer terms and exact provider price
  // remain independently required below. This is never public cutover.
  const independentFulfillmentVerified=
    Deno.env.get("GENERAL_LIVE_FULFILLMENT_VERIFIED")==="true";
  const firstMoneyCanary=
    Deno.env.get("GENERAL_LIVE_FIRST_MONEY_CANARY_AUTHORIZED")==="true";
  if(!independentFulfillmentVerified&&!firstMoneyCanary)
   return answer(503,"payment_fulfillment_not_verified");
  const required=[
   "checkout.session.completed","checkout.session.async_payment_succeeded",
   "invoice.paid","invoice.payment_failed","customer.subscription.deleted",
   "charge.refunded","charge.dispute.created"
  ];
  const endpoints=await stripe.webhookEndpoints.list({limit:100});
  const expected=BASE+"/functions/v1/general-live-webhook";
  const endpoint=endpoints.data.find(e=>e.url===expected&&e.status==="enabled");
  if(!endpoint||!required.every(e=>endpoint.enabled_events.includes(e)||endpoint.enabled_events.includes("*")))
   return answer(503,"live_webhook_not_ready");
  const price=await stripe.prices.retrieve(ready.price_id as string);
  if(!price.livemode||!price.active||price.currency!=="aud"||price.unit_amount!==ready.amount_minor||
     price.tax_behavior!=="inclusive")
   return answer(503,"live_price_not_active");
  const mode=data.plan_id==="general_pass_3d"?"payment":"subscription";
  if((mode==="payment"&&price.type!=="one_time")||(mode==="subscription"&&price.type!=="recurring"))
   return answer(503,"live_price_type_mismatch");
  // Metadata propagates only to its own Stripe resource; Checkout metadata
  // does not automatically appear on Subscription or PaymentIntent.
  // These fields are audit evidence, never a substitute for the private DB
  // reservation, verified GoTrue principal or signed Stripe payment.
  const scope={content_bank:"general_content",adult_access:"false",environment:"live"};
  const ownership={viralquiz_user_id:user.id,viralquiz_plan_id:data.plan_id,...scope};
  let customerId:string;
  if(typeof ready.bound_customer_id==="string"&&ready.bound_customer_id.startsWith("cus_")){
   const existing=await stripe.customers.retrieve(ready.bound_customer_id);
   if(existing.deleted||existing.id!==ready.bound_customer_id)return answer(503,"bound_customer_not_valid");
   if(existing.metadata?.viralquiz_user_id!==user.id||
      existing.metadata?.content_bank!==scope.content_bank||
      existing.metadata?.environment!==scope.environment||
      existing.metadata?.adult_access!==scope.adult_access)
     return answer(503,"bound_customer_scope_mismatch");
   customerId=existing.id;
  }else{
   const customer=await stripe.customers.create({email:user.email,metadata:{viralquiz_user_id:user.id,...scope}},{idempotencyKey:"vq-customer-"+user.id});
   if(customer.metadata?.viralquiz_user_id!==user.id||
      customer.metadata?.content_bank!==scope.content_bank||
      customer.metadata?.environment!==scope.environment||
      customer.metadata?.adult_access!==scope.adult_access)
     return answer(503,"new_customer_scope_mismatch");
   customerId=customer.id;
  }
  const session=await stripe.checkout.sessions.create({
   customer:customerId,mode,line_items:[{price:ready.price_id as string,quantity:1}],
   // Stripe applies the customer's local tax inside the advertised gross price.
   // Existing customers must have the Checkout billing address saved for tax.
   automatic_tax:{enabled:true,liability:{type:"self"}},
   billing_address_collection:"required",customer_update:{address:"auto"},
   success_url:ORIGIN+"/?checkout=success&session_id={CHECKOUT_SESSION_ID}",
   cancel_url:ORIGIN+"/?checkout=cancelled",
   client_reference_id:user.id,
   consent_collection:{terms_of_service:"required"},
   metadata:{viralquiz_user_id:user.id,viralquiz_plan_id:data.plan_id,...scope},
   ...(mode==="subscription"
      ? {subscription_data:{metadata:ownership}}
      : {payment_intent_data:{metadata:ownership}})
  },{
   // Stable for one first-money checkout per verified editor; no silent
   // duplicated charge sessions from accidental retries or page reloads.
   idempotencyKey:"vq-first-live-three-day-"+user.id+"-inclusive-tax-v1"
  });
  if(session.livemode!==true||!session.id.startsWith("cs_live_")||!session.url||
     session.consent_collection?.terms_of_service!=="required"||
     session.automatic_tax?.enabled!==true||session.automatic_tax?.status==="failed"||
     session.billing_address_collection!=="required")
   return answer(503,"live_session_invalid");
  const saved=await rpc({p_user_id:user.id,p_plan_id:data.plan_id,p_customer_id:customerId,p_checkout_id:session.id});
  if(saved.ok!==true||saved.reserved!==true)return answer(503,"checkout_order_binding_failed");
  return answer(200,"checkout_created",{url:session.url});
 }catch{
  // Any orphan session is not delivered to the buyer; it expires at Stripe.
  return answer(503,"live_checkout_unavailable");
 }
});
