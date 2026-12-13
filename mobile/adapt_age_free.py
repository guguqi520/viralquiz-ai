"""Gate actual free-game actions in native copies without changing web sources.

The existing account gate starts a round. These guards also cover answering,
advancing and timer expiry after a foreground age decision becomes unavailable.
Only the Android runtime enables them; no age value is stored here.
"""
from pathlib import Path


def once(source: str, before: str, after: str, label: str) -> str:
    if source.count(before) != 1:
        raise RuntimeError("Native free age anchor changed: " + label)
    return source.replace(before, after, 1)


def countdown(source: str) -> str:
    source = once(source,
        " let interval=null,deadline=0,running=false,expired=false;",
        " let interval=null,deadline=0,running=false,expired=false,agePausedAt=null;\n"
        " const ageBlocked=()=>root.VQNativeAge?.enabled===true&&!root.VQNativeAge.allowed();\n"
        " function ageChanged(){if(running)tick();}", "countdown state")
    source = once(source, "  running=false;",
        "  running=false;agePausedAt=null;\n"
        "  root.removeEventListener?.('vq:native-age-state',ageChanged);", "countdown cleanup")
    source = once(source, "  if(!running)return;\n  const left=",
        "  if(!running)return;\n"
        "  if(ageBlocked()){if(agePausedAt===null){agePausedAt=clock();root.VQNativeAge.show();}return;}\n"
        "  if(agePausedAt!==null){deadline+=Math.max(0,clock()-agePausedAt);agePausedAt=null;}\n"
        "  const left=", "countdown pause")
    source = once(source, "   onTick(seconds);\n   interval=schedule(tick,100);",
        "   onTick(seconds);\n"
        "   root.addEventListener?.('vq:native-age-state',ageChanged);\n"
        "   interval=schedule(tick,100);if(ageBlocked())tick();", "countdown listen")
    source = once(source,
        "  remaining(){return running?Math.max(0,Math.ceil((deadline-clock())/1000)):0;},",
        "  remaining(){return running?Math.max(0,Math.ceil((deadline-(agePausedAt===null?clock():agePausedAt))/1000)):0;},",
        "countdown remaining")
    source = once(source, "  isActive(){return running;}",
        "  elapsed(){return running?Math.max(0,Math.min(seconds,seconds-(deadline-(agePausedAt===null?clock():agePausedAt))/1000)):0;},\n"
        "  isActive(){return running;}", "countdown active elapsed")
    return source


def index(source: str) -> str:
    for anchor, ready, action in (
        ("function answer(i){if(picked!==-1)return;", "picked===-1", "answer(i)"),
        ("function next(){if(picked===-1)return;", "picked!==-1", "next()"),
    ):
        guard = (
            "if(window.VQNativeAge?.enabled&&!window.VQNativeAge.allowed()){"
            "const ageRound=round,ageIndex=n;"
            "window.VQNativeAge.require(()=>{"
            "if(mode==='quiz'&&round===ageRound&&n===ageIndex&&" + ready + ")" + action + ";"
            "});return;}"
        )
        source = once(source, anchor, anchor + guard, action)
    source = once(source, "quizClockStop();if(kind==='daily-adaptive')adaptiveDailyOutcome=",
        "const nativeAnswerElapsed=window.VQNativeAge?.enabled&&quizClock?.isActive()&&typeof quizClock.elapsed==='function'?quizClock.elapsed():null;"
        "quizClockStop();if(kind==='daily-adaptive')adaptiveDailyOutcome=", "adaptive time before stop")
    source = once(source, "elapsed:Math.max(0,(performance.now()-adaptiveDailyStarted)/1000),timeout:false",
        "elapsed:nativeAnswerElapsed===null?Math.max(0,(performance.now()-adaptiveDailyStarted)/1000):nativeAnswerElapsed,timeout:false",
        "exclude age pause from adaptive elapsed")
    return source


