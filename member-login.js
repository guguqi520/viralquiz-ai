"use strict";
const ORIGIN="https://trfnodkchvztuomvvtkm.supabase.co";
const KEY="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const $=id=>document.getElementById(id);
const sessionKey="viralquiz_auth_tab_session";
let email="",token="",refresh="";
let loginLanguage="en";try{loginLanguage=localStorage.getItem("vq2lang")==="1"?"zh":"en"}catch{}
const translations={"Session restored":"已恢复登录","Sending code…":"正在发送验证码…","Check your email and spam folder. Code is valid for 10 minutes.":"请检查收件箱及垃圾邮件，验证码10分钟有效。","Enter 8 digits":"请输入8位数字","Verifying…":"正在验证…","Login successful. Premium content is not unlocked.":"登录成功，付费内容尚未解锁。","Signed out on this device":"已退出本机登录","Local sign-out completed; remote sign-out not confirmed.":"本机已退出，远端注销未确认。","Too many requests. Try later.":"请求频繁，请稍后重试。"};
function localText(value){return loginLanguage==="zh"?(translations[value]||value):value}
function setLanguage(){document.documentElement.lang=loginLanguage==="zh"?"zh-CN":"en";document.title=loginLanguage==="zh"?"会员登录 | ViralQuiz AI":"Member Sign-in | ViralQuiz AI";document.querySelectorAll("[data-en][data-zh]").forEach(node=>{node.textContent=node.dataset[loginLanguage]});$("language").textContent=loginLanguage==="zh"?"English":"中文";if(lastMessage)inform(lastMessage);drawAccess();drawBilling();drawConnection();drawTestPrice();drawCustomerDb();drawTestAllowlist();drawTestCustomerPrepare();drawBoundCustomer()}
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

