import {accountBinding,assessReceipt,catalogFrom,HASH,object,ORIGINS,planFor,sha256,TOKEN,UUID} from "./policy.ts";
import {createGoogleProvider,serviceAccountFrom} from "./provider.ts";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
export type Dependencies={env:(name:string)=>string|undefined;fetchImpl?:typeof fetch;clock?:()=>number;providerFactory?:typeof createGoogleProvider};
async function boundedBody(req:Request):Promise<unknown>{
 if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error("invalid_content_type");
 if(Number(req.headers.get("content-length")??0)>12288||!req.body)throw Error("invalid_request");
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let length=0;
 try{for(;;){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>12288){await reader.cancel();throw Error("invalid_request");}chunks.push(r.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
function serviceKey(env:Dependencies["env"]):string{
 try{const value=JSON.parse(env("SUPABASE_SECRET_KEYS")??"{}");if(typeof value.default==="string"&&value.default.startsWith("sb_secret_"))return value.default;}catch{/* use platform's legacy server secret if present */}
 const legacy=env("SUPABASE_SERVICE_ROLE_KEY")??"";if(legacy.startsWith("eyJ"))return legacy;throw Error("server_not_configured");
}
export function createHandler({env,fetchImpl=fetch,clock=Date.now,providerFactory=createGoogleProvider}:Dependencies){
 const credential=serviceAccountFrom(env("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON"));
 const provider=credential?providerFactory(credential,fetchImpl,clock):null;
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
  try{data=await boundedBody(req);}catch{return reply(400,{ok:false,reason:"invalid_request"});}
  if(!object(data)||!(["context","verify"] as unknown[]).includes(data.action))return reply(400,{ok:false,reason:"invalid_request"});
  const keys=Object.keys(data).sort().join();
  if(data.action==="context"?keys!=="action":keys!=="action,productId,purchaseToken"||!planFor(data.productId)||typeof data.purchaseToken!=="string"||!TOKEN.test(data.purchaseToken))return reply(400,{ok:false,reason:"invalid_request"});
  let userId:string;
  try{
   const response=await fetchImpl(BASE+"/auth/v1/user",{headers:{apikey:PUBLISHABLE,Authorization:"Bearer "+jwt},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!response.ok)return reply(401,{ok:false,reason:"login_required"});const user=await response.json();
   if(!object(user)||typeof user.id!=="string"||!UUID.test(user.id)||user.is_anonymous===true||!user.email_confirmed_at)return reply(401,{ok:false,reason:"verified_account_required"});
   userId=user.id;
  }catch{return reply(503,{ok:false,reason:"authentication_unavailable"});}
  let key:string;try{key=serviceKey(env);}catch{return reply(503,{ok:false,reason:"native_billing_not_configured"});}
  async function rpc(action:string,args:Record<string,unknown>={}):Promise<any>{
   const response=await fetchImpl(BASE+"/rest/v1/rpc/vq_google_play_billing_v1",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_action:action,p_user_id:userId,...args}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error("billing_ledger_unavailable");const value=await response.json();if(!object(value))throw Error("invalid_ledger_response");return value;
  }
  let settings:any;
  try{settings=await rpc("context");}catch{return reply(503,{ok:false,reason:"native_billing_not_configured"});}
  const catalog=catalogFrom(settings.catalog),secret=env("GOOGLE_PLAY_ACCOUNT_BINDING_SECRET")??"";
  const production=settings.mode==="production"&&env("GOOGLE_PLAY_BILLING_ENABLED")==="true";
  const testing=settings.mode==="test"&&env("GOOGLE_PLAY_TEST_MODE")==="true";
  const configured=!!provider&&HASH.test(secret)&&!!catalog&&HASH.test(settings.catalogHash??"");
  const enabled=configured&&settings.purchasesEnabled===true&&(production||testing);
  if(data.action==="context")return reply(200,{ok:true,purchasesEnabled:enabled&&settings.active!==true,active:settings.active===true,mode:settings.mode??"production",catalog:catalog??{},...(configured?{obfuscatedAccountId:await accountBinding(userId,secret)}:{}),...(!enabled?{reason:"native_billing_not_ready"}:settings.active===true?{reason:"membership_already_active"}:{})});
  if(!enabled||!catalog||!provider)return reply(503,{ok:false,reason:"native_billing_not_ready",status:"denied",active:false});
  const fingerprint=await sha256(data.purchaseToken);
  let leaseId:string|undefined;
  try{
   const claim=await rpc("claim",{p_token_hash:fingerprint,p_product_id:data.productId,p_catalog_hash:settings.catalogHash});
   if(claim.ok!==true||!UUID.test(claim.leaseId??""))return reply(claim.reason==="verification_busy"?409:403,{ok:false,reason:claim.reason??"verification_unavailable",status:"denied",active:false});
   leaseId=claim.leaseId;
   const expected=await accountBinding(userId,secret);
   const receipt=assessReceipt(await provider.read(data.productId,data.purchaseToken),data.productId,expected,catalog,clock());
   if(receipt.decision==="denied"||(receipt.environment==="test")!==testing){
    await rpc("fail",{p_token_hash:fingerprint,p_lease_id:leaseId});
    return reply(403,{ok:false,reason:receipt.decision==="denied"?receipt.reason:"purchase_environment_mismatch",status:"denied",active:false});
   }
   // The raw token and linked token are never sent to PostgreSQL or logged.
   const {linkedPurchaseToken,...evidence}=receipt;
   const stored=await rpc("commit",{p_token_hash:fingerprint,p_product_id:data.productId,p_lease_id:leaseId,p_catalog_hash:settings.catalogHash,p_receipt:{...evidence,accountBinding:expected,...(linkedPurchaseToken?{linkedTokenHash:await sha256(linkedPurchaseToken)}:{})}});
   if(stored.ok!==true)return reply(403,{ok:false,reason:stored.reason??"receipt_not_committed",status:"denied",active:false});
   if(receipt.decision==="pending")return reply(200,{ok:true,status:"pending",active:false});
   if(receipt.decision!=="verified")return reply(200,{ok:true,status:"denied",active:false,reason:receipt.reason});
   // Nothing is acknowledged until an account-bound receipt is committed.
   if(!receipt.acknowledged)await provider.acknowledge(data.productId,data.purchaseToken);
   const final=await rpc("acknowledged",{p_token_hash:fingerprint,p_lease_id:leaseId,p_product_id:data.productId,p_catalog_hash:settings.catalogHash});
   if(final.ok!==true)return reply(503,{ok:false,reason:"receipt_reconciliation_required",status:"pending",active:false});
   return reply(200,{ok:true,status:"verified",active:final.active===true,mode:testing?"test":"production"});
  }catch{
   if(leaseId)try{await rpc("fail",{p_token_hash:fingerprint,p_lease_id:leaseId});}catch{/* lease expires; no client access granted */}
   return reply(503,{ok:false,reason:"purchase_verification_unavailable",status:"pending",active:false});
  }
 };
}
