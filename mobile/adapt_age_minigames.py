"""Fence mini-game actions in prepared native copies; never edit website sources.

The adapters are inert unless the Android age controller is enabled. User
actions may request a check. Timers/media callbacks only pause or return.
"""
from pathlib import Path


def once(source, before, after, label):
    if source.count(before) != 1:
        raise RuntimeError("Native mini-game age anchor changed: " + label)
    return source.replace(before, after, 1)


EXTRA_CLOCK = r'''
// Android-only suspension keeps the current pattern, target and level.
let nativeExtraEpoch=0,nativeExtraTask=null,nativeExtraMonitor=null;
let nativeExtraPausedAt=null,nativeExtraPauseTotal=0;
function nativeExtraAllowed(){return !window.VQNativeAge?.enabled||window.VQNativeAge.allowed();}
function nativeExtraNow(){
 const now=performance.now();
 if(!window.VQNativeAge?.enabled)return now;
 if(!nativeExtraAllowed()){
  if(nativeExtraPausedAt===null){nativeExtraPausedAt=now;window.VQNativeAge.show?.();}
  return nativeExtraPausedAt-nativeExtraPauseTotal;
 }
 if(nativeExtraPausedAt!==null){nativeExtraPauseTotal+=Math.max(0,now-nativeExtraPausedAt);nativeExtraPausedAt=null;}
 return now-nativeExtraPauseTotal;
}
function nativeExtraCancel(){
 nativeExtraEpoch++;
 if(nativeExtraTask)clearTimeout(nativeExtraTask.id);
 nativeExtraTask=null;
 if(nativeExtraMonitor!==null)clearInterval(nativeExtraMonitor);
 nativeExtraMonitor=null;
}
function nativeExtraClockStart(){
 nativeExtraCancel();nativeExtraPausedAt=null;nativeExtraPauseTotal=0;
 if(window.VQNativeAge?.enabled)nativeExtraMonitor=setInterval(()=>{
  if(mode!=='extra'||phase==='ready'||phase==='done'){nativeExtraCancel();return;}
  nativeExtraNow();
 },100);
}
function nativeExtraAction(resume){
 if(nativeExtraAllowed())return true;
 nativeExtraNow();
 const epoch=nativeExtraEpoch,game=active,step=phase,round=sequence,view=app.lastElementChild;
 window.VQNativeAge.require(()=>{
  if(epoch===nativeExtraEpoch&&mode==='extra'&&active===game&&phase===step&&sequence===round&&
     (!view||view===app.lastElementChild))resume();
 });
 return false;
}
function nativeExtraDelay(callback,delay){
 if(!window.VQNativeAge?.enabled)return setTimeout(callback,delay);
 const task={epoch:nativeExtraEpoch,game:active,step:phase,deadline:nativeExtraNow()+delay,id:null};
 nativeExtraTask=task;
 function tick(){
  if(nativeExtraTask!==task||task.epoch!==nativeExtraEpoch)return;
  if(mode!=='extra'||active!==task.game||phase!==task.step){nativeExtraCancel();return;}
  const now=nativeExtraNow();
  const allowed=nativeExtraAllowed();
  if(allowed&&now>=task.deadline){nativeExtraTask=null;callback();return;}
  task.id=setTimeout(tick,allowed?Math.min(100,Math.max(1,task.deadline-now)):100);timer=task.id;
 }
 task.id=setTimeout(tick,Math.min(100,delay));return task.id;
}
window.addEventListener('vq:native-age-state',()=>{if(mode==='extra')nativeExtraNow();});
window.addEventListener('pagehide',()=>{
 if(mode==='extra'&&window.VQNativeAge?.enabled&&nativeExtraPausedAt===null)nativeExtraPausedAt=performance.now();
});
'''


