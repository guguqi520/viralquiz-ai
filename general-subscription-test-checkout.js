"use strict";
// General-audience-only monthly/annual Stripe TEST Checkout controller.
// Unlinked noindex test console. No automatic requests, real charges or grants.
(() => {
  const API="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-billing-test-checkout";
  const KEY="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
  const MARKER="viralquiz_general_subscription_test_checkout_attempted_v1";
  const PLANS=new Set(["general_premium_monthly","general_premium_annual"]);
  const select=document.getElementById("subscription-test-plan");
  const preflight=document.getElementById("subscription-test-preflight");
  const start=document.getElementById("subscription-test-start");
  const notice=document.getElementById("subscription-test-result");
  if(!select||!preflight||!start||!notice)return;
  let verifiedPlan=null;
  start.disabled=true;
  const attempted=()=>{
    try{return sessionStorage.getItem(MARKER)!==null}
    catch{return true}
  };
  const token=async()=>{
    if(typeof currentSessionToken!=="function")throw Error("Session unavailable");
    const value=await currentSessionToken();
    if(typeof value!=="string"||value.length>8192||value.split(".").length!==3)
      throw Error("Invalid session token");
    return value;
  };
  async function invoke(action,plan,jwt){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),25000);
    try{
      const r=await fetch(API,{
        method:"POST",headers:{"apikey":KEY,"Authorization":"Bearer "+jwt,
          "Content-Type":"application/json"},
        body:JSON.stringify({action,plan_id:plan}),cache:"no-store",
        referrerPolicy:"no-referrer",signal:controller.signal,
      });
      return {ok:r.ok,status:r.status,payload:await r.json().catch(()=>null)};
    }finally{clearTimeout(timeout)}
  }
  // Safe, customer-ID-free guidance for the two expected TEST blockers.
  // Never claim Checkout was created or invite a retry on a used account.
  function describePreflightDenial(r){
    const reason=r?.payload?.reason;
    if(reason==="previous_test_purchase_requires_review")
      return "当前测试账号已有历史 Stripe Checkout。为了避免重复订阅，请使用独立获批准的测试账号；不要重试本账号。";
    if(reason==="verified_test_customer_required"||
       reason==="customer_verification_failed")
      return "当前账号尚未完成受限 Stripe TEST Customer 绑定。请先在本控制台准备测试客户，确认后重新预检。";
    if(reason==="test_user_not_allowed")
      return "此账号尚未被服务器批准参与 Sandbox 测试，不能创建订单。";
    if(reason==="test_checkout_disabled")
      return "Stripe TEST Checkout 创建功能仍由服务器关闭，不能生成付款链接。";
    if(reason==="test_webhook_or_revocation_not_ready")
      return "测试付款的退款、争议或撤权链路尚未独立验收。为了保护测试账户，服务器拒绝创建新订单。";
    return "测试预检未通过（HTTP "+r.status+"）。请核对服务器测试权限及订单记录，禁止绕过或重复付款。";
  }
  function safePreflight(r,plan){
    const d=r?.payload;
    return r?.ok===true&&d?.ok===true&&d.preflightPassed===true&&
      d.planId===plan&&d.testMode===true&&d.checkoutEnabled===true&&
      d.checkoutCreated===false&&d.paymentCompleted===false&&
      d.entitlementGranted===false&&d.adultAccess===false;
  }
  function safeUrl(r,plan){
    const d=r?.payload;
    if(r?.ok!==true||d?.ok!==true||d.checkoutCreated!==true||
       d.planId!==plan||d.testMode!==true||d.paymentCompleted!==false||
       d.entitlementGranted!==false||d.adultAccess!==false||
       typeof d.checkoutUrl!=="string")return null;
    try{
      const url=new URL(d.checkoutUrl);
      // Stripe-hosted Checkout URLs normally include an opaque # fragment.
      // It is part of the legitimate Stripe URL; do not reject it.
      if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com"||
         url.username||url.password||url.port||
         !url.pathname.startsWith("/g/pay/cs_test_"))return null;
      return url.href;
    }catch{return null}
  }
  select.addEventListener("change",()=>{
    verifiedPlan=null;start.disabled=true;
    notice.textContent="套餐已变更，请重新执行只读预检。";
  });
  if(attempted())
    notice.textContent="此标签页已经尝试过一次订阅 Checkout。请检查 Stripe TEST 与 Supabase 后台，不要重复付款。";
  preflight.addEventListener("click",async()=>{
    verifiedPlan=null;start.disabled=true;
    const plan=select.value;
    if(!PLANS.has(plan)){notice.textContent="无效的测试套餐。";return}
    preflight.disabled=true;
    notice.textContent="正在只读检查套餐、用户和 Stripe TEST 账户……";
    try{
      const result=await invoke("checkout_preflight",plan,await token());
      if(!safePreflight(result,plan)){
        notice.textContent=describePreflightDenial(result);
        return;
      }
      if(attempted()){
        notice.textContent="预检通过，但本标签页已有 Checkout 尝试。";
        return;
      }
      verifiedPlan=plan;start.disabled=false;
      notice.textContent="已通过 Stripe TEST 只读预检，可选择一次性创建此套餐的测试 Checkout。不会开放会员权限。";
    }catch{
      notice.textContent="无法完成测试预检，请重新登录或检查后台配置。没有创建订单。";
    }finally{preflight.disabled=false}
  });
  start.addEventListener("click",async()=>{
    const plan=select.value;
    if(!PLANS.has(plan)||plan!==verifiedPlan||start.disabled||attempted())return;
    if(!window.confirm("只为当前测试账户创建一次 Stripe TEST 订阅 Checkout？不会产生真实扣款。失败后禁止自动重试。"))return;
    verifiedPlan=null;start.disabled=true;preflight.disabled=true;select.disabled=true;
    let jwt;
    try{jwt=await token()}
    catch{
      notice.textContent="登录失效；没有发送 Checkout 请求，请重新登录并预检。";
      preflight.disabled=false;select.disabled=false;return;
    }
    if(attempted()){
      notice.textContent="发现已有尝试标记，取消创建。";
      preflight.disabled=false;select.disabled=false;return;
    }
    try{sessionStorage.setItem(MARKER,"attempted")}
    catch{
      notice.textContent="无法安全保存一次性标记，已停止下单。";
      preflight.disabled=false;select.disabled=false;return;
    }
    notice.textContent="正在创建单次 Stripe TEST 订阅 Checkout，不要重复操作……";
    try{
      const response=await invoke("start_test_checkout",plan,jwt);
      const checkout=safeUrl(response,plan);
      if(!checkout){
        notice.textContent="无法确认测试订单（HTTP "+response.status+"）。请求可能已被后台预留，请检查记录，禁止重试。";
        return;
      }
      const a=document.createElement("a");
      a.href=checkout;a.target="_blank";a.rel="noopener noreferrer";
      a.referrerPolicy="no-referrer";
      a.textContent="打开 Stripe TEST 订阅付款页面";
      notice.replaceChildren(document.createTextNode("已创建一次测试会话。"),
        document.createTextNode(" "),a,
        document.createTextNode("。请只使用 Stripe 官方测试卡。付款后不自动开放 Premium 或 18+。"));
    }catch{
      notice.textContent="请求未确认，后台可能已预留测试订单；请核查后再决定，不要重复请求。";
    }finally{preflight.disabled=false;select.disabled=false}
  });
})();
