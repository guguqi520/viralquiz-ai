"use strict";
// Diagnostic UI only. Never stores Stripe keys or creates a purchase.
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const AUTH_SESSION_KEY="viralquiz_auth_tab_session";
const find=(id)=>document.getElementById(id);
function authToken(){
 try{
  const data=JSON.parse(sessionStorage.getItem(AUTH_SESSION_KEY)||"null");
  const token=data?.token;
  return typeof token==="string" && token.length<8192 &&
    token.split(".").length===3?token:null;
 }catch{return null}
}
async function diagnostic(slug,action,extra={}){
 const token=authToken();
 if(!token)throw Error("请先点击顶部链接登录，并在同一个标签页返回此控制台。");
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const res=await fetch(API+"/functions/v1/"+slug,{
   method:"POST",
   headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+token,
    "Content-Type":"application/json"},
   body:JSON.stringify({action,...extra}),cache:"no-store",referrerPolicy:"no-referrer",
   signal:controller.signal,
  });
  const response=await res.json().catch(()=>({}));
  if(response?.entitlementGranted!==false || response?.checkoutCreated!==false)
   throw Error("服务器安全响应不符合要求，已停止。");
  if(!res.ok)return {ok:false,status:res.status};
  return {ok:true,data:response};
 }catch(e){
  if(e instanceof Error && e.message.startsWith("请先"))throw e;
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
