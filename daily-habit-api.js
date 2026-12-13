/* Account-bound daily progress. No local score, reward, or progress authority. */
(function(root){'use strict';
 const BASE='https://trfnodkchvztuomvvtkm.supabase.co',PUB='sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i';
 const KEY='viralquiz_auth_tab_session',actions=new Set(['status','enroll','start','resume','answer']),controllers=new Set();
 let generation=0,renewing=null;
 function saved(){if(root.VQNativeSession)return root.VQNativeSession.read();try{const value=JSON.parse(root.sessionStorage.getItem(KEY)||'null');return typeof value?.token==='string'&&value.token.split('.').length===3?value:null;}catch{return null;}}
 function failure(reason,status=0,data=null){return Object.assign(new Error(reason),{status,data});}
 function forget(){generation++;for(const controller of controllers)controller.abort();controllers.clear();}
 async function refresh(){
  if(root.VQNativeSession)return root.VQNativeSession.refresh(saved());
  if(renewing)return renewing;
  const previous=saved(),epoch=generation;
  if(typeof previous?.refresh!=='string')throw failure('login_required',401);
  renewing=(async()=>{
   const controller=new AbortController();controllers.add(controller);const timer=setTimeout(()=>controller.abort(),12000);
   try{
    const response=await root.fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Content-Type':'application/json',apikey:PUB},body:JSON.stringify({refresh_token:previous.refresh})});
    const data=await response.json().catch(()=>null),current=saved();
    if(epoch!==generation||current?.token!==previous.token||current?.refresh!==previous.refresh)throw failure('session_changed',401);
    if(!response.ok){if([400,401,403].includes(response.status))root.sessionStorage.removeItem(KEY);throw failure(response.status<500?'login_required':'service_unavailable',response.status);}
    if(typeof data?.access_token!=='string'||data.access_token.split('.').length!==3||typeof data.refresh_token!=='string')throw failure('service_unavailable');
    root.sessionStorage.setItem(KEY,JSON.stringify({token:data.access_token,refresh:data.refresh_token}));return data.access_token;
   }finally{clearTimeout(timer);controllers.delete(controller);}
  })();
  try{return await renewing;}finally{renewing=null;}
 }
 async function request(action,params={}){
  if(!actions.has(action))throw failure('invalid_request');
  if(root.VQNativeSession)await root.VQNativeSession.ready;
  let token=saved()?.token;if(!token)throw failure('login_required',401);
  const epoch=generation;
  const ageRevision=action!=='status'&&root.VQNativeAge?.enabled?await root.VQNativeAge.guard({interactive:true}):null;
  const invoke=async()=>{
   if(ageRevision!==null)root.VQNativeAge.assertCurrent(ageRevision);
   const controller=new AbortController();controllers.add(controller);const timer=setTimeout(()=>controller.abort(),18000);
   try{
    const response=await root.fetch(BASE+'/functions/v1/daily-habit',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Content-Type':'application/json',apikey:PUB,Authorization:'Bearer '+token},body:JSON.stringify({...params,action})});
    const data=await response.json().catch(()=>null);
    if(epoch!==generation||saved()?.token!==token)throw failure('session_changed',401);
    if(ageRevision!==null)root.VQNativeAge.assertCurrent(ageRevision);
    return {response,data};
   }finally{clearTimeout(timer);controllers.delete(controller);}
  };
  let result=await invoke();
  // Only the dashboard read may refresh automatically. A lost answer response
  // is retried by an explicit player action with its unchanged request UUID.
  if(result.response.status===401&&action==='status'){token=await refresh();if(epoch!==generation)throw failure('session_changed',401);result=await invoke();}
  if(!result.response.ok||result.data?.ok!==true)throw failure(result.data?.error||'service_unavailable',result.response.status,result.data);
  if(typeof result.data.account_id!=='string'||typeof result.data.server_now!=='string')throw failure('service_unavailable');
  return result.data;
 }
 const api=Object.freeze({request,forget,hasSession:()=>!!saved(),sessionMarker:()=>saved()?.token||null,get ready(){return root.VQNativeSession?.ready||Promise.resolve();}});
 root.VQDailyHabitAPI=api;
 root.addEventListener?.('pagehide',forget);
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
