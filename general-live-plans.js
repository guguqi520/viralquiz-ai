"use strict";
(()=>{
 const API="https://trfnodkchvztuomvvtkm.supabase.co";
 const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
 const SESSION="viralquiz_auth_tab_session";
 const JWT=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
 const pt=(key,fallback,vars={})=>typeof VQLocale!=="undefined"?VQLocale.message("pages."+key,vars):fallback;
 const PLANS=Object.freeze({
  general_pass_3d:{label:pt("checkout_001","3-Day Pass — A$2.99 once"),renewal:pt("checkout_002","72 hours from confirmed payment. One payment; no automatic renewal.")},
  general_premium_monthly:{label:pt("checkout_003","Premium Monthly — A$9.99 per month"),renewal:pt("checkout_004","Automatically renews at A$9.99 every month until cancelled. Cancel before the next renewal in your account; valid access continues to the end of the paid period.")},
  general_premium_annual:{label:pt("checkout_005","Premium Annual — A$79.99 per year"),renewal:pt("checkout_006","Automatically renews at A$79.99 every year until cancelled. Cancel before the next renewal in your account; valid access continues to the end of the paid period.")}
 });
 const el=id=>document.getElementById(id);
 const voucher=window.VQVoucher?.mount('web');
 const choices=Array.from(document.querySelectorAll(".plan-choice"));
 el("review-pending-checkout").textContent=pt("plans_037","Review existing Checkout");
 let selected="general_pass_3d",signedIn=false,working=false,pendingPlan=null;
 function saved(){
  try{
   const value=JSON.parse(sessionStorage.getItem(SESSION)||"null");
   return typeof value?.token==="string"&&value.token.length<=8192&&JWT.test(value.token)?value:null;
  }catch{return null}
 }
 async function request(path,method,body,bearer){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch(API+path,{method,cache:"no-store",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal,
   headers:{"apikey":PUB,"Content-Type":"application/json",...(bearer?{"Authorization":"Bearer "+bearer}:{})},
    ...(body===null?{}:{body:JSON.stringify(body)})});
   const data=await response.json().catch(()=>null);
   if(!response.ok){
    const error=Error(data?.reason||"request_failed");error.status=response.status;
    if(data?.reason==="pending_checkout"&&typeof data.pendingPlan==="string"&&Object.hasOwn(PLANS,data.pendingPlan))error.pendingPlan=data.pendingPlan;
    throw error;
   }
   return data;
  }finally{clearTimeout(timer)}
 }
 // A read-only auth check may refresh once BEFORE creating Checkout. The
 // stateful Checkout POST itself is never replayed after any error.
 async function verifiedSession(){
  let session=saved();
  if(!session)throw Error("login_required");
  let user;
  try{user=await request("/auth/v1/user","GET",null,session.token)}
  catch(error){
   if(error.status!==401||typeof session.refresh!=="string"||session.refresh.length<10)throw error;
   const previous=session;
   const next=await request("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:previous.refresh},null);
   if(typeof next?.access_token!=="string"||!JWT.test(next.access_token)||next.access_token.length>8192||typeof next.refresh_token!=="string"||next.refresh_token.length<10)
    throw Error("invalid_session");
   const current=saved();
   if(current?.token!==previous.token||current?.refresh!==previous.refresh)throw Error("session_changed");
   session={token:next.access_token,refresh:next.refresh_token};
   sessionStorage.setItem(SESSION,JSON.stringify(session));
   user=await request("/auth/v1/user","GET",null,session.token);
  }
  if(typeof user?.id!=="string"||!user.id||typeof user.email!=="string"||!user.email)throw Error("invalid_user");
  if(saved()?.token!==session.token)throw Error("session_changed");
  return {session,user};
 }
 function controls(){
  choices.forEach(button=>button.disabled=working);
  voucher?.disable(working);
  el("checkout-terms").disabled=working;
  el("review-pending-checkout").disabled=working;
  el("checkout-submit").disabled=working||!signedIn||!el("checkout-terms").checked;
 }
 function account(user){
  signedIn=!!user;
  el("checkout-account").textContent=user?pt("checkout_purchasing","Purchasing for "+user.email,{email:user.email}):pt("checkout_019","Sign in with the email you want to use for Premium. Return here to review and confirm your chosen plan.");
  el("checkout-sign-in").hidden=signedIn;
  controls();
 }
 function select(plan,scroll=false){
  if(working||!Object.hasOwn(PLANS,plan))return;
  selected=plan;
  el("selected-plan").textContent=PLANS[plan].label;
  el("selected-renewal").textContent=PLANS[plan].renewal;
  el("sign-in-link").href="member-login.html?plan="+encodeURIComponent(plan);
  el("checkout-terms").checked=false;
  pendingPlan=null;el("pending-checkout-action").hidden=true;
  el("checkout-status").textContent="";
  choices.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.plan===plan)));
  controls();
  if(scroll)el("purchase-details").scrollIntoView({behavior:"smooth",block:"start"});
 }
 function liveCheckoutUrl(raw){
  if(typeof raw!=="string"||raw.length>4000)return null;
  try{
   const url=new URL(raw);
   if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com"||url.username||url.password||url.port||!/^\/(?:c\/pay\/|pay\/)?cs_live_[A-Za-z0-9]+\/?$/.test(url.pathname))return null;
   return url.href;
  }catch{return null}
 }
 choices.forEach(button=>button.addEventListener("click",()=>select(button.dataset.plan,true)));
 el("review-pending-checkout").onclick=()=>{
  if(working||!Object.hasOwn(PLANS,pendingPlan))return;
  select(pendingPlan,true);
  el("checkout-status").textContent=pt("checkout_007","Your existing Checkout plan is selected. Review its price and renewal terms, then tick the box and continue to Stripe to resume it. If you already paid, check your member account instead.");
 };
 el("checkout-terms").addEventListener("change",controls);
 el("checkout-form").onsubmit=async event=>{
  event.preventDefault();
  if(working||!signedIn||!el("checkout-terms").checked||!Object.hasOwn(PLANS,selected))return;
  const plan=selected,promotionCode=voucher?voucher.value():'';
  if(promotionCode===null)return;
  working=true;controls();el("checkout-status").textContent=pt("checkout_008","Checking your account and preparing secure Checkout…");
  try{
   const {session,user}=await verifiedSession();account(user);
   const data=await request("/functions/v1/general-live-checkout","POST",{plan_id:plan,...(promotionCode?{promotion_code:promotionCode}:{})},session.token);
   const url=data?.ok===true&&data.reason==="checkout_created"&&data.liveCheckoutCreated===true&&data.adultAccess===false?liveCheckoutUrl(data.url):null;
   if(!url)throw Error("unsafe_checkout_response");
   el("checkout-status").textContent=pt("checkout_009","Opening Stripe to review and confirm your payment…");
   // Same-tab navigation preserves the tab-scoped login for the return page.
   window.location.assign(url);
  }catch(error){
   if((promotionCode&&error.message==='invalid_plan')||['promotion_code_invalid','promotion_code_expired','promotion_code_not_applicable','promotion_code_unavailable','promotion_code_conflict','promotion_code_pending'].includes(error.message)){
    const key=error.message==='promotion_code_invalid'?'notFound':error.message==='promotion_code_expired'?'expired':error.message==='promotion_code_not_applicable'?'rejected':error.message==='promotion_code_conflict'?'pending':error.message==='promotion_code_pending'?'processing':'unavailable';
    el('checkout-status').textContent=window.VQVoucher?.message(key)||pt('checkout_017','Checkout is temporarily unavailable.');
   }else if(error.status===401||["login_required","invalid_session","invalid_user","session_changed"].includes(error.message)){
    account(null);el("checkout-status").textContent=pt("checkout_010","Please sign in again, then review your plan and continue manually. Checkout was not retried.");
   }else if(error.status===409){
    if(error.message==="pending_checkout"&&Object.hasOwn(PLANS,error.pendingPlan)){
     pendingPlan=error.pendingPlan;
     el("review-pending-checkout").textContent=pt("checkout_existing","Review existing "+PLANS[pendingPlan].label+" Checkout",{plan:PLANS[pendingPlan].label});
     el("pending-checkout-action").hidden=false;
     el("checkout-status").textContent=pt("checkout_012","You have an unfinished Checkout for a different plan. Review that existing Checkout below before starting another purchase. If you already paid, check your member account instead.");
    }else if(error.message==="existing_membership"){
     el("checkout-status").textContent=pt("checkout_013","Your account already has Premium membership. Open your member account to check access or manage billing and cancellation. Overlapping purchases are not offered.");
    }else if(error.message==="payment_processing"){
     el("checkout-status").textContent=pt("checkout_014","Your payment is awaiting confirmation. Open your member account and use Refresh status. Do not purchase again to unlock access.");
    }else{
     el("checkout-status").textContent=pt("checkout_015","Your account already has a membership or a checkout awaiting confirmation. Open your member account to check access or manage billing. Do not buy again if you have already paid.");
    }
   }else if(error.message==="unsafe_checkout_response"){
    el("checkout-status").textContent=pt("checkout_016","The payment address could not be verified and was not opened. Contact admin@playviralquiz.com for help.");
   }else{
    el("checkout-status").textContent=pt("checkout_017","Checkout is temporarily unavailable. Please try again later or contact admin@playviralquiz.com. If you already completed payment, check your membership before trying again.");
   }
  }finally{working=false;controls()}
 };
 // A URL can select a plan for review, never accept terms or create payment.
 const params=new URL(window.location.href).searchParams;
 select(Object.hasOwn(PLANS,params.get("plan"))?params.get("plan"):selected);
 if(params.get("checkout")==="cancelled")el("checkout-status").textContent=pt("checkout_018","Checkout was closed. No new purchase is started here. If you completed a payment, check your member account before trying again.");
 account(null);
 if(saved())verifiedSession().then(({user})=>account(user)).catch(()=>account(null));
})();
