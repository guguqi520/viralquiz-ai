// Isolated all-ages TEST sample. Does not grant Premium courses or adult access.
// The project's GoTrue /auth/v1/user endpoint validates each user JWT.
// This supports legacy signed user sessions that @supabase/server@1 user mode
// does not accept. Never trust decoded-but-unverified token claims.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {decideSandboxSample} from "./policy.ts";
const ORIGIN="https://playviralquiz.com";
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLIC_KEY="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEADERS={
 "Content-Type":"application/json","Cache-Control":"private, no-store",
 "Access-Control-Allow-Origin":ORIGIN,"Vary":"Origin",
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
};
const reject=(reason:string,status=403)=>Response.json({
 ok:false,reason,mode:"stripe_test",sandboxSampleAvailable:false,
 entitlementGranted:false,adultAccess:false,paymentCreated:false,
},{status,headers:HEADERS});
function privateKey():string|null{
 // Supabase newer keys are a JSON object; legacy service role is an isolated
 // server environment variable. Never send either to the browser.
 let current="";
 try{
   const keys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"null");
   if(keys&&typeof keys.default==="string")current=keys.default;
 }catch{}
 if(!current)current=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 return (current.startsWith("sb_secret_")||current.startsWith("eyJ"))&&
   current.length>=24?current:null;
}
async function verifiedUser(jwt:string):Promise<string|null>{
 const response=await fetch(API+"/auth/v1/user",{
   method:"GET",headers:{"apikey":PUBLIC_KEY,
      "Authorization":"Bearer "+jwt,"Accept":"application/json"},
   cache:"no-store",redirect:"error",
 });
 if(!response.ok)return null;
 const data:unknown=await response.json();
 if(!data||typeof data!=="object"||Array.isArray(data))return null;
 const id=(data as {id?:unknown}).id;
 return typeof id==="string"&&UUID.test(id)?id:null;
}
async function privatePreview(caller:string):Promise<unknown>{
 const key=privateKey();
 if(!key)throw Error("private_test_database_disabled");
 const response=await fetch(API+"/rest/v1/rpc/general_test_member_preview",{
   method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,
      "Content-Type":"application/json","Accept":"application/json"},
   body:JSON.stringify({p_user_id:caller}),cache:"no-store",redirect:"error",
 });
 if(!response.ok)throw Error("restricted_private_preview_unavailable");
 return await response.json() as unknown;
}
async function handle(req:Request):Promise<Response>{
 if(req.method!=="POST")return reject("method_not_allowed",405);
 if(req.headers.get("origin")!==ORIGIN)return reject("origin_not_allowed",403);
 const len=Number(req.headers.get("content-length")??"0");
 if(!Number.isSafeInteger(len)||len<0||len>512)return reject("invalid_body",413);
 let action:unknown;
 try{
   const data=await req.json();
   if(!data||typeof data!=="object"||Array.isArray(data)||
      Object.keys(data).length!==1)return reject("invalid_request",400);
   action=(data as {action?:unknown}).action;
 }catch{return reject("invalid_json",400)}
 if(action!=="get_sample")return reject("unsupported_action",400);
 // All denials are fail-closed. A publishable key without a verified user JWT
 // never reaches the private receipt lookup.
 const auth=req.headers.get("authorization")??"";
 if(!auth.startsWith("Bearer "))return reject("authentication_required",401);
 const jwt=auth.slice(7);
 if(jwt.length>8192||jwt.split(".").length!==3||
    !/^[A-Za-z0-9_.-]+$/.test(jwt))
   return reject("invalid_user_token",401);
 let caller:string|null=null;
 try{caller=await verifiedUser(jwt)}
 catch{return reject("auth_server_unavailable",503)}
 if(!caller)return reject("auth_server_rejected_user",401);
 const allowed=Deno.env.get("GENERAL_TEST_ALLOWED_USER_ID")??"";
 const enabled=Deno.env.get("GENERAL_TEST_SAMPLE_ACCESS_ENABLED")==="true";
 if(!UUID.test(allowed)||allowed.toLowerCase()!==caller.toLowerCase()||!enabled)
   return reject("sandbox_sample_locked",403);
 let preview:unknown;
 try{preview=await privatePreview(caller)}
 catch{return reject("private_billing_unavailable",503)}
 const decision=decideSandboxSample(preview,Date.now(),{
   featureEnabled:enabled,allowedUser:true,
 });
 if(!decision.sampleAvailable)return reject("no_current_test_billing_evidence",403);
 return Response.json({
   ok:true,mode:"stripe_test",sandboxSampleAvailable:true,
   planId:decision.planId,
   question:"What comes next: 2, 6, 12, 20, 30, ?",
   options:["36","40","42","44"],
   entitlementGranted:false,adultAccess:false,paymentCreated:false,
 },{headers:HEADERS});
}
export default {fetch(req:Request){
 if(req.method==="OPTIONS"){
   if(req.headers.get("origin")!==ORIGIN)return reject("origin_not_allowed",403);
   return new Response(null,{status:204,headers:HEADERS});
 }
 return handle(req);
}};
