(function(root){"use strict";
const $=id=>document.getElementById(id),api=root.VQTrainingAPI,content=root.VQTrainingContent;
const locale=()=>root.VQLocale?.get()||"en",t=(key,vars={})=>root.VQLocale.message("training."+key,vars);
const symbols={logic:"∴",numbers:"123",patterns:"∿",probability:"%",planning:"◇",words:"Aa"};
let overview=null,selected=null,session=null,question=null,step=0,busy=false,epoch=0,sessionGrades=[];
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e}
function button(text,fn,cls="secondary"){const b=node("button",text,cls);b.type="button";b.addEventListener("click",fn);return b}
function link(text,href,cls="button secondary"){const a=node("a",text,cls);a.href=root.VQLocale.withLocale(href);return a}
function status(key,vars={}){$("training-status").textContent=key?t(key,vars):""}
function count(v){return Number.isInteger(v)&&v>=0?v:0}
function trackStats(id){return overview?.tracks?.find(x=>x.id===id)||null}
function workspace(){const w=$("training-workspace");w.hidden=false;return w}
function focusWorkspace(){const w=workspace();w.setAttribute("tabindex","-1");w.focus?.({preventScroll:true});w.scrollIntoView?.({behavior:"instant",block:"start"})}
function clearPrivate(){epoch++;busy=false;overview=null;session=null;question=null;sessionGrades=[];$("training-progress").replaceChildren();$("training-next").replaceChildren();$("training-workspace").replaceChildren();$("training-workspace").hidden=true;renderTracks()}
function showAccess(){
 const box=$("training-access");box.replaceChildren();
 if(overview)return;
 box.append(node("p",t(api.hasSession()?"memberNeeded":"signInNote"),"muted"));
 const actions=node("div",undefined,"access-links");
 const next="premium-curriculum.html"+(selected?"?track="+selected:"");
 actions.append(link(t("signIn"),"member-login.html?next="+encodeURIComponent(next)),link(t("plans"),"plans.html"));box.append(actions);
}
function handleError(err){
 const reason=err?.message||"service_unavailable";
 if(["login_required","session_changed","entitlement_not_available","content_not_available","session_expired","session_not_available"].includes(reason)||err?.status===401||err?.status===403){
  clearPrivate();showAccess();status(["login_required","session_changed"].includes(reason)?"signInNote":"memberNeeded");return;
 }
 if(["track_content_unavailable","no_review_due"].includes(reason))status("notEnough");
 else if(reason==="language_content_unavailable")status("languageUnavailable");
 else if(reason==="rate_limited")status("slowDown");
 else status("connectionError");
}
function renderTracks(){
 const grid=$("training-tracks");grid.replaceChildren();
 if(!content)return;
 for(const track of content.getTracks(locale())){
  const card=node("article",undefined,"track-card"+(selected===track.id?" selected":""));
  const icon=node("div",symbols[track.id],"track-symbol");icon.setAttribute("aria-hidden","true");
  card.append(icon,node("h3",track.title),node("p",track.description));
  const stats=trackStats(track.id);
  const note=stats?t("trackRecord",{correct:count(stats.independent_correct),total:count(stats.independent_attempts),due:count(stats.due_count)}):t("lessonsCount",{count:track.lessonIds.length});
  card.append(node("p",note,"track-record"),button(t("openTrack"),()=>openTrack(track.id)));grid.append(card);
 }
}
function metric(value,label){const e=node("div",undefined,"metric");e.append(node("strong",value),node("span",label));return e}
function renderProgress(){
 const box=$("training-progress"),next=$("training-next");box.replaceChildren();next.replaceChildren();showAccess();
 if(!overview)return;
 const tracks=overview.tracks||[],due=tracks.reduce((n,s)=>n+count(s.due_count),0),independent=tracks.reduce((n,s)=>n+count(s.independent_attempts),0),correct=tracks.reduce((n,s)=>n+count(s.independent_correct),0);
 const metrics=node("div",undefined,"metrics");metrics.append(metric(count(overview.totals?.completed_sessions),t("sessions")),metric(correct+" / "+independent,t("independent")),metric(due,t("reviewsDue")));box.append(metrics);
 if(independent<10)box.append(node("p",t("smallSample"),"small-note"));
 const active=overview.active_session;
 if(active&&!active.completed_at){
  const rec=node("div",undefined,"recommendation");rec.append(node("p",t("resumeNote")));
  if(active.locale!==locale())rec.append(button(t("resume"),()=>root.VQLocale.set(active.locale)));
  else rec.append(button(t("resume"),()=>resume(active)));next.append(rec);
 }else if(due){
  const target=tracks.filter(x=>count(x.due_count)>0).sort((a,b)=>b.due_count-a.due_count)[0];
  const rec=node("div",undefined,"recommendation"),title=content.getTrack(target.id,locale())?.title||target.id;
  rec.append(node("p",t("nextReview",{track:title,count:target.due_count})),button(t("review"),()=>start(target.id,"review")));next.append(rec);
 }else next.append(node("p",t("pickNext"),"small-note"));
}
async function refresh(){
 if(busy)return;
 const run=++epoch;$("refresh-progress").disabled=true;
 if(!api.hasSession()){clearPrivate();showAccess();status("");$("refresh-progress").disabled=false;return}
 status("checking");
 try{
  const data=await api.request("overview",{locale:locale()});if(run!==epoch)return;
  overview=data;renderProgress();renderTracks();status("");
 }catch(err){if(run===epoch)handleError(err)}finally{$("refresh-progress").disabled=false}
}
function heading(w,title,eyebrow){const h=node("div",undefined,"workspace-heading"),copy=node("div");copy.append(node("p",eyebrow,"eyebrow"),node("h2",title));h.append(copy,button(t("close"),()=>{epoch++;busy=false;question=null;session=null;w.replaceChildren();w.hidden=true}));w.append(h)}
function openTrack(id,lessonId){
 if(busy)return;
 const track=content.getTrack(id,locale());if(!track)return;
 epoch++;session=null;question=null;selected=id;sessionGrades=[];
 try{const url=new URL(location.href);url.searchParams.set("track",id);history.replaceState(null,"",url.href)}catch{}
 renderTracks();const w=workspace();w.replaceChildren();heading(w,track.title,t("publicLesson"));
 const lessons=content.getLessons(id,locale()),lesson=lessons.find(x=>x.id===lessonId)||lessons[0];
 const tabs=node("div",undefined,"lesson-tabs");
 for(const item of lessons){const b=button(item.title,()=>openTrack(id,item.id));b.setAttribute("aria-pressed",String(item.id===lesson.id));tabs.append(b)}w.append(tabs);
 w.append(node("h3",lesson.title),node("p",lesson.method,"lesson-method"));
 const example=node("div",undefined,"worked-example"),steps=node("ol");
 example.append(node("h3",t("example")),node("p",lesson.example));for(const s of lesson.steps)steps.append(node("li",s));example.append(steps);w.append(example);
 const demo=node("section",undefined,"lesson-check");demo.append(node("h3",t("tryExample")),node("p",lesson.demo.question));
 const options=node("div",undefined,"answers"),feedback=node("div",undefined,"feedback");let checked=false;
 lesson.demo.options.forEach((text,i)=>options.append(button(String.fromCharCode(65+i)+". "+text,()=>{
  if(checked)return;checked=true;
  Array.from(options.children).forEach((b,j)=>{b.disabled=true;if(j===lesson.demo.correctIndex)b.classList.add("correct");else if(j===i)b.classList.add("incorrect")});
  feedback.append(node("strong",t(i===lesson.demo.correctIndex?"correct":"notQuite")),node("p",lesson.demo.explanation),node("p",t("previewUnrecorded"),"small-note"));
 },"")));
 demo.append(options,feedback);w.append(demo);
 for(const [key,value] of [["avoid",lesson.commonMistake],["remember",lesson.takeaway]]){const note=node("div",undefined,"takeaway");note.append(node("strong",t(key)),node("p",value));w.append(note)}
 const current=lessons.indexOf(lesson);if(current+1<lessons.length)w.append(button(t("nextMethod"),()=>openTrack(id,lessons[current+1].id)));
 appendPractice(w,id);focusWorkspace();
}
function appendPractice(w,id){
 const section=node("section",undefined,"practice-actions");section.append(node("h3",t("memberPractice")),node("p",t("practiceNote")));
 const actions=node("div",undefined,"actions"),stats=trackStats(id);
 const learn=button(t("practice"),()=>start(id,"learn"),"");const checkpoint=button(t("checkpoint"),()=>start(id,"checkpoint"));
 const review=button(t("review"),()=>start(id,"review"));
 if(stats){learn.disabled=count(stats.available_count)<5;checkpoint.disabled=count(stats.fresh_count)<5;review.disabled=count(stats.due_count)<1}
 actions.append(learn,checkpoint,review);section.append(actions);
 if(stats)section.append(node("p",t("availability",{available:stats.available_count,fresh:stats.fresh_count,due:stats.due_count}),"small-note"));
 section.append(node("p",t("levelsNote"),"small-note"));w.append(section);
}
async function start(track,mode){
 if(busy)return;
 if(!api.hasSession()){selected=track;showAccess();status("");$("training-access").scrollIntoView?.({behavior:"instant",block:"center"});return}
 busy=true;const run=++epoch;status("starting");
 try{
  const data=await api.request("start",{track,mode,locale:locale(),request_id:crypto.randomUUID()});if(run!==epoch)return;
  session=data.session;selected=track;sessionGrades=[];step=count(session.answered_count);busy=false;
  await loadQuestion();
 }catch(err){if(run===epoch){busy=false;handleError(err)}}finally{if(run===epoch)busy=false}
}
async function resume(active){
 if(busy)return;
 session=active;selected=active.track;sessionGrades=[];step=count(active.answered_count);await loadQuestion();
}
async function loadQuestion(){
 if(!session)return;
 if(step>=session.question_ids.length){await complete();return}
 const run=++epoch;busy=true;question=null;const w=workspace();w.replaceChildren();w.append(node("p",t("loading")));status("");
 try{
  const data=await api.request("get",{session_id:session.id,question_id:session.question_ids[step]});if(run!==epoch)return;
  session=data.session||session;
  if(data.question?.locale!==locale()||!Array.isArray(data.question?.options)||data.question.options.length!==4)throw new Error("language_content_unavailable");
  question=data;busy=false;renderQuestion();focusWorkspace();
 }catch(err){if(run===epoch){busy=false;handleError(err);if(session)recovery(w)}}finally{if(run===epoch)busy=false}
}
function recovery(w){w.replaceChildren(node("p",t("connectionError")),button(t("reloadSaved"),()=>loadQuestion()));}
function renderQuestion(){
 if(!question||!session)return;
 const w=workspace(),q=question.question;w.replaceChildren();
 const track=content.getTrack(session.track,locale());heading(w,track.title,t(session.mode==="checkpoint"?"checkpoint":session.mode==="review"?"review":"practice"));
 const top=node("div",undefined,"question-top");top.append(node("span",t("questionCount",{current:step+1,total:session.question_ids.length})),node("span",t("untimed")));w.append(top);
 w.append(node("p",q.question,"training-question"));
 const confidence=node("label",undefined,"confidence"),input=node("input");input.type="checkbox";input.id="training-unsure";confidence.append(input,node("span",t("unsure")));w.append(confidence);
 const options=node("div",undefined,"answers");options.id="training-options";
 q.options.forEach((value,i)=>options.append(button(String.fromCharCode(65+i)+". "+value,()=>answer(i,input.checked),"")));w.append(options);
 const hints=node("div",undefined,"hint-ladder");hints.id="training-hints";
 for(const h of question.revealed_hints||[])hints.append(node("p",typeof h==="string"?h:h.hint));w.append(hints);
 if(session.mode!=="checkpoint"&&!question.answer&&question.can_hint!==false&&count(question.hints_used)<3){const b=button(t("hint",{count:count(question.hints_used)+1}),showHint);b.id="training-hint-button";w.append(b)}
 const feedback=node("div",undefined,"feedback");feedback.id="training-feedback";w.append(feedback);
 if(question.answer)showGrade(question.answer);
}
function setQuestionBusy(value){busy=value;for(const b of $("training-options")?.children||[])b.disabled=value;if($("training-hint-button"))$("training-hint-button").disabled=value;if($("training-unsure"))$("training-unsure").disabled=value}
async function showHint(){
 if(busy||!session||!question||question.answer)return;
 setQuestionBusy(true);const run=epoch;
 try{
  const result=await api.request("hint",{session_id:session.id,question_id:question.question.question_id,hint_index:count(question.hints_used)+1});if(run!==epoch)return;
  question.hints_used=result.hints_used;question.revealed_hints??=[];question.revealed_hints.push(result.hint);
  $("training-hints").append(node("p",result.hint));setQuestionBusy(false);
  const b=$("training-hint-button");if(b){b.textContent=t("hint",{count:count(question.hints_used)+1});b.hidden=count(question.hints_used)>=3}
 }catch(err){if(run===epoch){busy=false;handleError(err);if(session)recovery(workspace())}}
}
async function answer(index,unsure){
 if(busy||!session||!question||question.answer)return;
 setQuestionBusy(true);const run=epoch;
 try{
  const grade=await api.request("answer",{session_id:session.id,question_id:question.question.question_id,selected_index:index,confidence:unsure?"unsure":"sure"});if(run!==epoch)return;
  question.answer=grade;session=grade.session||session;sessionGrades.push(grade);busy=false;showGrade(grade);
 }catch(err){if(run===epoch){busy=false;handleError(err);if(session)recovery(workspace())}}
}
function showGrade(grade){
 for(const [i,b] of Array.from($("training-options").children).entries()){b.disabled=true;if(i===grade.correct_index)b.classList.add("correct")}
 if($("training-hint-button"))$("training-hint-button").hidden=true;
 if($("training-unsure"))$("training-unsure").disabled=true;
 const box=$("training-feedback");box.replaceChildren(node("strong",t(grade.is_correct?"correct":"notQuite")),node("p",grade.explanation));
 box.append(node("p",t(grade.independent?"independentNote":"supportedNote"),"small-note"));
 if(grade.review_due_at){const d=new Date(grade.review_due_at);if(Number.isFinite(d.getTime()))box.append(node("p",t("reviewDate",{date:new Intl.DateTimeFormat(locale(),{month:"short",day:"numeric"}).format(d)}),"small-note"))}
 const next=button(t(step+1<session.question_ids.length?"nextQuestion":"finish"),async()=>{if(busy)return;step++;await loadQuestion()},"");box.append(next);
}
async function complete(){
 const finished=session,w=workspace();w.replaceChildren();heading(w,t("roundComplete"),t("memberPractice"));
 w.append(node("p",t("savedNote")));
 if(sessionGrades.length===finished.question_ids.length){
  const summary=node("div",undefined,"learning-summary"),correct=sessionGrades.filter(x=>x.is_correct).length,independent=sessionGrades.filter(x=>x.independent&&x.is_correct).length;
  summary.append(metric(correct+" / "+sessionGrades.length,t("correctTotal")),metric(independent,t("independent")));w.append(summary);
 }
 w.append(node("p",t("keepLearning"),"muted"),button(t("backToTrack"),()=>openTrack(finished.track)),link(t("timed"),"premium-library.html"));
 session=null;question=null;busy=false;await refresh();focusWorkspace();
}
function confirmReset(){
 if(busy)return;
 if(!api.hasSession()){status("signInNote");showAccess();return}
 const box=$("training-reset");box.replaceChildren(node("p",t("resetConfirm")));
 const actions=node("div",undefined,"actions");actions.append(button(t("cancel"),()=>box.replaceChildren()),button(t("confirmClear"),async()=>{
  if(busy)return;busy=true;const run=++epoch;
  try{await api.request("reset",{confirmation:"RESET_MY_TRAINING"});if(run!==epoch)return;clearPrivate();box.replaceChildren();status("cleared");showAccess();await refresh()}
  catch(err){if(run===epoch){busy=false;handleError(err)}}finally{if(run===epoch)busy=false}
 },"secondary danger"));box.append(actions);
}
$("refresh-progress").addEventListener("click",refresh);$("clear-training").addEventListener("click",confirmReset);
renderTracks();showAccess();
void refresh().then(()=>{
 try{const requested=new URL(location.href).searchParams.get("track");if(!selected&&content.getTrack(requested,locale()))openTrack(requested)}catch{}
});
root.addEventListener("pagehide",()=>{api.forget();clearPrivate()});
root.addEventListener("pageshow",e=>{if(e.persisted){clearPrivate();void refresh()}});
})(window);
