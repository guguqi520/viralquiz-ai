/**
 * Ordinary LIVE Premium question reader; Auth principal verified by Supabase.
 * No browser-supplied identity or payment evidence is trusted. The private
 * Postgres RPC independently verifies billing/content release, attested Live
 * payment, immutable ownership, refund/revocation and editorial publication.
 * Both production release controls currently remain CLOSED.
 */
const ORIGIN="https://playviralquiz.com";
const SUPABASE="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const USER_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUESTION_ID=/^gq-[a-z0-9][a-z0-9-]{6,63}$/;
const HEADERS={
 "Content-Type":"application/json",
 "Cache-Control":"private, no-store",
 "Vary":"Origin",
 "Access-Control-Allow-Origin":ORIGIN,
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info",
};
const deny=(reason:string,status=403)=>Response.json({
 ok:false,reason,contentBank:"general_content",contentDelivered:false,
 entitlementGranted:false,adultAccess:false,liveCheckoutEnabled:false,
},{status,headers:HEADERS});
export type VerifyAuth=(token:string)=>Promise<string|null>;
export async function verifyWithProjectAuth(token:string):Promise<string|null>{
 const res=await fetch(SUPABASE+"/auth/v1/user",{
  method:"GET",headers:{"apikey":PUBLISHABLE,
  "Authorization":"Bearer "+token,"Accept":"application/json"},
  cache:"no-store",redirect:"error",
 });
 if(!res.ok)return null;
 const raw:unknown=await res.json();
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const id=(raw as {id?:unknown}).id;
 return typeof id==="string"&&USER_ID.test(id)?id:null;
}
/** Only server-only verified-RPC results can be delivered. No TEST grants. */
export type ReadVerifiedQuestion=(userId:string,questionId:string)=>Promise<unknown>;
function privateServerKey():string{
 try{
  const keys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");
  if(typeof keys.default==="string"&&keys.default.startsWith("sb_secret_"))return keys.default;
 }catch{}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(legacy.startsWith("eyJ"))return legacy;
 throw Error("missing_server_credentials");
}
export const readFromVerifiedLiveDatabase:ReadVerifiedQuestion=async(userId,questionId)=>{
 const key=privateServerKey();
 const r=await fetch(SUPABASE+"/rest/v1/rpc/vq_general_premium_question_read_v1",{
  method:"POST",cache:"no-store",redirect:"error",
  headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify({p_user_id:userId,p_question_id:questionId})
 });
 if(!r.ok)throw Error("member_rpc_unavailable");
 return r.json();
};
export async function handleGeneralContentRead(
 req:Request,verify:VerifyAuth=verifyWithProjectAuth,
 read:ReadVerifiedQuestion=readFromVerifiedLiveDatabase,
):Promise<Response>{
 if(req.headers.get("origin")!==ORIGIN)return deny("invalid_origin",403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:HEADERS});
 if(req.method!=="POST")return deny("method_not_allowed",405);
 const lengthHeader=req.headers.get("content-length");
 if(lengthHeader!==null&&(!/^\d+$/.test(lengthHeader)||
    !Number.isSafeInteger(Number(lengthHeader))))
   return deny("invalid_request",400);
 if(lengthHeader!==null&&Number(lengthHeader)>256)
   return deny("request_too_large",413);
 // Limit actual bytes for chunked and Content-Length-free requests.
 if(!req.body)return deny("invalid_request",400);
 const reader=req.body.getReader();
 const chunks:Uint8Array[]=[];
 let size=0,bytes:Uint8Array;
 try{
  while(true){
   const next=await reader.read();
   if(next.done)break;
   size+=next.value.byteLength;
   if(size>256){void reader.cancel().catch(()=>{});return deny("request_too_large",413);}
   chunks.push(next.value);
  }
  if(size===0||(lengthHeader!==null&&size!==Number(lengthHeader)))
   return deny("invalid_request",400);
  bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 }catch{return deny("invalid_request",400)}
 finally{reader.releaseLock();}
 let action:unknown,questionId:unknown;
 try{
  const raw:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||
     Object.keys(raw).length!==2)return deny("invalid_request",400);
  action=(raw as {action?:unknown}).action;
  questionId=(raw as {question_id?:unknown}).question_id;
 }catch{return deny("invalid_request",400)}
 if(action!=="get_question"||typeof questionId!=="string"||
    !QUESTION_ID.test(questionId))return deny("unsupported_action",400);
 const header=req.headers.get("authorization")??"";
 if(!header.startsWith("Bearer "))return deny("authentication_required",401);
 const jwt=header.slice(7);
 if(jwt.length>8192||jwt.split(".").length!==3||!(/^[A-Za-z0-9_.-]+$/).test(jwt))
   return deny("invalid_user_token",401);
 let id:string|null;
 try{id=await verify(jwt)}catch{return deny("authentication_unavailable",503)}
 if(!id||!USER_ID.test(id))return deny("authentication_required",401);
 // Auth was independently verified above. Only this server-controlled
 // RPC may decide entitlement and content; never trust caller metadata.
 let result:unknown;
 try{result=await read(id,questionId);}
 catch{return deny("premium_service_unavailable",503);}
 if(!result||typeof result!=="object"||Array.isArray(result))
   return deny("invalid_private_read_response",503);
 const response=result as Record<string,unknown>;
 if(response.ok!==true)
   return deny(typeof response.reason==="string"?response.reason:"entitlement_not_available",403);
 const question=response.question;
 if(!question||typeof question!=="object"||Array.isArray(question))
   return deny("invalid_private_question",503);
 const record=question as Record<string,unknown>;
 if(record.question_id!==questionId||typeof record.question_en!=="string"||
    !Array.isArray(record.options_en)||record.options_en.length!==4)
   return deny("invalid_private_question",503);
 // Projection of the signed-off question fields only, not DB rows, answers,
 // audit metadata, correct option, billing receipts, or private keys.
 const allowed=["question_id","question_en","question_zh",
                "options_en","options_zh","hints_en","hints_zh"] as const;
 const projected:Record<string,unknown>={};
 for(const key of allowed)if(Object.hasOwn(record,key))projected[key]=record[key];
 return Response.json({ok:true,question:projected,contentBank:"general_content",
  contentDelivered:true,entitlementGranted:false,liveCheckoutEnabled:false},
  {status:200,headers:HEADERS});
}
export default {fetch(req:Request){
 return handleGeneralContentRead(req);
}};