def extra(source):
    if "function nativeExtraAllowed(){" in source:
        raise RuntimeError("Native mini-game age adaptation already applied")
    source = once(source, "function extraTiles(){", EXTRA_CLOCK + "\nfunction extraTiles(){", "extra clock")
    source = once(source, "function extraHome(id){", "function extraHome(id){nativeExtraCancel();", "extra preview reset")
    source = once(source, "function extraStart(){",
                  "function extraStart(){if(!nativeExtraAction(()=>extraStart()))return;nativeExtraClockStart();", "extra start")
    start = source.index("function extraStart(){")
    end = source.index("async function shareExtra()", start)
    body = source[start:end]
    if body.count("timer=setTimeout(") != 3:
        raise RuntimeError("Native mini-game age anchor changed: three extra timers")
    body = body.replace("timer=setTimeout(", "timer=nativeExtraDelay(")
    body = body.replace("performance.now()", "nativeExtraNow()")
    body = once(body, "function react(){",
                "function react(){if(!['wait','go'].includes(phase))return;if(!nativeExtraAction(()=>react()))return;", "reflex action")
    body = once(body, "function memoryPick(i){if(phase!=='input')return;",
                "function memoryPick(i){if(phase!=='input')return;if(!nativeExtraAction(()=>memoryPick(i)))return;", "memory action")
    body = once(body, "function speedPick(i){if(phase!=='go')return;",
                "function speedPick(i){if(phase!=='go')return;if(!nativeExtraAction(()=>speedPick(i)))return;", "speed action")
    body = once(body, "function extraResult(value){",
                "function extraResult(value){if(!nativeExtraAllowed()){nativeExtraNow();return;}nativeExtraCancel();", "extra automatic result")
    return source[:start] + body + source[end:]


def fortune(source):
    helper = r'''
function nativeFortuneAction(resume){
 const age=root.VQNativeAge;if(!age?.enabled||age.allowed())return true;
 const round=questions,at=step,pick=chosen,scene=mode,view=app.lastElementChild;
 age.require(()=>{if(questions===round&&step===at&&chosen===pick&&mode===scene&&(!view||view===app.lastElementChild))resume();});
 return false;
}
'''
    source = once(source, "function start(mode){", helper + "\nfunction start(mode){\n if(!nativeFortuneAction(()=>start(mode)))return;", "fortune start")
    source = once(source, " const q=questions[step];if(!q)return;",
                  " const q=questions[step];if(!q)return;\n if(!nativeFortuneAction(()=>choose(index)))return;", "fortune choose")
    return once(source, " if(finished||chosen===-1)return;",
                " if(finished||chosen===-1)return;\n if(!nativeFortuneAction(()=>next()))return;", "fortune next/result")


def relationship(source):
    helper = r'''
function nativeCoupleAction(resume){
 const age=window.VQNativeAge;if(!age?.enabled||age.allowed())return true;
 const round=coupleRound,step=coupleStep,phase=couplePhase,scene=mode,view=app.lastElementChild;
 age.require(()=>{if(coupleRound===round&&coupleStep===step&&couplePhase===phase&&mode===scene&&(!view||view===app.lastElementChild))resume();});
 return false;
}
function nativeCoupleReady(){
 if(!['intro','handoff'].includes(couplePhase)||!nativeCoupleAction(()=>nativeCoupleReady()))return;
 couplePhase=couplePhase==='intro'?'a':'b';coupleStep=0;coupleRender();
}
'''
    source = once(source, "function coupleStart(){", helper + "\nfunction coupleStart(){if(!nativeCoupleAction(()=>coupleStart()))return;", "couple start")
    source = once(source, "couplePhase='${first?'a':'b'}';coupleStep=0;coupleRender()",
                  "nativeCoupleReady()", "couple ready assignment")
    return once(source, "function couplePick(i){if(!['a','b'].includes(couplePhase))return;",
                "function couplePick(i){if(!['a','b'].includes(couplePhase))return;if(!nativeCoupleAction(()=>couplePick(i)))return;", "couple answer")