// All state comes from a server-side, authenticated RPC. Browser does not
// read private tables or infer entitlements from local storage/payment redirects.
let testCustomerPrepareState="idle";
function drawTestCustomerPrepare(){
 const el=$("prepare-test-customer-result");if(!el)return;
 const zh=loginLanguage==="zh";
 const labels={
  idle:["Not requested.","尚未请求。"],
  checking:["Preparing TEST customer…","正在准备测试客户…"],
  created:["TEST Customer created and linked. No payment or access granted.","测试客户已创建并绑定，没有付款或授予访问权限。"],
  existing:["Existing TEST Customer confirmed. No payment created.","已确认现有测试客户，没有创建付款。"],
  refused:["TEST Customer preparation is disabled or unavailable. Nothing confirmed; do not retry if an error occurred during creation.","创建测试客户尚未启用或无法确认。如创建时出现错误，请勿重复尝试。"],
  sign_in:["Please sign in first.","请先登录。"]
 };
 el.textContent=(labels[testCustomerPrepareState]||labels.refused)[zh?1:0];
 el.className=["created","existing"].includes(testCustomerPrepareState)?"success":testCustomerPrepareState==="refused"?"error":"muted";
}
let boundCustomerState="idle";
function drawBoundCustomer(){
 const el=$("bound-customer-result");if(!el)return;
 const zh=loginLanguage==="zh";
 const labels={
  idle:["Not checked.","尚未检查。"],
  checking:["Checking bound TEST Customer…","正在核对已绑定的测试客户…"],
  verified:["Bound Stripe TEST Customer verified against Supabase. No payment created.","已核实 Stripe 测试客户与 Supabase 的绑定，没有创建付款。"],
  sign_in:["Please sign in first.","请先登录。"],
  unavailable:["Bound TEST Customer could not be verified. Do not create another customer.","无法确认已绑定的测试客户，请不要再次创建客户。"]
 };
 el.textContent=(labels[boundCustomerState]||labels.unavailable)[zh?1:0];
 el.className=boundCustomerState==="verified"?"success":boundCustomerState==="unavailable"?"error":"muted";
}
let testAllowlistState="idle";
function drawTestAllowlist(){
 const el=$("test-user-access-result");if(!el)return;
 const zh=loginLanguage==="zh";
 const labels={
   idle:["Not checked.","尚未检查。"],
   checking:["Checking authorized test account…","正在检查测试账户权限…"],
   allowed:["Authorized TEST user verified. No customer or payment created.","已验证允许测试的账户，没有创建客户或付款。"],
   denied:["This account is not authorized for Stripe TEST Customer creation.","当前账户未获授权创建 Stripe 测试客户。"],
   sign_in:["Please sign in first.","请先登录。"],
   unavailable:["Test access check unavailable. Verify the Edge Function deployment.","测试权限检查不可用，请核对 Edge Function 部署。"]
 };
 el.textContent=(labels[testAllowlistState]||labels.unavailable)[zh?1:0];
 el.className=testAllowlistState==="allowed"?"success":testAllowlistState==="denied"||testAllowlistState==="unavailable"?"error":"muted";
}
let customerDbState="idle";
function drawCustomerDb(){
 const el=$("customer-db-result");if(!el)return;
 const zh=loginLanguage==="zh";
 const labels={
  idle:["Not checked.","尚未检查。"],
  checking:["Checking private database configuration…","正在检查私有数据库配置…"],
  ready:["Private database connection verified (read-only). No customer or payment created.","私有数据库连接已验证（只读）。没有创建客户或付款。"],
  sign_in:["Sign in first.","请先登录。"],
  unavailable:["Private database not ready. Check its server-only secret and function logs.","私有数据库尚未准备好，请检查服务器密钥和函数日志。"]
 };
 el.textContent=(labels[customerDbState]||labels.unavailable)[zh?1:0];
 el.className=customerDbState==="ready"?"success":customerDbState==="unavailable"?"error":"muted";
}
let testPriceState="idle";
function drawTestPrice(){
 const el=$("stripe-price-result"); if(!el)return;
 const en=loginLanguage==="en";
 const labels={
  idle:["Not checked.","尚未核验。"],
  checking:["Checking Stripe test product…","正在检查 Stripe 测试产品…"],
  success:["Stripe TEST price verified: A$9.99/month. No payment created.","Stripe 测试价格已验证：每月 A$9.99，没有创建付款。"],
  sign_in:["Please sign in first.","请先登录。"],
  unavailable:["Could not verify Stripe test price. Check Edge Function logs/configuration.","无法核验 Stripe 测试价格，请检查函数日志和配置。"]
 };
 el.textContent=(labels[testPriceState]||labels.unavailable)[en?0:1];
 el.className=testPriceState==="success"?"success":testPriceState==="unavailable"?"error":"muted";
}
let connectionState="idle";
function drawConnection(){
 const el=$("checkout-check-status");if(!el)return;
 const states={
  idle:["Not checked.","尚未检查。"],
  checking:["Checking signed-in connection…","正在检查登录连接…"],
  success:["Connected: user authentication verified. No payment was created.","连接成功：已验证登录身份，没有创建付款。"],
  sign_in:["Please sign in again before checking.","请重新登录后再检查。"],
  unavailable:["Connection not confirmed. Verify the latest Edge Function code is deployed and check its logs.","未能确认连接。请检查是否部署了最新 Edge Function 代码及其日志。"],
 };
 el.textContent=(states[connectionState]||states.unavailable)[loginLanguage==="zh"?1:0];
 el.className=connectionState==="success"?"success":connectionState==="unavailable"?"error":"muted";
}
let accessState=null,accessNote="pending";
let billingState=null,billingNote="pending";
function drawBilling(){
 const target=$("billing-status");if(!target)return;
 const en=loginLanguage==="en";
 const statuses={not_connected:[ "Not connected","尚未关联" ],
   incomplete:["Incomplete","未完成"],incomplete_expired:["Expired incomplete","未完成且已过期"],
   trialing:["Trialing (unverified)","试用中（未验证）"],active:["Recorded active (unverified)","记录有效（未验证）"],
   past_due:["Past due","逾期"],canceled:["Canceled","已取消"],unpaid:["Unpaid","未付款"],paused:["Paused","已暂停"]};
 if(billingNote!=="checked"){
  const states={pending:["Not checked","尚未检查"],unavailable:["Not configured","接口尚未配置"],
                error:["Unavailable","无法查询"]};
  target.textContent=(states[billingNote]||states.error)[en?0:1];return;
 }
 const label=statuses[billingState?.subscription_status]||statuses.not_connected;
 target.textContent=label[en?0:1];
}
async function refreshBilling(){
 billingState=null;billingNote="pending";drawBilling();
 if(!token)return;
 try{
  const result=await call("/rest/v1/rpc/premium_billing_preview_status","POST",{},token);
  if(!result||typeof result!=="object"||
     result.billing_automated!==false||result.paid_access_granted!==false||
     result.course_release_enabled!==false||
     typeof result.subscription_records!=="number"||
     typeof result.subscription_status!=="string")throw Error("Unexpected billing response");
  billingState=result;billingNote="checked";
 }catch(err){
  billingNote=/PGRST202|not found|schema cache|404/i.test(String(err.message))?"unavailable":"error";
 }finally{drawBilling()}
}

