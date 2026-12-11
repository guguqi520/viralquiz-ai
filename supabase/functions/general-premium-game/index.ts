import {readPremiumActionBody} from "./request-body.ts";
import {premiumActionRoute} from "./action-route.ts";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ORIGIN="https://playviralquiz.com";
const ORIGINS=new Set([ORIGIN,"https://localhost","capacitor://localhost"]);
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const baseHeaders={"Content-Type":"application/json","Cache-Control":"private, no-store","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","X-Content-Type-Options":"nosniff"};
function serverKey(){
 try{const v=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");if(typeof v.default==="string"&&v.default.startsWith("sb_secret_"))return v.default;}catch{}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(legacy.startsWith("eyJ"))return legacy;
 throw Error("missing_server_credentials");
}
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin")??"";
 const headers={...baseHeaders,"Access-Control-Allow-Origin":ORIGINS.has(origin)?origin:ORIGIN};
 const answer=(status:number,reason:string,value?:unknown)=>Response.json(value??{ok:false,reason},{status,headers});
 if(!ORIGINS.has(origin))return answer(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return answer(405,"method_not_allowed");
 const t=(req.headers.get("authorization")??"").replace(/^Bearer /,"");
 if(t.length<20||t.length>8192||t.split(".").length!==3)return answer(401,"login_required");
 const parsed=await readPremiumActionBody(req);
 if(!parsed.ok)return answer(parsed.status,parsed.reason);
 const data=parsed.data;
 const route=premiumActionRoute(data);
 if(!route)return answer(400,"invalid_request");
 const {rpcName,args}=route;
 let userId;
 try{const r=await fetch(BASE+"/auth/v1/user",{headers:{"apikey":PUB,"Authorization":"Bearer "+t},cache:"no-store",redirect:"error"});
 if(!r.ok)return answer(401,"login_required");
 const user=await r.json();if(!UUID.test(user?.id??""))return answer(401,"login_required");userId=user.id;
 }catch{return answer(503,"authentication_unavailable")}
 try{
  const key=serverKey();
  const r=await fetch(BASE+"/rest/v1/rpc/"+rpcName,{method:"POST",cache:"no-store",redirect:"error",
   headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
   body:JSON.stringify({p_user_id:userId,...args})});
  if(!r.ok)return answer(503,"premium_service_unavailable");
  const result=await r.json();
  if(result?.ok!==true)return answer(403,result?.reason??"membership_not_available");
  return answer(200,"ok",result);
 }catch{return answer(503,"premium_service_unavailable")}
});
