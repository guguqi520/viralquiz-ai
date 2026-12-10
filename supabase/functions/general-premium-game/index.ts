const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const ORIGIN="https://playviralquiz.com";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const QID=/^gq-[a-z0-9][a-z0-9-]{6,63}$/;
const headers={"Content-Type":"application/json","Cache-Control":"private, no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin","X-Content-Type-Options":"nosniff"};
const answer=(status:number,reason:string,value?:unknown)=>Response.json(value??{ok:false,reason},{status,headers});
function serverKey(){
 try{const v=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");if(typeof v.default==="string"&&v.default.startsWith("sb_secret_"))return v.default;}catch{}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(legacy.startsWith("eyJ"))return legacy;
 throw Error("missing_server_credentials");
}
Deno.serve(async(req)=>{
 if(req.headers.get("origin")!==ORIGIN)return answer(403,"invalid_origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return answer(405,"method_not_allowed");
 const t=(req.headers.get("authorization")??"").replace(/^Bearer /,"");
 if(t.length<20||t.length>8192||t.split(".").length!==3)return answer(401,"login_required");
 let data;
 try{const raw=await req.text();if(raw.length>800)return answer(413,"request_too_large");data=JSON.parse(raw);}
 catch{return answer(400,"invalid_json")}
 if(!data||typeof data!=="object"||Array.isArray(data))return answer(400,"invalid_request");
 let rpcName,args;
 if(data.action==="list"&&Object.keys(data).length===1){rpcName="vq_general_premium_question_index_v1";args={p_limit:5};}
 else if(data.action==="get"&&Object.keys(data).length===2&&typeof data.question_id==="string"&&QID.test(data.question_id)){
  rpcName="vq_general_premium_question_read_v1";args={p_question_id:data.question_id};
 }else if(data.action==="answer"&&Object.keys(data).length===3&&typeof data.question_id==="string"&&QID.test(data.question_id)&&
  Number.isInteger(data.selected_index)&&data.selected_index>=0&&data.selected_index<=3){
  rpcName="vq_general_premium_answer_check_v1";args={p_question_id:data.question_id,p_selected_index:data.selected_index};
 }else return answer(400,"invalid_request");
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