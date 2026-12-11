import {notificationAAD} from "./crypto.ts";
import {parseNotification,RTDN_AUDIENCE,RTDN_PATH} from "./rtdn.ts";
import {createRuntime,type Dependencies,serviceKey} from "./runtime.ts";
import {boundedJson,constantEqual,createGooglePushVerifier} from "./transport.ts";
import {object} from "./policy.ts";
import {runReconciliation} from "./worker.ts";
export const RECONCILE_PATH="/functions/v1/google-play-billing/reconcile";
const reply=(status:number,body:Record<string,unknown>)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
function validServiceRequest(req:Request,path:string){const u=new URL(req.url);return req.method==="POST"&&!req.headers.has("origin")&&(u.pathname===path||u.pathname===path.replace("/functions/v1",""))&&!u.search&&req.headers.get("content-type")?.toLowerCase().startsWith("application/json");}
export function createRTDNHandler(deps:Dependencies){
 const runtime=createRuntime(deps),{env,fetchImpl,clock,vault}=runtime;
 const email=env("GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL")??"",subject=env("GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_SUBJECT")??"",subscription=env("GOOGLE_PLAY_RTDN_SUBSCRIPTION")??"";
 const configured=runtime.configured&&/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(email)&&/^\d{10,30}$/.test(subject)&&/^projects\/[a-z0-9-]{4,63}\/subscriptions\/[A-Za-z][A-Za-z0-9._~+%-]{2,254}$/.test(subscription);
 const verify=createGooglePushVerifier({audience:RTDN_AUDIENCE,email,subject},fetchImpl,clock);
 return async(req:Request)=>{
  if(!validServiceRequest(req,RTDN_PATH))return reply(400,{ok:false,reason:"invalid_push_request"});
  if(!configured||!vault||env("GOOGLE_PLAY_RTDN_ENABLED")!=="true")return reply(503,{ok:false,reason:"rtdn_not_configured"});
  try{await verify(req.headers.get("authorization")??"");}catch{return reply(401,{ok:false,reason:"invalid_push_identity"});}
  let event;
  try{event=await parseNotification(await boundedJson(req,49152),subscription,clock());}catch{return reply(400,{ok:false,reason:"invalid_notification"});}
  try{
   const envelope=await vault.seal(event.canonical,notificationAAD(subscription,event.id));
   const stored=await runtime.worker("enqueue",{subscription,id:event.id,digest:event.digest,kind:event.kind,eventAt:event.eventAt,envelope});
   if(stored.ok!==true)return reply(stored.reason==="notification_conflict"?409:503,{ok:false,reason:"notification_not_persisted"});
   return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
  }catch{return reply(503,{ok:false,reason:"notification_not_persisted"});}
 };
}
export function createReconcileHandler(deps:Dependencies){
 const runtime=createRuntime(deps);
 return async(req:Request)=>{
  if(!validServiceRequest(req,RECONCILE_PATH))return reply(400,{ok:false,reason:"invalid_worker_request"});
  let key:string;try{key=serviceKey(deps.env);}catch{return reply(503,{ok:false,reason:"reconciliation_not_configured"});}
  // This existing server credential authenticates the scheduler only. RTDN
  // never accepts it in place of the Google OIDC signature.
  if(!constantEqual(req.headers.get("apikey")??"",key)||!constantEqual(req.headers.get("authorization")??"","Bearer "+key))return reply(401,{ok:false,reason:"server_only"});
  try{const b=await boundedJson(req,1024);if(!object(b)||Object.keys(b).join()!=="action"||b.action!=="run")throw Error();}catch{return reply(400,{ok:false,reason:"invalid_worker_request"});}
  try{return reply(200,await runReconciliation(runtime));}catch{return reply(503,{ok:false,reason:"reconciliation_unavailable"});}
 };
}
