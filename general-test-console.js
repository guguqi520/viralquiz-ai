"use strict";
// Diagnostic UI only. Never stores Stripe keys or creates a purchase.
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const AUTH_SESSION_KEY="viralquiz_auth_tab_session";
const find=(id)=>document.getElementById(id);
// Reuse the member-login page's per-tab Supabase user session. JWT claims
// are read for an expiry HINT only, never to determine billing/access rights.
function storedSession(){
 try {
  const data=JSON.parse(sessionStorage.getItem(AUTH_SESSION_KEY)||"null");
  if(!data||typeof data!=="object"||Array.isArray(data))return null;
  return data;
 }catch{return null}
}
function looksLikeJwt(token){
 return typeof token==="string"&&token.length<8192&&token.split(".").length===3;
}
function expiresSoon(token){
 try {
  const part=token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");
  const payload=JSON.parse(atob(part));
  return !Number.isSafeInteger(payload.exp)||payload.exp*1000<Date.now()+90000;
 }catch{return true}
}
// Only one refresh per tab, so rotating GoTrue refresh tokens cannot race.
let refreshInFlight=null;
async function refreshTestSession(){
 if(refreshInFlight)return refreshInFlight;
 refreshInFlight=(async()=>{
  const old=storedSession();
  if(typeof old?.refresh!=="string"||old.refresh.length<10)
   throw Error("登录会话已失效，请返回会员登录页面重新登录。");
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try {
   const response=await fetch(API+"/auth/v1/token?grant_type=refresh_token",{
    method:"POST",headers:{"apikey":PUBLISHABLE,"Content-Type":"application/json"},
    body:JSON.stringify({refresh_token:old.refresh}),
    cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
   });
   const next=await response.json().catch(()=>null);
   if(!response.ok||!looksLikeJwt(next?.access_token)||
      typeof next.refresh_token!=="string"||next.refresh_token.length<10)
    throw Error("登录会话已失效，请返回会员登录页面重新登录。");
   // Do not preserve a stale refresh token after rotation.
   sessionStorage.setItem(AUTH_SESSION_KEY,JSON.stringify({
    token:next.access_token,refresh:next.refresh_token,
   }));
   return next.access_token;
  }finally{clearTimeout(timeout)}
 })();
 try{return await refreshInFlight}
 catch{
  try{sessionStorage.removeItem(AUTH_SESSION_KEY)}catch{}
  throw Error("登录会话已失效，请返回会员登录页面重新登录。");
 }finally{refreshInFlight=null}
}
async function currentSessionToken(){
 const saved=storedSession();
 if(looksLikeJwt(saved?.token)&&!expiresSoon(saved.token))
  return saved.token;
 if(typeof saved?.refresh==="string")return await refreshTestSession();
 throw Error("请先点击顶部链接登录，并在同一个标签页返回此控制台。");
}
const READ_ONLY_ACTIONS=new Set([
 "connection_check","audit_inactive_test_catalog",
 "checkout_preflight","preview_test_membership",
]);
async function diagnostic(slug,action,extra={}){
 // Permission is always enforced on the server, using the validated JWT.
 // Only read-only GET-like diagnostics may be retried once on HTTP 401.
 let token=await currentSessionToken();
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),22000);
 try {
  const invoke=async(jwt)=>{
   const res=await fetch(API+"/functions/v1/"+slug,{
    method:"POST",
    headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+jwt,
     "Content-Type":"application/json"},
    body:JSON.stringify({action,...extra}),cache:"no-store",
    referrerPolicy:"no-referrer",signal:controller.signal,
   });
   const data=await res.json().catch(()=>({}));
   return {res,data};
  };
  let result=await invoke(token);
  if(result.res.status===401 && READ_ONLY_ACTIONS.has(action)){
   // Gateway rejected an outdated JWT. Refresh and retry read-only ONCE.
   token=await refreshTestSession();
   result=await invoke(token);
  }
  if(result.res.status===401)
   throw Error("登录会话已失效，请返回会员登录页面重新登录。");
  if(result.data?.entitlementGranted!==false||
     result.data?.checkoutCreated!==false)
   throw Error("服务器安全响应不符合要求，已停止。");
  if(!result.res.ok)return {ok:false,status:result.res.status};
  return {ok:true,data:result.data};
 }catch(e){
  if(e instanceof Error&&
    (e.message.startsWith("请先")||e.message.startsWith("登录会话")))
   throw e;
  throw Error("接口请求失败，或者服务器配置仍处于关闭状态。");
 }finally{clearTimeout(timeout)}
}
function mount(buttonId,statusId,cb,oneShot=false){
 const button=find(buttonId),display=find(statusId);
 button.addEventListener("click",async()=>{
  button.disabled=true;
  display.textContent="正在进行安全检查……";
  try{display.textContent=await cb()}
  catch(e){display.textContent=e instanceof Error?e.message:"操作未确认。";}
  finally{if(!oneShot)button.disabled=false}
 });
}
mount("check-connection","connection-status",async()=>{
 const r=await diagnostic("general-billing-test-readiness","connection_check");
 if(!r.ok || r.data?.connected!==true || r.data?.authenticated!==true ||
    r.data?.paymentCreated!==false || r.data?.customerCreated!==false)
  return "尚未连接成功。请确认已登录并且浏览器允许连接 Supabase。";
 return "已验证会员登录与新接口连接。没有创建客户、付款或访问权限。";
});
mount("check-catalog","catalog-status",async()=>{
 const r=await diagnostic("general-billing-test-readiness","audit_inactive_test_catalog");
 if(!r.ok)return "当前服务器测试商品核验尚未启用（HTTP "+r.status+"）。没有更改任何商品或付款。";
 const d=r.data;
 if(d.ready!==true || d.catalogValid!==true ||
    !Array.isArray(d.planResults) || d.planResults.length!==3 ||
    !d.planResults.every(x=>x.valid===true))
  return "Stripe TEST 商品核验没有全部通过，不得启用测试付款。";
 return "三个独立 Stripe TEST 商品和价格已核验，可用于受控 Sandbox 测试；没有创建订单或解锁。";
});
mount("prepare-customer","customer-status",async()=>{
 const confirmed=confirm("确认仅针对当前登录账户执行一次 Stripe TEST 客户创建或核验？不会扣款。如请求失败，请勿自动重试。");
 if(!confirmed)return "已取消。需要操作时请重新打开此页面。";
 const r=await diagnostic("general-billing-test-customer","prepare_test_customer");
 if(!r.ok)return "测试客户准备未确认（HTTP "+r.status+"）。请核对服务器配置和预留记录；不要反复点击。";
 if(r.data?.status!=="test_customer_bound" ||
    r.data?.paymentCreated!==false || r.data?.adultAccess!==false)
  return "测试客户绑定响应不符合安全要求，未确认成功。";
 return r.data?.createdTestCustomer===true
  ?"已创建并验证一个普通会员 Stripe TEST 客户。没有付款或解锁。"
  :"已独立验证现有普通会员 Stripe TEST 客户。没有付款或解锁。";
},true);