def arcade(source):
    helper = r'''
function nativeArcadeAllowed(){return !root.VQNativeAge?.enabled||root.VQNativeAge.allowed();}
function nativeArcadeAction(resume){
 if(nativeArcadeAllowed())return true;
 const round=current,at=index,pick=selected,scene=mode,view=app.lastElementChild;
 root.VQNativeAge.require(()=>{if(current===round&&index===at&&selected===pick&&mode===scene&&(!view||view===app.lastElementChild))resume();});
 return false;
}
'''
    source = once(source, "function start(){", helper + "\nfunction start(){\n if(!nativeArcadeAction(()=>start()))return;", "arcade start")
    source = once(source, "function choose(i){", "function choose(i){\n if(!nativeArcadeAction(()=>choose(i)))return;", "arcade choose")
    source = once(source, "function expire(){", "function expire(){\n if(!nativeArcadeAllowed())return;", "arcade automatic expiry")
    return once(source, "function advance(){", "function advance(){\n if(!nativeArcadeAction(()=>advance()))return;", "arcade advance/result")


VIDEO_HELPERS = r'''
function nativeVideoAllowed(){return !window.VQNativeAge?.enabled||window.VQNativeAge.allowed();}
function nativeVideoAction(resume){
 if(nativeVideoAllowed())return true;
 const clip=clipIndex,answer=clipAnswer,scene=mode,view=app.lastElementChild;
 window.VQNativeAge.require(()=>{if(clipIndex===clip&&clipAnswer===answer&&mode===scene&&(!view||view===app.lastElementChild))resume();});
 return false;
}
function nativeVideoPause(){
 if(nativeVideoAllowed())return false;
 document.getElementById('clip')?.pause();stopVoice();return true;
}
function nativeVideoPlay(){
 if(!nativeVideoAction(()=>nativeVideoPlay()))return;
 document.getElementById('clip')?.play()?.catch(()=>{});
}
function nativeVideoReady(){
 if(!nativeVideoAction(()=>nativeVideoReady()))return;
 clipReady=true;videoQuestion();
}
function nativeVideoPick(i){
 if(clipAnswer>=0||!Number.isInteger(i)||!clips[clipIndex]?.a[i]||!nativeVideoAction(()=>nativeVideoPick(i)))return;
 clipAnswer=i;videoQuestion();
}
window.addEventListener('vq:native-age-state',()=>{if(mode==='video')nativeVideoPause();});
window.addEventListener('pagehide',()=>{document.getElementById('clip')?.pause();stopVoice();});
'''


def video(source):
    source = once(source, "function videoOpen(i){", VIDEO_HELPERS + "\nfunction videoOpen(i){if(!nativeVideoAction(()=>videoOpen(i)))return;", "video entry")
    source = once(source, "function reelMove(delta){", "function reelMove(delta){if(!nativeVideoAction(()=>reelMove(delta)))return;", "video navigation")
    source = once(source, "clipReady=true;videoQuestion()\">", "nativeVideoReady()\">", "video ready inline")
    source = once(source, "clipAnswer=${i};videoQuestion()", "nativeVideoPick(${i})", "video answer inline")
    source = once(source, "v.onplay=()=>{if(v.currentTime<.5)narrateClip()};",
                  "v.addEventListener('timeupdate',nativeVideoPause);v.onplay=()=>{if(nativeVideoPause()){window.VQNativeAge?.show();return;}if(v.currentTime<.5)narrateClip(true)};", "video automatic play")
    source = once(source, "v.onended=()=>{stopVoice();clipReady=true;",
                  "v.onended=()=>{stopVoice();if(!nativeVideoAllowed())return;clipReady=true;", "video automatic completion")
    source = once(source, "function videoQuestion(){if(clipAnswer>=0&&!clipTracked){",
                  "function videoQuestion(){if(!nativeVideoAllowed()&&!clipReady&&!clipTracked)return;if(clipAnswer>=0&&!clipTracked){if(!nativeVideoAllowed())return;", "video result fence")
    return once(source, "${voicePanel()}<button onclick=\"nativeVideoReady()\">",
                "${voicePanel()}${window.VQNativeAge?.enabled?`<button onclick=\"nativeVideoPlay()\">${t('Play video','播放视频')}</button>`:''}<button onclick=\"nativeVideoReady()\">", "video explicit play control")


