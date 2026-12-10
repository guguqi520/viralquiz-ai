"use strict";
/* Online private editor. Never place an admin secret or private question bank here. */
const PROJECT="https://trfnodkchvztuomvvtkm.supabase.co";
const PUBLISHABLE="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
const SESSION_KEY="viralquiz_auth_tab_session";
const $=id=>document.getElementById(id);
const CHECKS=["fact_check","translation_check","answer_check","source_check","play_value_check"];
const PAGE_SIZE=15;
let token="",refresh="",email="",pendingEmail="",questions=[],current=null,page=0,filter="ready",busy=false;
const staged=new Map();
function text(id,value){$(id).textContent=String(value??"")}
function visible(id,show){$(id).hidden=!show}
function feedback(id,message,isError=false){
 const e=$(id);e.textContent=message;e.classList.toggle("error",!!isError);
 e.classList.toggle("success",!isError&&/成功|已登录|已提交|已加入/.test(message));
}
function setBusy(value){
 busy=value;
 for(const id of ["send-code","verify-code","logout","reload","submit-batch",
  "prev-page","next-page","add-review","reject-review"])$(id).disabled=value;
 if(!value){updateReviewButtons();updatePagingButtons();updateCounter()}
}
async function auth(path,method,body,access){
 const c=new AbortController(),t=setTimeout(()=>c.abort(),15000);
 try{
  const res=await fetch(PROJECT+path,{
   method,cache:"no-store",credentials:"omit",signal:c.signal,
   headers:{"apikey":PUBLISHABLE,"Content-Type":"application/json",
    ...(access?{"Authorization":"Bearer "+access}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(res.status===429?"请求过于频繁，请稍后再试。":
   data.msg||data.error_description||data.message||"登录服务暂不可用");
  return data;
 }finally{clearTimeout(t)}
}
function remember(session){
 if(!session?.access_token||!session?.refresh_token)throw Error("登录未返回有效会话");
 token=session.access_token;refresh=session.refresh_token;
 try{sessionStorage.setItem(SESSION_KEY,JSON.stringify({token,refresh}))}catch{}
}
function clearAuth(){
 token="";refresh="";email="";questions=[];current=null;staged.clear();
 try{sessionStorage.removeItem(SESSION_KEY)}catch{}
 visible("login-card",true);visible("dashboard",false);visible("logout",false);
 text("pending-counter","待提交：0");
}
async function tryRefresh(){
 if(!refresh)throw Error("请重新登录");
 const s=await auth("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:refresh});
 remember(s);
}
async function api(payload,canRetry=true){
 const c=new AbortController(),t=setTimeout(()=>c.abort(),19000);
 try{
  const response=await fetch(PROJECT+"/functions/v1/general-premium-editor",{
   method:"POST",cache:"no-store",credentials:"omit",signal:c.signal,
   headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+token,
    "Content-Type":"application/json"},
   body:JSON.stringify(payload)
  });
  if(response.status===401&&canRetry){
   await tryRefresh();return await api(payload,false);
  }
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data?.ok!==true){
   if(response.status===403)throw Error("服务器拒绝操作：请检查编辑员权限、最新题目版本及审核条件。");
   if(response.status===401)throw Error("会话已失效，请重新登录。");
   throw Error(data?.error||"后台服务器暂不可用 ("+response.status+")");
  }
  return data;
 }finally{clearTimeout(t)}
}
function node(tag,cls,value){
 const x=document.createElement(tag);if(cls)x.className=cls;
 if(value!==undefined)x.textContent=String(value);return x;
}
function showSignedIn(){
 visible("login-card",false);visible("dashboard",true);visible("logout",true);
 text("editor-email",email||"已验证的 Premium 编辑员");
}
function stats(s){
 for(const [id,key] of [
  ["stat-total","total"],["stat-ready","machine_ready"],
  ["stat-blocked","blocked"],["stat-approved","approved"],
  ["stat-published","published"]
 ]){
  const val=s?.[key];text(id,Number.isInteger(val)?val:"—");
 }
}
function updateCounter(){
 text("pending-counter","待提交："+staged.size);
 $("submit-batch").disabled=busy||staged.size===0;
}
function updatePagingButtons(){
 $("prev-page").disabled=busy||page<=0;
 $("next-page").disabled=busy||questions.length<PAGE_SIZE;
}
function updateReviewButtons(){
 const ok=current?.machine_ready===true&&current?.status==="pending_review";
 const note=$("review-notes").value.trim();
 const checked=CHECKS.every(c=>document.querySelector('[data-check="'+c+'"]').checked);
 $("add-review").disabled=busy||!ok||!checked||note.length<20;
 $("reject-review").disabled=busy||!current||current.status!=="pending_review"||note.length<20;
}
function readReviewDraft(){
 if(!current||!current.machine_ready||current.status!=="pending_review")return null;
 if(!CHECKS.every(c=>document.querySelector('[data-check="'+c+'"]').checked))return null;
 const notes=$("review-notes").value.trim();
 if(notes.length<20||notes.length>2000)return null;
 if(!/^[a-f0-9]{64}$/.test(current.snapshot_sha256))return null;
 return {question_id:current.question_id,content_sha256:current.snapshot_sha256,
  checks:Object.fromEntries(CHECKS.map(c=>[c,"PASS"])),review_notes:notes};
}
function showQuestion(q){
 current=q;
 visible("empty-state",false);visible("editor-panel",true);
 text("q-title","题目 "+q.ordinal);
 text("q-category",q.category||"—");
 const bad=q.machine_ready!==true;
 text("q-flag",bad?"质量阻断，禁止批准":
  q.status==="approved"?"已签核":q.status==="rejected"?"已拒绝":"待审核");
 $("q-flag").className="chip "+(bad?"bad":"good");
 text("q-meta",String(q.batch_id||"")+" · "+String(q.question_id||"")+
  " · "+String(q.difficulty||"")+" · "+String(q.status||""));
 text("q-en",q.question_en);
 text("q-zh",q.question_zh);
 text("ex-en",q.explanation_en);
 text("ex-zh",q.explanation_zh);
 $("options").replaceChildren();
 if(!Array.isArray(q.options_en)||!Array.isArray(q.options_zh))return;
 for(let i=0;i<Math.min(4,q.options_en.length);i++){
  const div=node("div","choice"+(i===q.correct_index?" correct":""));
  const x=node("div","",String.fromCharCode(65+i)+". "+String(q.options_en[i]??""));
  const y=node("div","muted",String(q.options_zh[i]??""));
  div.append(x,y);
  if(i===q.correct_index)div.append(node("strong","","✓ 正确答案"));
  $("options").append(div);
 }
 $("hints").replaceChildren();
 for(let i=0;i<Math.min(q.hints_en?.length??0,3);i++){
  const div=node("div","hint");
  div.append(node("b","","提示 "+(i+1)),node("p","",q.hints_en[i]||""),
    node("p","muted",q.hints_zh?.[i]||""));
  $("hints").append(div);
 }
 $("sources").replaceChildren();
 for(const src of q.sources||[]){
  try{
   const u=new URL(src);if(u.protocol!=="https:")continue;
   const a=node("a","",u.href);a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";
   a.referrerPolicy="no-referrer";$("sources").append(a);
  }catch{}
 }
 const draft=staged.get(q.question_id);
 for(const c of CHECKS)
   document.querySelector('[data-check="'+c+'"]').checked=!!draft?.checks?.[c];
 $("review-notes").value=draft?.review_notes||"";
 feedback("item-status",bad?"此题尚有质量或重复问题。可以记录拒绝理由，不可批准。":
   q.status==="approved"?"该题已完成编辑签核。":
   draft?"此题已加入待提交列表，仍可检查并修改。":"审核前请亲自核对五项内容；没有自动批准。");
 updateReviewButtons();
}
function renderList(){
 const list=$("question-list");list.replaceChildren();
 if(!questions.length){list.append(node("p","muted","该筛选条件下没有题目。"));return}
 for(const q of questions){
  const b=node("button","question-button"+(current?.question_id===q.question_id?" active":""));
  b.type="button";
  b.append(node("span","number","#"+q.ordinal+" · "+String(q.category||"普通题")));
  b.append(node("span","",String(q.question_en||"").slice(0,110)));
  b.append(node("small","",q.machine_ready?"待审核":
    (q.duplicate_warning?"⚠ 已标记重复":"⚠ 质量拦截")));
  if(staged.has(q.question_id))b.append(node("small","","✓ 已选待提交"));
  b.addEventListener("click",()=>{showQuestion(q);renderList()});
  list.append(b);
 }
}
async function loadQueue(keep=false){
 const previous=current?.question_id;
 feedback("queue-status","正在安全读取私有题库…");
 setBusy(true);
 try{
  const data=await api({action:"list",filter,limit:PAGE_SIZE,offset:page*PAGE_SIZE});
  if(!Array.isArray(data.items)||!data.stats)throw Error("服务器返回的题库格式不正确");
  questions=data.items;stats(data.stats);
  text("page-number","第 "+(page+1)+" 页");
  const chosen=(keep?questions.find(q=>q.question_id===previous):null)||questions[0]||null;
  if(chosen)showQuestion(chosen);
  else {current=null;visible("editor-panel",false);visible("empty-state",true)}
  renderList();feedback("queue-status","本页 "+questions.length+" 道 · 当前筛选："+filter);
 }catch(err){questions=[];current=null;renderList();visible("editor-panel",false);
  visible("empty-state",true);feedback("queue-status","读取失败："+err.message,true);
 }finally{setBusy(false)}
}
async function loggedIn(){
 const check=await api({action:"status"});
 stats(check.stats);
 showSignedIn();await loadQueue();
}
$("email-form").addEventListener("submit",async e=>{
 e.preventDefault();if(busy)return;
 pendingEmail=$("email").value.trim().toLowerCase();
 if(!pendingEmail)return;
 setBusy(true);feedback("login-status","正在发送邮箱验证码…");
 try{
  await auth("/auth/v1/otp","POST",{email:pendingEmail,create_user:false});
  visible("email-form",false);visible("otp-form",true);
  feedback("login-status","验证码已发送，请检查收件箱或垃圾邮件。");
 }catch(err){feedback("login-status","发送失败："+err.message,true)}
 finally{setBusy(false)}
});
$("otp-form").addEventListener("submit",async e=>{
 e.preventDefault();if(busy)return;
 const code=$("otp-code").value.trim();
 if(!/^[0-9]{8}$/.test(code)){feedback("login-status","请输入8位数字验证码。",true);return}
 setBusy(true);feedback("login-status","正在验证登录与编辑员权限…");
 try{
  const session=await auth("/auth/v1/verify","POST",
    {email:pendingEmail,token:code,type:"email"});
  remember(session);email=session.user?.email||pendingEmail;
  await loggedIn();$("otp-code").value="";
 }catch(err){clearAuth();feedback("login-status","无法进入管理后台："+err.message,true)}
 finally{setBusy(false)}
});
$("change-email").addEventListener("click",()=>{
 visible("email-form",true);visible("otp-form",false);$("otp-code").value="";
});
$("logout").addEventListener("click",async()=>{
 const old=token;clearAuth();feedback("login-status","已退出本机编辑员会话。");
 if(old)try{await auth("/auth/v1/logout","POST",null,old)}catch{}
});
$("filter").addEventListener("change",()=>{filter=$("filter").value;page=0;loadQueue()});
$("reload").addEventListener("click",()=>loadQueue(true));
$("prev-page").addEventListener("click",()=>{if(page>0){page--;loadQueue()}});
$("next-page").addEventListener("click",()=>{if(questions.length===PAGE_SIZE){page++;loadQueue()}});
function invalidateQueuedReview(){
 if(current&&staged.delete(current.question_id)){
  updateCounter();renderList();
  feedback("item-status","你修改了审核记录：已从待提交列表移除，请重新核对后再加入。");
 }
 updateReviewButtons();
}
for(const c of CHECKS)document.querySelector('[data-check="'+c+'"]').addEventListener("change",invalidateQueuedReview);
$("review-notes").addEventListener("input",invalidateQueuedReview);
$("add-review").addEventListener("click",()=>{
 const record=readReviewDraft();
 if(!record){feedback("item-status","请先实际完成五项核对并填写至少20字审核说明。",true);return}
 staged.set(record.question_id,record);updateCounter();renderList();
 feedback("item-status","已加入待提交签核。尚未写入数据库，请点击顶部正式提交。");
});
$("submit-batch").addEventListener("click",async()=>{
 if(busy||staged.size===0)return;
 const records=Array.from(staged.values());
 if(records.length>100){feedback("queue-status","一次最多提交100道。",true);return}
 if(!window.confirm("你确认已亲自完成这 "+records.length+
  " 道题的五项编辑审核，并将以你的账号正式签核？批准后仍保持私有，不能自动上线收费。"))return;
 setBusy(true);feedback("queue-status","正在服务器逐题复核并原子提交签核…");
 try{
  const data=await api({action:"approve",reviews:records});
  if(data.approved!==records.length)throw Error("服务器签核数量不一致，需要重新核查");
  staged.clear();updateCounter();
  feedback("queue-status","成功签核 "+records.length+" 道题，全部仍在私有库。");
  page=0;await loadQueue();
 }catch(err){feedback("queue-status","签核失败，数据库会整批回滚："+err.message,true)}
 finally{setBusy(false)}
});
$("reject-review").addEventListener("click",async()=>{
 if(!current||busy)return;
 const notes=$("review-notes").value.trim(),q=current;
 if(notes.length<20){feedback("item-status","请写至少20字实际拒绝理由。",true);return}
 if(!window.confirm("确认拒绝这道题并保留审核原因？"))return;
 setBusy(true);
 try{
  const data=await api({action:"reject",question_id:q.question_id,
    snapshot_sha256:q.snapshot_sha256,review_notes:notes});
  if(data.rejected!==1)throw Error("服务器未确认拒绝");
  staged.delete(q.question_id);updateCounter();
  await loadQueue();feedback("queue-status","拒绝理由已写入受保护的审稿记录。");
 }catch(err){feedback("item-status","拒绝失败："+err.message,true)}
 finally{setBusy(false)}
});
(async()=>{
 let saved=null;
 try{saved=JSON.parse(sessionStorage.getItem(SESSION_KEY)||"null")}catch{}
 if(!saved?.token||!saved?.refresh)return;
 token=saved.token;refresh=saved.refresh;setBusy(true);
 try{
  try{const user=await auth("/auth/v1/user","GET",null,token);email=user.email||""}
  catch{await tryRefresh();const user=await auth("/auth/v1/user","GET",null,token);email=user.email||""}
  await loggedIn();
 }catch{
  clearAuth();feedback("login-status","请使用已授权的编辑员邮箱重新登录。");
 }finally{setBusy(false)}
})();
