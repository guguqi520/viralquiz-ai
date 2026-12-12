"""Android-only age guards added to the native copy of shared clients.

The website and iOS keep their existing self-declaration path. No platform
signal is stored, reported or substituted for profile age or entitlement.
"""


def once(source, before, after, label):
    if source.count(before) != 1:
        raise RuntimeError("Native age adaptation anchor changed: " + label)
    return source.replace(before, after, 1)


def account(source):
    source = once(source, ' const selectedAge=$("login-age-band")?.value;',
        ' const manageOnly=window.VQNativeAge?.managementOnly()===true;\n'
        ' const selectedAge=manageOnly?"":$("login-age-band")?.value;', 'OTP age entry')
    source = once(source, ' if(!validAgeBand(selectedAge)){',
        ' if(!manageOnly&&!validAgeBand(selectedAge)){', 'existing account declaration')
    source = once(source, ' loginAgeBand=selectedAge;',
        ' if(window.VQNativeAge?.enabled&&!manageOnly&&!await window.VQNativeAge.accountSignIn())return;\n'
        ' if(isBusy||Date.now()<sendAfter)return;\n loginAgeBand=selectedAge;', 'explicit eligible sign-in')
    source = once(source, '{email,create_user:true}', '{email,create_user:!manageOnly}', 'existing account only OTP')
    source = once(source, ' busy(true);inform("Signing in…","正在登录…");',
        ' if(window.VQNativeAge?.enabled&&!await window.VQNativeAge.accountSignIn())return;\n'
        ' if(isBusy)return;\n'
        ' busy(true);inform("Signing in…","正在登录…");', 'OTP verification age entry')
    # Context contains only membership and billing metadata, never questions.
    before='call("/functions/v1/general-premium-game","POST",{action:"list",...(typeof VQLocale!=="undefined"?{locale:VQLocale.get()}:{})},key)'
    after='call(window.VQNativeAge?.enabled?"/functions/v1/google-play-billing":"/functions/v1/general-premium-game","POST",window.VQNativeAge?.enabled?{action:"context"}:{action:"list",...(typeof VQLocale!=="undefined"?{locale:VQLocale.get()}:{})},key)'
    if source.count(before)!=2:
        raise RuntimeError('Native age adaptation anchor changed: membership context')
    source=source.replace(before,after)
    source=once(source,'  active=r.ok===true;',
        '  active=window.VQNativeAge?.enabled?(r.ok===true&&typeof r.active==="boolean"?r.active:null):r.ok===true;', 'context active')
    source=once(source,'  active=false;\n  if(!token)',
        '  active=window.VQNativeAge?.enabled?null:false;\n  if(!token)', 'unknown membership')
    source=once(source,'function membership(){',
        'function membership(){\n if(window.VQNativeAge?.enabled&&active===null){\n'
        '  $("membership-status").textContent=window.VQLocale?.message("nativeShell.memberUnavailable")||t("Membership check unavailable","暂时无法检查会员状态");\n'
        '  $("membership-note").textContent="";purchaseContext();return;\n }', 'neutral membership copy')
    return source


