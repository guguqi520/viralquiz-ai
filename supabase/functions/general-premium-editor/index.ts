/**
 * ViralQuiz private Premium editor API.
 * The browser contains only a safe publishable key; this server verifies
 * each JWT via GoTrue, then uses a server-only secret for one narrowly
 * allowlisted RPC. DB role checks are repeated INSIDE the private gateway.
 * No billing, publishing, 18+, or subscription actions exist here.
 */
const PROJECT="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const ALLOWED=new Set(["https://playviralquiz.com","https://guguqi520.github.io"]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QID=/^gq-[a-z0-9][a-z0-9-]{6,63}$/;
const HASH=/^[a-f0-9]{64}$/;
const CHECKS=["fact_check","translation_check","answer_check","source_check","play_value_check"];
export type EditorAction="status"|"list"|"approve"|"reject"|"release_status";
export type EditorDependencies={
 verifyUser:(token:string)=>Promise<{id:string}|null>;
 executePrivateRpc:(userId:string,action:EditorAction,payload:Record<string,unknown>)=>Promise<unknown>;
};
function headers(origin:string):HeadersInit{
 return {"Content-Type":"application/json","Cache-Control":"private, no-store",
  "Pragma":"no-cache","Vary":"Origin","Referrer-Policy":"no-referrer",
  "X-Content-Type-Options":"nosniff",
  "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS",
  "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info"};
}
function reply(origin:string,status:number,reason:string,data?:Record<string,unknown>){
 return Response.json(data??{ok:false,error:reason},{status,headers:headers(origin)});
}
function shape(raw:unknown):raw is Record<string,unknown>{
 return raw!==null&&typeof raw==="object"&&!Array.isArray(raw);
}
function exactKeys(raw:Record<string,unknown>,keys:string[]):boolean{
 return Object.keys(raw).every(k=>keys.includes(k));
}
function validNotes(raw:unknown):boolean{
 return typeof raw==="string"&&raw.trim().length>=20&&raw.trim().length<=2000;
}
export function validateEditorRequest(raw:unknown):{action:EditorAction;payload:Record<string,unknown>}|null{
 if(!shape(raw)||!exactKeys(raw,["action","filter","limit","offset","reviews",
  "question_id","snapshot_sha256","review_notes"]))return null;
 const action=raw.action;
 if(!["status","list","approve","reject","release_status"].includes(String(action)))return null;
 if(action==="status"||action==="release_status"){
  if(Object.keys(raw).length!==1)return null;
  return {action,payload:{}} as {action:EditorAction;payload:Record<string,unknown>};
 }
 if(action==="list"){
  if(!exactKeys(raw,["action","filter","limit","offset"]))return null;
  const filter=raw.filter??"ready",limit=raw.limit??20,offset=raw.offset??0;
  if(!["ready","blocked","all","approved","rejected"].includes(String(filter))||
     !Number.isInteger(limit)||!(Number(limit)>=1&&Number(limit)<=50)||
     !Number.isInteger(offset)||!(Number(offset)>=0&&Number(offset)<=10000))return null;
  return {action:"list",payload:{filter,limit,offset}};
 }
 if(action==="approve"){
  if(!exactKeys(raw,["action","reviews"])||!Array.isArray(raw.reviews)||
     raw.reviews.length<1||raw.reviews.length>100)return null;
  const seen=new Set<string>();
  for(const r of raw.reviews){
   if(!shape(r)||!exactKeys(r,["question_id","content_sha256","checks","review_notes"])||
       typeof r.question_id!=="string"||!QID.test(r.question_id)||
       seen.has(r.question_id)||
       typeof r.content_sha256!=="string"||!HASH.test(r.content_sha256)||
       !validNotes(r.review_notes)||!shape(r.checks)||
       Object.keys(r.checks).length!==5||
       !CHECKS.every(k=>(r.checks as Record<string,unknown>)[k]==="PASS"))return null;
   seen.add(r.question_id);
  }
  return {action:"approve",payload:{reviews:raw.reviews}};
 }
 if(!exactKeys(raw,["action","question_id","snapshot_sha256","review_notes"])||
    typeof raw.question_id!=="string"||!QID.test(raw.question_id)||
    typeof raw.snapshot_sha256!=="string"||!HASH.test(raw.snapshot_sha256)||
    !validNotes(raw.review_notes))return null;
 return {action:"reject",payload:{question_id:raw.question_id,
   snapshot_sha256:raw.snapshot_sha256,review_notes:raw.review_notes}};
}
function secret():string{
 let value="";
 try{
  const raw=Deno.env.get("SUPABASE_SECRET_KEYS");
  if(raw){
   const keys:unknown=JSON.parse(raw);
   if(shape(keys)&&typeof keys.default==="string"&&keys.default.startsWith("sb_secret_"))
     value=keys.default;
  }
 }catch{ /* Fail closed if new server-managed secret unavailable. */ }
 if(!value)value=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(!value || (!value.startsWith("sb_secret_")&&!value.startsWith("eyJ")))
   throw Error("No server-only Supabase credential");
 return value;
}
async function getUser(jwt:string):Promise<{id:string}|null>{
 const response=await fetch(PROJECT+"/auth/v1/user",{
  method:"GET",cache:"no-store",redirect:"error",
  headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+jwt,
   "Accept":"application/json"}});
 if(!response.ok)return null;
 const body:unknown=await response.json();
 if(!shape(body)||typeof body.id!=="string"||!UUID.test(body.id))return null;
 return {id:body.id};
}
async function dbRpc(userId:string,action:EditorAction,payload:Record<string,unknown>){
 const key=secret();
 const isRelease=action==="release_status";
 const path=isRelease?"/rest/v1/rpc/vq_premium_release_preflight_v1":
                    "/rest/v1/rpc/vq_premium_editor_gateway_v1";
 const body=isRelease?{p_editor_user_id:userId}:
                      {p_editor_user_id:userId,p_action:action,p_payload:payload};
 const response=await fetch(PROJECT+path,{
  method:"POST",cache:"no-store",redirect:"error",
  headers:{"apikey":key,"Authorization":"Bearer "+key,
   "Content-Type":"application/json","Accept":"application/json"},
  body:JSON.stringify(body)});
 // Do not return internal database or authentication errors to browsers.
 if(!response.ok)throw new Error("private_gateway_denied");
 const data:unknown=await response.json();
 if(!shape(data)||data.ok!==true)throw new Error("invalid_private_gateway_response");
 return data;
}
export async function handlePremiumEditor(req:Request,deps:EditorDependencies={
 verifyUser:getUser,executePrivateRpc:dbRpc
}):Promise<Response>{
 const origin=req.headers.get("origin")??"";
 if(!ALLOWED.has(origin))return reply("null",403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
 if(req.method!=="POST")return reply(origin,405,"method_not_allowed");
 const auth=req.headers.get("authorization")??"";
 if(!auth.startsWith("Bearer "))return reply(origin,401,"login_required");
 const jwt=auth.slice(7);
 if(jwt.length<15||jwt.length>8192||jwt.split(".").length!==3||
    !/^[A-Za-z0-9_.-]+$/.test(jwt))return reply(origin,401,"invalid_session");
 const len=Number(req.headers.get("content-length")??"0");
 if(!Number.isFinite(len)||len<0||len>131072)
  return reply(origin,413,"request_too_large");
 let input:unknown;
 try{
  const raw=await req.text();
  if(raw.length>131072)return reply(origin,413,"request_too_large");
  input=JSON.parse(raw);
 }catch{return reply(origin,400,"invalid_json");}
 const parsed=validateEditorRequest(input);
 if(!parsed)return reply(origin,400,"invalid_review_request");
 let user:{id:string}|null;
 try{user=await deps.verifyUser(jwt)}
 catch{return reply(origin,503,"login_verification_unavailable");}
 if(!user||!UUID.test(user.id))return reply(origin,401,"login_required");
 try{
  const data=await deps.executePrivateRpc(user.id,parsed.action,parsed.payload);
  if(!shape(data)||data.ok!==true)return reply(origin,503,"private_gateway_unavailable");
  return reply(origin,200,"ok",data);
 }catch{
  // Bad reviewer role, changed snapshot, failed checks, database outage:
  // none may fall back to a browser or TEST permission.
  return reply(origin,403,"editor_permission_or_review_denied");
 }
}
export default {fetch(req:Request){return handlePremiumEditor(req)}};
