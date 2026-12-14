import {HASH,object} from "./policy.ts";
import {createGoogleProvider,serviceAccountFrom} from "./provider.ts";
import {createVault} from "./crypto.ts";
import {boundedJson} from "./transport.ts";
export const BASE="https://trfnodkchvztuomvvtkm.supabase.co";
export const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
export type Dependencies={env:(name:string)=>string|undefined;fetchImpl?:typeof fetch;clock?:()=>number;providerFactory?:typeof createGoogleProvider};
export type BillingRPC=(action:string,args?:Record<string,unknown>)=>Promise<any>;
export function serviceKey(env:Dependencies["env"]):string{
 try{const value=JSON.parse(env("SUPABASE_SECRET_KEYS")??"{}");if(typeof value.default==="string"&&value.default.startsWith("sb_secret_"))return value.default;}catch{}
 const legacy=env("SUPABASE_SERVICE_ROLE_KEY")??"";if(legacy.startsWith("eyJ"))return legacy;throw Error("server_not_configured");
}
export function createRuntime({env,fetchImpl=fetch,clock=Date.now,providerFactory=createGoogleProvider}:Dependencies){
 const credential=serviceAccountFrom(env("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON"));
 const provider=credential?providerFactory(credential,fetchImpl,clock):null;
 const secret=env("GOOGLE_PLAY_ACCOUNT_BINDING_SECRET")??"";
 const vault=HASH.test(secret)?createVault(env("GOOGLE_PLAY_TOKEN_KEYRING_JSON"),secret):null;
 async function call(name:string,args:Record<string,unknown>){
  const key=serviceKey(env);const response=await fetchImpl(BASE+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("billing_ledger_unavailable");const value=await boundedJson(response,262144);if(!object(value))throw Error("invalid_ledger_response");return value;
 }
 const billing=(userId:string):BillingRPC=>(action,args={})=>call("vq_google_play_billing_v1",{p_action:action,p_user_id:userId,...args});
 const worker:BillingRPC=(action,payload={})=>call("vq_google_play_worker_v1",{p_action:action,p_payload:payload});
 const adEntitlement=(userId:string)=>call("vq_ad_entitlement_v1",{p_user_id:userId,p_test_mode_enabled:env("GOOGLE_PLAY_TEST_MODE")==="true"});
 const revokeAdOrder=(orderId:string,tokenHash:string)=>call("vq_ad_google_revoke_v1",{p_order_id:orderId,p_token_hash:tokenHash});
 return {env,fetchImpl,clock,provider,secret,vault,billing,worker,adEntitlement,revokeAdOrder,configured:!!provider&&!!vault&&HASH.test(secret)};
}
export type Runtime=ReturnType<typeof createRuntime>;