def library(source: str) -> str:
    source = once(source, "let shardQueue=[],shardCursor=0,loadingRound=null,roundScope=null;",
        "let shardQueue=[],shardCursor=0,loadingRound=null,roundScope=null;\n"
        "let nativeAgePausedAt=null,nativeAgeWaitingQuestion=null;\n"
        "const nativeAgeBlocked=()=>window.VQNativeAge?.enabled===true&&!window.VQNativeAge.allowed();\n"
        "function nativeAgeClock(){\n"
        " if(clock===null)return;\n"
        " if(nativeAgeBlocked()){if(nativeAgePausedAt===null){nativeAgePausedAt=Date.now();window.VQNativeAge.show();}return;}\n"
        " if(nativeAgePausedAt!==null){deadline+=Math.max(0,Date.now()-nativeAgePausedAt);nativeAgePausedAt=null;}\n"
        "}\n"
        "window.addEventListener('vq:native-age-state',()=>{\n"
        " nativeAgeClock();\n"
        " const waiting=nativeAgeWaitingQuestion;\n"
        " if(waiting&&!nativeAgeBlocked()&&waiting.round===round&&waiting.index===n&&waiting.version===loadId){nativeAgeWaitingQuestion=null;startQuestion();}\n"
        "});", "library age clock state")
    source = once(source,
        "function stopClock(){if(clock!==null){clearInterval(clock);clock=null;}}",
        "function stopClock(){if(clock!==null){clearInterval(clock);clock=null;}nativeAgePausedAt=null;}", "library stop")
    source = once(source,
        "function remaining(){return Math.max(0,Math.ceil((deadline-Date.now())/1000));}",
        "function remaining(){return Math.max(0,Math.ceil((deadline-(nativeAgePausedAt===null?Date.now():nativeAgePausedAt))/1000));}", "library remaining")
    source = once(source, "function timerTick(){\n const el=",
        "function timerTick(){\n nativeAgeClock();if(nativeAgeBlocked())return;\n const el=", "library timeout fence")
    source = once(source, "function startQuestion(){\n answered=false;",
        "function startQuestion(){\n"
        " if(nativeAgeBlocked()){nativeAgeWaitingQuestion={round,index:n,version:loadId};window.VQNativeAge.show();return;}\n"
        " nativeAgeWaitingQuestion=null;\n answered=false;", "library delayed new question")
    source = once(source, "function choose(i){\n if(answered||!ownRound())return;",
        "function choose(i){\n if(answered||!ownRound())return;\n"
        " if(nativeAgeBlocked()){if(i!==-1){const ageRound=round,ageIndex=n,ageLoad=loadId;"
        "window.VQNativeAge.require(()=>{if(round===ageRound&&n===ageIndex&&loadId===ageLoad&&!answered)choose(i);});}return;}", "library answer")
    source = once(source, "function advance(){\n if(!answered||!ownRound())return;",
        "function advance(){\n if(!answered||!ownRound())return;\n"
        " if(nativeAgeBlocked()){const ageRound=round,ageIndex=n,ageLoad=loadId;"
        "window.VQNativeAge.require(()=>{if(round===ageRound&&n===ageIndex&&loadId===ageLoad&&answered)advance();});return;}", "library advance")
    return source


def social(source: str) -> str:
    source = once(source, "function sBtn(text,fn,cls){",
        "function sAgeAction(action){\n"
        " if(!window.VQNativeAge?.enabled||window.VQNativeAge.allowed()){action();return;}\n"
        " const questions=sState.questions,index=sState.at,selection=sState.selected,surface=app.querySelector('.social-box');\n"
        " window.VQNativeAge.require(()=>{if(surface?.isConnected&&app.contains(surface)&&sState.questions===questions&&sState.at===index&&sState.selected===selection)action();});\n"
        "}\nfunction sBtn(text,fn,cls){", "social action helper")
    source = once(source,
        "()=>{if(sState.selected!==-1)return;sState.selected=i;",
        "()=>sAgeAction(()=>{if(sState.selected!==-1)return;sState.selected=i;", "social answer begin")
    source = once(source, "sState.score++;sRender()},'s-option');",
        "sState.score++;sRender()}),'s-option');", "social answer end")
    source = once(source,
        "()=>{sState.at++;sState.selected=-1;sRender()},'s-primary'",
        "()=>sAgeAction(()=>{sState.at++;sState.selected=-1;sRender()}),'s-primary'", "social advance")
    return source


def apply(destination: Path) -> None:
    for name, adapt in (("quick-round-clock.js", countdown), ("index.html", index),
                        ("free-library-player.js", library), ("social.js", social)):
        path = destination / name
        path.write_text(adapt(path.read_text()), encoding="utf-8")