const VALID_PLANS=new Set(["general_pass_3d",
 "general_premium_monthly","general_premium_annual"]);
mount("check-checkout-preflight","checkout-preflight-status",async()=>{
 const planId=find("checkout-plan").value;
 if(!VALID_PLANS.has(planId))return "请选择正确的普通会员等级。";
 const r=await diagnostic("general-billing-test-checkout","checkout_preflight",
   {plan_id:planId});
 if(!r.ok)return "Checkout 预检未通过（HTTP "+r.status+
   "）。测试用户、密钥和客户绑定可能尚未完成。没有创建任何订单。";
 if(r.data?.ok!==true || r.data?.preflightPassed!==true ||
    r.data?.checkoutCreated!==false ||
    r.data?.paymentCompleted!==false ||
    r.data?.entitlementGranted!==false ||
    r.data?.adultAccess!==false)
    return "接口返回了不符合安全约束的结果，已拒绝。";
 return "此会员等级已通过 Stripe TEST 的只读 Checkout 预检。没有创建付款或授予会员权限。";
});

mount("test-access-preview","test-access-preview-status",async()=>{
 const r=await diagnostic("general-billing-test-access","preview_test_membership");
 if(!r.ok)return "会员测试收据查询暂不可用（HTTP "+r.status+"）。未开启任何内容。";
 const d=r.data;
 if(d?.ok!==true||d.mode!=="stripe_test"||
    d.entitlementGranted!==false||d.adultAccess!==false||
    d.paymentCreated!==false||d.checkoutCreated!==false)
   return "权限预览响应不符合安全要求；已拒绝。";
 if(d.billingTestCandidate!==true)
   return "目前没有有效的普通会员 Stripe TEST 收据；所有付费题目仍关闭。";
 const labels={
   general_pass_3d:"3 天体验",
   general_premium_monthly:"普通 Premium 月费",
   general_premium_annual:"普通 Premium 年费",
 };
 const description=labels[d.planId];
 const end=typeof d.expiresAt==="string"?Date.parse(d.expiresAt):NaN;
 if(!description||!Number.isFinite(end)||end<=Date.now())
   return "测试记录或有效期不一致；已拒绝。";
 return "已找到普通会员测试账单候选记录："+description+
   "，测试有效期至 "+new Date(end).toLocaleString("zh-CN")+
   "。注意：这是只读账单预览，实际课程权限仍未开放。";
});


