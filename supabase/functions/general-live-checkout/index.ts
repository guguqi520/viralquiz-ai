import {readBoundedCheckoutBody} from "./bounded-body.ts";
import {normalizePromotionCode,promotionFingerprint,resolvePromotion,validSelection,openPromotionAmount,type PromotionSelection} from "./promotion.ts";
import Stripe from "npm:stripe@22.0.0";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ORIGIN="https://playviralquiz.com";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ACCOUNT="acct_1Ujciy6Y3OnFo1tH";
const TERMS_URL=ORIGIN+"/premium-billing-terms.html";
const PRIVACY_URL=ORIGIN+"/privacy.html";
const SUCCESS_URL=ORIGIN+"/member-login.html?checkout=success";
const CANCEL_URL=ORIGIN+"/plans.html?checkout=cancelled";
const PRICES:Record<string,string>={
 "general_pass_3d":"price_1Ukjbl6Y3OnFo1tHua6zVpMY",
 "general_premium_monthly":"price_1Ukjbn6Y3OnFo1tHtILgD77t",
 "general_premium_annual":"price_1Ukjbp6Y3OnFo1tHLn93KS8w"
};
const PRODUCTS:Record<string,string>={
 general_pass_3d:"prod_VmIBZ66BrEcaJe",general_premium_monthly:"prod_VmIBKMsCRI59Iw",
 general_premium_annual:"prod_VmICF9hA8gtdYN"
};
const AMOUNTS:Record<string,number>={general_pass_3d:299,general_premium_monthly:999,general_premium_annual:7999};
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const SCOPE={content_bank:"general_content",adult_access:"false",environment:"live"};
const headers={"Content-Type":"application/json","Cache-Control":"private, no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Vary":"Origin","X-Content-Type-Options":"nosniff"};
const answer=(status:number,reason:string,other:Record<string,unknown>={})=>Response.json({ok:status===200,reason,liveCheckoutCreated:status===200,adultAccess:false,...other},{status,headers});
function serviceKey(){
 try{const a=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");if(typeof a.default==="string"&&a.default.startsWith("sb_secret_"))return a.default;}catch{}
 const old=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(old.startsWith("eyJ"))return old;
 throw Error("service credential absent");
}
async function rpc(name:string,payload:Record<string,unknown>){
 const key=serviceKey();
 const r=await fetch(BASE+"/rest/v1/rpc/"+name,{
  method:"POST",cache:"no-store",redirect:"error",
  headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify(payload)});
 if(!r.ok)throw Error("checkout_db_control_failed");
 return await r.json() as Record<string,unknown>;
}
const control=(payload:Record<string,unknown>)=>rpc("vq_live_public_checkout_control_v1",payload);
function scoped(metadata:Stripe.Metadata|null|undefined,user:string):boolean{
 return metadata?.viralquiz_user_id===user&&Object.entries(SCOPE).every(([k,v])=>metadata?.[k]===v);
}
function sessionOwner(session:Stripe.Checkout.Session,user:string,customer:string,plan:string,attempt:string):boolean{
 return session.livemode===true&&/^cs_live_[A-Za-z0-9]+$/.test(session.id)&&
  session.customer===customer&&session.client_reference_id===user&&
  session.mode===(plan==="general_pass_3d"?"payment":"subscription")&&
  scoped(session.metadata,user)&&session.metadata?.viralquiz_plan_id===plan&&
  session.metadata?.viralquiz_attempt_id===attempt;
}
function checkoutUrl(value:string|null):string|null{
 if(!value)return null;
 try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="checkout.stripe.com"&&
  !u.username&&!u.password&&!u.port&&u.pathname.startsWith("/c/pay/cs_live_")?u.href:null;}catch{return null;}
}
async function customerSessions(stripe:Stripe,customer:string):Promise<Stripe.Checkout.Session[]>{
 const all:Stripe.Checkout.Session[]=[];let after:string|undefined;
 // Exhaust the provider list before concluding that an interrupted attempt
 // created no session. A truncated page must never authorize another charge.
 for(let page=0;page<5;page++){
  const list=await stripe.checkout.sessions.list({customer,limit:100,...(after?{starting_after:after}:{})});
  all.push(...list.data);
  if(!list.has_more)return all;
  if(!list.data.length)throw Error("checkout_history_incomplete");
  after=list.data[list.data.length-1].id;
 }
 throw Error("checkout_history_incomplete");
}
async function blockingSubscription(stripe:Stripe,customer:string):Promise<boolean>{
 let after:string|undefined;
 for(let page=0;page<5;page++){
  const list=await stripe.subscriptions.list({customer,status:"all",limit:100,...(after?{starting_after:after}:{})});
  for(const sub of list.data){
   if(sub.livemode!==true||sub.customer!==customer)throw Error("subscription_owner_unverified");
   if(!["canceled","incomplete_expired"].includes(sub.status))return true;
  }
  if(!list.has_more)return false;
  if(!list.data.length)throw Error("subscription_history_incomplete");
  after=list.data[list.data.length-1].id;
 }
 throw Error("subscription_history_incomplete");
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
 if(Object.keys(data).some(key=>key!=="plan_id"&&key!=="promotion_code")||typeof data.plan_id!=="string"||!Object.hasOwn(PRICES,data.plan_id))
  return answer(400,"invalid_plan");
 const promotionCode=Object.hasOwn(data,"promotion_code")?normalizePromotionCode(data.promotion_code):null;
 if(Object.hasOwn(data,"promotion_code")&&!promotionCode)return answer(400,"promotion_code_invalid");
 const plan=data.plan_id;
 const promotionHash=promotionCode?await promotionFingerprint(promotionCode):null;
 let user:{id:string;email:string};
 try{
  const u=await fetch(BASE+"/auth/v1/user",{headers:{"apikey":PUB,"Authorization":"Bearer "+token},cache:"no-store",redirect:"error"});
  if(!u.ok)return answer(401,"login_required");
  const json=await u.json();
  if(typeof json.id!=="string"||!UUID.test(json.id)||typeof json.email!=="string"||!json.email)
   return answer(401,"verified_account_required");
  user={id:json.id,email:json.email};
 }catch{return answer(503,"authentication_unavailable")}
 // The owner's public-launch authorization is distinct from as-yet-unseen
 // real-payment acceptance. New sales use persisted, independently pausable
 // DB controls; every actual payment still needs its own signed receipt.
 let launch:Record<string,unknown>;
 try{launch=await rpc("vq_live_public_launch_status_v1",{});}
 catch{return answer(503,"checkout_preflight_unavailable")}
 if(launch.ok!==true||launch.operator_launch_authorized!==true||launch.checkout_authorized!==true||launch.fulfillment_authorized!==true)
  return answer(503,"live_checkout_not_released");
 if(launch.consumer_terms_approved!==true||launch.terms_url!==TERMS_URL||launch.privacy_url!==PRIVACY_URL)
  return answer(503,"merchant_billing_terms_not_approved");
 const key=Deno.env.get("GENERAL_STRIPE_LIVE_SECRET_KEY")??"";
 if(!(key.startsWith("sk_live_")||key.startsWith("rk_live_")))return answer(503,"stripe_live_not_configured");
 try{
  const stripe=new Stripe(key);
  const merchant=await stripe.accounts.retrieve(null);
  if(merchant.id!==ACCOUNT||merchant.country!=="AU")return answer(503,"wrong_stripe_account");
  const requirements=merchant.requirements;
  if(merchant.business_type!=="company"||merchant.company?.name!=="ROLY-POLIES PTY LTD"||
     merchant.charges_enabled!==true||merchant.payouts_enabled!==true||
     merchant.business_profile?.support_email!=="admin@playviralquiz.com"||
     !requirements||requirements.currently_due?.length!==0||requirements.past_due?.length!==0||
     requirements.pending_verification?.length!==0||requirements.errors?.length!==0||requirements.disabled_reason!==null)
   return answer(503,"merchant_billing_terms_not_approved");
  const required=["checkout.session.completed","checkout.session.async_payment_succeeded",
   "invoice.paid","invoice.payment_failed","customer.subscription.deleted","charge.refunded","charge.dispute.created"];
  const endpoints=await stripe.webhookEndpoints.list({limit:100});
  const endpoint=endpoints.data.find(e=>e.url===BASE+"/functions/v1/general-live-webhook"&&e.status==="enabled");
  if(!endpoint||!required.every(e=>endpoint.enabled_events.includes(e)||endpoint.enabled_events.includes("*")))
   return answer(503,"live_webhook_not_ready");
  const price=await stripe.prices.retrieve(PRICES[plan]);
  const product=typeof price.product==="string"?price.product:price.product.id;
  if(!price.livemode||!price.active||price.currency!=="aud"||price.unit_amount!==AMOUNTS[plan]||
     price.tax_behavior!=="inclusive"||product!==PRODUCTS[plan])return answer(503,"live_price_not_active");
  const mode=plan==="general_pass_3d"?"payment":"subscription";
  if((mode==="payment"&&price.type!=="one_time")||
    (mode==="subscription"&&(price.type!=="recurring"||price.recurring?.interval_count!==1||
      price.recurring?.interval!==(plan==="general_premium_monthly"?"month":"year")||
      price.recurring?.usage_type!=="licensed")))return answer(503,"live_price_type_mismatch");
  // One user has one durable pending attempt. Same-plan clicks resume it;
  // another plan, active membership or payment in progress cannot duplicate it.
  for(let attemptNumber=0;attemptNumber<2;attemptNumber++){
   const ready=await control({p_user_id:user.id,p_plan_id:plan,p_action:"begin"});
   if(ready.ok!==true){
    const reason=String(ready.reason??"plan_or_release_unavailable");
    const pendingPlan=typeof ready.pending_plan_id==="string"&&Object.hasOwn(PRICES,ready.pending_plan_id)?ready.pending_plan_id:null;
    return answer(["existing_membership","pending_checkout","payment_processing"].includes(reason)?409:503,
      reason,pendingPlan?{pendingPlan}:{});
   }
   const attempt=ready.attempt_id,expires=Math.floor(Date.parse(String(ready.expires_at))/1000);
   if(ready.price_id!==PRICES[plan]||ready.amount_minor!==AMOUNTS[plan]||
      typeof attempt!=="string"||!UUID.test(attempt)||!Number.isSafeInteger(expires))
    return answer(503,"checkout_attempt_unverified");
   const scope=SCOPE;
   const ownership={viralquiz_user_id:user.id,viralquiz_plan_id:plan,...scope};
   let customerId:string;
   if(typeof ready.bound_customer_id==="string"&&/^cus_[A-Za-z0-9]+$/.test(ready.bound_customer_id)){
    const existing=await stripe.customers.retrieve(ready.bound_customer_id);
    if(existing.deleted||existing.livemode!==true||existing.id!==ready.bound_customer_id||!scoped(existing.metadata,user.id))
      return answer(503,"bound_customer_scope_mismatch");
    customerId=existing.id;
   }else{
    const customer=await stripe.customers.create({email:user.email,metadata:{viralquiz_user_id:user.id,...scope}},
      {idempotencyKey:"vq-customer-"+user.id});
    if(customer.livemode!==true||!scoped(customer.metadata,user.id))return answer(503,"new_customer_scope_mismatch");
    customerId=customer.id;
   }
   const bound=await control({p_user_id:user.id,p_plan_id:plan,p_action:"bind_customer",p_attempt_id:attempt,p_customer_id:customerId});
   if(bound.ok!==true||bound.bound_customer_id!==customerId)return answer(503,"checkout_customer_binding_failed");
   let session:Stripe.Checkout.Session|null=null;
   if(typeof ready.checkout_id==="string")session=await stripe.checkout.sessions.retrieve(ready.checkout_id);
   else{
    const sessions=await customerSessions(stripe,customerId);
    const recovered=sessions.filter(s=>s.metadata?.viralquiz_attempt_id===attempt);
    if(recovered.length>1)return answer(503,"checkout_attempt_conflict");
    if(recovered.length===1)session=await stripe.checkout.sessions.retrieve(recovered[0].id);
    // An unrelated unfinished Checkout for this dedicated customer blocks a
    // second sale, including a payment still awaiting settlement.
    if(sessions.some(s=>s.id!==session?.id&&(s.status==="open"||
       (s.status==="complete"&&s.payment_status==="unpaid"))))return answer(409,"pending_checkout");
   }
   if(session&&!sessionOwner(session,user.id,customerId,plan,attempt))return answer(503,"checkout_owner_mismatch");
   if(session&&ready.checkout_id!==session.id){
    // Recover the immutable order even if the process crashed after creation
    // and the buyer has since completed payment. This does not grant access;
    // the independently signed webhook still verifies settlement and tax.
    const recoveryLines=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
    if(recoveryLines.has_more||recoveryLines.data.length!==1||recoveryLines.data[0].quantity!==1||
       recoveryLines.data[0].price?.id!==PRICES[plan])return answer(503,"checkout_recovery_unverified");
    const recovered=await control({p_user_id:user.id,p_plan_id:plan,p_action:"save",p_attempt_id:attempt,
      p_customer_id:customerId,p_checkout_id:session.id});
    if(recovered.ok!==true||recovered.reserved!==true)return answer(503,"checkout_order_binding_failed");
   }
   if((session?.status==="expired"&&session.payment_status==="unpaid")||
      (!session&&expires<=Math.floor(Date.now()/1000))){
    const expired=await control({p_user_id:user.id,p_plan_id:plan,p_action:"expire",p_attempt_id:attempt,
      p_customer_id:customerId,p_checkout_id:session?.id??null});
    if(expired.ok!==true)return answer(503,"checkout_expiration_unconfirmed");
    continue;
   }
   if(session?.status==="complete")return answer(409,"payment_processing");
   if(await blockingSubscription(stripe,customerId))return answer(409,"existing_membership");
   // Freeze the promotion choice even for full-price requests, before any
   // Checkout creation. Concurrent requests cannot use one attempt with two
   // amounts or rotate an idempotency key after an uncertain provider result.
   const promotionArgs={p_user_id:user.id,p_plan_id:plan,p_attempt_id:attempt,p_customer_id:customerId};
   const prior=await rpc("vq_live_checkout_promotion_v1",{p_action:"read",...promotionArgs});
   if(prior.ok!==true)return answer(503,"promotion_code_unavailable");
   let promotion:PromotionSelection|null=null;
   if(prior.bound===true){
    if(prior.selection!==null){
     if(!validSelection(prior.selection,AMOUNTS[plan]))return answer(503,"promotion_code_unavailable");
     promotion=prior.selection;
    }
    // An authenticated buyer can review the already-created immutable Checkout
    // without retyping a code that was deliberately cleared on navigation.
    if((promotion?.code_fingerprint??null)!==promotionHash&&!(session&&promotionHash===null))
     return answer(409,"promotion_code_conflict");
   }else{
    if(promotionCode){
     if(session)return answer(409,"promotion_code_conflict");
     if(Deno.env.get("GENERAL_STRIPE_PROMOTION_CODES_READY")!=="true")return answer(503,"promotion_code_unavailable");
     const gate=await rpc("vq_live_checkout_promotion_v1",{p_action:"status"});
     if(gate.ok!==true||gate.enabled!==true)return answer(503,"promotion_code_unavailable");
     promotion=await resolvePromotion({
      list:code=>stripe.promotionCodes.list({code,limit:100}),
      coupon:id=>stripe.coupons.retrieve(id)
     },promotionCode,customerId,PRODUCTS[plan],AMOUNTS[plan],Math.floor(Date.now()/1000));
    }
    const frozen=await rpc("vq_live_checkout_promotion_v1",{p_action:"reserve",...promotionArgs,p_selection:promotion});
    if(frozen.ok!==true||frozen.bound!==true)return answer(frozen.reason==="promotion_code_conflict"?409:503,
     frozen.reason==="promotion_code_conflict"?"promotion_code_conflict":"promotion_code_unavailable");
   }
   if(!session){
    // Keep the original fixed expiry/nonce through retries. Do not reuse a
    // Stripe idempotency key forever or rotate an unverified orphan session.
    if(expires<Math.floor(Date.now()/1000)+1801)return answer(409,"pending_checkout");
    let createToken:string|null=null;
    if(promotion){
     // Pausing promotions prevents every new promoted Checkout, including a
     // previously selected code. Existing sessions may still be recovered.
     if(Deno.env.get("GENERAL_STRIPE_PROMOTION_CODES_READY")!=="true")return answer(503,"promotion_code_unavailable");
     createToken=crypto.randomUUID();
     const claimed=await rpc("vq_live_checkout_promotion_v1",{p_action:"claim",...promotionArgs,p_create_token:createToken});
     if(claimed.ok!==true||claimed.claimed!==true)return answer(claimed.reason==="promotion_code_unavailable"?503:409,
      claimed.reason==="promotion_code_unavailable"?"promotion_code_unavailable":"promotion_code_pending");
    }
    try{session=await stripe.checkout.sessions.create({
     customer:customerId,mode,line_items:[{price:PRICES[plan],quantity:1}],expires_at:expires,
     adaptive_pricing:{enabled:false},allow_promotion_codes:false,
     ...(promotion?{discounts:[{promotion_code:promotion.promotion_id}]}:{}),
     automatic_tax:{enabled:true,liability:{type:"self"}},
     billing_address_collection:"required",customer_update:{address:"auto"},
     success_url:SUCCESS_URL,cancel_url:CANCEL_URL+"&plan="+plan,client_reference_id:user.id,
     consent_collection:{terms_of_service:"required"},
     metadata:{viralquiz_user_id:user.id,viralquiz_plan_id:plan,viralquiz_attempt_id:attempt,...scope},
     ...(mode==="subscription"?{subscription_data:{metadata:ownership}}:{payment_intent_data:{metadata:ownership}})
    },{idempotencyKey:"vq-public-checkout-"+attempt+(promotion?"-promotion-v1":"-inclusive-tax-v1"),
       ...(promotion?{maxNetworkRetries:0}:{})});
    }catch(error){
     // A sole, fenced creator may close a definitively rejected attempt. A
     // timeout, 5xx, idempotency conflict or ambiguous provider result remains
     // frozen; a retry only recovers a provider session or waits for expiry.
     if(promotion&&createToken&&error instanceof Stripe.errors.StripeInvalidRequestError&&
        error.statusCode===400&&error.rawType==="invalid_request_error"&&
        typeof error.param==="string"&&/^discounts(?:\[|$)/.test(error.param)){
      const after=await customerSessions(stripe,customerId);
      if(after.some(s=>s.metadata?.viralquiz_attempt_id===attempt))return answer(409,"promotion_code_pending");
      const rejected=await rpc("vq_live_checkout_promotion_v1",{p_action:"reject",...promotionArgs,p_create_token:createToken});
      if(rejected.ok===true&&rejected.released===true)return answer(400,"promotion_code_not_applicable");
     }
     throw error;
    }
   }
   const url=checkoutUrl(session.url);
   const lines=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
   if(!sessionOwner(session,user.id,customerId,plan,attempt)||session.status!=="open"||!url||
      session.payment_status!=="unpaid"||(session.currency!==null&&session.currency!=="aud")||
      (promotion?openPromotionAmount(session,promotion)===null:(session.amount_total!==null&&session.amount_total!==AMOUNTS[plan]))||
      session.expires_at!==expires||session.success_url!==SUCCESS_URL||session.cancel_url!==CANCEL_URL+"&plan="+plan||
      session.consent_collection?.terms_of_service!=="required"||session.automatic_tax?.enabled!==true||
      session.automatic_tax?.liability?.type!=="self"||session.automatic_tax?.status==="failed"||
      session.billing_address_collection!=="required"||lines.has_more||lines.data.length!==1||
      lines.data[0].quantity!==1||lines.data[0].price?.id!==PRICES[plan])return answer(503,"live_session_invalid");
   const saved=await control({p_user_id:user.id,p_plan_id:plan,p_action:"save",p_attempt_id:attempt,
     p_customer_id:customerId,p_checkout_id:session.id});
   if(saved.ok!==true||saved.reserved!==true)return answer(503,"checkout_order_binding_failed");
   return answer(200,"checkout_created",{url});
  }
  return answer(503,"checkout_retry_required");
 }catch(error){
  if(error instanceof Error&&["promotion_code_invalid","promotion_code_expired","promotion_code_not_applicable","promotion_code_unavailable"].includes(error.message))
   return answer(error.message==="promotion_code_unavailable"?503:400,error.message);
  // An uncertain creation retains the durable attempt and idempotency key.
  // No unbound session URL is delivered, and no payment is initiated here.
  return answer(503,"live_checkout_unavailable");
 }
});
