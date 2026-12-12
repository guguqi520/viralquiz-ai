/* Private training state stays on the service. This client holds no progress cache. */
(function(root){"use strict";
const BASE="https://trfnodkchvztuomvvtkm.supabase.co",PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const KEY="viralquiz_auth_tab_session",reads=new Set(["overview","get"]),controllers=new Set();
let generation=0,renewing=null;
function saved(){if(root.VQNativeSession)return root.VQNativeSession.read();try{const v=JSON.parse(root.sessionStorage.getItem(KEY)||"null");return typeof v?.token==="string"&&v.token.split(".").length===3?v:null}catch{return null}}
function error(reason,status=0,data=null){return Object.assign(new Error(reason),{status,data})}
async function renew(){
 if(root.VQNativeSession)return root.VQNativeSession.refresh(saved());
 if(renewing)return renewing;
 const old=saved();
 if(typeof old?.refresh!=="string"||old.refresh.length<10)throw error("login_required",401);
 renewing=(async()=>{
  const controller=new AbortController();controllers.add(controller);const timer=setTimeout(()=>controller.abort(),12000),epoch=generation;
  try{
   const response=await fetch(BASE+"/auth/v1/token?grant_type=refresh_token",{method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
    headers:{"Content-Type":"application/json",apikey:PUB},body:JSON.stringify({refresh_token:old.refresh})});
   const next=await response.json().catch(()=>null),current=saved();
   if(epoch!==generation||current?.token!==old.token||current?.refresh!==old.refresh)throw error("session_changed",401);
   if(!response.ok){
    if([400,401,403].includes(response.status)){root.sessionStorage.removeItem(KEY);throw error("login_required",401);}
    throw error("service_unavailable",response.status);
   }
   if(typeof next?.access_token!=="string"||next.access_token.split(".").length!==3||typeof next.refresh_token!=="string")throw error("service_unavailable");
   root.sessionStorage.setItem(KEY,JSON.stringify({token:next.access_token,refresh:next.refresh_token}));return next.access_token;
  }finally{clearTimeout(timer);controllers.delete(controller)}
 })();
 try{return await renewing}finally{renewing=null}
}
async function request(action,params={}){
 if(!["overview","start","get","hint","answer","reset"].includes(action))throw error("invalid_request");
 if(root.VQNativeSession)await root.VQNativeSession.ready;
 let key=saved()?.token;if(!key)throw error("login_required",401);
 const epoch=generation;
 const invoke=async()=>{
  const controller=new AbortController();controllers.add(controller);const timer=setTimeout(()=>controller.abort(),18000);
  try{
   const response=await fetch(BASE+"/functions/v1/premium-training",{method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
    headers:{"Content-Type":"application/json",apikey:PUB,Authorization:"Bearer "+key},body:JSON.stringify({...params,action})});
   const data=await response.json().catch(()=>null);
   if(epoch!==generation||saved()?.token!==key)throw error("session_changed",401);
   return {response,data};
  }finally{clearTimeout(timer);controllers.delete(controller)}
 };
 let result=await invoke();
 // Only read operations auto-refresh. A submitted answer is never blindly replayed.
 if(result.response.status===401&&reads.has(action)){
  key=await renew();if(epoch!==generation)throw error("session_changed",401);result=await invoke();
 }
 if(!result.response.ok||result.data?.ok!==true)throw error(result.data?.reason||"service_unavailable",result.response.status,result.data);
 return result.data;
}
function forget(){generation++;for(const controller of controllers)controller.abort();controllers.clear()}
const api=Object.freeze({request,hasSession:()=>!!saved(),forget,get ready(){return root.VQNativeSession?.ready||Promise.resolve();}});root.VQTrainingAPI=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:globalThis);
