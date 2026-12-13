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
const bulkSelected=new Map();
const BULK_MAX=1000;
let releaseEvidence=null;
let feedbackInbox=null;
function text(id,value){$(id).textContent=String(value??"")}
function visible(id,show){$(id).hidden=!show}
function feedback(id,message,isError=false){
 const e=$(id);e.textContent=message;e.classList.toggle("error",!!isError);
 e.classList.toggle("success",!isError&&/成功|已登录|已提交|已加入/.test(message));
}
function setBusy(value){
 busy=value;
 for(const id of ["send-code","verify-code","logout","reload","submit-batch",
  "prev-page","next-page","add-review","reject-review","bulk-page","bulk-all",
  "bulk-clear","bulk-sign","release-check"])$(id).disabled=value;
 if(!value){updateReviewButtons();updatePagingButtons();updateCounter();updateBulkActions()}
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
 feedbackInbox?.clear();
 token="";refresh="";email="";questions=[];current=null;staged.clear();bulkSelected.clear();releaseEvidence=null;
 try{sessionStorage.removeItem(SESSION_KEY)}catch{}
 visible("login-card",true);visible("dashboard",false);visible("logout",false);
 text("pending-counter","待提交：0");updateBulkSummary();
}
async function tryRefresh(){
 if(!refresh)throw Error("请重新登录");
 const s=await auth("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:refresh});
 remember(s);
}
async function api(payload,canRetry=true,service="general-premium-editor"){
 const services={"general-premium-editor":"/functions/v1/general-premium-editor","player-feedback":"/functions/v1/player-feedback"};
 if(!Object.hasOwn(services,service))throw Error("invalid_editor_service");
 const c=new AbortController(),t=setTimeout(()=>c.abort(),19000);
 try{
  const response=await fetch(PROJECT+services[service],{
   method:"POST",cache:"no-store",credentials:"omit",signal:c.signal,
   headers:{"apikey":PUBLISHABLE,"Authorization":"Bearer "+token,
    "Content-Type":"application/json"},
   body:JSON.stringify(payload)
  });
  if(response.status===401&&canRetry){
   await tryRefresh();return await api(payload,false,service);
  }
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data?.ok!==true){
   if(service==="player-feedback")throw Object.assign(Error("feedback_request_failed"),{status:response.status,code:data?.error});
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
 feedbackInbox?.enable();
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
  const row=node("div","question-row");
  const input=document.createElement("input");
  input.type="checkbox";input.className="inline-checkbox";
  input.checked=bulkSelected.has(q.question_id);
  input.disabled=busy||!canSelectBulk(q);
  input.setAttribute("aria-label","选择审核题 "+q.ordinal);
  input.addEventListener("change",()=>{
   if(input.checked)selectBulkQuestion(q);else bulkSelected.delete(q.question_id);
   updateBulkSummary();renderList();
  });
  const b=node("button","question-button"+(current?.question_id===q.question_id?" active":""));
  b.type="button";
  b.append(node("span","number","#"+q.ordinal+" · "+String(q.category||"普通题")));
  b.append(node("span","",String(q.question_en||"").slice(0,110)));
  b.append(node("small","",q.machine_ready&&q.status==="pending_review"?"待审且机器初筛通过":
    (q.duplicate_warning?"⚠ 已标记重复":"⚠ 质量或状态拦截")));
  if(staged.has(q.question_id))b.append(node("small","","✓ 已按单题审核加入待提交"));
  if(bulkSelected.has(q.question_id))b.append(node("small","","✓ 已选入整批签核"));
  b.addEventListener("click",()=>{showQuestion(q);renderList()});
  row.append(input,b);list.append(row);
 }
}
async function loadQueue(keep=false){
 const previous=current?.question_id;
 feedback("queue-status","正在安全读取私有题库…");
 setBusy(true);
 try{
  const data=await api({action:"list",filter,limit:PAGE_SIZE,offset:page*PAGE_SIZE});
  if(!Array.isArray(data.items)||!data.stats)throw Error("服务器返回的题库格式不正确");
  // A background refresh must never preserve a queued signature when the
  // exact private source content has changed or lost its QA-ready status.
  for(const fresh of data.items){
   const old=bulkSelected.get(fresh.question_id);
   if(old&&(!fresh.machine_ready||fresh.status!=="pending_review"||
            fresh.snapshot_sha256!==old.snapshot_sha256))
      bulkSelected.delete(fresh.question_id);
  }
  updateBulkSummary();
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
 showSignedIn();await loadQueue();await loadReleaseStatus();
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
 if(!/^(?:[0-9]{6}|[0-9]{8})$/.test(code)){feedback("login-status","请输入邮箱收到的6位或8位数字验证码。",true);return}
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

function canSelectBulk(q){
 return !!q&&q.machine_ready===true&&q.status==="pending_review"&&
  q.duplicate_warning===false&&typeof q.snapshot_sha256==="string"&&
  /^[a-f0-9]{64}$/.test(q.snapshot_sha256)&&typeof q.question_id==="string";
}
function selectBulkQuestion(q){
 if(!canSelectBulk(q))return false;
 if(!bulkSelected.has(q.question_id)&&bulkSelected.size>=BULK_MAX)return false;
 bulkSelected.set(q.question_id,q);return true;
}
function batchChecked(){
 return CHECKS.every(k=>document.querySelector('[data-bulk-check="'+k+'"]').checked);
}
function updateBulkActions(){
 if(!$("bulk-sign"))return;
 $("bulk-sign").disabled=busy||bulkSelected.size===0||
   !batchChecked()||$("bulk-attest").checked!==true||
   $("bulk-note").value.trim().length<30;
 $("bulk-page").disabled=busy||!token;
 $("bulk-all").disabled=busy||!token;
 $("bulk-clear").disabled=busy||bulkSelected.size===0;
}
function approximateQuestionTemplate(stem){
 return String(stem||"").normalize("NFKC").toLowerCase()
  .replace(/\d+(?:\.\d+)?/g,"#").replace(/\s+/g," ").trim();
}
function updateBulkSummary(){
 if(!$("bulk-summary"))return;
 const all=Array.from(bulkSelected.values());
 const types=new Map(),levels=new Map(),templates=new Map();
 let sources=0,badFormat=0,distinct=new Set(),hintLadders=0,languagePairs=0;
 for(const q of all){
  types.set(q.category||"other",(types.get(q.category||"other")||0)+1);
  const key=approximateQuestionTemplate(q.question_en);
  templates.set(key,(templates.get(key)||0)+1);
  levels.set(q.difficulty||"unknown",(levels.get(q.difficulty||"unknown")||0)+1);
  if(Array.isArray(q.hints_en)&&q.hints_en.length===3&&
     Array.isArray(q.hints_zh)&&q.hints_zh.length===3)hintLadders++;
  if(q.question_en&&q.question_zh&&q.explanation_en&&q.explanation_zh)languagePairs++;
  for(const ref of q.sources||[]){
   sources++;
   try{const u=new URL(ref);if(u.protocol!=="https:")badFormat++;
        else distinct.add(u.hostname)}catch{badFormat++}
  }
 }
 const top=Array.from(types).sort((a,b)=>b[1]-a[1]).slice(0,7);
 const topTemplateCopies=Math.max(0,...templates.values());
 const parameterVariants=all.length-templates.size;
 const summary=[
  "当前选中："+all.length+"道（上限"+BULK_MAX+"道，后台按100道一组提交）",
  "机器已标记重复或结构阻断：0道（有问题的题无法选入）",
  "双语题干与解析完整："+languagePairs+"/"+all.length,
  "三层中英文提示："+hintLadders+"/"+all.length,
  "来源链接："+sources+"个，其中HTTPS格式异常："+badFormat+"个",
  "领域与数学机制："+types.size+"类；来源域名："+distinct.size+"种",
  "⚠ 参数化重复度：按数字归一后不同题干模板 "+templates.size+
    " 类，重复的数字/情境变体 "+parameterVariants+
    " 道；单个模板最多 "+topTemplateCopies+" 道。",
  "⚠ 模板重复不能仅靠正确答案验算证明原创。请抽查变体可玩性，并排除机械重复题。",
  "难度分布："+(Array.from(levels).map(([k,v])=>k+" "+v).join("，")||"尚无"),
  "较多题型："+(top.map(([k,v])=>k+" "+v).join("，")||"尚无"),
  "需人工确认：语义是否原创、来源是否真实相关、中文自然程度及可玩性。",
 ];
 text("bulk-selected-label","已选 "+all.length+" 道");
 text("bulk-summary",summary.join("\n"));
 updateBulkActions();
}
async function selectAllReady(){
 if(busy||!token)return;
 setBusy(true);feedback("bulk-message","正在从私有库分批获取机器初筛合格题…");
 let cursor=0,changed=0;
 try{
  while(cursor<BULK_MAX){
   const data=await api({action:"list",filter:"ready",
                          limit:50,offset:cursor});
   if(!Array.isArray(data.items))throw Error("服务器分页格式错误");
   for(const q of data.items){if(selectBulkQuestion(q))changed++;}
   cursor+=data.items.length;
   if(data.items.length<50)break;
  }
  updateBulkSummary();renderList();
  feedback("bulk-message","已检索 "+cursor+" 条机器合格记录，选中 "+bulkSelected.size+
    " 道。请检查摘要，排除不满意的题，并确认五项审核结论。");
 }catch(e){feedback("bulk-message","批量选择失败："+e.message,true)}
 finally{setBusy(false)}
}
function noteForOne(q,summary){
 const id=String(q.question_id||"").slice(0,34);
 const cat=String(q.category||"ordinary").slice(0,65);
 return ("编辑员批次审核结论（非逐题独立人审）："+summary+
         "；该记录题型："+cat+"，内容标识："+id).slice(0,1995);
}
async function submitBulk(){
 const originals=Array.from(bulkSelected.values());
 if(!originals.length||busy)return;
 const rationale=$("bulk-note").value.trim();
 if(rationale.length<30||rationale.length>200||!batchChecked()||!$("bulk-attest").checked){
  feedback("bulk-message","请先查看批量质检摘要，并确认五项结论、审核说明及编辑员声明。",true);return;
 }
 const message="确认将 "+originals.length+
 " 道题以你的个人编辑员账号进行批量正式签核？\n"+
 "本操作把每一道选中题的五项审核结论记录为PASS，"+
 "不能把机器校验冒充人审；签核内容可追溯且不会自动对会员开放。";
 if(!window.confirm(message))return;
 setBusy(true);
 let success=0;
 try{
  for(let i=0;i<originals.length;i+=100){
   const chunk=originals.slice(i,i+100);
   const reviews=chunk.map(q=>({
     question_id:q.question_id,content_sha256:q.snapshot_sha256,
     checks:Object.fromEntries(CHECKS.map(k=>[k,"PASS"])),
     review_notes:noteForOne(q,rationale)
   }));
   // Server enforces individual content hash, five check fields, role,
   // original machine QA, duplicate flags and a single-transaction 100 cap.
   const data=await api({action:"approve",reviews});
   if(data.approved!==reviews.length||data.published!==false)
      throw Error("数据库未确认整批私有签核结果，请检查状态");
   for(const q of chunk)bulkSelected.delete(q.question_id);
   success+=chunk.length;
   text("bulk-progress","完成 "+success+"/"+originals.length+
     " 道；每个已完成的100题批次独立提交。");
  }
  $("bulk-attest").checked=false;
  for(const c of CHECKS)document.querySelector('[data-bulk-check="'+c+'"]').checked=false;
  $("bulk-note").value="";
  feedback("bulk-message","本次已正式签核 "+success+" 道，仍为私有已审，会员尚不可访问。");
  page=0;await loadQueue();await loadReleaseStatus();
 }catch(e){
  feedback("bulk-message","本轮已成功签核 "+success+" 道；后续批次停止："+
    e.message+"。剩余"+bulkSelected.size+"道仍在待选列表。",true);
  await loadQueue();
 }finally{setBusy(false);updateBulkSummary();renderList()}
}
const RELEASE_LABELS={
 approved_private_less_than_1000:"正式审核通过且签名的普通 Premium 题不足1000道",
 existing_public_content_requires_reconciliation:"已有发布记录需要版本对账",
 content_release_control_disabled:"内容发布总开关仍关闭",
 live_billing_entitlements_disabled:"Stripe Live 付费会员权益开关仍关闭",
 adult_content_isolation_not_confirmed:"题目内容范围尚未完成核验",
 no_verified_live_payment_event:"未记录可验证的 Stripe Live 支付处理证据",
 stripe_live_prices_and_webhook_not_independently_verified:"正式付款通知仍待真实交易验收",
 paid_member_content_reader_e2e_not_verified:"付费会员实际读题待真实交易后验收",
 member_reader_rpc_not_verifiably_wired:"会员读题服务连接尚未核实",
 paid_member_content_reader_still_hard_denied:"付费会员读取接口仍未开放",
 refund_and_expiration_revocation_not_end_to_end_verified:"退款、到期、争议交易撤权尚未端到端验收",
 separate_production_launch_authorization_not_recorded:"尚无独立生产发布验收授权"
};
async function loadReleaseStatus(){
 if(!token)return;
 $("release-check").disabled=true;
 text("release-blockers","正在检查生产发布先决条件…");
 try{
  const data=await api({action:"release_status"});
  if(data.mode!=="read_only_release_preflight"||data.can_publish!==false||
     data.publication_executed!==false||!Array.isArray(data.blockers))
    throw Error("发布检查未返回有效的只读报告");
  releaseEvidence=data;
  text("release-content",data.approved+" / 1000 道已审；签名 "+data.signoffs);
  text("release-billing",data.ordinary_billing_release_enabled===true?
       "权益处理已启用；实际收款另行核验":"正式收费权益未启用");
  text("release-reader",data.member_reader_verified===true?"已验证":"尚未验收");
  const authorized=data.operator_launch_authorized===true&&
       data.launch_authorization?.status==="authorized_with_live_e2e_deferred";
  text("release-live",data.published+" 道已发布 · "+
       (authorized?"上线授权已记录":"上线授权待记录"));
  const items=data.blockers.map((key,i)=>(i+1)+". "+(RELEASE_LABELS[key]||key));
  text("release-blockers",(authorized?
       "上线授权已记录。真实付款、读题及撤权验收按运营者安排待交易发生后完成。\n\n":"")+
       "仍有 "+items.length+" 项技术验收待完成：\n"+items.join("\n")+
       "\n\n此报告分别显示授权和验收证据；没有真实交易的项目不会标记为已通过。");
  $("publish-premium").disabled=true;
 }catch(e){
  text("release-blockers","发布验收接口尚不可用："+e.message);
  $("publish-premium").disabled=true;
 }finally{$("release-check").disabled=busy}
}
$("bulk-page").addEventListener("click",()=>{
 for(const q of questions)selectBulkQuestion(q);
 updateBulkSummary();renderList();
 feedback("bulk-message","已加入本页所有机器初筛合格题；可单独取消。");
});
$("bulk-all").addEventListener("click",selectAllReady);
$("bulk-clear").addEventListener("click",()=>{
 bulkSelected.clear();updateBulkSummary();renderList();
 feedback("bulk-message","已清空整批选择，未修改数据库。");
});
$("bulk-sign").addEventListener("click",submitBulk);
for(const key of CHECKS)
 document.querySelector('[data-bulk-check="'+key+'"]')
   .addEventListener("change",updateBulkActions);
$("bulk-attest").addEventListener("change",updateBulkActions);
$("bulk-note").addEventListener("input",updateBulkActions);
$("release-check").addEventListener("click",loadReleaseStatus);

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
feedbackInbox=window.VQFeedbackInbox?.mount({host:$("feedback-inbox"),request:payload=>api(payload,true,"player-feedback")})||null;
window.addEventListener("pagehide",()=>feedbackInbox?.clear());
window.addEventListener("pageshow",event=>{if(event.persisted&&token)feedbackInbox?.enable()});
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
