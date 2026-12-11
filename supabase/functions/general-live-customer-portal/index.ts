/**
 * Authenticated LIVE subscriber self-service, separate from new-sales cutover.
 * Uses its own persisted self-service control, so existing paying subscribers
 * can still cancel when new Checkout is paused. No charges or access grants.
 */
import Stripe from "npm:stripe@22.0.0";
import {
 ACCOUNT,ORIGIN,validAccount,validOwnerCustomer,
 validOwnerSubscriptions,validPortalConfig,validPortalUrl
} from "./policy.ts";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
// An independently verified Live Stripe configuration, not a secret or input.
const PORTAL_CONFIG="bpc_1Ul6FD6Y3OnFo1tHbZFVvrke";
// Presentation only; the action-only body and verified subscriber scope stay exact.
const STRIPE_LOCALES={en:"en","zh-CN":"zh",es:"es","pt-BR":"pt-BR",ja:"ja",de:"de",fr:"fr"} as const;
function stripeLocale(req:Request){
 const selected=req.headers.get("accept-language")??"";
 return Object.hasOwn(STRIPE_LOCALES,selected)?STRIPE_LOCALES[selected as keyof typeof STRIPE_LOCALES]:undefined;
}
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const HEADERS={
 "Content-Type":"application/json","Cache-Control":"private, no-store",
 "Access-Control-Allow-Origin":ORIGIN,
 "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin",
 "X-Content-Type-Options":"nosniff",
};
const reply=(status:number,reason:string,data:Record<string,unknown>={})=>
 Response.json({ok:status===200,reason,liveCheckoutCreated:false,
   chargeCreated:false,membershipGranted:false,...data},{status,headers:HEADERS});
function serviceKey(){
 try{
  const secret=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default;
  if(typeof secret==="string"&&secret.startsWith("sb_secret_"))return secret;
 }catch{}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(legacy.startsWith("eyJ"))return legacy;
 throw Error("missing_service_key");
}
async function verifyUser(token:string):Promise<string|null>{
 const r=await fetch(BASE+"/auth/v1/user",{headers:{
  "apikey":PUB,"Authorization":"Bearer "+token
 },redirect:"error",cache:"no-store"});
 if(!r.ok)return null;
 const x:unknown=await r.json();
 const uid=(x as {id?:unknown})?.id;
 return typeof uid==="string"&&UUID.test(uid)?uid:null;
}
async function boundCustomer(uid:string):Promise<string|null>{
 const key=serviceKey();
 const r=await fetch(BASE+"/rest/v1/rpc/vq_general_live_portal_customer_lookup_v1",{
  method:"POST",redirect:"error",cache:"no-store",
  headers:{"apikey":key,"Authorization":"Bearer "+key,
    "Content-Type":"application/json"},
  body:JSON.stringify({p_user_id:uid})
 });
 if(!r.ok)throw Error("protected_customer_lookup_failed");
 const x:unknown=await r.json(),v=x as {ok?:unknown;customer_id?:unknown};
 if(!v||v.ok!==true)return null;
 if(typeof v.customer_id!=="string"||!/^cus_[A-Za-z0-9]+$/.test(v.customer_id))
   throw Error("invalid_customer_binding");
 return v.customer_id;
}
async function selfServiceReleased():Promise<boolean>{
 const key=serviceKey();
 const r=await fetch(BASE+"/rest/v1/rpc/vq_live_public_launch_status_v1",{
  method:"POST",redirect:"error",cache:"no-store",
  headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:"{}"
 });
 if(!r.ok)throw Error("self_service_control_unavailable");
 const v=await r.json() as Record<string,unknown>;
 return v.ok===true&&v.customer_self_service_authorized===true;
}
async function exactAction(req:Request):Promise<boolean>{
 const declared=req.headers.get("content-length");
 if(declared!==null&&(!/^\d{1,3}$/.test(declared)||Number(declared)>256))return false;
 if(!req.body)return false;
 const reader=req.body.getReader();
 const parts:Uint8Array[]=[];let count=0;
 try{
  while(true){
   const next=await reader.read();
   if(next.done)break;
   count+=next.value.byteLength;
   if(count>256){void reader.cancel().catch(()=>{});return false;}
   parts.push(next.value);
  }
 }catch{return false}
 finally{reader.releaseLock()}
 if(!count||(declared!==null&&count!==Number(declared)))return false;
 const b=new Uint8Array(count);let offset=0;
 for(const item of parts){b.set(item,offset);offset+=item.byteLength;}
 try{
  const v:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b));
  return !!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===1&&
   (v as {action?:unknown}).action==="manage_subscription";
 }catch{return false}
}
Deno.serve(async req=>{
 if(req.headers.get("origin")!==ORIGIN)return reply(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:HEADERS});
 if(req.method!=="POST")return reply(405,"invalid_method");
 const header=req.headers.get("authorization")??"";
 if(!header.startsWith("Bearer "))return reply(401,"login_required");
 const token=header.slice(7);
 if(token.length<20||token.length>8192||token.split(".").length!==3||
    !/^[A-Za-z0-9_.-]+$/.test(token))return reply(401,"invalid_token");
 if(!await exactAction(req))return reply(400,"invalid_request");
 let user:string|null;
 try{user=await verifyUser(token);}
 catch{return reply(503,"authentication_unavailable")}
 if(!user)return reply(401,"login_required");
 // Independent from new-sale and fulfillment pauses. Never invent a verified
 // payment flag in order to let an existing paying owner cancel a renewal.
 try{if(!await selfServiceReleased())return reply(503,"subscription_management_not_released");}
 catch{return reply(503,"subscription_management_unavailable")}
 let customerId:string|null;
 try{customerId=await boundCustomer(user);}
 catch{return reply(503,"billing_ownership_unavailable")}
 if(!customerId)return reply(404,"verified_live_subscription_not_found");
 const key=Deno.env.get("GENERAL_STRIPE_LIVE_SECRET_KEY")??"";
 const configId=PORTAL_CONFIG;
 if(!(key.startsWith("sk_live_")||key.startsWith("rk_live_"))||
    !/^bpc_[A-Za-z0-9]+$/.test(configId))
  return reply(503,"billing_portal_not_configured");
 try{
  const stripe=new Stripe(key);
  const [account,customer,subscriptions,config]=await Promise.all([
   stripe.accounts.retrieve(null),
   stripe.customers.retrieve(customerId),
   stripe.subscriptions.list({customer:customerId,status:"all",limit:100}),
   stripe.billingPortal.configurations.retrieve(configId)
  ]);
  if(!validAccount(account))return reply(503,"wrong_stripe_account");
  if(!validOwnerCustomer(customer,customerId,user))
    return reply(403,"verified_owner_mismatch");
  if(!validOwnerSubscriptions(subscriptions,customerId,user))
    return reply(409,"subscription_scope_requires_review");
  if(!validPortalConfig(config,configId))
    return reply(503,"portal_cancellation_configuration_invalid");
  // Creates an ephemeral management session, never a new paid subscription.
  const locale=stripeLocale(req);
  const session=await stripe.billingPortal.sessions.create({
   customer:customerId,configuration:configId,return_url:ORIGIN+"/member-login.html",
   ...(locale?{locale}:{})
  });
  const url=validPortalUrl(session,customerId,configId);
  if(!url)return reply(503,"portal_session_unverified");
  return reply(200,"subscriber_portal_ready",{portalUrl:url});
 }catch{return reply(503,"billing_portal_unavailable")}
});
