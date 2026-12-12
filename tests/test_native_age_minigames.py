"""Run prepared mini-games with synthetic age state and clocks, without SDK calls."""
from pathlib import Path
import importlib.util
import json
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("age_minigames", ROOT / "mobile/adapt_age_minigames.py")
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)


class NativeAgeMiniGamesTests(unittest.TestCase):
    def prepared(self, destination):
        for name in (*adapter.ADAPTERS, "speed-reasoning.js", "visual.js"):
            shutil.copy2(ROOT / name, destination / name)
        adapter.apply(destination)

    def test_only_prepared_copies_change_and_anchor_failure_is_atomic(self):
        original = {name: (ROOT / name).read_bytes() for name in adapter.ADAPTERS}
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)
            self.prepared(target)
            for name in original:
                self.assertEqual((ROOT / name).read_bytes(), original[name])
                self.assertNotEqual((target / name).read_bytes(), original[name])
            for name in ("speed-reasoning.js", "visual.js"):
                self.assertEqual((target / name).read_bytes(), (ROOT / name).read_bytes())
            with self.assertRaisesRegex(RuntimeError, "already applied"):
                adapter.apply(target)
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)
            for name in adapter.ADAPTERS:
                shutil.copy2(ROOT / name, target / name)
            (target / "voice.js").write_text("/* incompatible future source */")
            before = {name: (target / name).read_bytes() for name in adapter.ADAPTERS}
            with self.assertRaisesRegex(RuntimeError, "anchor changed"):
                adapter.apply(target)
            self.assertEqual(before, {name: (target / name).read_bytes() for name in adapter.ADAPTERS})

    def test_prepared_user_actions_and_automatic_callbacks(self):
        self.assertIsNotNone(shutil.which("node"), "Node is required for packaged mini-game gates")
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)
            self.prepared(target)
            sources = {name: (target / name).read_text() for name in adapter.ADAPTERS}
            html = sources["index.html"]
            start = html.index("let timer,active=")
            sources["extra"] = html[start:html.index("async function shareExtra()", start)]
            # Parsing every changed executable catches broken inline template
            # replacements even if a specific interaction is not in the sample.
            sources["index-script"] = next(body for body in re.findall(r"<script(?:\s[^>]*)?>(.*?)</script>", html, re.S)
                                           if "function extraStart()" in body)
            (target / "sources.json").write_text(json.dumps(sources))
            harness = target / "run.cjs"
            harness.write_text(HARNESS)
            result = subprocess.run(["node", str(harness), str(target / "sources.json")],
                                    capture_output=True, text=True, timeout=25)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual(json.loads(result.stdout), {
                "extra_pause_and_elapsed": "passed",
                "fortune_and_relationship": "passed",
                "arcade_preserves_round": "passed",
                "video_and_voice": "passed",
                "disabled_baseline": "passed",
                "real_play_sdk": "not_used",
            })


