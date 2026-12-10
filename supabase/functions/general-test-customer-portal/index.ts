/**
 * ViralQuiz private TEST-only member billing portal.
 * Does not collect funds, create Checkout, grant member access, or touch Live.
 * Only the server-verified, allowlisted Supabase user can manage their own
 * Stripe TEST subscription; all customer IDs are looked up in private DB.
 */
import Stripe from "npm:stripe@22.0.0";
import {
 TEST_ACCOUNT,PORTAL_CONFIG,verifiedPortalCustomer,verifiedPortalConfig,
 verifiedPortalSubscriptions,verifiedPortalSessionUrl
} from "./portal-policy.ts";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ORIGIN="https://playviralquiz.com";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEADERS={
 "Content-Type":"application/json","Cache-Control":"private, no-store",
 "Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS",
 "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
 "Vary":"Origin","X-Content-Type-Options":"nosniff"
};
function deny(status:number,reason:string,more:Record<string,unknown>={}){
 return Response.json({ok:false,reason,testMode:true,livePayment:false,
  subscriptionCreated:false,checkoutCreated:false,entitlementGranted:false,
  ...more},{status,headers:HEADERS});
}
function serviceKey():string{
 try{
  const key=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default;
  if(typeof key==="string"&&key.startsWith("sb_secret_"))return key;
 }catch{}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(legacy.startsWith("eyJ"))return legacy;
 throw Error("missing_service_key");
}
async function ownCustomer(uid:string):Promise<string|null>{
 const key=serviceKey();
 const r=await fetch(BASE+"/rest/v1/rpc/general_test_customer_lookup",{
  method:"POST",cache:"no-store",redirect:"error",
  headers:{"apikey":key,"Authorization":"Bearer "+key,
   "Content-Type":"application/json"},
  body:JSON.stringify({p_user_id:uid})
 });
 if(!r.ok)throw Error("test_customer_lookup_unavailable");
 const c:unknown=await r.json();
 if(c===null)return null;
 if(typeof c!=="string"||!/^cus_[A-Za-z0-9]+$/.test(c))
  throw Error("test_customer_lookup_invalid");
 return c;
}
async function parseAction(req:Request):Promise<boolean>{
 const length=req.headers.get("content-length");
 if(length!==null&&(!/^\d{1,4}$/.test(length)||Number(length)>240))
  return false;
 if(!req.body)return false;
 const reader=req.body.getReader();
 let size=0;
 const chunks:Uint8Array[]=[];
 try{
  while(true){
   const c=await reader.read();
   if(c.done)break;
   size+=c.value.byteLength;
   if(size>240){
    void reader.cancel().catch(()=>{});
    return false;
   }
   chunks.push(c.value);
  }
 }catch{return false}
 finally{reader.releaseLock()}
 if(!size||(length!==null&&Number(length)!==size))return false;
 const bytes=new Uint8Array(size);
 let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
 try{
  const parsed:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  return !!parsed&&typeof parsed==="object"&&!Array.isArray(parsed)&&
   Object.keys(parsed).length===1&&
   (parsed as {action?:unknown}).action==="open_test_customer_portal";
 }catch{return false}
}
Deno.serve(async(req:Request)=>{
 if(req.headers.get("origin")!==ORIGIN)return deny(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:HEADERS});
 if(req.method!=="POST")return deny(405,"method_not_allowed");
 const header=req.headers.get("authorization")??"";
 if(!header.startsWith("Bearer "))return deny(401,"login_required");
 const token=header.slice(7);
 if(token.length<20||token.length>8192||token.split(".").length!==3||
    !/^[A-Za-z0-9_.-]+$/.test(token))return deny(401,"invalid_token");
 if(!await parseAction(req))return deny(400,"invalid_request");
 let userId:string;
 try{
  const auth=await fetch(BASE+"/auth/v1/user",{
   headers:{"apikey":PUB,"Authorization":"Bearer "+token},
   cache:"no-store",redirect:"error"
  });
  if(!auth.ok)return deny(401,"login_required");
  const person:unknown=await auth.json();
  const uid=(person as {id?:unknown})?.id;
  if(typeof uid!=="string"||!UUID.test(uid))return deny(401,"invalid_user");
  userId=uid;
 }catch{return deny(503,"auth_unavailable")}
 const allowed=Deno.env.get("GENERAL_TEST_ALLOWED_USER_ID")??"";
 if(!UUID.test(allowed)||userId.toLowerCase()!==allowed.toLowerCase())
  return deny(403,"test_user_not_allowed");
 const secret=Deno.env.get("GENERAL_STRIPE_TEST_SECRET_KEY")??"";
 if(!secret.startsWith("sk_test_"))return deny(503,"test_credentials_unavailable");
 try{
  const customerId=await ownCustomer(userId);
  if(!customerId)return deny(404,"no_verified_test_customer");
  const stripe=new Stripe(secret);
  const [account,customer,config,subs]=await Promise.all([
   stripe.accounts.retrieve(null),
   stripe.customers.retrieve(customerId),
   stripe.billingPortal.configurations.retrieve(PORTAL_CONFIG),
   stripe.subscriptions.list({customer:customerId,status:"all",limit:100})
  ]);
  if(account.id!==TEST_ACCOUNT)return deny(503,"wrong_stripe_account");
  if(!verifiedPortalCustomer(customer,customerId,userId))
    return deny(403,"test_customer_identity_mismatch");
  if(!verifiedPortalConfig(config))return deny(503,"portal_config_not_safe");
  if(!verifiedPortalSubscriptions(subs,customerId,userId))
    return deny(409,"no_verified_test_subscription");
  const portal=await stripe.billingPortal.sessions.create({
   customer:customerId,configuration:PORTAL_CONFIG,
   return_url:ORIGIN+"/member-login.html"
  });
  const url=verifiedPortalSessionUrl(portal,customerId);
  if(!url)return deny(503,"portal_session_unverified");
  // TEST-only URL available to the verified owner. No subscription mutation.
  return Response.json({ok:true,testMode:true,livePayment:false,
   checkoutCreated:false,subscriptionCreated:false,
   entitlementGranted:false,portalUrl:url},
   {status:200,headers:HEADERS});
 }catch{return deny(503,"test_portal_unavailable")}
});