VOICE_HELPERS = r'''
let nativeVoiceTimer=null,nativeVoiceEpoch=0,nativeVoiceIntent=0;
function nativeVoiceAllowed(){return !window.VQNativeAge?.enabled||window.VQNativeAge.allowed();}
// Passive checking events stop playback without cancelling an explicit Listen.
function nativeVoiceCancel(){nativeVoiceIntent++;stopVoice();}
function nativeVoiceWatch(epoch){
 if(!window.VQNativeAge?.enabled)return;
 if(nativeVoiceTimer!==null)clearInterval(nativeVoiceTimer);
 nativeVoiceTimer=setInterval(()=>{
  if(epoch!==nativeVoiceEpoch)return;
  if(mode!=='video'||!nativeVoiceAllowed())stopVoice();
 },100);
}
function nativeVoiceEnded(epoch){
 if(epoch!==nativeVoiceEpoch)return;
 if(nativeVoiceTimer!==null)clearInterval(nativeVoiceTimer);nativeVoiceTimer=null;
}
window.addEventListener('vq:native-age-state',()=>{if(!nativeVoiceAllowed())stopVoice();});
window.addEventListener('pagehide',()=>nativeVoiceCancel());
'''


def voice(source):
    source = once(source, "function stopVoice(){", VOICE_HELPERS + "\nfunction stopVoice(){nativeVoiceEpoch++;if(nativeVoiceTimer!==null)clearInterval(nativeVoiceTimer);nativeVoiceTimer=null;", "voice stop")
    source = once(source, "if(!voiceEnabled)stopVoice()\">", "if(!voiceEnabled)nativeVoiceCancel()\">", "voice disabled by user")
    source = once(source, "voiceName=this.value;stopVoice()\">", "voiceName=this.value;nativeVoiceCancel()\">", "voice changed by user")
    source = once(source, 'onclick="stopVoice()">', 'onclick="nativeVoiceCancel()">', "voice cancelled by user")
    source = once(source, "function narrateClip(){",
                  "function narrateClip(automatic=false){if(!automatic)nativeVoiceIntent++;if(!nativeVoiceAllowed()){stopVoice();if(!automatic){const intent=nativeVoiceIntent,clip=clipIndex,scene=mode;window.VQNativeAge.require(()=>{if(intent===nativeVoiceIntent&&clipIndex===clip&&mode===scene)narrateClip();});}return;}", "voice explicit/automatic entry")
    source = once(source, "generatedAudio=a;a.volume=voiceVolume;",
                  "generatedAudio=a;const epoch=nativeVoiceEpoch;nativeVoiceWatch(epoch);a.addEventListener('ended',()=>nativeVoiceEnded(epoch),{once:true});a.volume=voiceVolume;", "audio watch")
    source = once(source, "if(generatedAudio===a)generatedAudio=null",
                  "if(generatedAudio===a){generatedAudio=null;nativeVoiceEnded(epoch)}", "audio rejection cleanup")
    return once(source, "speechSynthesis.speak(u)",
                "const epoch=nativeVoiceEpoch;nativeVoiceWatch(epoch);u.onend=u.onerror=()=>nativeVoiceEnded(epoch);speechSynthesis.speak(u)", "speech watch")


ADAPTERS = {
    "index.html": extra,
    "fortune-play.js": fortune,
    "relationship.js": relationship,
    "visual-arcade.js": arcade,
    "video.js": video,
    "voice.js": voice,
}


def apply(destination):
    destination = Path(destination)
    # Validate all source anchors before mutating any prepared asset.
    prepared = {name: adapter((destination / name).read_text()) for name, adapter in ADAPTERS.items()}
    for name, content in prepared.items():
        (destination / name).write_text(content, encoding="utf-8")
    # speed-reasoning.js is a pure generator consumed by the core quiz gate;
    # visual.js only forwards to the guarded fortune/arcade entry points.
    return tuple(prepared)
