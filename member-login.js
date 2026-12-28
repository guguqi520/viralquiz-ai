"use strict";
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const SESSION="viralquiz_auth_tab_session";
const $=id=>document.getElementById(id);
let lang="en";try{lang=typeof VQLocale!=="undefined"?(VQLocale.get()==="zh-CN"?"zh":"en"):(localStorage.getItem("vq2lang")==="1"?"zh":"en")}catch{}
let email="",token="",refresh="",lastStatus=null,active=null,isBusy=false,sendAfter=0,cooldownTimer=null,profileGeneration=0,authGeneration=0,signOutPending=false;
// Draft only: provider configuration and real-provider acceptance are separate
// release gates. Neither an URL parameter nor remote settings can enable these.
const SOCIAL_RELEASE=Object.freeze({google:false,facebook:false,apple:false});
const SOCIAL_MANUAL_LINKING=false;
let socialAuth=null,socialUI=null,socialReady=false,socialProviders={},socialPending=null,socialNotice=null,accountUser=null;
const AGE_POLICY_VERSION="2026-12-12";
let loginAgeBand="",savedAgeBand="",ageCapability=false;
const validAgeBand=value=>["13_17","18_or_over"].includes(value);
const nativeSession=()=>typeof VQNativeSession!=="undefined"?VQNativeSession:null;
function savedSession(){if(nativeSession())return nativeSession().read();try{return JSON.parse(sessionStorage.getItem(SESSION)||"null")}catch{return null}}
function sameSession(a,b){return !!a&&!!b&&a.token===b.token&&a.refresh===b.refresh;}
try{sendAfter=Math.min(Date.now()+60000,Number(sessionStorage.getItem("vq_otp_send_after"))||0)}catch{}
const t=(en,zh)=>typeof VQLocale!=="undefined"?VQLocale.t(en,zh):(lang==="zh"?zh:en);
const pm=(key,vars={})=>typeof VQLocale!=="undefined"?VQLocale.message("pages."+key,vars):key;
// Native validation bubbles must use the selected site language as well.
function validationMessage(input,en,zh){
 const clear=()=>input.setCustomValidity?.("");
 input.oninput=clear;input.onchange=clear;
 input.oninvalid=()=>input.setCustomValidity?.(t(en,zh));
}
validationMessage($("email"),"Enter a valid email address.","请输入有效的邮箱地址。");
validationMessage($("code"),"Enter the numeric code from your latest sign-in email.","请输入最新登录邮件中的数字验证码。");
// Return URLs only select presentation. Payment and access remain server facts.
const purchasePlans={general_pass_3d:["3-Day Pass — A$2.99 once","三天通行证 — A$2.99 一次性付款"],general_premium_monthly:["Premium Monthly — A$9.99 per month, renews until cancelled","会员月付 — A$9.99/月，自动续费直至取消"],general_premium_annual:["Premium Annual — A$79.99 per year, renews until cancelled","会员年付 — A$79.99/年，自动续费直至取消"]};
let selectedPlan=null,checkoutReturned=false,continuePath="index.html";
try{
 const params=new URL(window.location.href).searchParams;
 if(Object.hasOwn(purchasePlans,params.get("plan")))selectedPlan=params.get("plan");
 checkoutReturned=params.get("checkout")==="success";
 if(typeof VQPlayer!=="undefined")continuePath=VQPlayer.continuation(params.get("next"))||"index.html";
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
   t("Your Premium access is verified. You can open Premium challenges below.","会员权限已核实，可从下方进入挑战。"):
   t("Returned from Stripe. Your membership is checked with the server after sign-in. Payment confirmation can take a moment; use Refresh status if access is not active yet. Do not purchase again to unlock access. Contact admin@playviralquiz.com if you need help.","已从 Stripe 返回。登录后会向服务器查询会员权限。付款确认可能需要一点时间；如果尚未激活，请点击刷新状态，不要重复购买以尝试解锁。如需帮助，请联系 admin@playviralquiz.com。");
 }
}
function language(){
 document.documentElement.lang=typeof VQLocale!=="undefined"?VQLocale.get():(lang==="zh"?"zh-CN":"en");
 document.title=t("Player Sign-in | ViralQuiz AI","玩家登录 | ViralQuiz AI");
 document.querySelectorAll("[data-en][data-zh]").forEach(el=>el.textContent=t(el.dataset.en,el.dataset.zh));
 if(typeof VQLocale!=="undefined")VQLocale.apply();
 $("language").textContent=lang==="zh"?"English":"中文";
 status();membership();purchaseContext();cooldown();
 $("continue-play").href=typeof VQLocale!=="undefined"?VQLocale.withLocale(continuePath):continuePath;
 $("continue-play").textContent=t("Continue to your game →","继续游戏 →");
 if(continuePath.split("?")[0]==="player-insights.html")$("continue-play").textContent=t("Open player insights →","打开玩家统计后台 →");
 if(continuePath.split("?")[0]==="admin.html")$("continue-play").textContent=t("Open management dashboard →","打开管理中心 →");
 $("code-destination").textContent=email?t("Code requested for: ","验证码已请求发送至：")+email:"";
 document.querySelectorAll(".player-category-label").forEach(node=>node.textContent=t(...preferenceCategories[node.dataset.category]));
 ageControls();
 renderSocial();
}
function status(){
 const locale=typeof VQLocale!=="undefined"?VQLocale.get():"en";
 const copy=typeof window!=="undefined"?window.VQSocialAuthCopy:null;
 $("status").textContent=socialNotice?(copy?.[locale]?.[socialNotice]||copy?.en?.[socialNotice]||""):(lastStatus?t(lastStatus[0],lastStatus[1]):"");
}
function inform(en,zh){socialNotice=null;lastStatus=[en,zh];status();}
function membership(){
 $("membership-status").textContent=active===true?t("Active","有效"):t("Not active","未激活");
 $("membership-note").textContent=active===true?
 t("Access is verified by the server. Your available puzzles depend on publication status.","权限已由服务器核实，可玩的题目取决于发布状态。"):
 t("No active Premium access has been verified for this account. Choose a plan or refresh after payment confirmation. Signing in will not charge you.","此账户尚未核实有效 会员权限。请选择套餐，或在付款确认后刷新状态。登录不会扣款。");
 purchaseContext();
}
function show(id){["request","verify","account"].forEach(name=>$(name).classList.toggle("hidden",name!==id));if(id!=="account")accountUser=null;renderSocial();}
function busy(v){isBusy=v;["confirm","back","logout","refresh-membership","manage-subscription"].forEach(k=>$(k).disabled=v);cooldown();renderSocial();}
function cooldown(){
 const seconds=Math.max(0,Math.ceil((sendAfter-Date.now())/1000));
 $("send").disabled=isBusy||seconds>0;$("resend").disabled=isBusy||seconds>0;
 $("resend").textContent=seconds>0?(typeof VQLocale!=="undefined"?pm("resendSeconds",{seconds}):t("Resend in "+seconds+"s","等待 "+seconds+" 秒后重发")):t("Resend code","重新发送验证码");
 $("resend-note").textContent=seconds>0?t("Please wait before requesting another code. Use only the latest email.","再次发送前请稍候，并使用最新一封邮件中的验证码。"):"";
 if(seconds>0&&!cooldownTimer)cooldownTimer=setTimeout(()=>{cooldownTimer=null;cooldown()},1000);
}
function startCooldown(){sendAfter=Date.now()+60000;try{sessionStorage.setItem("vq_otp_send_after",String(sendAfter))}catch{}cooldown();}
async function call(path,method,body,bearer){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await fetch(API+path,{method,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:controller.signal,
   headers:{"apikey":PUB,"Content-Type":"application/json",...(bearer?{"Authorization":"Bearer "+bearer}:{}),
    ...(path==="/functions/v1/general-live-customer-portal"&&typeof VQLocale!=="undefined"?{"Accept-Language":VQLocale.get()}:{})},
   ...(body!==null?{body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){const error=Error(data.error_description||data.message||data.reason||"request_failed");error.status=r.status;throw error;}
  return data;
 }finally{clearTimeout(timeout)}
}
async function save(data,generation=authGeneration,fromSocial=false){
 if(typeof data.access_token!=="string"||typeof data.refresh_token!=="string")throw Error("invalid_session");
 if(generation!==authGeneration)throw Error("session_changed");
 if(!fromSocial)cancelSocial(false);
 if(nativeSession())await nativeSession().save({token:data.access_token,refresh:data.refresh_token});
 else sessionStorage.setItem(SESSION,JSON.stringify({token:data.access_token,refresh:data.refresh_token}));
 if(generation!==authGeneration)throw Error("session_changed");
 token=data.access_token;refresh=data.refresh_token;signOutPending=false;
}
function clearLocal(){cancelSocial(false);accountUser=null;if(typeof VQPlayer!=="undefined")VQPlayer.forget();token="";refresh="";active=null;profileGeneration++;authGeneration++;$("preference-fields").disabled=true;$("marketing-opt-in").checked=false;$("marketing-opt-in").disabled=true;loginAgeBand="";savedAgeBand="";ageCapability=false;if($("login-age-band"))$("login-age-band").value="";if($("profile-age-band"))$("profile-age-band").value="";renderSocial();}
function clear(){clearLocal();if(nativeSession())return nativeSession().clear();sessionStorage.removeItem(SESSION);return Promise.resolve();}
async function clearCurrent(previous,generation){
 if(generation!==authGeneration||!sameSession(previous,{token,refresh})||!sameSession(previous,savedSession()))return;
 if(nativeSession()){if(!await nativeSession().clearIf(previous))return;}else sessionStorage.removeItem(SESSION);
 if(generation===authGeneration&&sameSession(previous,{token,refresh}))clearLocal();
}
// Reuse the current Supabase session. Retry only an idempotent, read-only
// membership query, never a checkout, payment or membership mutation.
let renewalInFlight=null;
async function renewSession(){
 if(renewalInFlight)return renewalInFlight;
 renewalInFlight=(async()=>{
  const previous={token,refresh},generation=authGeneration;
  if(typeof previous.refresh!=="string"||previous.refresh.length<10)throw Error("missing_refresh");
  try{
   if(nativeSession()){
    const renewed=await nativeSession().refresh(previous),next=nativeSession().read();
    if(generation!==authGeneration||!sameSession(previous,{token,refresh})||next?.token!==renewed)throw Error("session_changed");
    token=next.token;refresh=next.refresh;return token;
   }
   const next=await call("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:previous.refresh},null);
   if(generation!==authGeneration||!sameSession(previous,{token,refresh}))throw Error("stale_session");
   await save(next,generation);
   return token;
  }catch(error){
   if(error.message!=="session_changed"&&[400,401,403].includes(error.status)){
    if(nativeSession()&&!nativeSession().read()&&generation===authGeneration&&sameSession(previous,{token,refresh}))clearLocal();
    else await clearCurrent(previous,generation);
    if(!token&&authGeneration===generation+1){show("request");inform("Session expired. Sign in again.","会话已过期，请重新登录。");}
   }
   throw error;
  }
 })();
 try{return await renewalInFlight}finally{renewalInFlight=null}
}
async function refreshMembership(){
 if(!token){active=false;membership();return}
 const generation=authGeneration;let key=token;
 $("refresh-membership").disabled=true;
 try{
  let r;
  try{r=await call("/functions/v1/general-premium-game","POST",{action:"list",...(typeof VQLocale!=="undefined"?{locale:VQLocale.get()}:{})},key)}
  catch(error){
   if(generation!==authGeneration||token!==key)return;
   if(error?.status!==401)throw error;
   key=await renewSession();
   if(generation!==authGeneration)return;
   r=await call("/functions/v1/general-premium-game","POST",{action:"list",...(typeof VQLocale!=="undefined"?{locale:VQLocale.get()}:{})},key);
  }
  if(generation!==authGeneration||token!==key||savedSession()?.token!==key)return;
  active=r.ok===true;
 }catch{
  if(generation!==authGeneration)return;
  active=false;
  if(!token){show("request");inform("Session expired. Sign in again.","会话已过期，请重新登录。");}
 }
 finally{if(generation===authGeneration||!token){$("refresh-membership").disabled=false;membership()}}
}
$("language").onclick=()=>{lang=lang==="zh"?"en":"zh";try{localStorage.setItem("vq2lang",lang==="zh"?"1":"0")}catch{}language()};
async function sendCode(){
 if(isBusy||Date.now()<sendAfter||!email)return;
 const selectedAge=$("login-age-band")?.value;
 if(!validAgeBand(selectedAge)){
  inform(...(selectedAge==="under_13"?
   ["ViralQuiz accounts are for ages 13 and over. No sign-in email was requested.","ViralQuiz 账户仅限 13 岁及以上用户使用。未请求发送登录邮件。"]:
   ["Choose your age group to continue.","请选择年龄组后继续。"]));return;
 }
 loginAgeBand=selectedAge;
 cancelSocial(false);
 busy(true);inform("Requesting your sign-in code…","正在请求发送登录验证码…");
 try{
  await call("/auth/v1/otp","POST",{email,create_user:true});
  startCooldown();$("code").value="";show("verify");
  $("code-destination").textContent=t("Code requested for: ","验证码已请求发送至：")+email;
  inform("The email provider accepted your code request. Enter the code from the latest email. Delivery can take a moment.","邮件服务已接受验证码请求。请稍候，并输入最新一封邮件中的数字验证码。");
  $("code").focus?.();
 }catch(error){
  if(error.status===429){startCooldown();inform("Too many code requests. Please wait a minute before trying again.","验证码请求过于频繁，请等待一分钟后再试。");}
  else inform("We could not confirm that the code was sent. Check your connection and email address, then try again. Contact support if the problem continues.","暂时无法确认验证码已发送。请检查网络和邮箱地址后重试。如问题持续，请联系客服。");
 }finally{busy(false)}
}
$("request").onsubmit=async e=>{
 e.preventDefault();if(isBusy||Date.now()<sendAfter)return;email=$("email").value.trim().toLowerCase();if(!email)return;
 await sendCode();
};
$("resend").onclick=sendCode;
$("verify").onsubmit=async e=>{
 e.preventDefault();const code=$("code").value.trim();
 if(isBusy)return;
 // New codes contain six digits. Previously issued eight-digit codes remain usable until their server expiry.
 if(!/^(?:[0-9]{6}|[0-9]{8})$/.test(code)){inform("Enter the numeric code from your latest sign-in email.","请输入最新登录邮件中的数字验证码。");return}
 if(!email){show("request");inform("Enter your email to request a new code.","请输入邮箱并重新请求验证码。");return;}
 busy(true);inform("Signing in…","正在登录…");
 const generation=authGeneration;
 try{
  if(nativeSession())await nativeSession().ready;
  if(generation!==authGeneration)return;
  const r=await call("/auth/v1/verify","POST",{email,token:code,type:"email"});
  if(generation!==authGeneration)return;
  if(!r.user?.email_confirmed_at)throw Error("email_not_verified");
  await save(r,generation);authGeneration++;accountUser=r.user;$("user-email").textContent=r.user?.email||email;$("code").value="";
  try{window.VQWebsiteSignin?.record(r.access_token);}catch{/* Analytics never blocks sign-in. */}
  show("account");inform("Email verified. You can continue to your game; the preference survey is optional.","邮箱已验证，可以继续游戏；兴趣调查可自愿填写。");void loadPreferences();await refreshMembership();
 }catch(error){inform(error.status===429?"Too many attempts. Wait a minute before trying again.":"This code could not be verified. It may be incorrect, expired or already used. Use the latest code, or request a new one.",error.status===429?"尝试次数过多，请等待一分钟后再试。":"验证码未通过验证，可能输入有误、已过期或已使用。请使用最新的数字验证码，或重新发送。");}
 finally{busy(false)}
};
$("back").onclick=()=>{email="";loginAgeBand="";if($("login-age-band"))$("login-age-band").value="";$("code").value="";show("request");inform("","")};
const preferenceCategories={logic:["Logic","逻辑推理"],trivia:["Trivia","知识问答"],visual:["Visual","观察挑战"],featured:["Riddles","精选谜题"],ai:["Brain Blitz","脑力暴击"],memory:["Memory","记忆挑战"],reflex:["Reaction","反应挑战"],fortune:["Mystery doors","神秘门后"]};
$("category-preferences").innerHTML=Object.entries(preferenceCategories).map(([id,labels])=>'<label class="check"><input type="checkbox" class="player-category-choice" value="'+id+'"><span class="player-category-label" data-category="'+id+'">'+t(...labels)+'</span></label>').join("");
async function profileCall(action,values={}){
 const generation=profileGeneration,original=token,originalRefresh=refresh;
 if(!original)throw Error("login_required");
 try{return await call("/functions/v1/player-analytics","POST",{action,...values},original)}
 catch(error){
  if(error.status!==401)throw error;
  // A delayed response from a signed-out account must never replay its choices
  // using a different account's session or a newly loaded preference form.
  if(generation!==profileGeneration||token!==original||refresh!==originalRefresh)throw Error("session_changed");
  const renewed=await renewSession();
  if(generation!==profileGeneration||token!==renewed)throw Error("session_changed");
  return call("/functions/v1/player-analytics","POST",{action,...values},renewed);
 }
}
function ageControls(){
 const selected=$("profile-age-band")?.value;
 const eligible=ageCapability&&selected==="18_or_over";
 $("marketing-opt-in").disabled=!eligible;
 if(!eligible)$("marketing-opt-in").checked=false;
 if($("account-age-fields"))$("account-age-fields").hidden=!ageCapability;
 if($("marketing-age-note"))$("marketing-age-note").textContent=!ageCapability?
  t("Email preferences are unavailable right now. Your account and games still work.","邮件偏好暂不可用，账户和游戏仍可正常使用。"):
  selected==="13_17"?t("Promotional emails are off for players under 18.","未满 18 岁的玩家不接收推广邮件。"):
  selected==="18_or_over"?t("Promotional emails are optional. Choose the checkbox only if you want them.","推广邮件为自愿订阅，只有想接收时才勾选。"):
  t("Choose your age group before opting in to promotional emails.","订阅推广邮件前，请先选择年龄组。");
}
function applyAgeProfile(profile){
 ageCapability=profile.age_policy_version===AGE_POLICY_VERSION;
 savedAgeBand=ageCapability&&validAgeBand(profile.age_band)?profile.age_band:"";
 if($("profile-age-band"))$("profile-age-band").value=savedAgeBand;
 $("marketing-opt-in").checked=ageCapability&&savedAgeBand==="18_or_over"&&profile.marketing_opt_in===true;
 ageControls();
}
if($("profile-age-band"))$("profile-age-band").onchange=ageControls;
async function loadPreferences(){
 const generation=++profileGeneration;
 $("preference-fields").disabled=true;$("retry-preferences").classList.toggle("hidden",true);
 $("preferences-status").textContent=t("Loading your saved choices…","正在读取已保存的偏好…");
 try{
  let data=await profileCall("profile_get");
  if(generation!==profileGeneration||!token)return;
  if(data?.ok!==true||!data.profile)throw Error("profile_unavailable");
  // The login form submitted this coarse declaration. Save it only after
  // verified authentication and a server response advertising this policy.
  // Older backends/Reviewer logins remain usable without inventing a record.
  if(validAgeBand(loginAgeBand)&&data.profile.age_policy_version===AGE_POLICY_VERSION){
   if(data.profile.age_band!==loginAgeBand){
    data=await profileCall("age_update",{age_band:loginAgeBand,age_policy_version:AGE_POLICY_VERSION});
    if(generation!==profileGeneration||!token)return;
    if(data?.ok!==true||!data.profile||data.profile.age_policy_version!==AGE_POLICY_VERSION)throw Error("profile_unavailable");
   }
   loginAgeBand="";
  }
  const profile=data.profile;
  applyAgeProfile(profile);
  document.querySelectorAll(".player-category-choice").forEach(node=>node.checked=Array.isArray(profile.preferred_categories)&&profile.preferred_categories.includes(node.value));
  $("preferred-difficulty").value=["any","easy","medium","hard"].includes(profile.preferred_difficulty)?profile.preferred_difficulty:"any";
  $("preferred-minutes").value=[5,10,20].includes(profile.preferred_session_minutes)?String(profile.preferred_session_minutes):"";
  $("preference-fields").disabled=false;
  $("preferences-status").textContent=t("Nothing changes until you save. Promotional emails are optional.","点击保存后才会更新，推广邮件可以不订阅。");
 }catch{
  if(generation!==profileGeneration)return;
  $("preferences-status").textContent=t("Saved choices could not be loaded. Your existing choices have not changed; you can still play.","暂时无法读取已保存的偏好，原有选择未改变；你仍可继续游戏。");
  $("retry-preferences").classList.toggle("hidden",false);
 }
}
$("retry-preferences").onclick=()=>{if(token)void loadPreferences()};
$("preferences").onsubmit=async event=>{
 event.preventDefault();if(!token||$("preference-fields").disabled)return;
 const generation=profileGeneration;
 const selectedAge=$("profile-age-band")?.value;
 const values={...(ageCapability?{marketing_opt_in:selectedAge==="18_or_over"&&$("marketing-opt-in").checked===true,consent_version:"2026-12-10"}:{}),
  preferred_categories:[...document.querySelectorAll(".player-category-choice")].filter(node=>node.checked).map(node=>node.value),
  preferred_difficulty:$("preferred-difficulty").value,
  preferred_session_minutes:$("preferred-minutes").value?Number($("preferred-minutes").value):null};
 $("preference-fields").disabled=true;
 $("preferences-status").textContent=t("Saving your choices…","正在保存偏好…");
 try{
  if(ageCapability&&validAgeBand(selectedAge)&&selectedAge!==savedAgeBand){
   const age=await profileCall("age_update",{age_band:selectedAge,age_policy_version:AGE_POLICY_VERSION});
   if(generation!==profileGeneration||!token)return;
   if(age?.ok!==true||age.profile?.age_band!==selectedAge||age.profile?.age_policy_version!==AGE_POLICY_VERSION)throw Error("profile_unavailable");
   savedAgeBand=selectedAge;
  }
  const data=await profileCall("profile_update",values);
  if(data?.ok!==true)throw Error("profile_unavailable");
  if(generation!==profileGeneration)return;
  if(data.profile)applyAgeProfile(data.profile);
  $("preferences-status").textContent=!ageCapability?t("Your game preferences are saved. Email preferences are unavailable right now.","游戏偏好已保存，邮件偏好暂不可用。"):
   values.marketing_opt_in?t("Saved. Promotional emails are enabled; you can untick this and save to stop them.","已保存，已同意接收推广邮件。取消勾选并保存即可撤回。"):t("Saved. You have not opted in to promotional emails. Security and account emails still work.","已保存，不接收推广邮件。安全验证和账户邮件仍可正常接收。");
 }catch{if(generation===profileGeneration)$("preferences-status").textContent=t("We could not confirm the save. Reload your choices before trying again.","暂时无法确认是否保存成功，请重新读取偏好后再试。");$("retry-preferences").classList.toggle("hidden",false);}
 finally{if(generation===profileGeneration&&token)$("preference-fields").disabled=false;}
};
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
 const before=token;signOutPending=true;busy(true);
 try{await clear();signOutPending=false;show("request");if($("retry-session"))$("retry-session").hidden=true;$("billing-link").textContent="";$("billing-note").textContent="";inform("Signed out on this device.","已在本机退出登录。");membership();}
 catch{show("request");signOutUnavailable();}
 finally{busy(false);}
 if(before)try{await call("/auth/v1/logout?scope=local","POST",null,before)}catch{}
};
function sessionRetry(action,label){
 if(typeof document.createElement!=="function")return;
 let retry=$("retry-session");
 if(!retry){retry=document.createElement("button");retry.id="retry-session";retry.type="button";retry.className="secondary";$("request").append(retry);}
 retry.textContent=label;retry.hidden=false;
 retry.onclick=async()=>{retry.disabled=true;try{await action();}finally{retry.disabled=false;}};
}
function restoreUnavailable(){
 inform("We could not check your sign-in. Check your connection and try your game again.","暂时无法核实登录状态。请检查网络后重新点击挑战。");
 sessionRetry(restore,t("Refresh status","刷新状态"));
}
function signOutUnavailable(){
 inform("We could not finish signing out on this device. Please try again.","未能完成本机退出登录，请重试。");
 sessionRetry(()=>$("logout").onclick(),t("Retry sign out","重试退出登录"));
}
async function restore(){
 if(signOutPending)return;
 const generation=authGeneration;let expected;
 try{
  if(nativeSession())await nativeSession().ready;
  if(generation!==authGeneration)return;
  const data=savedSession();if(!data?.token||!data?.refresh){show("request");inform("","");return;}
  expected={token:data.token,refresh:data.refresh};
  let user;
  token=data.token;refresh=data.refresh;
  try{user=await call("/auth/v1/user","GET",null,token)}
  catch(error){
   if(generation!==authGeneration||!sameSession(expected,savedSession()))return;
   if(error.status!==401)throw error;await renewSession();expected={token,refresh};
   if(generation!==authGeneration)return;user=await call("/auth/v1/user","GET",null,token);
  }
  if(generation!==authGeneration||!sameSession(expected,savedSession()))return;
  if(!user.email_confirmed_at)throw Error("email_not_verified");
  accountUser=user;
  $("user-email").textContent=user.email||t("Member","会员");
  if($("retry-session"))$("retry-session").hidden=true;
  show("account");inform("Session restored.","登录状态已恢复。");void loadPreferences();await refreshMembership();
 }catch(error){
  if(generation!==authGeneration)return;
  if(expected&&!sameSession(expected,savedSession()))return;
  if(error.message!=="session_changed"&&([400,401,403].includes(error.status)||error.message==="email_not_verified"))await clearCurrent(expected,generation);
  show("request");restoreUnavailable();
 }
}
function resumeAccount(){
 if(!nativeSession()||signOutPending)return;
 if(!token){
  // Checking an email code (or password manager) must not replace a pending
  // signed-out form. Only a newly restored account changes that flow.
  const generation=authGeneration;
  void nativeSession().ready.then(()=>{
   if(generation!==authGeneration||signOutPending||!savedSession())return;
   resumeSignedInAccount();
  }).catch(()=>{});
  return;
 }
 resumeSignedInAccount();
}
function resumeSignedInAccount(){
 // The early native adapter has invalidated its mirror. Drop page-local
 // identity as well, before any old response can restore private account UI.
 clearLocal();$("user-email").textContent="";show("");
 inform("Checking your sign-in…","正在核实登录状态…");void restore();
}
if(typeof window!=="undefined")window.addEventListener?.("pageshow",event=>{if(event.persisted)resumeAccount();});
let accountWasHidden=document.visibilityState==="hidden";
document.addEventListener?.("visibilitychange",()=>{
 if(document.visibilityState==="hidden"){accountWasHidden=true;return;}
 if(accountWasHidden){accountWasHidden=false;resumeAccount();}
});
function renderSocial(){
 if(!socialUI)return;
 const signedIn=!!accountUser&&!!token&&!$("account").classList.contains("hidden");
 socialUI.update({ready:socialReady,platform:"web",providers:signedIn&&!SOCIAL_MANUAL_LINKING?{}:socialProviders,
  signedIn,linkedProviders:signedIn&&Array.isArray(accountUser.identities)?accountUser.identities.map(item=>item.provider):[],
  pending:socialPending,busy:isBusy,notice:null});
}
function cancelSocial(notify=false){
 try{socialAuth?.cancel();}catch{/* Existing email sign-in and logout still work. */}
 socialPending=null;
 if(notify){socialNotice="cancelled";status();}
 renderSocial();
}
function socialFailure(error,action){
 socialNotice=error?.code==="cancelled"?"cancelled":error?.code==="session_changed"?"accountChanged":error?.code==="identity_conflict"?"linkedElsewhere":action==="link"?"linkFailed":"signInFailed";
 status();renderSocial();
}
async function beginSocial(provider,action){
 if(!socialAuth||isBusy||socialPending||!socialProviders[provider])return;
 const generation=authGeneration;
 const band=$("login-age-band")?.value;
 if(action==="signin"&&!validAgeBand(band)){
  inform(...(band==="under_13"?["ViralQuiz accounts are for ages 13 and over. No sign-in email was requested.","ViralQuiz 账户仅限 13 岁及以上用户使用。未请求发送登录邮件。"]:["Choose your age group to continue.","请选择年龄组后继续。"]));
  $("login-age-band")?.focus?.();return;
 }
 const operation={action,provider};
 socialNotice=null;socialPending=operation;renderSocial();
 try{
  const result=action==="link"?await socialAuth.beginLink(provider):await socialAuth.beginSignIn(provider,{ageBand:band});
  if(generation!==authGeneration||socialPending!==operation)return;
  // The core validates the exact Supabase/provider authorization destination.
  window.location.assign(result.url);
 }catch(error){
  // An old, cancelled operation cannot clear a newer provider attempt or
  // replace the status of an email sign-in started while it was pending.
  if(generation!==authGeneration||socialPending!==operation)return;
  cancelSocial(false);socialFailure(error,action);
 }
}
function clearUnavailableSocialCallback(){
 // A failed optional asset must not leave an OAuth code/token in the URL
 // while the ordinary email/session fallback starts network requests.
 if(typeof window==="undefined")return true;
 try{
  const url=new URL(window.location.href),hash=new url.searchParams.constructor(url.hash.slice(1));
  const sensitive=["code","error","error_code","error_description","error_uri","state","access_token","refresh_token","id_token","provider_token","provider_refresh_token","token_type","expires_in","expires_at"];
  let changed=false,clearHash=false;
  for(const key of sensitive){if(url.searchParams.has(key)){url.searchParams.delete(key);changed=true;}if(hash.has(key))clearHash=true;}
  if(clearHash){url.hash="";changed=true;}
  if(changed)window.history.replaceState(null,"",url.pathname+url.search+url.hash);
  return true;
 }catch{return false;}
}
async function restoreWithoutSocial(){
 if(clearUnavailableSocialCallback()){await restore();return;}
 show("request");restoreUnavailable();
 sessionRetry(restoreWithoutSocial,t("Refresh status","刷新状态"));
}
async function initialiseSocial(){
 const root=typeof window!=="undefined"?window:null;
 let platform,isNative;
 try{platform=root?.Capacitor?.getPlatform?.();isNative=root?.Capacitor?.isNativePlatform?.();}catch{await restoreWithoutSocial();return;}
 if(nativeSession()||isNative||platform&&platform!=="web"||!root?.VQSocialAuth||!root.VQSocialAuthUI||!root.VQSocialAuthCopy?.en||!$("social-sign-in")||!$("social-account-methods")){await restoreWithoutSocial();return;}
 try{
 socialAuth=root.VQSocialAuth.create({releaseProviders:SOCIAL_RELEASE,manualLinkingEnabled:SOCIAL_MANUAL_LINKING,
  readSession:()=>savedSession(),
  commitSession:async(data,{isCurrent,expectedSession})=>{
   const generation=authGeneration,current=savedSession();
   if(!isCurrent()||(expectedSession===null?current!==null:!sameSession(expectedSession,current)))return false;
   await save(data,generation,true);
   if(generation!==authGeneration||!isCurrent()||savedSession()?.token!==data.access_token)return false;
   authGeneration++;accountUser=data.user;return true;
  }
 });
 socialUI=root.VQSocialAuthUI.mount({signInHost:$("social-sign-in"),accountHost:$("social-account-methods"),
  controller:{beginSignIn:provider=>beginSocial(provider,"signin"),beginLink:provider=>beginSocial(provider,"link"),cancel:()=>cancelSocial(true)}});
 }catch{
  cancelSocial(false);socialUI?.destroy?.();socialUI=null;socialAuth=null;
  await restoreWithoutSocial();return;
 }
 let callback=null,callbackError=null;
 busy(true);
 try{
 try{callback=await socialAuth.completeCallback();}
 catch(error){callbackError=error;cancelSocial(false);}
 if(callback?.handled&&validAgeBand(callback.ageBand))loginAgeBand=callback.ageBand;
 // Callback cleanup/exchange must precede ordinary restore and membership reads.
 await restoreWithoutSocial();
 if(callbackError)socialFailure(callbackError,"signin");
 else if(callback?.status==="linked"&&accountUser?.id===callback.user?.id){socialNotice="linked";status();}
 try{socialProviders=await socialAuth.availableProviders();socialReady=true;}
 catch{socialProviders={};socialReady=true;}
 }finally{busy(false);renderSocial();}
}
language();membership();void initialiseSocial();

