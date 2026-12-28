/* Account gate and first-party aggregate gameplay measurement.
 * Free content remains public static content; this gate governs the normal UI.
 * Premium access is independently authorized by the Premium server.
 * Payloads contain category/counters only: never emails, answers or question IDs.
 */
(()=>{"use strict";
 const API="https://trfnodkchvztuomvvtkm.supabase.co";
 const PUB="sb_publishable_y7LQ7UOlEN2Iwi_PD_7stg_julwZr0i";
 const SESSION="viralquiz_auth_tab_session";
 const CATEGORIES=new Set(["logic","trivia","visual","featured","ai","daily","random","personality","memory","reflex","speed","couple","video","fortune","premium"]);
 const PLAY_IDS=new Set([...CATEGORIES,"twists","midnight","holiday","aidaily","daily-adaptive","visual-arcade","fortune-doors","fortune-luck","puzzle-rules","puzzle-balance","puzzle-repair","puzzle-foxtrail","puzzle-parcels","puzzle-oddcoin","puzzle-odds"]);
 let verified=null,checking=null,renewing=null,gatePending=false,round=null,sending=false,accountId=null;
 const queue=[];
 function resetMeasurement(identity=null){
  round?.clock.stop();round=null;queue.length=0;accountId=identity;
 }
 const text=(en,zh)=>{if(typeof VQLocale!=="undefined")return VQLocale.t(en,zh);try{return localStorage.getItem("vq2lang")==="1"?zh:en}catch{return en}};
 const nativeSession=()=>typeof VQNativeSession!=="undefined"?VQNativeSession:null;
 function saved(){if(nativeSession())return nativeSession().read();try{const value=JSON.parse(sessionStorage.getItem(SESSION)||"null");return value&&typeof value.token==="string"&&typeof value.refresh==="string"?value:null}catch{return null}}
 async function clearIf(previous){
  const current=saved();
  if(current?.token===previous?.token&&current?.refresh===previous?.refresh){if(nativeSession())await nativeSession().clearIf(previous);else sessionStorage.removeItem(SESSION);verified=null;}
 }
 async function request(path,body,key,keepalive=false){
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),12000);
  try{
   const response=await fetch(API+path,{
    method:body===null?"GET":"POST",cache:"no-store",credentials:"omit",redirect:"error",
    referrerPolicy:"no-referrer",signal:control.signal,keepalive,
    headers:{apikey:PUB,"Content-Type":"application/json",...(key?{Authorization:"Bearer "+key}:{})},
    ...(body===null?{}:{body:JSON.stringify(body)}),
   });
   const data=await response.json().catch(()=>null);
   if(!response.ok){const error=Error("account_request_failed");error.status=response.status;throw error;}
   return data;
  }finally{clearTimeout(timer)}
 }
 async function renew(){
  if(nativeSession()){const key=await nativeSession().refresh(saved());verified=null;return key;}
  if(renewing)return renewing;
  renewing=(async()=>{
   const previous=saved();
   if(!previous){const error=Error("login_required");error.status=401;throw error;}
   let data;
   try{data=await request("/auth/v1/token?grant_type=refresh_token",{refresh_token:previous.refresh});}
   catch(error){if([400,401,403].includes(error.status))await clearIf(previous);throw error;}
   if(typeof data?.access_token!=="string"||typeof data?.refresh_token!=="string")throw Error("invalid_session");
   if(saved()?.token!==previous.token||saved()?.refresh!==previous.refresh)throw Error("session_changed");
   sessionStorage.setItem(SESSION,JSON.stringify({token:data.access_token,refresh:data.refresh_token}));
   verified=null;
   return data.access_token;
  })();
  try{return await renewing}finally{renewing=null}
 }
 function ready(){return verified&&saved()?.token===verified.token&&Date.now()-verified.checked<120000;}
 async function ensure(){
  if(nativeSession())await nativeSession().ready;
  if(ready())return true;
  if(checking)return checking;
  checking=(async()=>{
   const previous=saved();if(!previous)return false;
   let key=previous.token,user,currentSession=previous;
   try{user=await request("/auth/v1/user",null,key);}
   catch(error){
    if(error.status!==401)throw error;
    if(saved()?.token!==previous.token||saved()?.refresh!==previous.refresh)return false;
    try{key=await renew();currentSession=saved();user=await request("/auth/v1/user",null,key);}
    catch(next){if(next.message!=="session_changed"&&[400,401,403].includes(next.status)){await clearIf(currentSession);return false;}throw next;}
   }
   if(saved()?.token!==key)return false;
   if(typeof user?.id!=="string"||!user.id||typeof user?.email!=="string"||!user.email_confirmed_at){await clearIf(currentSession);return false;}
   if(accountId!==user.id)resetMeasurement(user.id);
   verified={token:key,checked:Date.now(),userId:user.id};return true;
  })();
  try{return await checking}finally{checking=null}
 }
 function continuation(value){
  if(typeof value!=="string"||value.length>1800)return null;
  try{
   const url=new URL(value,location.origin+"/");
   if(url.origin!==location.origin||url.username||url.password)return null;
   const name=url.pathname==="/"?"index.html":url.pathname.slice(1);
    if(!["index.html","free-library.html","premium-library.html","premium-curriculum.html","player-insights.html","admin.html","account-deletion.html","daily-journey.html"].includes(name))return null;
   const next=new URLSearchParams();
   if(name==="index.html"){
    const id=url.searchParams.get("quiz");if(PLAY_IDS.has(id))next.set("quiz",id);
    if(id==="twists"){
     const level=url.searchParams.get("level"),tier=url.searchParams.get("tier");
     if(["free","premium"].includes(tier))next.set("tier",tier);
     if(["rotate","spot","route","mirror","dots","coffee","fish","cards","bell","film"].includes(level))next.set("level",level);
    }
    if(id==="midnight"){
     for(const [key,pattern] of [["file",/^(detective|ghost|horror|twist|escape)$/],["pack",/^([1-9]|1[0-9]|20)$/],["tier",/^(free|premium)$/],["clock",/^1$/],["stories",/^(en|zh|zh-CN|zh-TW|es|pt-BR|de|fr|ja|ko|id)$/],["edition",/^(story|classic)$/]]){
      const value=url.searchParams.get(key);if(value&&pattern.test(value))next.set(key,value);
     }
    }
    for(const [key,pattern] of [["seed",/^\d{1,10}$/],["round",/^\d{1,6}(,\d{1,6}){4}$/],["q",/^\d{1,5}$/]]){
     const value=url.searchParams.get(key);if(value&&pattern.test(value))next.set(key,value);
    }
    if(url.searchParams.get("play")==="1")next.set("play","1");
   }else if(name==="free-library.html"){
    const category=url.searchParams.get("category"),size=url.searchParams.get("size");
    if(["logic","trivia","visual","featured","ai","mixed"].includes(category))next.set("category",category);
    if(["5","10","20"].includes(size))next.set("size",size);
    if(category==="featured"&&url.searchParams.get("set")==="second-look")next.set("set","second-look");
   }
   if(name==="premium-library.html"){
    const mode=url.searchParams.get("mode");if(["learn","challenge"].includes(mode))next.set("mode",mode);
   }
   if(name==="premium-curriculum.html"){
    const track=url.searchParams.get("track");if(["logic","numbers","patterns","probability","planning","words"].includes(track))next.set("track",track);
    const unit=url.searchParams.get("unit"),unitTracks={
     "logic-ordering":"logic","logic-exclusion":"logic","logic-case-table":"logic",
     "numbers-decomposition":"numbers","numbers-compensation":"numbers","numbers-cycles":"numbers",
     "patterns-differences":"patterns","patterns-interleaving":"patterns","patterns-rule-check":"patterns",
     "probability-counting":"probability","probability-complement":"probability","probability-two-draws":"probability",
     "planning-routes":"planning","planning-states":"planning","planning-scheduling":"planning",
     "words-relations":"words","words-quantifiers":"words","words-conditionals":"words"
    };
    if(Object.hasOwn(unitTracks,unit)&&(!next.has("track")||next.get("track")===unitTracks[unit])){
     next.set("track",unitTracks[unit]);next.set("unit",unit);
    }
   }
   const selectedLocale=url.searchParams.get("lang");
   if(["system","en","zh-CN","es","pt-BR","ja","de","fr","zh-TW","id","ko"].includes(selectedLocale))next.set("lang",selectedLocale);
   return name+(next.size?"?"+next:"");
  }catch{return null}
 }
 function route(id,seed){
  const current=new URL(location.href);
  if(current.searchParams.get("quiz")===id)return continuation(current.href)||"index.html";
  const query=new URLSearchParams({quiz:id});
  if(Number.isInteger(seed)&&seed>=0)query.set("seed",String(seed));
  return continuation("index.html?"+query)||"index.html";
 }
 function accountLink(next){
  const destination=continuation(next)||"index.html";
  if(typeof VQLocale!=="undefined"){
   const localizedNext=VQLocale.withLocale(destination);
   return VQLocale.withLocale("member-login.html?next="+encodeURIComponent(localizedNext));
  }
  return "member-login.html?next="+encodeURIComponent(destination);
 }
 function notice(failed=false){
  let banner=document.getElementById("player-account-notice");
  if(!banner){banner=document.createElement("section");banner.id="player-account-notice";banner.className="panel";banner.setAttribute("role","status");(document.querySelector("main")||document.body).prepend(banner);}
  banner.replaceChildren();
  const p=document.createElement("p");
  p.textContent=failed?text("We could not check your sign-in. Check your connection and try your game again.","暂时无法核实登录状态。请检查网络后重新点击挑战。"):text("Checking your sign-in…","正在核实登录状态…");
  banner.append(p);
 }
 function requireAccount(resume,next=location.href){
  if(ready())return true;
  if(gatePending)return false;
  gatePending=true;notice();
  ensure().then(ok=>{
   gatePending=false;
   if(!ok){location.assign(accountLink(next));return;}
   document.getElementById("player-account-notice")?.remove();resume();
  }).catch(()=>{gatePending=false;notice(true)});
  return false;
 }
 function category(id){
  if(id==="mixed")return "random";
  if(["aidaily","daily-adaptive","daily-published-ai-picks"].includes(id))return "daily";
  if(id==="visual-arcade")return "visual";
  if(id?.startsWith("fortune-"))return "fortune";
  return CATEGORIES.has(id)?id:null;
 }
 async function authenticated(body,keepalive=false,ownerId){
  if(!await ensure()||verified?.userId!==ownerId)throw Error("session_changed");
  let key=verified.token;
  if(saved()?.token!==key)throw Error("session_changed");
  try{return await request("/functions/v1/player-analytics",body,key,keepalive)}
  catch(error){
   // Analytics writes have monotonic per-round sequences; exact retries deduplicate.
   if(error.status!==401||keepalive)throw error;
   if(saved()?.token!==key||verified?.userId!==ownerId)throw Error("session_changed");
   key=await renew();
   if(!await ensure()||verified?.userId!==ownerId||saved()?.token!==key)throw Error("session_changed");
   return request("/functions/v1/player-analytics",body,key);
  }
 }
 async function flush(keepalive=false){
  if(sending||!queue.length||!saved())return;
  sending=true;const ownerId=queue[0].ownerId,batch=queue.slice(0,5).filter(item=>item.ownerId===ownerId);
  const removeBatch=()=>{for(const item of batch){const index=queue.indexOf(item);if(index>=0)queue.splice(index,1);}};
  try{
   const data=await authenticated({action:"event_batch",events:batch.map(item=>item.event)},keepalive,ownerId);
   if(data?.ok===true)removeBatch();
  }catch(error){if(error.message==="session_changed")removeBatch();/* Reporting never interrupts play. */}
  finally{sending=false;}
  if(queue.length&&queue[0]!==batch[0]&&!keepalive)void flush();
 }
 function snapshot(type,completed=false,keepalive=false){
  if(!round)return;
  const event={type,round_id:round.id,sequence:round.sequence++,category:round.category,surface:round.surface,
   active_seconds:Math.min(7200,round.clock.seconds()),answered_count:round.answered,
   correct_count:round.correct,timeouts_count:round.timeouts};
  if(type==="start")event.question_count=round.count;
  if(type==="finish")event.completed=completed;
  // Bounded memory, no durable event queue or browsing-history storage.
  if(queue.length>=50){const removable=queue.findIndex(item=>item.event.type==="progress");if(removable>=0)queue.splice(removable,1);else return;}
  queue.push({ownerId:round.ownerId,event});void flush(keepalive);
 }
 function gameEvent(type,completed=false){
  if(!round||typeof window.dispatchEvent!=="function"||typeof CustomEvent!=="function")return;
  window.dispatchEvent(new CustomEvent("vq:game-state",{detail:{type,id:round.id,surface:round.surface,
   completed:completed===true,perfect:completed===true&&round.answered===round.count&&round.correct===round.count}}));
 }
 function begin(id,surface="home",count=5){
  const key=category(id);
  if(!key||!saved()||!accountId||!["home","free_library","premium_library"].includes(surface)||!window.VQPlayerClock)return;
  end(false);
  round={id:crypto.randomUUID(),ownerId:accountId,sequence:0,category:key,surface,count:Math.max(1,Math.min(1000,Number.isInteger(count)?count:5)),answered:0,correct:0,timeouts:0,clock:window.VQPlayerClock.create()};
  round.clock.visibility(document.visibilityState!=="hidden");
  round.clock.focus(typeof document.hasFocus!=="function"||document.hasFocus());
  round.clock.start();snapshot("start");gameEvent("start");
  try{window.VQGameAudio?.roundStart(key)}catch{}
 }
 function answer(correct=false,timedOut=false){
  if(!round||round.answered>=round.count)return;
  if(!timedOut)round.clock.input();round.answered++;
  if(!["personality","couple","fortune"].includes(round.category)){
   if(correct===true&&!timedOut)round.correct++;
   if(timedOut===true)round.timeouts++;
  }
  try{window.VQGameAudio?.answer(correct===true,timedOut===true,["personality","couple","fortune"].includes(round.category))}catch{}
  // Aggregate counts are sent by the 15-second heartbeat or final result.
  // Answer-by-answer requests would spend the account's rate-limit budget.
 }
 function end(completed=false,keepalive=false){if(!round)return;round.clock.stop();snapshot("finish",completed===true,keepalive);gameEvent("finish",completed);try{window.VQGameAudio?.roundEnd(completed===true,round.count)}catch{}round=null;}
 function tick(){if(round)snapshot("progress");else if(queue.length)void flush();}
 document.addEventListener("visibilitychange",()=>{
  round?.clock.visibility(document.visibilityState!=="hidden");
  if(document.visibilityState==="hidden"&&round)snapshot("progress",false,true);
 });
 for(const event of ["pointerdown","keydown","touchstart","scroll"])
  document.addEventListener(event,()=>round?.clock.input(),{passive:true});
 window.addEventListener("blur",()=>round?.clock.focus(false));
 window.addEventListener("focus",()=>round?.clock.focus(true));
 window.addEventListener("pagehide",()=>{end(false,true);void flush(true)});
 window.addEventListener("pageshow",event=>{
  if(!event.persisted)return;
  verified=null;
  void ensure().then(ok=>{if(!ok)resetMeasurement();else void flush();}).catch(()=>{});
 });
 setInterval(tick,15000);
 // Read a single case or check a choice. No credentials leave this client.
 async function midnightCase(id,choice,owner){
  if(!owner||!await ensure()||verified?.userId!==owner)throw Error("session_changed");
  const revision=window.VQNativeAge?.revision?.();
  if(window.VQNativeAge?.enabled)window.VQNativeAge.assertCurrent(revision);
  const key=verified.token;
  const result=await request("/functions/v1/midnight-case",{id,choice},key);
  if(saved()?.token!==key||verified?.userId!==owner)throw Error("session_changed");
  if(window.VQNativeAge?.enabled)window.VQNativeAge.assertCurrent(revision);
  return result;
 }
 async function twistRound(id,owner,index=0){
  if(!owner||!await ensure()||verified?.userId!==owner)throw Error("session_changed");
  const revision=window.VQNativeAge?.revision?.();
  if(window.VQNativeAge?.enabled)window.VQNativeAge.assertCurrent(revision);
  const key=verified.token;
  const result=await request("/rest/v1/rpc/vq_twist_round_v2",{p_game:id,p_index:index},key);
  if(saved()?.token!==key||verified?.userId!==owner)throw Error("session_changed");
  if(window.VQNativeAge?.enabled)window.VQNativeAge.assertCurrent(revision);
  return result;
 }
 window.VQPlayer=Object.freeze({midnightCase,twistRound,require:requireAccount,ensure,continuation,route,accountLink,begin,answer,end,
  get identityScope(){return verified&&saved()?.token===verified.token?verified.userId:null;},
  forget(){verified=null;resetMeasurement();},
 });
})();