function accessText(code){
 const labels={
  en:{pending:"Not checked",inactive:"Inactive",active:"Active",expired:"Expired",revoked:"Revoked",
      unknown:"Unavailable",verified:"Verified",notverified:"Not verified",locked:"Locked",allowed:"Eligible",
      unavailable:"Status service is not configured yet. Premium content remains locked.",
      error:"Could not check current access. Premium content remains locked.",
      checked:"Status checked against the server. Premium courses are not on sale yet."},
  zh:{pending:"尚未检查",inactive:"未激活",active:"有效",expired:"已过期",revoked:"已撤销",
      unknown:"无法获取",verified:"已验证",notverified:"未验证",locked:"未开放",allowed:"符合访问条件",
      unavailable:"权限查询服务尚未配置，进阶内容保持锁定。",
      error:"暂时无法检查访问状态，进阶内容保持锁定。",
      checked:"已从服务器获取状态。付费课程尚未开放销售。"}
 };
 return labels[loginLanguage][code]||code;
}
function drawAccess(){
 if(!$("membership-status"))return;
 $("membership-status").textContent=accessText(accessState?.membership_status||"pending");
 $("age-status").textContent=accessText(accessState?.adult_age_verified?"verified":"notverified");
 // No paywall has been launched; even eligible users cannot access premium content here.
 $("premium-status").textContent=accessText("locked");
 $("membership-note").textContent=accessText(accessNote);
}
async function refreshAccess(){
 accessState=null;accessNote="pending";drawAccess();
 if(!token)return;
 $("refresh-membership").disabled=true;
 try{
  const r=await call("/rest/v1/rpc/member_access_status","POST",{},token);
  if(!r||typeof r!=="object"||typeof r.premium_access_allowed!=="boolean")throw Error("Unexpected server response");
  accessState=r;
  // Premium remains locked until private question-serving API and age checks are live.
  accessNote="checked";
 }catch(err){
  accessNote=/PGRST202|not found|schema cache|404/i.test(String(err.message))?"unavailable":"error";
 }finally{$("refresh-membership").disabled=false;drawAccess();await refreshBilling()}
}
// User-triggered read-only Edge Function check, never the checkout action.
// It sends the current signed-in JWT but does not display or persist it.
$("check-checkout").addEventListener("click",async()=>{
 const btn=$("check-checkout");
 if(!token){connectionState="sign_in";drawConnection();return}
 btn.disabled=true;connectionState="checking";drawConnection();
 try{
  const response=await call("/functions/v1/stripe-premium-test-checkout","POST",{action:"connection_check"},token);
  if(response?.connection_verified!==true || response?.authenticated!==true ||
     response?.checkout_created!==false || response?.premium_access_granted!==false ||
     response?.mode!=="read_only" || "url" in response)
    throw Error("Unexpected connection check response");
  connectionState="success";
 }catch{
  connectionState="unavailable";
 }finally{btn.disabled=false;drawConnection()}
});
// Verifies the actual Stripe TEST price via a server-side GET to Stripe.
// A separate, explicit action; never requests Checkout or payment.
$("verify-test-price").addEventListener("click",async()=>{
 const btn=$("verify-test-price");
 if(!token){testPriceState="sign_in";drawTestPrice();return}
 btn.disabled=true;testPriceState="checking";drawTestPrice();
 try{
  const response=await call("/functions/v1/stripe-premium-test-checkout",
    "POST",{action:"verify_test_price"},token);
  if(response?.price_verified!==true || response?.environment!=="test" ||
     response?.currency!=="AUD" || response?.amount_minor!==999 ||
     response?.interval!=="month" || response?.checkout_created!==false ||
     response?.premium_access_granted!==false || response?.mode!=="read_only" ||
     "url" in response)throw Error("Unexpected Stripe price response");
  testPriceState="success";
 }catch{testPriceState="unavailable"}
 finally{btn.disabled=false;drawTestPrice()}
});
$("check-customer-db").addEventListener("click",async()=>{
 const btn=$("check-customer-db");
 if(!token){customerDbState="sign_in";drawCustomerDb();return}
 btn.disabled=true;customerDbState="checking";drawCustomerDb();
 try{
  const response=await call("/functions/v1/stripe-premium-test-checkout",
    "POST",{action:"customer_database_preflight"},token);
  if(response?.database_ready!==true || response?.checkout_created!==false ||
     response?.customer_created!==false || response?.premium_access_granted!==false ||
     response?.mode!=="read_only" || "url" in response)
     throw Error("Unexpected database preflight response");
  customerDbState="ready";
 }catch{customerDbState="unavailable"}
 finally{btn.disabled=false;drawCustomerDb()}
});
$("check-test-user-access").addEventListener("click",async()=>{
 const btn=$("check-test-user-access");
 if(!token){testAllowlistState="sign_in";drawTestAllowlist();return}
 btn.disabled=true;testAllowlistState="checking";drawTestAllowlist();
 try{
  const response=await call("/functions/v1/stripe-premium-test-checkout",
    "POST",{action:"check_test_user_access"},token);
  if(typeof response?.test_user_allowed!=="boolean" ||
     response?.customer_created!==false || response?.checkout_created!==false ||
     response?.premium_access_granted!==false || response?.mode!=="read_only" ||
     "url" in response)throw Error("Unexpected allowlist response");
  testAllowlistState=response.test_user_allowed?"allowed":"denied";
 }catch{testAllowlistState="unavailable"}
 finally{btn.disabled=false;drawTestAllowlist()}
});
// This is a user-initiated TEST-only write with an explicit confirmation.
// Server independently checks the allowlisted JWT, feature flag and durable
// creation reservation. Never automatically retry an ambiguous failure.
$("prepare-test-customer").addEventListener("click",async()=>{
 const btn=$("prepare-test-customer");
 if(!token){testCustomerPrepareState="sign_in";drawTestCustomerPrepare();return}
 const approved=confirm(loginLanguage==="zh"?
  "这将尝试在 Stripe 测试环境创建并绑定一个客户记录（不会扣费）。仅可提交一次；如果失败请勿再次尝试。确定继续？":
  "This may create and bind ONE Stripe TEST Customer record (no charge). Do not retry after any failure. Continue?");
 if(!approved)return;
 btn.disabled=true;testCustomerPrepareState="checking";drawTestCustomerPrepare();
 try{
  const result=await call("/functions/v1/stripe-premium-test-checkout",
    "POST",{action:"prepare_test_customer"},token);
  if(result?.customer_linked!==true || result?.test_mode!==true ||
     result?.checkout_created!==false || result?.premium_access_granted!==false ||
     !["created","already_bound"].includes(result?.result) || "url" in result)
    throw Error("Unexpected TEST Customer response");
  testCustomerPrepareState=result.result==="created"?"created":"existing";
 }catch{
  testCustomerPrepareState="refused";
 }finally{
  // Keep disabled even on errors: no blind retries of Stripe API side effects.
  drawTestCustomerPrepare();
 }
});
// Read-only verification of an existing Stripe TEST Customer mapping.
$("verify-bound-customer").addEventListener("click",async()=>{
 const btn=$("verify-bound-customer");
 if(!token){boundCustomerState="sign_in";drawBoundCustomer();return}
 btn.disabled=true;boundCustomerState="checking";drawBoundCustomer();
 try{
  const result=await call("/functions/v1/stripe-premium-test-checkout",
    "POST",{action:"verify_bound_test_customer"},token);
  if(result?.bound_customer_verified!==true || result?.test_mode!==true ||
     result?.customer_created!==false || result?.checkout_created!==false ||
     result?.premium_access_granted!==false || result?.mode!=="read_only" ||
     "url" in result)throw Error("Unexpected TEST Customer response");
  boundCustomerState="verified";
 }catch{boundCustomerState="unavailable"}
 finally{btn.disabled=false;drawBoundCustomer()}
});
$("refresh-membership").addEventListener("click",refreshAccess);

