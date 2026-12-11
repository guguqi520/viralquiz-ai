import {accountBinding,catalogFrom,HASH,object,ORIGINS,planFor,TOKEN,UUID} from "./policy.ts";
import {BASE,createRuntime,type Dependencies,PUBLISHABLE} from "./runtime.ts";
import {boundedJson} from "./transport.ts";
import {verifyPurchase} from "./verification.ts";
export type {Dependencies} from "./runtime.ts";
export function createHandler(deps:Dependencies){
 const runtime=createRuntime(deps),{env,fetchImpl,secret}=runtime;
 return async(req:Request):Promise<Response>=>{
  const origin=req.headers.get("origin")??"";
  const headers={"Content-Type":"application/json","Cache-Control":"private, no-store","Vary":"Origin","X-Content-Type-Options":"nosniff",...(ORIGINS.has(origin)?{"Access-Control-Allow-Origin":origin}:{}),"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"};
  const reply=(status:number,value:Record<string,unknown>)=>Response.json(value,{status,headers});
  if(!ORIGINS.has(origin))return reply(403,{ok:false,reason:"invalid_origin"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{ok:false,reason:"method_not_allowed"});
  const auth=req.headers.get("authorization")??"",jwt=auth.startsWith("Bearer ")?auth.slice(7):"";
  if(jwt.length<20||jwt.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(jwt))return reply(401,{ok:false,reason:"login_required"});
  let data:any;
  try{if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error();data=await boundedJson(req,12288);}catch{return reply(400,{ok:false,reason:"invalid_request"});}
  if(!object(data)||!(["context","verify"] as unknown[]).includes(data.action))return reply(400,{ok:false,reason:"invalid_request"});
  const keys=Object.keys(data).sort().join();
  if(data.action==="context"?keys!=="action":keys!=="action,productId,purchaseToken"||!planFor(data.productId)||typeof data.purchaseToken!=="string"||!TOKEN.test(data.purchaseToken))return reply(400,{ok:false,reason:"invalid_request"});
  let userId:string;
  try{
   const response=await fetchImpl(BASE+"/auth/v1/user",{headers:{apikey:PUBLISHABLE,Authorization:"Bearer "+jwt},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!response.ok)return reply(401,{ok:false,reason:"login_required"});const user=await boundedJson(response,65536);
   if(!object(user)||typeof user.id!=="string"||!UUID.test(user.id)||user.is_anonymous===true||!user.email_confirmed_at)return reply(401,{ok:false,reason:"verified_account_required"});userId=user.id;
  }catch{return reply(503,{ok:false,reason:"authentication_unavailable"});}
  const rpc=runtime.billing(userId);let settings:any;
  try{settings=await rpc("context");}catch{return reply(503,{ok:false,reason:"native_billing_not_configured"});}
  const catalog=catalogFrom(settings.catalog);
  const production=settings.mode==="production"&&env("GOOGLE_PLAY_BILLING_ENABLED")==="true";
  const testing=settings.mode==="test"&&env("GOOGLE_PLAY_TEST_MODE")==="true";
  const configured=runtime.configured&&!!catalog&&HASH.test(settings.catalogHash??"");
  const enabled=configured&&settings.purchasesEnabled===true&&(production||testing);
  let binding:string|undefined;
  if(configured){
   try{binding=await accountBinding(userId,secret);const bound=await rpc("bind",{p_receipt:{accountBinding:binding}});if(bound.ok!==true)throw Error();}
   catch{return reply(503,{ok:false,reason:"native_billing_not_configured"});}
  }
  if(data.action==="context")return reply(200,{ok:true,purchasesEnabled:enabled&&settings.active!==true,active:settings.active===true,passRepurchasePending:settings.passRepurchasePending===true,mode:settings.mode??"production",catalog:catalog??{},...(binding?{obfuscatedAccountId:binding}:{}),...(!enabled?{reason:"native_billing_not_ready"}:settings.active===true?{reason:"membership_already_active"}:{})});
  if(!enabled||!catalog)return reply(503,{ok:false,reason:"native_billing_not_ready",status:"denied",active:false});
  const result=await verifyPurchase(runtime,rpc,{userId,productId:data.productId,token:data.purchaseToken,catalog,catalogHash:settings.catalogHash,mode:testing?"test":"production"});
  return reply(result.http,result.body);
 };
}
