"use strict";
const api="https://trfnodkchvztuomvvtkm.supabase.co";
const publishable="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const b=document.getElementById("checkout"),s=document.getElementById("status");
const params=new URLSearchParams(location.search);
if(params.get("result")==="success")s.textContent="Stripe test checkout returned. This does not grant premium access.";
if(params.get("result")==="cancel")s.textContent="Test checkout was cancelled. No premium access was changed.";
b.addEventListener("click",async()=>{
  b.disabled=true;s.className="muted";s.textContent="Checking secure test checkout…";
  let token=null;
  try{const saved=JSON.parse(sessionStorage.getItem("viralquiz_auth_tab_session")||"null");
    if(typeof saved?.token==="string")token=saved.token}catch{}
  if(!token){s.textContent="Please sign in using the member page in this same tab.";b.disabled=false;return}
  const ctrl=new AbortController(),stop=setTimeout(()=>ctrl.abort(),12000);
  try{
    const response=await fetch(api+"/functions/v1/stripe-premium-test-checkout",{
      method:"POST",headers:{"Authorization":"Bearer "+token,"apikey":publishable,"Content-Type":"application/json"},
      body:JSON.stringify({action:"start_test_checkout"}),cache:"no-store",signal:ctrl.signal
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw Error(data?.error||"Checkout is not configured.");
    const url=new URL(data?.url||"");
    if(data?.test_mode!==true||url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")
      throw Error("Unexpected checkout response");
    location.assign(url.href);
  }catch(err){s.className="error";s.textContent=err?.message||"Test checkout unavailable."}
  finally{clearTimeout(stop);b.disabled=false}
});