HARNESS = r'''
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=JSON.parse(fs.readFileSync(process.argv[2]));
for(const name of ['index-script','fortune-play.js','relationship.js','visual-arcade.js','video.js','voice.js'])new vm.Script(source[name],{filename:name});
function setup(enabled=true){
 let now=0,id=0,allowed=true,requests=0,shown=0,answers=0,ended=0,begins=0,played=0,paused=0;
 let pending=[],audio=[];const jobs=new Map(),events=new Map(),nodes=new Map();
 const app={_html:'',lastElementChild:null};Object.defineProperty(app,'innerHTML',{get(){return this._html;},set(v){this._html=v;this.lastElementChild={};}});
 const timer={textContent:'',classList:{toggle(){}}};nodes.set('vq-visual-time',timer);
 const question={innerHTML:'',scrollIntoView(){}};nodes.set('clipQuestion',question);
 const clip={currentTime:0,onplay:null,onpause:null,onended:null,events:{},
  addEventListener(name,fn){this.events[name]=fn;},play(){played++;this.onplay?.();return Promise.resolve();},pause(){paused++;this.onpause?.();}};
 nodes.set('clip',clip);
 const context={console,window:null,globalThis:null,app,mode:'home',timer:null,l:0,t:en=>en,label:a=>a[0],
  Math:Object.assign(Object.create(Math),{random:()=>0}),performance:{now:()=>now},
  document:{getElementById:id=>nodes.get(id)||null},
  setTimeout(fn,delay){jobs.set(++id,{fn,due:now+delay,repeat:0});return id;},clearTimeout(id){jobs.delete(id);},
  setInterval(fn,delay){jobs.set(++id,{fn,due:now+delay,repeat:delay});return id;},clearInterval(id){jobs.delete(id);},
  addEventListener(name,fn){if(!events.has(name))events.set(name,[]);events.get(name).push(fn);},
  VQNativeAge:{enabled,allowed:()=>allowed,show(){shown++;},require(fn){requests++;pending.push(fn);emit('vq:native-age-state');return false;}},
  VQPlayer:{require:()=>true,route:id=>id,begin(){begins++;},answer(){answers++;},end(){ended++;}},
  VQQuizClock:{createQuizCountdown({seconds,onTick,onExpire}){const clock={start(){onTick(seconds);},stop(){},remaining:()=>seconds,expire:onExpire};context.currentClock=clock;return clock;}},
  trackGame(){},quizClockStop(){},shuffle:a=>Array.from(a),home(){context.mode='home';app.innerHTML='home';},
  Option:function(){},speechSynthesis:{getVoices:()=>[],cancel(){},addEventListener(){},speak(){}},SpeechSynthesisUtterance:function(){},
  Audio:function(){this.paused=false;this.listeners={};this.addEventListener=(n,fn)=>this.listeners[n]=fn;this.play=()=>{played++;return Promise.resolve();};this.pause=()=>{this.paused=true;paused++;};audio.push(this);}
 };
 context.window=context;context.globalThis=context;vm.createContext(context);
 const emit=name=>{for(const fn of events.get(name)||[])fn({});};
 return {c:context,app,clip,question,audio,
  load(...names){for(const name of names)vm.runInContext(source[name],context,{filename:name});},
  run(code){return vm.runInContext(code,context);},
  set(value,notify=true){allowed=value;if(notify)emit('vq:native-age-state');},
  grant(){allowed=true;emit('vq:native-age-state');const next=pending.pop();pending=[];next?.();},
  emit,
  advance(ms){const end=now+ms;let guard=0;while(true){let choice=null;for(const pair of jobs){if(pair[1].due<=end&&(!choice||pair[1].due<choice[1].due))choice=pair;}if(!choice)break;if(++guard>20000)throw Error('busy timer loop');const [key,job]=choice;now=job.due;if(job.repeat)job.due+=job.repeat;else jobs.delete(key);job.fn();}now=end;},
  counts:()=>({requests,shown,answers,ended,begins,played,paused}),jobs,
 };
}

let f=setup();f.load('extra');f.c.extraHome('reflex');f.c.extraStart();f.advance(1200);
assert.equal(f.run('phase'),'go');f.advance(200);f.set(false);f.c.react();
assert.equal(f.run('phase'),'go');assert.equal(f.counts().answers,0);f.advance(20000);
f.grant();assert.equal(f.run('phase'),'done');assert(f.app.innerHTML.includes('200 milliseconds'));
assert.equal(f.counts().answers,1);assert.equal(f.counts().requests,1);

f=setup();f.load('extra');f.c.extraHome('memory');f.c.extraStart();const pattern=f.run('sequence');
f.advance(500);f.set(false);f.advance(10000);
assert.equal(f.run('phase'),'show');assert.equal(f.counts().requests,0,'automatic callback cannot open access UI');
assert.equal(f.run('sequence'),pattern);f.grant();f.advance(1550);assert.equal(f.run('phase'),'input');
f.c.memoryPick(0);f.set(false);f.c.memoryPick(0);assert.equal(f.run('entered.length'),1);
f.advance(5000);f.grant();assert.equal(f.run('entered.length'),2);assert.equal(f.run('sequence'),pattern);
f.c.memoryPick(0);assert.equal(f.run('level'),2);assert.equal(f.run('phase'),'show');

f=setup();f.load('extra');f.c.extraHome('speed');f.c.extraStart();f.advance(1000);f.set(false);f.advance(10000);
assert.equal(f.run('phase'),'go');assert.equal(f.counts().answers,0);assert.equal(f.counts().requests,0);
f.c.extraResult('Time is up!');assert.equal(f.counts().answers,0);assert.equal(f.run('phase'),'go');
f.c.speedPick(0);assert.equal(f.counts().answers,0);f.grant();assert(f.app.innerHTML.includes('1.00 seconds'));
assert.equal(f.counts().answers,1);

f=setup();f.load('extra');f.c.extraHome('memory');f.c.extraStart();f.advance(600);const before=f.run('sequence');
f.set(false);f.emit('pagehide');f.advance(10000);f.grant();f.advance(1450);
assert.equal(f.run('phase'),'input');assert.equal(f.run('sequence'),before);

f=setup();f.load('fortune-play.js');f.c.VQFortune.start('doors');const first=f.app.innerHTML;
f.set(false);f.c.VQFortune.choose(1);assert.equal(f.app.innerHTML,first);assert.equal(f.counts().answers,0);
f.grant();assert.equal(f.counts().answers,1);const answered=f.app.innerHTML;
f.set(false);f.c.VQFortune.next();assert.equal(f.app.innerHTML,answered);f.grant();assert.notEqual(f.app.innerHTML,answered);
for(let i=0;i<3;i++){f.c.VQFortune.choose(0);f.c.VQFortune.next();}
f.c.VQFortune.choose(0);f.set(false);const finalQuestion=f.app.innerHTML;f.c.VQFortune.next();
assert.equal(f.app.innerHTML,finalQuestion);assert.notEqual(f.c.mode,'fortuneResult');f.grant();assert.equal(f.c.mode,'fortuneResult');
assert.equal(f.counts().answers,5);

f=setup();f.load('relationship.js');f.c.coupleStart();f.set(false);f.c.nativeCoupleReady();
assert.equal(f.run('couplePhase'),'intro');f.grant();assert.equal(f.run('couplePhase'),'a');
f.c.couplePick(0);f.set(false);f.c.couplePick(1);assert.equal(f.run('coupleStep'),1);assert.equal(f.run('coupleA.length'),1);
f.grant();assert.equal(f.run('coupleStep'),2);assert.equal(f.run('coupleA.length'),2);

f=setup();f.load('visual-arcade.js');const arcade=f.c.VQVisualArcade;arcade.start();
let q=arcade.items.find(q=>f.app.innerHTML.includes(q.prompt[0]));const same=f.app.innerHTML,clock=f.c.currentClock;
f.set(false);arcade.choose(q.answer);assert.equal(f.app.innerHTML,same);assert.equal(f.counts().answers,0);
const requested=f.counts().requests;clock.expire();assert.equal(f.counts().requests,requested);assert.equal(f.counts().answers,0);
assert.equal(f.app.innerHTML,same);f.grant();assert.equal(f.counts().answers,1);const feedback=f.app.innerHTML;
f.set(false);arcade.advance();assert.equal(f.app.innerHTML,feedback);f.grant();
for(let i=0;i<4;i++){q=arcade.items.find(q=>f.app.innerHTML.includes(q.prompt[0]));arcade.choose(q.answer);arcade.advance();}
assert.equal(f.c.mode,'visualArcadeResult');assert(f.app.innerHTML.includes('5/5'),'earlier completed round and score are retained');

f=setup();f.load('voice.js','video.js');f.c.videoOpen(0);assert(f.app.innerHTML.includes('nativeVideoReady()'));
assert(f.app.innerHTML.includes('nativeVideoPlay()'));f.c.nativeVideoPlay();assert(f.audio.length>0);
f.set(false);assert(f.audio.at(-1).paused);const mediaRequests=f.counts().requests;
f.clip.onended();f.clip.onplay();f.c.narrateClip(true);
assert.equal(f.run('clipReady'),false);assert.equal(f.counts().requests,mediaRequests,'media callbacks never ask access');
f.c.nativeVideoReady();assert.equal(f.run('clipReady'),false);f.grant();assert.equal(f.run('clipReady'),true);
assert(f.question.innerHTML.includes('nativeVideoPick('));f.set(false);f.c.nativeVideoPick(1);
assert.equal(f.run('clipAnswer'),-1);assert.equal(f.counts().answers,0);f.grant();
assert.equal(f.run('clipAnswer'),1);assert.equal(f.counts().answers,1);assert.equal(f.counts().ended,1);
f.c.videoQuestion();assert.equal(f.counts().answers,1,'result rerender cannot duplicate completion');
f.c.narrateClip();const playing=f.audio.at(-1);f.set(false,false);f.advance(100);
assert(playing.paused,'passive audio watcher handles age freshness expiry without an event');
const afterWatch=f.counts().requests;f.advance(10000);assert.equal(f.counts().requests,afterWatch);

f=setup();f.load('voice.js','video.js');f.c.videoOpen(0);f.set(false);f.c.narrateClip();
assert.equal(f.counts().requests,1);assert.equal(f.audio.length,0);
const stopAction=f.app.innerHTML.match(/onclick="([^"]+)">Stop voice</)[1];f.run(stopAction);
f.grant();assert.equal(f.audio.length,0,'Stop cancels pending Listen after age permission returns');
f.set(false);f.c.narrateClip();assert.equal(f.counts().requests,2);
f.grant();assert.equal(f.audio.length,1,'passive checking stop must not cancel a new explicit Listen');
assert.equal(f.counts().played,1);

f=setup(false);f.load('extra');f.set(false);f.c.extraHome('speed');f.c.extraStart();f.advance(5000);
assert.equal(f.run('phase'),'done');assert.equal(f.counts().answers,1);assert.equal(f.counts().requests,0);
process.stdout.write(JSON.stringify({extra_pause_and_elapsed:'passed',fortune_and_relationship:'passed',arcade_preserves_round:'passed',video_and_voice:'passed',disabled_baseline:'passed',real_play_sdk:'not_used'}));
'''


if __name__ == "__main__":
    unittest.main()
