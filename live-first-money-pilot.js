"use strict";
(()=>{
 const API="https://trfnodkchvztuomvvtkm.supabase.co";
 const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
 const SESSION="viralquiz_auth_tab_session";
 const button=document.getElementById("request-pilot");
 const status=document.getElementById("status");
 const container=document.getElementById("checkout-link");
 const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
 const price="general_pass_3d";
 function safeLiveCheckoutUrl(raw){
  if(typeof raw!=="string"||raw.length>4000)return null;
  try{
   const u=new URL(raw);
   // Stripe Checkout URLs can contain opaque query/hash parameters; leave
   // them unmodified, but never accept an off-host or a TEST session.
   if(u.protocol!=="https:"||u.hostname!=="checkout.stripe.com"||
      u.username||u.password||u.port||
      !/\/cs_live_[A-Za-z0-9]+(?:\/|$)/.test(u.pathname))return null;
   return u.href;
  }catch{return null}
 }
 button.onclick=async()=>{
  // Never automatically request an API session on page load. One button press
  // yields at most one stateful checkout creation attempt; do not retry 401.
  container.replaceChildren();
  let jwt;
  try{
   const data=JSON.parse(sessionStorage.getItem(SESSION)||"null");
   jwt=typeof data?.token==="string"?data.token:null;
  }catch{}
  if(!jwt||jwt.length>8192||!JWT.test(jwt)){
   status.textContent="Log in as the approved Premium editor first. Return to this page in the same browser tab. No checkout was created.";
   return;
  }
  button.disabled=true;
  status.textContent="Verifying your editor access and the server's Live payment safeguards…";
  const controller=new AbortController();
  const stop=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch(API+"/functions/v1/general-live-checkout",{
    method:"POST",cache:"no-store",redirect:"error",
    credentials:"omit",signal:controller.signal,
    referrerPolicy:"no-referrer",
    headers:{"Content-Type":"application/json","apikey":PUB,"Authorization":"Bearer "+jwt},
    body:JSON.stringify({plan_id:price})
   });
   const data=await response.json().catch(()=>null);
   if(!response.ok){
    if(response.status===401)status.textContent="Your sign-in has expired. Sign in again and retry manually; no payment was made.";
    else if(response.status===403)status.textContent="This account is not authorized for the operator-only A$2.99 Live pilot.";
    else status.textContent="Live first-payment acceptance is not yet enabled or one of its safeguards failed. No charge was made.";
    return;
   }
   const link=data?.ok===true&&data.reason==="checkout_created"&&
    data.liveCheckoutCreated===true&&data.adultAccess===false?
      safeLiveCheckoutUrl(data.url):null;
   if(!link){
    status.textContent="The returned payment link failed origin/mode validation and was not opened.";
    return;
   }
   const a=document.createElement("a");
   a.href=link;
   // Same-tab redirect preserves origin-specific tab-scoped member login.
   a.target="_self";
   a.rel="noreferrer";
   a.referrerPolicy="no-referrer";
   a.textContent="Continue to Stripe Live to review the A$2.99 one-time payment";
   container.replaceChildren(a);
   status.textContent="Verified Live Checkout session created for your editor account. No payment has been made yet; review and authorize any card charge at Stripe.";
  }catch{
   status.textContent="Unable to verify Live Checkout availability. This action does not charge a card. Do not automatically retry.";
  }finally{
   clearTimeout(stop);
   button.disabled=false;
  }
 };
})();