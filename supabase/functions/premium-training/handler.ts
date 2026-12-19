import {readTrainingActionBody} from "./request-body.ts";
type Shape=Record<string,unknown>;
export type TrainingAction="overview"|"start"|"get"|"hint"|"answer"|"reset";
export type TrainingDependencies={
 verifyUser:(token:string)=>Promise<{id:string;email_confirmed_at?:string|null}|null>;
 executeRpc:(userId:string,action:TrainingAction,payload:Shape,observedPlatform:"web"|"android"|"ios")=>Promise<Shape>;
};
export const TRACKS=["logic","numbers","patterns","probability","planning","words"] as const;
export const UNITS=[
 "logic-ordering","logic-exclusion","logic-case-table","numbers-decomposition","numbers-compensation","numbers-cycles",
 "patterns-differences","patterns-interleaving","patterns-rule-check",
 "probability-counting","probability-complement","probability-two-draws",
 "planning-routes","planning-states","planning-scheduling",
 "words-relations","words-quantifiers","words-conditionals"
] as const;
const LOCALES=["en","zh-CN","es","pt-BR","ja","de","fr"];
const ORIGINS=new Set(["https://playviralquiz.com","https://localhost","capacitor://localhost"]);
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const QID=/^gq-[a-z0-9][a-z0-9-]{6,63}$/;
function object(v:unknown):v is Shape{return v!==null&&typeof v==="object"&&!Array.isArray(v);}
function exact(v:Shape,keys:string[]){return Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));}
function id(v:unknown){return typeof v==="string"&&UUID.test(v);}
function question(v:unknown){return typeof v==="string"&&QID.test(v);}
function integer(v:unknown,min:number,max:number){return typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=max;}
function choice(v:unknown,values:readonly string[]){return typeof v==="string"&&values.includes(v);}
export function validateTrainingRequest(raw:unknown):{action:TrainingAction;payload:Shape}|null{
 if(!object(raw))return null;
 const keys=["action","session_id","question_id"];
 let valid=false;
 switch(raw.action){
  case "overview":valid=exact(raw,["action","locale"])&&choice(raw.locale,LOCALES);break;
  case "start":valid=exact(raw,["action","track","mode","locale","request_id",...Object.hasOwn(raw,"unit_id")?["unit_id"]:[]])
   &&choice(raw.track,TRACKS)&&choice(raw.mode,["learn","checkpoint","review","practice"])
   &&(raw.mode!=="practice"||Object.hasOwn(raw,"unit_id"))
   &&choice(raw.locale,LOCALES)&&id(raw.request_id)
   &&(!Object.hasOwn(raw,"unit_id")||choice(raw.unit_id,UNITS));break;
  case "get":valid=exact(raw,keys)&&id(raw.session_id)&&question(raw.question_id);break;
  case "hint":valid=exact(raw,[...keys,"hint_index"])&&id(raw.session_id)&&question(raw.question_id)&&integer(raw.hint_index,1,3);break;
  case "answer":valid=exact(raw,[...keys,"selected_index","confidence"])&&id(raw.session_id)&&question(raw.question_id)
   &&integer(raw.selected_index,0,3)&&choice(raw.confidence,["sure","unsure"]);break;
  case "reset":valid=exact(raw,["action","confirmation"])&&raw.confirmation==="RESET_MY_TRAINING";break;
 }
 if(!valid)return null;
 const {action,...payload}=raw;
 return {action:action as TrainingAction,payload};
}
export async function handleTrainingRequest(req:Request,deps:TrainingDependencies):Promise<Response>{
 const origin=req.headers.get("origin")??"";
 const headers={"Content-Type":"application/json","Cache-Control":"private, no-store","Pragma":"no-cache",
  "Vary":"Origin","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
  "Access-Control-Allow-Origin":ORIGINS.has(origin)?origin:"https://playviralquiz.com",
  "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS"};
 const reply=(status:number,reason:string,value?:Shape)=>Response.json(value??{ok:false,reason},{status,headers});
 if(!ORIGINS.has(origin))return reply(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"method_not_allowed");
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")??""))return reply(400,"invalid_json");
 const bearer=req.headers.get("authorization")??"";
 if(!bearer.startsWith("Bearer "))return reply(401,"login_required");
 const token=bearer.slice(7);
 if(token.length<20||token.length>8192||token.split(".").length!==3)return reply(401,"login_required");
 const parsed=await readTrainingActionBody(req);
 if(!parsed.ok)return reply(parsed.status,parsed.reason);
 const routed=validateTrainingRequest(parsed.data);
 if(!routed)return reply(400,"invalid_request");
 let user;
 try{user=await deps.verifyUser(token);}catch{return reply(503,"authentication_unavailable");}
 if(!user||!id(user.id)||typeof user.email_confirmed_at!=="string"||!user.email_confirmed_at)return reply(401,"verified_email_required");
 try{
  const observedPlatform=origin==="https://localhost"?"android":origin==="capacitor://localhost"?"ios":"web";
  const result=await deps.executeRpc(user.id,routed.action,routed.payload,observedPlatform);
  if(result.ok===true)return reply(200,"ok",result);
  const reason=typeof result.reason==="string"?result.reason:"training_unavailable";
  const status=reason==="rate_limited"?429:reason==="invalid_request"?400:
   ["practice_content_unavailable","track_content_unavailable","unit_content_unavailable","unit_locale_unavailable","language_content_unavailable","session_expired","session_replaced","content_changed","answer_conflict","request_conflict","question_order","hint_order"].includes(reason)?409:
   reason==="session_not_available"?404:503;
  return reply(["entitlement_not_available","content_not_available","hints_disabled","verified_email_required","server_only"].includes(reason)?403:status,reason,result);
 }catch{return reply(503,"training_unavailable");}
}
