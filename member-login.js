"use strict";
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const SESSION="viralquiz_auth_tab_session";
const $=id=>document.getElementById(id);
let lang="en";try{lang=localStorage.getItem("vq2lang")==="1"?"zh":"en"}catch{}
let email="",token="",refresh="",lastStatus=null,active=null;
const t=(en,zh)=>lang==="zh"?zh:en;
function language(){
 document.documentElement.lang=lang==="zh"?"zh-CN":"en";
 document.title=t("Member Sign-in | ViralQuiz AI","会员登录 | ViralQuiz AI");
 document.querySelectorAll("[data-en][data-zh]").forEach(el=>el.textContent=el.dataset[lang]);
 $("language").textContent=lang==="zh"?"English":"中文";
 status();membership();
}
function status(){
 $("status").textContent=lastStatus?t(lastStatus[0],lastStatus[1]):"";
}
function inform(en,zh){lastStatus=[en,zh];status();}
function membership(){
 $("membership-status").textContent=active===true?t("Active","有效"):t("Not active","未激活");
 $("membership-note").textContent=active===true?
 t("Access is verified by the server. Your available puzzles depend on publication status.","权限已由服务器核实，可玩的题目取决于发布状态。"):
 t("Premium is not available for purchase yet. Signing in will not charge you.","Premium 目前尚未开放购买，登录不会扣款。");
}
function show(id){["request","verify","account"].forEach(name=>$(name).classList.toggle("hidden",name!==id));}
function busy(v){["send","confirm","logout","refresh-membership"].forEach(k=>$(k).disabled=v);}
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
$("logout").onclick=async()=>{
 const before=token;clear();show("request");inform("Signed out on this device.","已在本机退出登录。");membership();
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