// Recover only an existing, personally owned Stripe TEST checkout.
// No new session is created and clicking the link is a separate user action.
mount("resume-existing-checkout","resume-existing-checkout-status",async()=>{
 const slot=find("resume-existing-checkout-link");
 slot.replaceChildren();
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const request=async(jwt)=>{
   const res=await fetch(API+"/functions/v1/general-test-checkout-resume",{
    method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
    headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+jwt,
     "Content-Type":"application/json"},
    body:JSON.stringify({action:"resume"})
   });
   return {res,data:await res.json().catch(()=>null)};
  };
  let result=await request(await currentSessionToken());
  if(result.res.status===401)
   result=await request(await refreshTestSession());
  const {res,data}=result;
  if(!res.ok)return res.status===404
   ?"当前账号没有可恢复的旧测试订单；不会创建新的付款。"
   :"未能验证已有订单，请检查登录状态和服务器安全设置。";
  if(data?.ok!==true||data?.testMode!==true||
     data?.checkoutCreated!==false||data?.paymentCompleted!==false||
     data?.entitlementGranted!==false||data?.productionAccessGranted!==false)
   return "安全校验没有通过；没有创建新订单。";
  if(data.checkoutOpen!==true)return "原测试订单已经结束或过期，不能再次支付。";
  if(typeof data.checkoutUrl!=="string")return "Stripe TEST 付款链接无效。";
  const parsed=new URL(data.checkoutUrl);
  if(parsed.protocol!=="https:"||parsed.hostname!=="checkout.stripe.com"||
     !parsed.pathname.includes("/cs_test_"))
   return "拒绝不正确的测试付款链接。";
  const link=document.createElement("a");
  link.href=parsed.href;
  link.target="_blank";
  link.rel="noopener noreferrer";
  link.textContent="打开原有 Stripe TEST 付款页";
  slot.replaceChildren(link);
  return "已找到属于当前登录账号的未付款 TEST 订单（A$2.99）。打开上方链接继续原订单；不会重新创建。";
 }finally{clearTimeout(timeout)}
});

