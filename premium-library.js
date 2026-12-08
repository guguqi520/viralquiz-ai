"use strict";
const API="https://trfnodkchvztuomvvtkm.supabase.co";
const PK="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
let lang="en";try{lang=localStorage.getItem("vq2lang")==="1"?"zh":"en"}catch{}
const $=id=>document.getElementById(id);
function t(en,zh){return lang==="zh"?zh:en}
function message(s,error=false){$("message").textContent=s;$("message").className=error?"error":"muted"}
function localise(){document.documentElement.lang=lang==="zh"?"zh-CN":"en";document.title=t("Premium Course Library | ViralQuiz AI","私有课程题库 | ViralQuiz AI");document.querySelectorAll("[data-en][data-zh]").forEach(el=>el.textContent=el.dataset[lang]);$("lang-label").textContent=t("中文","English")}
$("lang").onclick=()=>{lang=lang==="en"?"zh":"en";try{localStorage.setItem("vq2lang",lang==="zh"?"1":"0")}catch{}localise();if(modules.length)drawModules();if(question)drawQuestion();renderProgress()};
function jwt(){try{const s=JSON.parse(sessionStorage.getItem("viralquiz_auth_tab_session")||"null");return typeof s?.token==="string"?s.token:null}catch{return null}}
async function rpc(name,body,token){
 const ctl=new AbortController();const stop=setTimeout(()=>ctl.abort(),12000);
 try{const resp=await fetch(API+"/rest/v1/rpc/"+name,{method:"POST",headers:{"apikey":PK,"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:ctl.signal});
 const data=await resp.json().catch(()=>null);if(!resp.ok)throw new Error(data?.message||("HTTP "+resp.status));return data;
 }finally{clearTimeout(stop)}
}
function textNode(tag,content){const node=document.createElement(tag);node.textContent=content;return node}

let modules=[],ids=[],currentIndex=0,question=null,working=false,selectedModule=null,lessonProgress=null;
function pair(v){return Array.isArray(v)?String(v[lang==="zh"?1:0]||""):""}
function action(parent,label,handler){const b=document.createElement("button");b.className="alt";b.textContent=label;b.addEventListener("click",handler);parent.append(b);return b}
function lock(){ $("courses").classList.add("hidden");$("locked").classList.remove("hidden");$("question").replaceChildren();$("feedback").replaceChildren();$("module-list").replaceChildren();$("progress").replaceChildren();question=null;ids=[];modules=[];selectedModule=null;lessonProgress=null}

function renderProgress(){
 const holder=$("progress");if(!holder)return;holder.replaceChildren();
 if(!lessonProgress)return;
 const x=lessonProgress,box=document.createElement("section");box.className="card";
 box.append(textNode("h3",t("Learning progress","学习进度")));
 box.append(textNode("p",t("Attempted: ","已答题：")+x.attempted+" / "+x.total));
 box.append(textNode("p",t("Mastered: ","已掌握：")+x.mastered+" / "+x.total));
 box.append(textNode("p",t("Needs review: ","待复习：")+x.needs_review.length));
 if(x.needs_review.length)action(box,t("Review mistakes","复习错题"),reviewMistakes);
 holder.append(box)
}
async function updateProgress(){
 if(!selectedModule)return;
 try{
 const data=await rpc("premium_course_progress",{p_module_id:selectedModule},jwt());
 if(typeof data?.total!=="number"||!Array.isArray(data.needs_review))return;
 lessonProgress=data;renderProgress()
 }catch{lessonProgress=null;renderProgress()}
}
async function reviewMistakes(){
 if(working||!lessonProgress?.needs_review?.length)return;
 const need=new Set(lessonProgress.needs_review),review=ids.filter(id=>need.has(id));if(!review.length)return;
 ids=review;currentIndex=0;question=null;
 try{await loadQuestion();message(t("Reviewing mistakes","正在复习错题"))}
 catch{lock();message(t("Access expired. Content locked.","权限已失效，内容已锁定。"),true)}
}
function drawModules(){
 const holder=$("module-list");holder.replaceChildren();
 for(const m of modules){
 const card=document.createElement("section");card.className="card";card.append(textNode("strong",lang==="zh"?m.title_zh:m.title_en));
 action(card,t("Open module","进入章节"),()=>openModule(m.id));holder.append(card)
 }
 if(!modules.length)holder.append(textNode("p",t("No published modules yet.","暂无已发布章节。")))
}
function drawQuestion(){
 const holder=$("question");holder.replaceChildren();$("feedback").replaceChildren();
 if(!question)return;
 const box=document.createElement("section");box.className="card";
 box.append(textNode("p",t("Question ","第 ")+(currentIndex+1)+t(" of "," / ")+ids.length));
 box.append(textNode("h2",pair(question.question)));
 question.options.forEach((v,i)=>{const b=action(box,String.fromCharCode(65+i)+". "+pair(v),()=>submitAnswer(i));b.classList.add("option")});
 holder.append(box);
}
async function loadQuestion(){
 question=null;$("question").replaceChildren();$("feedback").replaceChildren();
 const data=await rpc("premium_course_question",{p_question_id:ids[currentIndex]},jwt());
 if(!Array.isArray(data?.question)||!Array.isArray(data?.options)||data.options.length<2||data.options.length>8)throw Error("Invalid question");
 question=data;drawQuestion()
}
async function openModule(moduleId){
 if(working)return;working=true;ids=[];currentIndex=0;question=null;selectedModule=moduleId;lessonProgress=null;renderProgress();
 $("question").replaceChildren();$("feedback").replaceChildren();
 message(t("Loading secure lesson…","正在加载安全课程…"));
 try{
 const result=await rpc("premium_course_question_index",{p_module_id:moduleId},jwt());
 if(!Array.isArray(result)||result.some(x=>typeof x.id!=="string"))throw Error("Invalid index");
 ids=result.map(x=>x.id);
 if(ids.length){await loadQuestion();await updateProgress();message("")}
 else{$("question").append(textNode("p",t("This module has no published questions.","该章节暂无已发布题目。")));message("")}
 }catch{lock();message(t("Access denied. Private content remains locked.","访问被拒绝，私有内容仍然锁定。"),true)}
 finally{working=false}
}
async function submitAnswer(answer){
 if(working||!question)return;working=true;
 $("question").querySelectorAll("button").forEach(b=>b.disabled=true);
 message(t("Checking answer…","正在判分…"));
 try{
 const result=await rpc("premium_course_submit",{p_question_id:question.id,p_answer:answer},jwt());
 if(typeof result?.correct!=="boolean"||!Array.isArray(result.explanation))throw Error("Invalid grade");
 await updateProgress();
 const box=document.createElement("section");box.className="card";
 box.append(textNode("h3",result.correct?t("Correct","答对了"):t("Explanation","解析")));
 box.append(textNode("p",pair(result.explanation)));
 if(Array.isArray(result.sources))for(const source of result.sources.slice(0,3)){
  if(typeof source!=="string")continue;
  try{const url=new URL(source);if(url.protocol!=="https:")continue;
  const a=document.createElement("a");a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=t("Reference","参考资料");
  box.append(a,textNode("span","  "))}catch{}
 }
 action(box,currentIndex+1<ids.length?t("Next question","下一题"):t("Finish module","完成章节"),async()=>{
 if(currentIndex+1>=ids.length){$("question").replaceChildren();$("feedback").replaceChildren();message(t("Module complete. Choose another module.","章节完成，请选择其他章节。"));return}
 currentIndex++;
 try{await loadQuestion();message("")}catch{lock();message(t("Access expired. Content locked.","权限失效，内容已锁定。"),true)}
 });
 $("feedback").replaceChildren(box);message("");
 }catch{lock();message(t("Server rejected the request. Content locked.","服务器拒绝请求，内容已锁定。"),true)}
 finally{working=false}
}
async function start(){
 lock();const token=jwt();if(!token){message(t("Please sign in first.","请先登录。"));return}
 message(t("Checking server access…","正在检查服务器权限…"));
 try{
 const access=await rpc("member_access_status",{},token);
 if(access?.course_release_enabled!==true||access?.entitlement_automation_ready!==true||access?.premium_access_allowed!==true){lock();message(t("Premium lessons are not released. Stripe test checkout does not unlock paid content.","进阶课程尚未开放。Stripe 测试付款不会解锁付费内容。"));return}
 modules=await rpc("premium_course_modules",{},token);
 if(!Array.isArray(modules))throw Error("Invalid modules");
 drawModules();$("locked").classList.add("hidden");$("courses").classList.remove("hidden");
 message(t("Server access confirmed.","服务器权限已确认。"));
 }catch{lock();message(t("Private access is not enabled. No content released.","私有课程未开放，没有返回付费内容。"))}
}
localise();start();
