"use strict";
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const SESSION="viralquiz_auth_tab_session";
const $=id=>document.getElementById(id);
let lang="en";try{lang=localStorage.getItem("vq2lang")==="1"?"zh":"en"}catch{}
let email="",token="",refresh="",lastStatus=null,active=null;
const t=(en,zh)=>lang==="zh"?zh:en;
// Return URLs only select presentation. Payment and access remain server facts.
const purchasePlans={general_pass_3d:["3-Day Pass — A$2.99 once","三天通行证 — A$2.99 一次性付款"],general_premium_monthly:["Premium Monthly — A$9.99 per month, renews until cancelled","Premium 月付 — A$9.99/月，自动续费直至取消"],general_premium_annual:["Premium Annual — A$79.99 per year, renews until cancelled","Premium 年付 — A$79.99/年，自动续费直至取消"]};
let selectedPlan=null,checkoutReturned=false;
try{
 const params=new URL(window.location.href).searchParams;
 if(Object.hasOwn(purchasePlans,params.get("plan")))selectedPlan=params.get("plan");
 checkoutReturned=params.get("checkout")==="success";
}catch{}
function purchaseContext(){
 if(selectedPlan){
  $("purchase-selection").classList.toggle("hidden",false);
  $("purchase-selection-note").textContent=t("Selected: ","已选套餐：")+t(...purchasePlans[selectedPlan]);
  $("return-to-plan").href="plans.html?plan="+encodeURIComponent(selectedPlan);
  $("return-to-plan").textContent=t("Review selected plan →","继续查看所选套餐 →");
 }
 if(checkoutReturned){
  $("checkout-return-note").classList.toggle("hidden",false);
  $("checkout-return-note").textContent=active===true?
   t("Your Premium access is verified. You can open Premium challenges below.","Premium 权限已核实，可从下方进入挑战。"):
   t("Returned from Stripe. Your membership is checked with the server after sign-in. Payment confirmation can take a moment; use Refresh status if access is not active yet. Do not purchase again to unlock access. Contact viralquizai@gmail.com if you need help.","已从 Stripe 返回。登录后会向服务器查询会员权限。付款确认可能需要一点时间；如果尚未激活，请点击刷新状态，不要重复购买以尝试解锁。如需帮助，请联系 viralquizai@gmail.com。");
 }
}
function language(){
 document.documentElement.lang=lang==="zh"?"zh-CN":"en";
 document.title=t("Member Sign-in | ViralQuiz AI","会员登录 | ViralQuiz AI");
 document.querySelectorAll("[data-en][data-zh]").forEach(el=>el.textContent=el.dataset[lang]);
 $("language").textContent=lang==="zh"?"English":"中文";
 status();membership();purchaseContext();
}
function status(){
 $("status").textContent=lastStatus?t(lastStatus[0],lastStatus[1]):"";
}
function inform(en,zh){lastStatus=[en,zh];status();}
function membership(){
 $("membership-status").textContent=active===true?t("Active","有效"):t("Not active","未激活");
 $("membership-note").textContent=active===true?
 t("Access is verified by the server. Your available puzzles depend on publication status.","权限已由服务器核实，可玩的题目取决于发布状态。"):
 t("No active Premium access has been verified for this account. Choose a plan or refresh after payment confirmation. Signing in will not charge you.","此账户尚未核实有效 Premium 权限。请选择套餐，或在付款确认后刷新状态。登录不会扣款。");
 purchaseContext();
}
function show(id){["request","verify","account"].forEach(name=>$(name).classList.toggle("hidden",name!==id));}
function busy(v){["send","confirm","logout","refresh-membership","manage-subscription"].forEach(k=>$(k).disabled=v);}
async function call(path,method,body,bearer){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await fetch(API+path,{method,cache:"no-store",signal:controller.signal,
   headers:{"apikey":PUB,"Content-Type":"application/json",...(bearer?{"Authorization":"Bearer "+bearer}:{})},
   ...(body!==null?{body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){const error=Error(data.error_description||data.message||data.reason||"request_failed");error.status=r.status;throw error;}
  return data;
 }finally{clearTimeout(timeout)}
}
function save(data){
 if(typeof data.access_token!=="string"||typeof data.refresh_token!=="string")throw Error("invalid_session");
 token=data.access_token;refresh=data.refresh_token;
 sessionStorage.setItem(SESSION,JSON.stringify({token,refresh}));
}
function clear(){token="";refresh="";sessionStorage.removeItem(SESSION);active=null;}
// Reuse the per-tab Supabase session. Retry only an idempotent, read-only
// membership query, never a checkout, payment or membership mutation.
let renewalInFlight=null;
async function renewSession(){
 if(renewalInFlight)return renewalInFlight;
 renewalInFlight=(async()=>{
  const previous=refresh;
  if(typeof previous!=="string"||previous.length<10)throw Error("missing_refresh");
  try{
   const next=await call("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:previous},null);
   if(refresh!==previous||!token)throw Error("stale_session");
   save(next);
   return token;
  }catch(error){
   if(refresh===previous)clear();
   throw error;
  }
 })();
 try{return await renewalInFlight}finally{renewalInFlight=null}
}
async function refreshMembership(){
 if(!token){active=false;membership();return}
 $("refresh-membership").disabled=true;
 try{
  let r;
  try{r=await call("/functions/v1/general-premium-game","POST",{action:"list"},token)}
  catch(error){
   if(error?.status!==401)throw error;
   const renewed=await renewSession();
   r=await call("/functions/v1/general-premium-game","POST",{action:"list"},renewed);
  }
  active=r.ok===true;
 }catch{
  active=false;
  if(!token){show("request");inform("Session expired. Sign in again.","会话已过期，请重新登录。");}
 }
 finally{$("refresh-membership").disabled=false;membership()}
}
$("language").onclick=()=>{lang=lang==="zh"?"en":"zh";try{localStorage.setItem("vq2lang",lang==="zh"?"1":"0")}catch{}language()};
$("request").onsubmit=async e=>{
 e.preventDefault();email=$("email").value.trim().toLowerCase();if(!email)return;
 busy(true);inform("Sending code…","正在发送验证码…");
 try{await call("/auth/v1/otp","POST",{email,create_user:true});
  show("verify");inform("Check your inbox or spam folder.","请查看收件箱或垃圾邮件。");
 }catch{inform("Could not send the code. Try again later.","验证码发送失败，请稍后再试。");}
 finally{busy(false)}
};
$("verify").onsubmit=async e=>{
 e.preventDefault();const code=$("code").value.trim();
 if(!/^[0-9]{8}$/.test(code)){inform("Enter the 8-digit code.","请输入 8 位验证码。");return}
 busy(true);inform("Signing in…","正在登录…");
 try{
  const r=await call("/auth/v1/verify","POST",{email,token:code,type:"email"});
  save(r);$("user-email").textContent=r.user?.email||email;$("code").value="";
  show("account");inform("Signed in successfully.","登录成功。");await refreshMembership();
 }catch{inform("Verification failed. Check the code and try again.","验证失败，请检查验证码。")}
 finally{busy(false)}
};
$("back").onclick=()=>{email="";$("code").value="";show("request");inform("","")};
$("refresh-membership").onclick=refreshMembership;
// Subscriber self-service is separate from new purchases. No browser Stripe ID,
// payment creation or automatic retry. The server verifies ownership and scope.
$("manage-subscription").onclick=async()=>{
 const linkSlot=$("billing-link"),note=$("billing-note"),button=$("manage-subscription");
 linkSlot.textContent="";
 if(!token){
  note.textContent=t("Please sign in to manage an existing subscription.",
    "请先登录，才能管理已有订阅。");return;
 }
 button.disabled=true;
 note.textContent=t("Verifying your existing Stripe membership…",
   "正在核对你的已有 Stripe 会员记录……");
 try{
  // Creating a portal session is stateful. Do NOT refresh and replay a 401.
  const data=await call("/functions/v1/general-live-customer-portal","POST",
   {action:"manage_subscription"},token);
  if(data?.ok!==true||data.reason!=="subscriber_portal_ready"||
     data.liveCheckoutCreated!==false||data.chargeCreated!==false||
     data.membershipGranted!==false||typeof data.portalUrl!=="string")
   throw Error("unsafe_portal_response");
  const url=new URL(data.portalUrl);
  if(url.protocol!=="https:"||url.hostname!=="billing.stripe.com"||
     !url.pathname.startsWith("/p/session/live_")||url.port||
     url.username||url.password||url.search||url.hash)
   throw Error("unsafe_portal_url");
  const a=document.createElement("a");
  a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";
  a.referrerPolicy="no-referrer";
  a.textContent=t("Open secure Stripe billing management",
    "打开安全的 Stripe 账单与取消续费页面");
  linkSlot.replaceChildren(a);
  note.textContent=t(
   "Only your verified subscription can be managed. No new purchase was made.",
   "只能管理经验证属于你的订阅。未创建新购买。");
 }catch(e){
  note.textContent=e?.status===401?
    t("Please sign in again before opening billing management.",
      "登录已过期，请重新登录后打开账单管理。"):
    t("Billing management is not available for this account yet. No charge was made.",
      "此账户的账单管理暂不可用。没有产生扣款。");
 }finally{button.disabled=false}
};
$("logout").onclick=async()=>{
 const before=token;clear();show("request");$("billing-link").textContent="";$("billing-note").textContent="";inform("Signed out on this device.","已在本机退出登录。");membership();
 if(before)try{await call("/auth/v1/logout","POST",null,before)}catch{}
};
async function restore(){
 let data;try{data=JSON.parse(sessionStorage.getItem(SESSION)||"null")}catch{}
 if(!data?.token||!data?.refresh)return;
 try{
  let user;
  token=data.token;refresh=data.refresh;
  try{user=await call("/auth/v1/user","GET",null,token)}
  catch{await renewSession();user=await call("/auth/v1/user","GET",null,token)}
  $("user-email").textContent=user.email||t("Member","会员");
  show("account");inform("Session restored.","登录状态已恢复。");await refreshMembership();
 }catch{clear();show("request")}
}
language();membership();restore();