def player(source):
    source=once(source,' function requireAccount(resume,next=location.href){\n  if(ready())return true;',
        ' function nativePlayGate(resume,options){\n if(!window.VQNativeAge?.enabled)return true;\n'
        ' if(options.ageInteractive===false&&!window.VQNativeAge.allowed()){window.VQNativeAge.show();return false;}\n'
        ' return window.VQNativeAge.require(resume);\n }\n'
        ' function requireAccount(resume,next=location.href,options={}){\n  if(ready())return nativePlayGate(resume,options);', 'ready account age gate')
    source=once(source,'   document.getElementById("player-account-notice")?.remove();resume();',
        '   document.getElementById("player-account-notice")?.remove();\n'
        '   if(nativePlayGate(resume,options))resume();', 'verified account age gate')
    source=once(source,' const queue=[];',
        ' const queue=[];\n function nativeActivityAllowed(){return !window.VQNativeAge?.enabled||window.VQNativeAge.allowed();}\n'
        ' window.addEventListener("vq:native-age-state",()=>{if(!nativeActivityAllowed()){verified=null;resetMeasurement();}});', 'pause measurement')
    source=once(source,' async function request(path,body,key,keepalive=false){',
        ' async function request(path,body,key,keepalive=false){\n'
        '  if(path==="/functions/v1/player-analytics"&&!nativeActivityAllowed()){verified=null;resetMeasurement();throw Error("session_changed");}', 'analytics network fence')
    for before in [' async function flush(keepalive=false){',
                   ' function snapshot(type,completed=false,keepalive=false){',
                   ' function begin(id,surface="home",count=5){',
                   ' function answer(correct=false,timedOut=false){']:
        source=once(source,before,before+'\n  if(!nativeActivityAllowed()){verified=null;resetMeasurement();return;}', 'measurement '+before)
    return source


def training_api(source):
    source=once(source,' if(root.VQNativeSession)await root.VQNativeSession.ready;\n let key=saved()?.token;',
        ' if(root.VQNativeSession)await root.VQNativeSession.ready;\n'
        ' const age=root.VQNativeAge?.enabled&&action!=="reset"?root.VQNativeAge:null;\n'
        ' const ageRevision=age?await age.guard({interactive:!reads.has(action),protectedRead:reads.has(action)}):0;\n let key=saved()?.token;', 'training age prerequisite')
    source=once(source,' const invoke=async()=>{',
        ' const invoke=async()=>{\n  age?.assertCurrent(ageRevision);', 'training before fetch')
    source=once(source,'   if(epoch!==generation||saved()?.token!==key)throw error("session_changed",401);',
        '   if(epoch!==generation||saved()?.token!==key)throw error("session_changed",401);\n   age?.assertCurrent(ageRevision);', 'training stale result')
    return source


def training_ui(source):
    source=once(source,'async function refresh(){',
        'let nativeOverviewPending=false;\nasync function refresh(){', 'initial overview continuation')
    source=once(source,' }catch(err){if(run===epoch)handleError(err);return false}finally{$("refresh-progress").disabled=false}',
        ' }catch(err){if(run===epoch){nativeOverviewPending=err?.nativeAge===true&&!overview&&!session;handleError(err);}return false}finally{$("refresh-progress").disabled=false}', 'blocked overview continuation')
    source=once(source,'function handleError(err){',
        'function handleError(err){\n if(err?.nativeAge){status("");root.VQNativeAge?.show();return;}', 'training age error')
    source=once(source,'function recoverSessionError(err,w){',
        'function recoverSessionError(err,w){\n if(err?.nativeAge){recovery(w);w.firstElementChild.textContent=root.VQNativeAge.message("unavailable");root.VQNativeAge.show();return;}', 'training saved-state recovery')
    source=once(source,'async function resume(active){\n if(busy)return;',
        'async function resume(active){\n if(busy)return;\n if(root.VQNativeAge?.enabled&&!root.VQNativeAge.require(()=>resume(active)))return;', 'explicit training resume')
    source=once(source,'async function loadQuestion(){\n if(!session)return;',
        'async function loadQuestion(){\n if(!session)return;\n'
        ' const beforeAge=epoch;try{if(root.VQNativeAge?.enabled)await root.VQNativeAge.guard();}catch(err){if(beforeAge===epoch)handleError(err);return;}if(beforeAge!==epoch)return;', 'training preserve question before read')
    source=once(source,'async()=>{if(busy)return;step++;await loadQuestion()}',
        'async()=>{if(busy)return;if(root.VQNativeAge?.enabled&&!root.VQNativeAge.require(()=>next.click()))return;step++;await loadQuestion()}', 'training next action')
    # Keep public lesson text available; answering an example is an explicit
    # play action, even though it neither records progress nor sends analytics.
    source=once(source,'  if(checked)return;checked=true;',
        '  if(checked)return;\n'
        '  if(root.VQNativeAge?.enabled&&!root.VQNativeAge.require(()=>options.children[i]?.click()))return;\n'
        '  checked=true;', 'public example action')
    source=once(source,'$("refresh-progress").addEventListener("click",refresh);',
        '$("refresh-progress").addEventListener("click",async()=>{if(!root.VQNativeAge?.enabled||await root.VQNativeAge.ensure({interactive:true}))await refresh();});', 'explicit progress check')
    source=once(source,'renderTracks();showAccess();\nvoid refresh().then(()=>{',
        'root.addEventListener("vq:native-age-state",()=>{if(nativeOverviewPending&&!session&&!busy&&root.VQNativeAge?.allowed()){nativeOverviewPending=false;void refresh();}});\n'
        'renderTracks();showAccess();\nvoid refresh().then(()=>{', 'initial check resumes overview')
    return source


