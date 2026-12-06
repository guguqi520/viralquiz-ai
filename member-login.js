"use strict";
const ORIGIN="https://trfnodkchvztuomvvtkm.supabase.co";
const KEY="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const $=id=>document.getElementById(id);
const sessionKey="viralquiz_auth_tab_session";
let email="",token="",refresh="";
let loginLanguage="en";try{loginLanguage=localStorage.getItem("vq2lang")==="1"?"zh":"en"}catch{}
const translations={"Session restored":"已恢复登录","Sending code…":"正在发送验证码…","Check your email and spam folder. Code is valid for 10 minutes.":"请检查收件箱及垃圾邮件，验证码10分钟有效。","Enter 8 digits":"请输入8位数字","Verifying…":"正在验证…","Login successful. Premium content is not unlocked.":"登录成功，付费内容尚未解锁。","Signed out on this device":"已退出本机登录","Local sign-out completed; remote sign-out not confirmed.":"本机已退出，远端注销未确认。","Too many requests. Try later.":"请求频繁，请稍后重试。"};
function localText(value){return loginLanguage==="zh"?(translations[value]||value):value}
function setLanguage(){document.documentElement.lang=loginLanguage==="zh"?"zh-CN":"en";document.title=loginLanguage==="zh"?"会员登录 | ViralQuiz AI":"Member Sign-in | ViralQuiz AI";document.querySelectorAll("[data-en][data-zh]").forEach(node=>{node.textContent=node.dataset[loginLanguage]});$("language").textContent=loginLanguage==="zh"?"English":"中文";if(lastMessage)inform(lastMessage)}
$("language").addEventListener("click",()=>{loginLanguage=loginLanguage==="en"?"zh":"en";try{localStorage.setItem("vq2lang",loginLanguage==="zh"?"1":"0")}catch{}setLanguage()});
let lastMessage="";

function inform(msg,error=false){lastMessage=msg;$("status").textContent=localText(msg);$("status").className=error?"error":"muted"}
function show(which){for(const id of ["request","verify","account"])$(id).classList.toggle("hidden",id!==which)}
function busy(value){for(const id of ["send","confirm","logout"])$(id).disabled=value}
async function call(path,method,body,access){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch(ORIGIN+path,{method,headers:{"apikey":KEY,"Content-Type":"application/json",...(access?{"Authorization":"Bearer "+access}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:controller.signal,cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(response.status===429?"Too many requests. Try later.":data.msg||data.error_description||data.message||"Request failed ("+response.status+")");
  return data;
 }finally{clearTimeout(timer)}
}
function remember(data){
 if(!data.access_token||!data.refresh_token)throw Error("No session was returned.");
 token=data.access_token;refresh=data.refresh_token;
 try{sessionStorage.setItem(sessionKey,JSON.stringify({token,refresh}))}catch{}
}
function clear(){token="";refresh="";try{sessionStorage.removeItem(sessionKey)}catch{}}
async function restore(){
 let saved;try{saved=JSON.parse(sessionStorage.getItem(sessionKey)||"null")}catch{return}
 if(!saved?.token||!saved?.refresh)return;
 try{let u;
  try{u=await call("/auth/v1/user","GET",null,saved.token);token=saved.token;refresh=saved.refresh}
  catch{const newer=await call("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:saved.refresh});remember(newer);u=await call("/auth/v1/user","GET",null,token)}
  $("user-email").textContent=u.email||(loginLanguage==="zh"?"会员":"Member");show("account");inform("Session restored");
 }catch{clear();show("request")}
}
$("request").addEventListener("submit",async e=>{
 e.preventDefault();email=$("email").value.trim().toLowerCase();if(!email)return;
 busy(true);inform("Sending code…");
 try{await call("/auth/v1/otp","POST",{email,create_user:true});show("verify");inform("Check your email and spam folder. Code is valid for 10 minutes.")}
 catch(err){inform(loginLanguage==="zh"?"发送验证码失败："+err.message:"Could not send code: "+err.message,true)}finally{busy(false)}
});
$("verify").addEventListener("submit",async e=>{
 e.preventDefault();const code=$("code").value.trim();
 if(!/^[0-9]{8}$/.test(code)){inform("Enter 8 digits",true);return}
 busy(true);inform("Verifying…");
 try{const result=await call("/auth/v1/verify","POST",{email,token:code,type:"email"});remember(result);$("user-email").textContent=result.user?.email||email;$("code").value="";show("account");inform("Login successful. Premium content is not unlocked.")}
 catch(err){inform(loginLanguage==="zh"?"验证失败："+err.message:"Verification failed: "+err.message,true)}finally{busy(false)}
});
$("back").addEventListener("click",()=>{email="";$("code").value="";show("request");inform("")});
$("logout").addEventListener("click",async()=>{
 busy(true);const old=token;clear();show("request");inform("Signed out on this device");
 if(old)try{await call("/auth/v1/logout","POST",null,old)}catch{inform("Local sign-out completed; remote sign-out not confirmed.")}
 busy(false);
});
setLanguage();
restore();