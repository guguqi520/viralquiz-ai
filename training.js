(function(root){"use strict";
const $=id=>document.getElementById(id),api=root.VQTrainingAPI,content=root.VQTrainingContent;
const locale=()=>root.VQLocale?.get()||"en",t=(key,vars={})=>root.VQLocale.message("training."+key,vars);
const symbols={logic:"∴",numbers:"123",patterns:"∿",probability:"%",planning:"◇",words:"Aa"};
let overview=null,selected=null,selectedUnit=null,selectedView=null,session=null,question=null,step=0,busy=false,epoch=0,sessionGrades=[],accessNeedsSignIn=false,sessionReady=!root.VQNativeSession;
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e}
function button(text,fn,cls="secondary"){const b=node("button",text,cls);b.type="button";b.addEventListener("click",fn);return b}
function link(text,href,cls="button secondary"){const a=node("a",text,cls);a.href=root.VQLocale.withLocale(href);return a}
function status(key,vars={}){$("training-status").textContent=key?t(key,vars):""}
function count(v){return Number.isInteger(v)&&v>=0?v:0}
function trackStats(id){return overview?.tracks?.find(x=>x.id===id)||null}
function unitsFor(id){return typeof content?.getUnits==="function"?content.getUnits(id,locale()):[]}
function unitFor(id){return typeof content?.getUnit==="function"?content.getUnit(id,locale()):null}
function unitStats(id){return overview?.units?.find(x=>x.id===id)||null}
const supportedLocales=root.VQLocale?.supported||["en","zh-CN","es","pt-BR","ja","de","fr"];
const memberLocaleReady=()=>root.VQLocale?.supportsMemberLocale?.()!==false;
function localizedUnits(){return overview?.capabilities?.unit_localization===true}
function unitModeAvailable(unit,mode){
 if(!unit||!memberLocaleReady())return false;
 const stats=unitStats(unit.id);
 if(!localizedUnits())return Array.isArray(unit.practiceLocales)&&unit.practiceLocales.includes(locale());
 if(overview.locale!==locale()||!stats)return false;
 if(mode==="review")return count(stats.due_count)>0;
 const pool=mode==="learn"?"guided":mode==="checkpoint"?"checkpoint":"practice";
 const languages=stats[pool+"_locales"];
 return Array.isArray(languages)&&languages.includes(locale())&&stats[pool+"_available"]===true
  &&count(stats[pool==="practice"?"practice_available_count":pool+"_count"])>=5;
}
function unitSupported(unit){return ["learn","checkpoint","practice","review"].some(mode=>unitModeAvailable(unit,mode))}
function ongoingPracticeAvailable(unit){return unitModeAvailable(unit,"practice")&&overview?.capabilities?.unit_practice===true&&unitStats(unit.id)?.practice_available===true}
function availableUnitLocales(unit){
 if(!localizedUnits())return Array.isArray(unit.practiceLocales)?unit.practiceLocales:[];
 if(overview.locale!==locale())return [];
 const stats=unitStats(unit.id);
 return supportedLocales.filter(code=>["guided_locales","checkpoint_locales","practice_locales"].some(key=>Array.isArray(stats?.[key])&&stats[key].includes(code)));
}
function setTrackLocation(id,unitId=null){
 try{const url=new URL(location.href);url.searchParams.set("track",id);if(unitId)url.searchParams.set("unit",unitId);else url.searchParams.delete("unit");history.replaceState(null,"",url.href)}catch{}
}
function workspace(){const w=$("training-workspace");w.hidden=false;return w}
function focusWorkspace(){const w=workspace();w.setAttribute("tabindex","-1");w.focus?.({preventScroll:true});w.scrollIntoView?.({behavior:"instant",block:"start"})}
function clearPrivate(){epoch++;busy=false;overview=null;session=null;question=null;selectedView=null;sessionGrades=[];accessNeedsSignIn=false;$("training-progress").replaceChildren();$("training-next").replaceChildren();$("training-workspace").replaceChildren();$("training-workspace").hidden=true;renderTracks()}
function showAccess(){
 const box=$("training-access");box.replaceChildren();
 if(overview||!sessionReady)return;
 const signInRequired=accessNeedsSignIn||!api.hasSession();
 const notice=node("p",t(!memberLocaleReady()?"languageUnavailable":signInRequired?"signInNote":"memberNeeded"),"muted");notice.setAttribute("role","status");box.append(notice);
 const actions=node("div",undefined,"access-links");
 const next="premium-curriculum.html"+(selected?"?track="+selected+(selectedUnit?"&unit="+selectedUnit:""):"");
 if(signInRequired)actions.append(link(t("signIn"),"member-login.html?next="+encodeURIComponent(next)));
 actions.append(link(t("plans"),"plans.html"));box.append(actions);
}
function handleError(err){
 const reason=err?.message||"service_unavailable";
 if(["login_required","session_changed","entitlement_not_available","content_not_available","session_expired","session_not_available"].includes(reason)||err?.status===401||err?.status===403){
  if(["login_required","session_changed","session_expired","session_not_available"].includes(reason)||err?.status===401)$("training-reset").replaceChildren();
  clearPrivate();accessNeedsSignIn=["login_required","session_changed"].includes(reason)||err?.status===401;showAccess();status("");return;
 }
 if(reason==="unit_locale_unavailable")status("unitLanguages");
 else if(reason==="unit_content_unavailable")status("unitUnavailable");
 else if(reason==="practice_content_unavailable")status("ongoingUnavailable");
 else if(["track_content_unavailable","no_review_due"].includes(reason))status("notEnough");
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
  const units=unitsFor(track.id);
  card.append(node("span",t(units.length?"courseBadge":"mixedBadge",{count:units.length}),"track-type"));
  const stats=trackStats(track.id);
  const note=units.length?(overview?t("courseProgress",{completed:units.filter(unit=>unitStats(unit.id)?.completed===true).length,total:units.length}):t("previewNote")):stats?t("trackRecord",{correct:count(stats.independent_correct),total:count(stats.independent_attempts),due:count(stats.due_count)}):t("lessonsCount",{count:track.lessonIds.length});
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
  if(active.locale!==locale())rec.append(button(t("resume"),()=>root.VQLocale.setPageLocale(active.locale)));
  else rec.append(button(t("resume"),()=>resume(active)));next.append(rec);
 }else if(due){
  const target=tracks.filter(x=>count(x.due_count)>0).sort((a,b)=>b.due_count-a.due_count)[0];
  const rec=node("div",undefined,"recommendation"),title=content.getTrack(target.id,locale())?.title||target.id;
  rec.append(node("p",t("nextReview",{track:title,count:target.due_count})),button(t("review"),()=>start(target.id,"review")));next.append(rec);
 }else next.append(node("p",t("pickNext"),"small-note"));
}
async function refresh(){
 if(busy)return false;
 if(!memberLocaleReady()){status("languageUnavailable");showAccess();return false;}
 const run=++epoch,requestedLocale=locale();$("refresh-progress").disabled=true;
 status("checking");
 try{
  await api.ready;if(run!==epoch)return false;sessionReady=true;
  if(!api.hasSession()){clearPrivate();showAccess();status("");return false}
  const data=await api.request("overview",{locale:requestedLocale});if(run!==epoch||locale()!==requestedLocale)return false;
  if(data.locale!==undefined&&data.locale!==requestedLocale)throw new Error("language_content_unavailable");
  if(data.capabilities?.unit_localization===true&&data.locale!==requestedLocale)throw new Error("language_content_unavailable");
  overview=data;accessNeedsSignIn=false;renderProgress();renderTracks();status("");
  if(selectedView==="course"&&!session)openTrack(selected,null,selectedUnit,false);
  return true;
 }catch(err){if(run===epoch)handleError(err);return false}finally{$("refresh-progress").disabled=false}
}
async function closeWorkspace(){
 const unfinished=!!session,w=$("training-workspace");
 epoch++;busy=false;question=null;session=null;selectedView=null;w.replaceChildren();w.hidden=true;
 if(!unfinished){
  const choice=$("training-tracks").querySelector(".selected")?.querySelector("button");
  choice?.focus?.({preventScroll:true});choice?.scrollIntoView?.({behavior:"instant",block:"center"});return;
 }
 // A started round may now be resumable. Re-read it without starting a round
 // or claiming that an unsubmitted choice was saved. Hide the older suggestion.
 $("training-next").replaceChildren();
 const anchor=$("progress-heading")||$("refresh-progress");anchor.setAttribute("tabindex","-1");
 anchor.focus?.({preventScroll:true});anchor.scrollIntoView?.({behavior:"instant",block:"center"});
 const run=epoch+1,updated=await refresh();
 if(!updated||epoch!==run||selectedView!==null||session)return;
 const next=$("training-next").querySelector("button")||$("refresh-progress");
 next.focus?.({preventScroll:true});next.scrollIntoView?.({behavior:"instant",block:"center"});
}
function heading(w,title,eyebrow){const h=node("div",undefined,"workspace-heading"),copy=node("div");copy.append(node("p",eyebrow,"eyebrow"),node("h2",title));h.append(copy,button(t("close"),closeWorkspace));w.append(h)}
function openTrack(id,lessonId,unitId,focus=true){
 const units=unitsFor(id);
 if(units.length){openCourse(id,unitId,focus);return}
 openMixedTrack(id,lessonId);
}
function openMixedTrack(id,lessonId){
 if(busy)return;
 const track=content.getTrack(id,locale());if(!track)return;
 epoch++;session=null;question=null;selected=id;selectedUnit=null;selectedView="mixed";sessionGrades=[];
 setTrackLocation(id);
 renderTracks();showAccess();const w=workspace();w.replaceChildren();heading(w,track.title,t("publicLesson"));
 if(unitsFor(id).length)w.append(node("p",t("mixedSeparate"),"track-detail-note"),button(t("backToCourse"),()=>openTrack(id)));
 const lessons=content.getLessons(id,locale()),lesson=lessons.find(x=>x.id===lessonId)||lessons[0];
 const tabs=node("div",undefined,"lesson-tabs");
 for(const item of lessons){const b=button(item.title,()=>openMixedTrack(id,item.id));b.setAttribute("aria-pressed",String(item.id===lesson.id));tabs.append(b)}w.append(tabs);
 appendLesson(w,lesson);
 const current=lessons.indexOf(lesson);if(current+1<lessons.length)w.append(button(t("nextMethod"),()=>openMixedTrack(id,lessons[current+1].id)));
 appendPractice(w,id);focusWorkspace();
}
function appendLesson(w,lesson){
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
 root.VQQuestionFeedback?.attach(demo,{surface:"training",questionRef:"lesson-demo:v1:"+lesson.id,locale:locale(),mode:"lesson-preview"});
 for(const [key,value] of [["avoid",lesson.commonMistake],["remember",lesson.takeaway]]){const note=node("div",undefined,"takeaway");note.append(node("strong",t(key)),node("p",value));w.append(note)}
}
function openCourse(id,unitId,focus=true){
 if(busy)return;
 const track=content.getTrack(id,locale()),units=unitsFor(id);if(!track||!units.length)return;
 const recommended=units.find(unit=>unitStats(unit.id)?.completed!==true)||units[0];
 const unit=units.find(item=>item.id===unitId)||recommended;
 const lesson=content.getLesson(unit.lessonId,locale());if(!lesson)return;
 epoch++;session=null;question=null;selected=id;selectedUnit=unit.id;selectedView="course";sessionGrades=[];
 setTrackLocation(id,unit.id);renderTracks();showAccess();const w=workspace();w.replaceChildren();heading(w,track.title,t("courseBadge",{count:units.length}));
 appendUnitLanguage(w,unit);
 w.append(node("p",t("courseOrder"),"track-detail-note"));
 const map=node("ol",undefined,"course-units");
 for(const item of units){
  const stats=unitStats(item.id),row=node("li",undefined,item.id===unit.id?"selected":"");
  const choice=button(t("unitLabel",{number:item.sequence,title:item.title}),()=>openTrack(id,null,item.id));
  choice.setAttribute("aria-pressed",String(item.id===unit.id));row.append(choice);
  row.append(node("p",t(stats?.completed?"unitCompleted":item.id===recommended.id?"suggestedUnit":"unitAvailable"),"unit-state"));
  if(stats?.guided_completed)row.append(node("span",t("guidedCompleted"),"unit-check"));
  if(stats?.checkpoint_completed)row.append(node("span",t("checkpointCompleted"),"unit-check"));
  map.append(row);
 }w.append(map);
 w.append(node("p",t("unitMethod",{number:unit.sequence}),"eyebrow"));appendLesson(w,lesson);
 appendUnitPractice(w,unit);appendUnitResults(w,unit);
 const mixed=node("section",undefined,"mixed-entry");mixed.append(node("h3",t("mixedBadge")),node("p",t("mixedSeparate")),button(t("openMixed"),()=>openMixedTrack(id)));w.append(mixed);
 if(focus)focusWorkspace();
}
function appendUnitLanguage(w,unit){
 if(unitSupported(unit))return;
 const section=node("section",undefined,"practice-actions unit-language-availability");
 section.append(node("p",t("unitLanguages"),"unit-language-note"));
 const actions=node("div",undefined,"actions");
 for(const code of availableUnitLocales(unit)){
  if(code===locale())continue;
  let language=code;try{language=new Intl.DisplayNames([locale()],{type:"language"}).of(code)||code}catch{}
  const title=code==="en"?t("switchEnglish"):code==="zh-CN"?t("switchChinese"):t("switchLanguage",{language});
  actions.append(button(title,()=>root.VQLocale.set(code)));
 }
 if(actions.children.length)section.append(actions);w.append(section);
}
function appendUnitPractice(w,unit){
 if(!unitSupported(unit))return;
 const section=node("section",undefined,"practice-actions unit-practice"),stats=unitStats(unit.id);
 section.append(node("h3",t("unitPractice")),node("p",t("unitCompletionNote")));
 const rounds=node("div",undefined,"unit-rounds");
 for(const mode of ["learn","checkpoint"]){
  const guided=mode==="learn",available=stats?count(stats[guided?"guided_count":"checkpoint_count"]):null;
  const fresh=stats?Math.min(5,count(stats[guided?"guided_fresh_count":"checkpoint_fresh_count"])):null;
  const repeated=fresh!==null&&available>=5?5-fresh:0;
  const card=node("div",undefined,"unit-round");
  card.append(node("h4",t(guided?"guidedStage":"checkpointStage")),node("p",t(guided?"guidedStageNote":"checkpointStageNote")));
  const ready=unitModeAvailable(unit,mode)&&(!stats||available>=5);
  if(!ready)card.append(node("p",t("unitUnavailable"),"small-note"));
  else if(fresh!==null){
   card.append(node("p",t(repeated?"unitRepeatRecord":"unitFreshRecord",{fresh,repeat:repeated}),"small-note"));
   if(!guided&&fresh===0)card.append(node("p",t("checkpointExhausted"),"repeat-notice"));
  }
  const action=button(t(guided?(repeated?"repeatGuidedFive":"guidedFive"):(repeated?"repeatCheckpointFive":"checkpointFive")),()=>start(unit.trackId,mode,unit.id),guided?"":"secondary");
  action.disabled=!ready;card.append(action);rounds.append(card);
 }section.append(rounds);
 const review=button(t("reviewUnit"),()=>start(unit.trackId,"review",unit.id));review.disabled=!unitModeAvailable(unit,"review")||!!stats&&count(stats.due_count)===0;
 section.append(review);w.append(section);appendOngoingPractice(w,unit);
}
function appendOngoingPractice(w,unit){
 if(!unitSupported(unit)||overview?.capabilities?.unit_practice!==true)return;
 const stats=unitStats(unit.id);if(!stats)return;
 const section=node("section",undefined,"practice-actions ongoing-practice");
 section.append(node("h3",t("ongoingTitle")));
 if(!ongoingPracticeAvailable(unit)){
  section.append(node("p",t("ongoingUnavailable"),"small-note"));w.append(section);return;
 }
 const repeat=stats.practice_fresh_available===false;
 section.append(node("p",t(repeat?"ongoingExhausted":"ongoingNote"),repeat?"repeat-notice":"small-note"));
 section.append(button(t(repeat?"repeatOngoing":"continueOngoing"),()=>start(unit.trackId,"practice",unit.id),""));
 w.append(section);
}
function appendSavedResult(parent,title,result){
 if(!result)return;
 const box=node("article",undefined,"unit-saved-result");box.append(node("h4",t(title)));
 box.append(node("p",t("unitResult",{correct:count(result.correct),total:count(result.total),fresh:count(result.fresh_count),repeat:count(result.repeat_count)})));
 box.append(node("p",t("unitIndependentResult",{correct:count(result.independent_correct),total:count(result.independent_attempts)}),"small-note"));
 const date=typeof result.completed_at==="string"?new Date(result.completed_at):null;if(date&&Number.isFinite(date.getTime()))box.append(node("p",new Intl.DateTimeFormat(locale(),{year:"numeric",month:"short",day:"numeric"}).format(date),"result-date"));
 parent.append(box);
}
function appendUnitResults(w,unit){
 const stats=unitStats(unit.id);if(!stats?.last_guided&&!stats?.last_checkpoint&&!stats?.last_practice)return;
 const section=node("section",undefined,"unit-results");section.append(node("h3",t("savedUnitResults")));
 if(stats.completed)section.append(node("p",t("unitCompleted"),"unit-completion"));
 const rows=node("div",undefined,"unit-result-grid");appendSavedResult(rows,"lastGuided",stats.last_guided);appendSavedResult(rows,"lastCheckpoint",stats.last_checkpoint);
 appendSavedResult(rows,"lastOngoing",stats.last_practice);
 if(stats.first_checkpoint&&stats.last_checkpoint?.session_id!==stats.first_checkpoint.session_id)appendSavedResult(rows,"firstCheckpoint",stats.first_checkpoint);
 section.append(rows,node("p",t("unitResultContext"),"small-note"));w.append(section);
}
function appendPractice(w,id){
 if(!memberLocaleReady()){w.append(node("p",t("languageUnavailable"),"unit-language-note"));return;}
 const section=node("section",undefined,"practice-actions");section.append(node("h3",t("memberPractice")),node("p",t("practiceNote")));
 const actions=node("div",undefined,"actions"),stats=trackStats(id);
 const learn=button(t("practice"),()=>start(id,"learn"),"");const checkpoint=button(t("checkpoint"),()=>start(id,"checkpoint"));
 const review=button(t("review"),()=>start(id,"review"));
 if(stats){learn.disabled=count(stats.available_count)<5;checkpoint.disabled=count(stats.fresh_count)<5;review.disabled=count(stats.due_count)<1}
 actions.append(learn,checkpoint,review);section.append(actions);
 if(stats)section.append(node("p",t("availability",{available:stats.available_count,fresh:stats.fresh_count,due:stats.due_count}),"small-note"));
 section.append(node("p",t("mixedLevelsNote"),"small-note"));w.append(section);
}
async function start(track,mode,unitId=null){
 if(busy)return;
 if(!memberLocaleReady()){status("languageUnavailable");return;}
 const waiting=epoch;try{await api.ready;sessionReady=true;}catch(err){if(waiting===epoch)handleError(err);return}
 if(busy||waiting!==epoch)return;
 const unit=unitId?unitFor(unitId):null;
 if(unitId&&(!unit||unit.trackId!==track))return;
 if(unit&&!unitModeAvailable(unit,mode)){status("unitLanguages");return}
 if(mode==="practice"&&(!unit||!ongoingPracticeAvailable(unit))){status("ongoingUnavailable");return}
 if(!api.hasSession()){selected=track;selectedUnit=unitId;showAccess();status("");$("training-access").scrollIntoView?.({behavior:"instant",block:"center"});return}
 busy=true;const run=++epoch;status("starting");
 try{
  const data=await api.request("start",{track,mode,locale:locale(),request_id:crypto.randomUUID(),...(unitId?{unit_id:unitId}:{})});if(run!==epoch)return;
  if(unitId&&data.session?.unit_id!==unitId)throw new Error("unit_content_unavailable");
  if(mode==="practice"&&(data.session?.mode!==mode||data.session?.track!==track||data.session?.locale!==locale()
   ||!Array.isArray(data.session?.question_ids)||data.session.question_ids.length!==5))throw new Error("practice_content_unavailable");
  session=data.session;try{window.VQGameAudio?.roundStart("training")}catch{}selected=track;selectedUnit=session.unit_id||null;sessionGrades=[];step=count(session.answered_count);busy=false;
  await loadQuestion();
 }catch(err){if(run===epoch){
  busy=false;
  if(mode==="practice"&&err?.message==="practice_content_unavailable"){
   const stale=unitStats(unitId);if(stale)stale.practice_available=false;
   openTrack(track,null,unitId,false);
  }
  handleError(err);
 }}finally{if(run===epoch)busy=false}
}
async function resume(active){
 if(busy)return;
 session=active;try{window.VQGameAudio?.setScene("focus")}catch{}selected=active.track;selectedUnit=active.unit_id||null;sessionGrades=[];step=count(active.answered_count);await loadQuestion();
}
async function loadQuestion(){
 if(!session)return;
 if(step>=session.question_ids.length){await complete();return}
 const run=++epoch;busy=true;question=null;selectedView="question";const w=workspace();w.replaceChildren();w.append(node("p",t("loading")));status("");
 try{
  const data=await api.request("get",{session_id:session.id,question_id:session.question_ids[step]});if(run!==epoch)return;
  session=data.session||session;
  if(data.question?.locale!==locale()||!Array.isArray(data.question?.options)||data.question.options.length!==4)throw new Error("language_content_unavailable");
  question=data;busy=false;renderQuestion();focusWorkspace();
 }catch(err){if(run===epoch){busy=false;handleError(err);if(session)recoverSessionError(err,w)}}finally{if(run===epoch)busy=false}
}
function recovery(w){w.replaceChildren(node("p",t("connectionError")),button(t("reloadSaved"),()=>loadQuestion()));}
function recoverSessionError(err,w){
 if(err?.message==="practice_content_unavailable"&&session?.mode==="practice"&&session.unit_id){
  const track=session.track,unitId=session.unit_id,stale=unitStats(unitId);
  if(stale)stale.practice_available=false;
  openTrack(track,null,unitId,false);status("ongoingUnavailable");return;
 }
 recovery(w);
}
function renderQuestion(){
 if(!question||!session)return;
 const w=workspace(),q=question.question;w.replaceChildren();
 const track=content.getTrack(session.track,locale());heading(w,track.title,t(session.mode==="checkpoint"?"checkpoint":session.mode==="review"?"review":session.mode==="practice"?"ongoingTitle":"practice"));
 const unit=session.unit_id?unitFor(session.unit_id):null;
 if(unit){w.append(node("h3",t("unitLabel",{number:unit.sequence,title:unit.title}),"active-unit-title"));
  w.append(node("p",t("unitRoundRecord",{fresh:count(session.fresh_count),repeat:count(session.repeat_count)}),"round-exposure"));}
 const top=node("div",undefined,"question-top");top.append(node("span",t("questionCount",{current:step+1,total:session.question_ids.length})),node("span",t("untimed")));w.append(top);
 if(session.mode==="practice"&&typeof question.first_exposure==="boolean")w.append(node("p",t(question.first_exposure?"ongoingNewQuestion":"ongoingRepeatQuestion"),"round-exposure"));
 w.append(node("p",q.question,"training-question"));
 const confidence=node("label",undefined,"confidence"),input=node("input");input.type="checkbox";input.id="training-unsure";confidence.append(input,node("span",t("unsure")));w.append(confidence);
 const options=node("div",undefined,"answers");options.id="training-options";
 q.options.forEach((value,i)=>options.append(button(String.fromCharCode(65+i)+". "+value,()=>answer(i,input.checked),"")));w.append(options);
 const hints=node("div",undefined,"hint-ladder");hints.id="training-hints";
 for(const h of question.revealed_hints||[])hints.append(node("p",typeof h==="string"?h:h.hint));w.append(hints);
 if(session.mode!=="checkpoint"&&!question.answer&&question.can_hint!==false&&count(question.hints_used)<3){const b=button(t("hint",{count:count(question.hints_used)+1}),showHint);b.id="training-hint-button";w.append(b)}
 const feedback=node("div",undefined,"feedback");feedback.id="training-feedback";w.append(feedback);
 root.VQQuestionFeedback?.attach(w,{surface:"training",questionRef:q.question_id,locale:locale(),mode:"training-"+session.mode});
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
 }catch(err){if(run===epoch){busy=false;handleError(err);if(session)recoverSessionError(err,workspace())}}
}
async function answer(index,unsure){
 if(busy||!session||!question||question.answer)return;
 setQuestionBusy(true);const run=epoch;
 try{
  const grade=await api.request("answer",{session_id:session.id,question_id:question.question.question_id,selected_index:index,confidence:unsure?"unsure":"sure"});if(run!==epoch)return;
  // An older backend may omit the selection in this response. The submitted
  // index is known for this completed request only; saved reads must supply it.
  const displayGrade=Object.hasOwn(grade,"selected_index")?grade:{...grade,selected_index:index};
  question.answer=displayGrade;session=grade.session||session;sessionGrades.push(grade);busy=false;try{window.VQGameAudio?.answer(grade.is_correct===true,false)}catch{}showGrade(displayGrade);
 }catch(err){if(run===epoch){busy=false;handleError(err);if(session)recoverSessionError(err,workspace())}}
}
function showGrade(grade){
 const selectedIndex=Number.isInteger(grade.selected_index)&&grade.selected_index>=0&&grade.selected_index<4?grade.selected_index:null;
 for(const [i,b] of Array.from($("training-options").children).entries()){
  b.disabled=true;b.classList.remove("correct");b.classList.remove("incorrect");
  b.replaceChildren(node("span",String.fromCharCode(65+i)+". "+question.question.options[i],"answer-text"));
  const labels=node("span",undefined,"answer-labels");
  if(i===selectedIndex)labels.append(node("span",t("yourAnswer"),"answer-label"));
  if(i===grade.correct_index){b.classList.add("correct");labels.append(node("span",t("correctAnswer"),"answer-label"))}
  else if(i===selectedIndex)b.classList.add("incorrect");
  if(labels.children.length)b.append(labels);
 }
 if($("training-hint-button"))$("training-hint-button").hidden=true;
 if($("training-unsure"))$("training-unsure").disabled=true;
 const box=$("training-feedback");box.replaceChildren(node("strong",t(grade.is_correct?"correct":"notQuite")),node("p",grade.explanation));
 box.append(node("p",t(grade.independent?"independentNote":"supportedNote"),"small-note"));
 if(grade.review_due_at){const d=new Date(grade.review_due_at);if(Number.isFinite(d.getTime()))box.append(node("p",t("reviewDate",{date:new Intl.DateTimeFormat(locale(),{month:"short",day:"numeric"}).format(d)}),"small-note"))}
 const next=button(t(step+1<session.question_ids.length?"nextQuestion":"finish"),async()=>{if(busy)return;step++;await loadQuestion()},"");box.append(next);
}
async function complete(){
 const finished=session,grades=sessionGrades.slice(),w=workspace();selectedView="result";session=null;question=null;busy=false;
 w.replaceChildren(node("p",t("checking")));const updated=await refresh();if(selectedView!=="result")return;
 if(!updated){
  w.replaceChildren(node("p",t("savedNote")),node("p",t("connectionError")),button(t("refresh"),async()=>{if(busy)return;session=finished;sessionGrades=grades;await complete()}));focusWorkspace();return;
 }
 w.replaceChildren();heading(w,t("roundComplete"),t("memberPractice"));try{window.VQGameAudio?.roundEnd(true,finished.question_ids.length)}catch{}
 w.append(node("p",t("savedNote")));
 if(grades.length===finished.question_ids.length){
  const summary=node("div",undefined,"learning-summary"),correct=grades.filter(x=>x.is_correct).length,independent=grades.filter(x=>x.independent&&x.is_correct).length;
  summary.append(metric(correct+" / "+grades.length,t("correctTotal")),metric(independent,t("independent")));w.append(summary);
 }
 const unit=finished.unit_id?unitFor(finished.unit_id):null;
 if(unit){
  w.append(node("h3",t("unitLabel",{number:unit.sequence,title:unit.title})));appendUnitResults(w,unit);
  const actions=node("div",undefined,"actions"),stats=unitStats(unit.id);
  if(finished.mode==="learn"){
   const fresh=stats?Math.min(5,count(stats.checkpoint_fresh_count)):null;
   if(fresh!==null)w.append(node("p",t(fresh<5?"unitRepeatRecord":"unitFreshRecord",{fresh,repeat:5-fresh}),"small-note"));
   const checkpoint=button(t(fresh!==null&&fresh<5?"repeatCheckpointFive":"checkpointFive"),()=>start(unit.trackId,"checkpoint",unit.id),"");checkpoint.disabled=!unitModeAvailable(unit,"checkpoint")||!!stats&&count(stats.checkpoint_count)<5;actions.append(checkpoint);
  }
  const next=unitsFor(unit.trackId).find(item=>item.sequence===unit.sequence+1);
  if(finished.mode==="checkpoint"&&next)actions.append(button(t("nextUnit"),()=>openTrack(unit.trackId,null,next.id),""));
  actions.append(button(t("backToUnit"),()=>openTrack(unit.trackId,null,unit.id)));w.append(actions,node("p",t("unitCompletionNote"),"small-note"));
  appendOngoingPractice(w,unit);
 }else w.append(node("p",t("keepLearning"),"muted"),button(t("backToTrack"),()=>openMixedTrack(finished.track)));
 w.append(link(t("timed"),"premium-library.html"));focusWorkspace();
}
async function confirmReset(){
 if(busy)return;
 const waiting=epoch;try{await api.ready;sessionReady=true;}catch(err){if(waiting===epoch)handleError(err);return}
 if(busy||waiting!==epoch)return;
 if(!api.hasSession()){status("");showAccess();return}
 const box=$("training-reset");box.replaceChildren(node("p",t("resetConfirm")));
 const actions=node("div",undefined,"actions");actions.append(button(t("cancel"),()=>box.replaceChildren()),button(t("confirmClear"),async()=>{
  if(busy)return;busy=true;const run=++epoch;
  try{
   await api.request("reset",{confirmation:"RESET_MY_TRAINING"});if(run!==epoch)return;clearPrivate();
   // This completed operation is separate from the following membership read.
   // A free account can clear its records even when overview remains unavailable.
   const notice=node("p",t("cleared"),"reset-success");notice.setAttribute("role","status");box.replaceChildren(notice);
   showAccess();await refresh();
  }
  catch(err){if(run===epoch){busy=false;handleError(err)}}finally{if(run===epoch)busy=false}
 },"secondary danger"));box.append(actions);
}
$("refresh-progress").addEventListener("click",refresh);$("clear-training").addEventListener("click",confirmReset);
renderTracks();showAccess();
void refresh().then(()=>{
 try{const params=new URL(location.href).searchParams,unit=unitFor(params.get("unit")),requested=params.get("track")||unit?.trackId;
  if(!selected&&content.getTrack(requested,locale()))openTrack(requested,null,unit?.trackId===requested?unit.id:null)}catch{}
});
root.addEventListener("pagehide",()=>{api.forget();clearPrivate();$("training-reset").replaceChildren()});
root.addEventListener("pageshow",e=>{if(e.persisted){clearPrivate();void refresh()}});
})(window);