def premium(source):
    source=once(source,'async function start(){', 'async function start(interactiveAge=true){', 'premium bootstrap intent')
    source=once(source,'if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>start(),"premium-library.html?mode="+mode))return;',
        'if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>start(interactiveAge),"premium-library.html?mode="+mode,{ageInteractive:interactiveAge}))return;\n nativeStartPending=false;', 'premium passive bootstrap gate')
    source=once(source,'function stop(){', 'let nativeTickResume=null,nativePendingAnswer=null;\nfunction stop(){', 'premium retained timer')
    source=once(source,'function lock(){', 'function lock(){\n nativePendingAnswer=null;', 'discard obsolete pending grade')
    source=once(source,'async function loadQuestion(){', 'async function loadQuestion(){\n nativePendingAnswer=null;', 'new question discards pending grade')
    source=once(source,' if(answered||working||!roundActive)return;\n const run=generation,questionPosition=position;',
        ' if(answered||working||!roundActive)return;\n if(window.VQNativeAge?.enabled&&!window.VQNativeAge.require(()=>submit(selected_index)))return;\n const run=generation,questionPosition=position;', 'premium answer action')
    source=once(source,' const run=generation,questionPosition=position;\n answered=true;working=true;stop();',
        ' const run=generation,questionPosition=position,answerScope=window.VQNativeSession?.identityScope??null,answerLocale=localeCode(),answerQuestion=ids[position];\n answered=true;working=true;stop();', 'retain original answer binding')
    source=once(source,'  const res=await request("answer",{question_id:ids[position],selected_index});',
        '  const res=await request("answer",{question_id:ids[position],selected_index});\n'
        '  if(window.VQNativeAge?.enabled&&(!window.VQNativeAge.allowed()||answerScope!==(window.VQNativeSession?.identityScope??null)))throw window.VQNativeAge.error();', 'answer presentation fence')
    source=once(source,'  if(advanced||working||!roundActive)return;advanced=true;next.disabled=true;',
        '  if(advanced||working||!roundActive)return;\n if(window.VQNativeAge?.enabled&&!window.VQNativeAge.require(()=>next.click()))return;\n advanced=true;next.disabled=true;', 'premium next action')
    source=once(source,'const tick=()=>{if(run!==generation||answered)return;timer.textContent=',
        'const tick=()=>{if(run!==generation||answered)return;if(window.VQNativeAge?.enabled&&!window.VQNativeAge.allowed()){stop();window.VQNativeAge.show();return;}timer.textContent=', 'premium timeout pause')
    source=once(source,'  if(mode==="challenge"){\n   tick();clock=setInterval(tick,1000);',
        '  nativeTickResume=()=>{if(run===generation&&roundActive&&!answered&&!working&&mode==="challenge"&&clock===null)clock=setInterval(tick,1000);};\n'
        '  if(mode==="challenge"){\n   tick();if(!window.VQNativeAge?.enabled||window.VQNativeAge.allowed())clock=setInterval(tick,1000);', 'premium resume remaining seconds')
    source=once(source,'async function request(action,other={}){',
        'async function request(action,other={}){\n'
        ' const age=window.VQNativeAge?.enabled?window.VQNativeAge:null;\n'
        ' const ageRevision=age?await age.guard({interactive:action==="answer"}):0;', 'premium content gate')
    source=once(source,'  const invoke=async(jwt)=>{',
        '  const invoke=async(jwt)=>{\n   age?.assertCurrent(ageRevision);', 'premium request fence')
    source=once(source,'   return {r,data:await r.json().catch(()=>null)};',
        '   const data=await r.json().catch(()=>null);age?.assertCurrent(ageRevision);\n   return {r,data};', 'premium response fence')
    # Premium answer is a stateless grade lookup, unlike training's persisted
    # answer action. Preserve the selected choice and require an explicit,
    # same-choice recheck; never treat a discarded reply as an unchosen question.
    source=once(source,'async function submit(selected_index){', '''function nativePauseAnswer(saved){
 nativePendingAnswer=saved;answered=true;working=false;stop();
 el("question").querySelectorAll("button").forEach(b=>b.disabled=true);
 el("feedback").replaceChildren(node("p",window.VQNativeAge.message("answerPaused")),
  button(window.VQNativeAge.message("retryAnswer"),()=>nativeRetryAnswer(saved)));
 window.VQNativeAge.show();
}
function nativeRetryAnswer(saved){
 if(nativePendingAnswer!==saved||working)return;
 if(saved.run!==generation||saved.position!==position||saved.question!==ids[position]||!roundActive||
  saved.scope!==(window.VQNativeSession?.identityScope??null)||saved.locale!==localeCode()){
  lock();el("message").textContent=window.VQNativeAge.message("answerSessionChanged");return;
 }
 if(!window.VQNativeAge.require(()=>nativeRetryAnswer(saved)))return;
 nativePendingAnswer=null;answered=false;void submit(saved.selected);
}
async function submit(selected_index){''', 'explicit same-choice recovery')
    source=once(source,'}catch(error){if(run!==generation)return;lock();contentError(error,"Unable to verify your answer.',
        '}catch(error){if(run!==generation)return;if(error?.nativeAge){nativePauseAnswer({run,position:questionPosition,question:answerQuestion,selected:selected_index,scope:answerScope,locale:answerLocale});return;}lock();contentError(error,"Unable to verify your answer.', 'keep answer locked after age loss')
    before='if(run!==generation)return;lock();contentError(error,'
    if source.count(before)!=2:
        raise RuntimeError('Native age adaptation anchor changed: premium error paths')
    source=source.replace(before,'if(run!==generation)return;if(error?.nativeAge){working=false;answered=false;stop();el("question").querySelectorAll("button").forEach(b=>b.disabled=false);window.VQNativeAge.show();return;}lock();contentError(error,')
    source=once(source,'paintLanguage();start();window.addEventListener("pagehide",stop);',
        'let nativeStartPending=window.VQNativeAge?.enabled===true;\n'
        'async function nativePrime(){\n'
        ' try{if(window.VQNativeSession)await window.VQNativeSession.ready;if(suspended)return;\n'
        '  if(!token()){void start(false);return;}await window.VQNativeAge.guard({protectedRead:true});\n'
        ' }catch{if(!suspended)window.VQNativeAge.show();}\n }\n'
        'window.addEventListener("vq:native-age-state",()=>{if(!window.VQNativeAge?.enabled)return;if(!window.VQNativeAge.allowed())stop();else if(nativeStartPending)void start(false);else if(roundActive&&!currentQuestion&&!working&&!answered)void loadQuestion();else nativeTickResume?.();});\n'
        'paintLanguage();if(nativeStartPending)void nativePrime();else start();window.addEventListener("pagehide",stop);', 'premium passive initial check')
    source=once(source,'if(event.persisted){suspended=false;lock();start();}',
        'if(event.persisted){suspended=false;lock();if(window.VQNativeAge?.enabled){nativeStartPending=true;void nativePrime();}else start();}', 'premium cached navigation')
    return source