mount("receipt-readiness-check","receipt-readiness-status",async()=>{
 const token=await currentSessionToken();
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const res=await fetch(API+"/functions/v1/general-test-receipt-status",{
   method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
   headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+token,
     "Content-Type":"application/json"},
   body:JSON.stringify({action:"status"})
  });
  if(res.status===401)return "登录信息已失效，请返回会员登录后重试。";
  const data=await res.json().catch(()=>null);
  if(!res.ok||data?.ok!==true||data?.environment!=="stripe_test"||
     data?.production_membership_granted!==false||
     data?.production_checkout_enabled!==false||
     !Array.isArray(data.receipts))
   return "测试收据核验未完成。没有修改任何会员记录。";
  const labels={
   general_pass_3d:"3 天体验卡",
   general_premium_monthly:"Premium 月卡",
   general_premium_annual:"Premium 年卡"
  };
  const rows=data.receipts.map(item=>{
   if(item?.test_payment_verified!==true||
      item?.production_access_granted!==false||
      !Object.hasOwn(labels,item.plan))
     return "一条记录未通过安全校验";
   const state=item.has_negative_event?"存在撤权记录":
     item.period_current?"已匹配有效期内的测试付款":"测试期间已结束";
   return labels[item.plan]+"："+state;
  });
  const eligibility=data.test_candidate_eligible===true&&
    typeof data.test_candidate_plan==="string"&&
    Object.hasOwn(labels,data.test_candidate_plan);
  const summary=eligibility
    ?"测试资格有效："+labels[data.test_candidate_plan]+"（仅限测试，不授予正式访问）"
    :"测试资格无效或已撤权；没有授予正式访问权限。";
  return (rows.length?rows.join("\n")+"\n":"")+summary+"\n只读测试结果，不代表正式付款或公开会员权限。";
 }finally{clearTimeout(timeout)}
});


/* Independent sandbox sample: existing verified TEST receipts only.
   No Checkout, no new customer creation, no production membership writes. */
async function sandboxChallenge(action,selected_index){
 const jwt=await currentSessionToken();
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const payload=action==="sample_answer"?{action,selected_index}:{action};
  const res=await fetch(API+"/functions/v1/general-test-receipt-status",{
   method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
   headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+jwt,"Content-Type":"application/json"},
   body:JSON.stringify(payload)
  });
  const data=await res.json().catch(()=>null);
  if(!res.ok||data?.ok!==true||data?.environment!=="stripe_test"||
     data?.sample_only!==true||data?.production_access_granted!==false||
     data?.payment_created!==false)
   throw Error("没有有效测试资格，或安全验收未通过；不会开放正式内容。");
  return data;
 }finally{clearTimeout(timeout)}
}
const sandboxButton=find("sandbox-challenge-start");
const sandboxStatus=find("sandbox-challenge-status");
const sandboxPanel=find("sandbox-challenge-panel");
const sandboxQuestion=find("sandbox-challenge-question");
const sandboxOptions=find("sandbox-challenge-options");
sandboxButton.addEventListener("click",async()=>{
 sandboxButton.disabled=true;sandboxPanel.hidden=true;
 sandboxQuestion.textContent="";sandboxOptions.replaceChildren();
 sandboxStatus.textContent="正在验证测试收据……";
 try{
  const data=await sandboxChallenge("sample_question");
  if(data?.question_id!=="sandbox-sequence-v1"||
     !Array.isArray(data.options_zh)||data.options_zh.length!==4)
   throw Error("测试题数据不符合要求。");
  sandboxQuestion.textContent=data.question_zh;
  data.options_zh.forEach((option,index)=>{
   const button=document.createElement("button");
   button.type="button";button.textContent=String.fromCharCode(65+index)+". "+String(option);
   button.addEventListener("click",async()=>{
    Array.from(sandboxOptions.querySelectorAll("button")).forEach(b=>b.disabled=true);
    sandboxStatus.textContent="服务器正在判分……";
    try{
     const result=await sandboxChallenge("sample_answer",index);
     if(typeof result.is_correct!=="boolean"||!Number.isInteger(result.correct_index))
      throw Error("答案核验结果不符合要求。");
     sandboxStatus.textContent=(result.is_correct?"答对了！":"回答不正确。")+
       (typeof result.explanation_zh==="string"?" "+result.explanation_zh:"")+
       " 仅为测试题，不提供正式会员权限。";
    }catch(e){sandboxPanel.hidden=true;sandboxStatus.textContent=e instanceof Error?e.message:"判分失败";}
   });
   sandboxOptions.appendChild(button);
  });
  sandboxPanel.hidden=false;
  sandboxStatus.textContent="测试资格已核实。请选择一个答案。";
 }catch(e){sandboxStatus.textContent=e instanceof Error?e.message:"测试资格核验失败";}
 finally{sandboxButton.disabled=false}
});


