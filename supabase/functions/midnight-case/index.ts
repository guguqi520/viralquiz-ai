/**
 * Strict, byte-bounded request parser for the private Premium game gateway.
 * Security rule: reject oversized/chunked bodies before JSON parsing or Auth.
 * Never fetches identity or billing, never publishes content.
 */
export type ParsedPremiumAction =
  | {ok:true; data:Record<string,unknown>}
  | {ok:false; status:number; reason:string};

export async function readPremiumActionBody(req:Request):Promise<ParsedPremiumAction>{
  const declared=req.headers.get("content-length");
  if(declared!==null){
    if(!/^\d{1,6}$/.test(declared)||!Number.isSafeInteger(Number(declared)))
      return {ok:false,status:400,reason:"invalid_request"};
    if(Number(declared)>800)
      return {ok:false,status:413,reason:"request_too_large"};
  }
  if(!req.body)return {ok:false,status:400,reason:"invalid_json"};
  const reader=req.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try{
    while(true){
      const next=await reader.read();
      if(next.done)break;
      size+=next.value.byteLength;
      if(size>800){
        void reader.cancel().catch(()=>{});
        return {ok:false,status:413,reason:"request_too_large"};
      }
      chunks.push(next.value);
    }
  }catch{
    return {ok:false,status:400,reason:"invalid_request"};
  }finally{
    reader.releaseLock();
  }
  if(size===0||(declared!==null&&size!==Number(declared)))
    return {ok:false,status:400,reason:"invalid_request"};
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  try{
    const raw:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if(!raw||typeof raw!=="object"||Array.isArray(raw))
      return {ok:false,status:400,reason:"invalid_request"};
    return {ok:true,data:raw as Record<string,unknown>};
  }catch{
    return {ok:false,status:400,reason:"invalid_json"};
  }
}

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
 const id=data.id,choice=data.choice;
 if(Object.keys(data).length!==2||typeof id!=="string"||!/^mn1-(detective|horror|ghost|escape|twist)-(00[1-9]|0[1-9][0-9]|100)$/.test(id)
  ||typeof choice!=="number"||!Number.isInteger(choice)||choice< -1||choice>3)return answer(400,"invalid_request");
 const rpcName="vq_midnight_case_v1",args={p_case_id:id,p_choice:choice};
 let userId;
 try{const r=await fetch(BASE+"/auth/v1/user",{headers:{"apikey":PUB,"Authorization":"Bearer "+t},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!r.ok)return answer(401,"login_required");
 const user=await r.json();if(!user?.email_confirmed_at||!UUID.test(user?.id??""))return answer(401,"login_required");userId=user.id;
 }catch{return answer(503,"authentication_unavailable")}
 try{
  const key=serverKey();
  const r=await fetch(BASE+"/rest/v1/rpc/"+rpcName,{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
   headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},
   body:JSON.stringify({p_user_id:userId,...args})});
  if(!r.ok)return answer(503,"premium_service_unavailable");
  const result=await r.json();
  if(result?.ok!==true)return result?.reason==="entitlement_not_available"?answer(403,"membership_required"):answer(503,"case_unavailable");
  return answer(200,"ok",result);
 }catch{return answer(503,"premium_service_unavailable")}
});
