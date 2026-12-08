"use strict";
// Read-only user-triggered test of the isolated all-ages Sandbox sample.
// The server checks JWT, allowlist, private paid receipts, and a dedicated OFF
// by default switch. Browser data never authorizes real Premium content.
(()=>{
 const button=document.getElementById("sandbox-sample-check");
 const result=document.getElementById("sandbox-sample-result");
 if(!button||!result)return;
 const API="https://trfnodkchvztuomvvtkm.supabase.co/functions/v1/general-billing-test-sample";
 const KEY="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
 button.addEventListener("click",async()=>{
  button.disabled=true;result.textContent="正在核实全年龄 Sandbox 测试资格……";
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),20000);
  try{
   if(typeof currentSessionToken!=="function")throw Error("login_required");
   let token=await currentSessionToken();
   if(typeof token!=="string"||token.split(".").length!==3)throw Error("login_required");
   // This is a read-only request. Like the existing console diagnostics, it
   // may be safely retried ONCE after a 401 and a single-flight JWT refresh.
   const invoke=(jwt)=>fetch(API,{
      method:"POST",headers:{"apikey":KEY,"Authorization":"Bearer "+jwt,
         "Content-Type":"application/json"},
      body:JSON.stringify({action:"get_sample"}),cache:"no-store",
      referrerPolicy:"no-referrer",signal:abort.signal,
   });
   let response=await invoke(token);
   if(response.status===401&&typeof refreshTestSession==="function"){
      token=await refreshTestSession();
      if(typeof token!=="string"||token.split(".").length!==3)
         throw Error("login_required");
      response=await invoke(token);
   }
   const data=await response.json().catch(()=>null);
   if(!response.ok){
     result.textContent=(response.status===401
        ?"登录会话未通过验证。请返回会员登录页面重新登录，再回到此控制台；不要再次付款。"
        :"Sandbox 样题未开放（HTTP "+response.status+
        "）。这是独立的测试功能，不影响已付款收据或真实会员权限。");
     return;
   }
   if(data?.ok!==true||data?.mode!=="stripe_test"||
      data.sandboxSampleAvailable!==true||
      data.entitlementGranted!==false||data.adultAccess!==false||
      data.paymentCreated!==false||
      typeof data.question!=="string"||!Array.isArray(data.options)||
      data.options.length!==4||data.options.some(x=>typeof x!=="string"))
    throw Error("invalid_server_response");
   result.replaceChildren();
   const p=document.createElement("p");p.textContent=data.question;
   result.append(p);
   const ul=document.createElement("ul");
   for(const option of data.options){const li=document.createElement("li");
     li.textContent=option;ul.append(li)}
   result.append(ul);
   const note=document.createElement("p");
   note.textContent="仅限全年龄测试样题，不是付费题库或 Premium 课程授权。";
   result.append(note);
  }catch{
   result.textContent="Sandbox 样题检查未完成；未开放任何付费内容。";
  }finally{clearTimeout(timer);button.disabled=false}
 });
})();
