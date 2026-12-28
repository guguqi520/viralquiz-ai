/* Optional first-party website sign-in measurement. Never sends email or code. */
(function(root){
  "use strict";
  const API="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/admin-analytics";
  const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
  const ORIGINS=new Set(["https://playviralquiz.com","https://guguqi520.github.io"]);
  const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  function record(token){
    try{
      if(!ORIGINS.has(root.location?.origin)||root.navigator?.webdriver===true||root.navigator?.globalPrivacyControl===true||root.navigator?.doNotTrack==="1"||root.doNotTrack==="1")return;
      if(root.Capacitor?.getPlatform?.()&&root.Capacitor.getPlatform()!=="web")return;
      if(typeof token!=="string"||token.length>8192||token.split(".").length!==3||!/^[A-Za-z0-9_.-]+$/.test(token))return;
      let session=root.sessionStorage.getItem("vq_traffic_tab_v1");if(!UUID.test(session||"")){session=root.crypto.randomUUID();root.sessionStorage.setItem("vq_traffic_tab_v1",session);}
      const body={action:"traffic",event_id:root.crypto.randomUUID(),session_id:session,page:"member-login.html",platform:"web",language:"und",device:"unknown",referrer:"email-signin.invalid"};
      void root.fetch(API,{method:"POST",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",keepalive:true,signal:AbortSignal.timeout(8000),headers:{apikey:PUB,"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)}).catch(()=>{});
    }catch{/* Sign-in must never depend on analytics. */}
  }
  if(typeof module!=="undefined"&&module.exports)module.exports={record};
  if(root)root.VQWebsiteSignin=Object.freeze({record});
})(typeof window!=="undefined"?window:globalThis);
