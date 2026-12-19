import {handleTrainingRequest} from "./handler.ts";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
function serverKey(){
 try{const value=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");if(typeof value.default==="string"&&value.default.startsWith("sb_secret_"))return value.default;}catch{}
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
 if(legacy.startsWith("eyJ"))return legacy;
 throw Error("missing_server_credentials");
}
Deno.serve((req:Request)=>handleTrainingRequest(req,{
 async verifyUser(token){
  const r=await fetch(BASE+"/auth/v1/user",{headers:{apikey:PUB,Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!r.ok)return null;
  const user=await r.json();
  return {id:user.id,email_confirmed_at:user.email_confirmed_at};
 },
 async executeRpc(userId,action,payload,observedPlatform){
  const key=serverKey();
  const r=await fetch(BASE+"/rest/v1/rpc/vq_premium_training_observed_v1",{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),
   headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
   body:JSON.stringify({p_user_id:userId,p_action:action,p_payload:payload,p_platform:observedPlatform})});
  if(!r.ok)throw Error("training_rpc_unavailable");
  return await r.json();
 }
}));
