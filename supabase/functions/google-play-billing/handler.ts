import {accountBinding,catalogFrom,HASH,object,ORIGINS,planFor,PRODUCTS,TOKEN,UUID} from "./policy.ts";
import {BASE,createRuntime,type Dependencies,PUBLISHABLE} from "./runtime.ts";
import {boundedJson} from "./transport.ts";
import {verifyPurchase} from "./verification.ts";
export type {Dependencies} from "./runtime.ts";
export function createHandler(deps:Dependencies){
 const runtime=createRuntime(deps),{env,fetchImpl,secret}=runtime;
 return async(req:Request):Promise<Response>=>{
  const origin=req.headers.get("origin")??"";
  const originAllowed=ORIGINS.has(origin)||origin==="capacitor://localhost";
  const headers={"Content-Type":"application/json","Cache-Control":"private, no-store","Vary":"Origin","X-Content-Type-Options":"nosniff",...(originAllowed?{"Access-Control-Allow-Origin":origin}:{}),"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"};
  const reply=(status:number,value:Record<string,unknown>)=>Response.json(value,{status,headers});
  if(!originAllowed)return reply(403,{ok:false,reason:"invalid_origin"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{ok:false,reason:"method_not_allowed"});
  const auth=req.headers.get("authorization")??"",jwt=auth.startsWith("Bearer ")?auth.slice(7):"";
  if(jwt.length<20||jwt.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(jwt))return reply(401,{ok:false,reason:"login_required"});
  let data:any;
  try{if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error();data=await boundedJson(req,12288);}catch{return reply(400,{ok:false,reason:"invalid_request"});}
  if(!object(data)||!(["context","verify","ad_entitlement"] as unknown[]).includes(data.action))return reply(400,{ok:false,reason:"invalid_request"});
  // iOS may read its account benefit but cannot enter Google Play checkout.
  if(origin==="capacitor://localhost"&&data.action!=="ad_entitlement")return reply(403,{ok:false,reason:"invalid_origin"});
  const keys=Object.keys(data).sort().join();
  if(data.action!=="verify"?keys!=="action":keys!=="action,productId,purchaseToken"||!planFor(data.productId)||typeof data.purchaseToken!=="string"||!TOKEN.test(data.purchaseToken))return reply(400,{ok:false,reason:"invalid_request"});
  let userId:string;
  try{
   const response=await fetchImpl(BASE+"/auth/v1/user",{headers:{apikey:PUBLISHABLE,Authorization:"Bearer "+jwt},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!response.ok)return reply(401,{ok:false,reason:"login_required"});const user=await boundedJson(response,65536);
   if(!object(user)||typeof user.id!=="string"||!UUID.test(user.id)||user.is_anonymous===true||!user.email_confirmed_at||user.deleted_at!=null||(typeof user.banned_until==="string"&&Date.parse(user.banned_until)>runtime.clock()))return reply(401,{ok:false,reason:"verified_account_required"});userId=user.id;
  }catch{return reply(503,{ok:false,reason:"authentication_unavailable"});}
  if(data.action==="ad_entitlement"){
   try{
    const state=await runtime.adEntitlement(userId),checked=Date.parse(state.checkedAt);
    const reasons=["permanent_monthly","permanent_annual","permanent_purchase","three_day","active_membership","none"];
    if(state.ok!==true||state.verified!==true||typeof state.isAdFree!=="boolean"||typeof state.activeMembership!=="boolean"||
     !["production","test"].includes(state.environment)||!reasons.includes(state.reason)||
     !Number.isFinite(checked)||checked<runtime.clock()-300000||checked>runtime.clock()+5000||
     !(state.expiresAt===null||(typeof state.expiresAt==="string"&&Number.isFinite(Date.parse(state.expiresAt))))||
     (!state.isAdFree&&(state.activeMembership||state.reason!=="none"||state.expiresAt!==null)))throw Error();
    return reply(200,{ok:true,verified:true,isAdFree:state.isAdFree,activeMembership:state.activeMembership,
     reason:state.reason,expiresAt:state.expiresAt,environment:state.environment,checkedAt:state.checkedAt});
   }catch{return reply(503,{ok:false,verified:false,reason:"entitlement_unavailable"});}
  }
  const rpc=runtime.billing(userId);let settings:any;
  try{settings=await rpc("context");}catch{return reply(503,{ok:false,reason:"native_billing_not_configured"});}
  const catalog=catalogFrom(settings.catalog);
  const production=settings.mode==="production"&&env("GOOGLE_PLAY_BILLING_ENABLED")==="true";
  const testing=settings.mode==="test"&&env("GOOGLE_PLAY_TEST_MODE")==="true";
  const configured=runtime.configured&&!!catalog&&HASH.test(settings.catalogHash??"");
  const enabled=configured&&settings.purchasesEnabled===true&&(production||testing);
  const removeAdsEnabled=enabled&&settings.removeAdsPurchasesEnabled===true&&!!catalog?.remove_ads&&HASH.test(settings.removeAdsCatalogHash??"");
  const restoreCatalog=settings.removeAdsOwned===true&&catalog&&object(settings.removeAdsRestoreCatalog)
   ?catalogFrom({...catalog,remove_ads:settings.removeAdsRestoreCatalog}):null;
  const removeAdsRestorable=enabled&&!!restoreCatalog&&HASH.test(settings.removeAdsCatalogHash??"");
  let binding:string|undefined;
  if(configured){
   try{binding=await accountBinding(userId,secret);const bound=await rpc("bind",{p_receipt:{accountBinding:binding}});if(bound.ok!==true)throw Error();}
   catch{return reply(503,{ok:false,reason:"native_billing_not_configured"});}
  }
  if(data.action==="context")return reply(200,{ok:true,purchasesEnabled:enabled&&settings.active!==true,removeAdsPurchasesEnabled:removeAdsEnabled,active:settings.active===true,passRepurchasePending:settings.passRepurchasePending===true,mode:settings.mode??"production",catalog:catalog??{},...(binding?{obfuscatedAccountId:binding}:{}),...(!enabled?{reason:"native_billing_not_ready"}:settings.active===true?{reason:"membership_already_active"}:{})});
  const removeAds=data.productId===PRODUCTS.remove_ads;
  if(!enabled||!catalog||(removeAds&&!removeAdsEnabled&&!removeAdsRestorable))return reply(503,{ok:false,reason:"native_billing_not_ready",status:"denied",active:false});
  const result=await verifyPurchase(runtime,rpc,{userId,productId:data.productId,token:data.purchaseToken,catalog:removeAds&&removeAdsRestorable?restoreCatalog!:catalog,catalogHash:removeAds?settings.removeAdsCatalogHash:settings.catalogHash,mode:testing?"test":"production"});
  return reply(result.http,result.body);
 };
}