/* Stripe TEST delivery audit: signed-in, allowlisted, read-only. */
const deliveryButton=find("delivery-audit-check");
const deliveryStatus=find("delivery-audit-status");
deliveryButton.addEventListener("click",async()=>{
 deliveryButton.disabled=true;
 deliveryStatus.textContent="正在独立检查 Stripe TEST 与数据库记录……";
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),18000);
 try{
  const jwt=await currentSessionToken();
  const res=await fetch(API+"/functions/v1/general-test-delivery-audit",{
   method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
   headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+jwt,"Content-Type":"application/json"},
   body:JSON.stringify({action:"audit"})
  });
  const d=await res.json().catch(()=>null);
  if(!res.ok||d?.ok!==true||d.mode!=="stripe_test"||
     d.live_checkout_enabled!==false||
     d.production_membership_granted!==false||
     d.real_delivery_proven!==false||
     !d.database||d.database.production_billing_enabled!==false||
     d.database.production_content_enabled!==false)
    throw Error("独立检查不可用或生产隔离不符合预期，继续保持关闭。");
  deliveryStatus.textContent=[
   "Stripe TEST Webhook："+(d.webhook_enabled?"已启用":"未启用"),
   "必需事件覆盖："+(d.event_types_covered?String(d.configured_event_count)+" / "+String(d.expected_event_count):"未满足 "+String(d.expected_event_count)+" 项要求"),
   "真实签名事件传输："+(d.signed_transport_proven===true?
     "已成功入库（"+Number(d.signed_transport_event_count||0)+" 条非付款诊断事件）":"尚未验证"),
   "受保护账本：测试购买 "+Number(d.database.test_payment_records||0)+
      "、订阅收据 "+Number(d.database.test_recurring_receipts||0)+
      "、订阅取消记录 "+Number(d.database.test_cancellation_records||0)+
      "、体验卡退款撤权 "+Number(d.database.test_pass_refund_events||0),
   "新事件真实投递并自动入库：尚未获得独立验收证据",
   "正式会员与收费：关闭"
  ].join("\n");
 }catch(e){
  deliveryStatus.textContent=e instanceof Error?e.message:"无法核验，请保持测试订单关闭。";
 }finally{clearTimeout(timeout);deliveryButton.disabled=false}
});


// Stripe TEST billing management only: signed-in existing TEST subscription.
// Create a portal session once; never silently retry a stateful creation.
mount("test-portal-open","test-portal-status",async()=>{
 const slot=find("test-portal-link");
 slot.replaceChildren();
 if(!confirm("仅验证并打开当前登录测试账户的 Stripe TEST 订阅管理。TEST 内取消或更改付款方式会修改测试数据，确认继续？"))
  return "已取消，未创建 TEST 管理会话。";
 const response=await diagnostic(
  "general-test-customer-portal","open_test_customer_portal");
 if(!response.ok)
  return "TEST 会员管理暂不可用（HTTP "+response.status+
   "）。请检查是否已登录正确测试月卡/年卡账户；没有真实扣款。";
 const d=response.data;
 if(d?.ok!==true||d.testMode!==true||d.livePayment!==false||
    d.checkoutCreated!==false||d.subscriptionCreated!==false||
    d.entitlementGranted!==false||typeof d.portalUrl!=="string")
  return "服务器返回了不符合测试隔离要求的内容，拒绝开放链接。";
 let target;
 try{target=new URL(d.portalUrl)}catch{return "Stripe TEST 链接无效。";}
 if(target.protocol!=="https:"||target.hostname!=="billing.stripe.com"||
    !target.pathname.startsWith("/p/session/test_")||
    target.username||target.password||target.search||target.hash)
  return "Stripe TEST 会员管理地址未通过验证，已拒绝。";
 const link=document.createElement("a");
 link.href=target.href;
 link.target="_blank";
 link.rel="noopener noreferrer";
 link.referrerPolicy="no-referrer";
 link.textContent="打开 Stripe TEST 会员管理（非正式收费）";
 slot.replaceChildren(link);
 return "TEST 管理会话已通过测试账户绑定核验。点击上方链接查看测试账单或取消测试订阅；不会开放正式收费。";
},true);
