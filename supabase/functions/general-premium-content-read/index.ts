/**
 * Independent all-ages Premium content-read boundary (NOT LIVE).
 * Validates an Auth session but NEVER returns a question or an entitlement.
 * Do not connect Stripe TEST preview, premium_private, or public JSON here.
 *
 * This deployable shell is hard-denied until an independently reviewed
 * server-side production entitlement, content release and revocation design
 * are implemented. No environment flag can enable it.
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
/** Authentication is server-verified; even a valid member gets no content. */
export async function handleGeneralContentRead(
 req:Request,verify:VerifyAuth=verifyWithProjectAuth,
):Promise<Response>{
 if(req.headers.get("origin")!==ORIGIN)return deny("invalid_origin",403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:HEADERS});
 if(req.method!=="POST")return deny("method_not_allowed",405);
 const contentLength=Number(req.headers.get("content-length")??"0");
 if(!Number.isSafeInteger(contentLength)||contentLength<0||contentLength>256)
   return deny("invalid_request",413);
 let action:unknown,questionId:unknown;
 try{
  const raw:unknown=await req.json();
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
 // INTENTIONAL PERMANENT DENIAL until a separately authorized implementation
 // replaces this shell. No database queries, paid content or TEST grants.
 return deny("ordinary_premium_content_not_released",403);
}
export default {fetch(req:Request){
 return handleGeneralContentRead(req);
}};