async function restore(){
 let saved;try{saved=JSON.parse(sessionStorage.getItem(sessionKey)||"null")}catch{return}
 if(!saved?.token||!saved?.refresh)return;
 try{let u;
  try{u=await call("/auth/v1/user","GET",null,saved.token);token=saved.token;refresh=saved.refresh}
  catch{const newer=await call("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:saved.refresh});remember(newer);u=await call("/auth/v1/user","GET",null,token)}
  $("user-email").textContent=u.email||(loginLanguage==="zh"?"会员":"Member");show("account");inform("Session restored");refreshAccess();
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
 try{const result=await call("/auth/v1/verify","POST",{email,token:code,type:"email"});remember(result);$("user-email").textContent=result.user?.email||email;$("code").value="";show("account");inform("Login successful. Premium content is not unlocked.");refreshAccess()}
 catch(err){inform(loginLanguage==="zh"?"验证失败："+err.message:"Verification failed: "+err.message,true)}finally{busy(false)}
});
$("back").addEventListener("click",()=>{email="";$("code").value="";show("request");inform("")});
$("logout").addEventListener("click",async()=>{
 busy(true);const old=token;clear();accessState=null;billingState=null;billingNote="pending";connectionState="idle";testPriceState="idle";customerDbState="idle";testAllowlistState="idle";testCustomerPrepareState="idle";boundCustomerState="idle";drawBilling();drawConnection();drawTestPrice();drawCustomerDb();drawTestAllowlist();drawTestCustomerPrepare();drawBoundCustomer();$("prepare-test-customer").disabled=false;show("request");inform("Signed out on this device");
 if(old)try{await call("/auth/v1/logout","POST",null,old)}catch{inform("Local sign-out completed; remote sign-out not confirmed.")}
 busy(false);
});
$("delete-progress").addEventListener("click",async()=>{
 if(!token){inform(loginLanguage==="zh"?"请先登录。":"Please sign in first.",true);return}
 const accepted=confirm(loginLanguage==="zh"?"确认永久删除进阶课程学习进度和错题记录？":"Permanently delete your premium learning progress and mistake history?");
 if(!accepted)return;
 $("delete-progress").disabled=true;
 try{
  await call("/rest/v1/rpc/delete_my_premium_progress","POST",{},token);
  inform(loginLanguage==="zh"?"学习记录已删除。":"Learning progress deleted.");
 }catch{
  inform(loginLanguage==="zh"?"删除失败，请确认学习进度数据库接口已经安装。":"Could not delete progress. Check the database progress migration.",true);
 }finally{$("delete-progress").disabled=false}
});
setLanguage();
restore();