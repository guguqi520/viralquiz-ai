/* ViralQuiz's original score + synthesized effects. Native and web share this.
 * Audio is optional, entirely local and never required to solve a puzzle.
 * No playback before an explicit opt-in/gesture, no analytics, no microphone.
 */
(()=>{
"use strict";
const w=window,d=document,KEY="vq-audio-v1";
const tracks=Object.freeze({theme:"vq-music-theme.mp3",twist:"vq-music-twist.mp3",midnight:"vq-music-midnight.mp3",focus:"vq-music-focus.mp3"});
const words={
 en:["Audio","Music","Sound effects","Volume","Off","On","Audio unavailable"],
 "zh-CN":["声音","背景音乐","游戏音效","音量","关闭","开启","暂时无法播放"],
 "zh-TW":["聲音","背景音樂","遊戲音效","音量","關閉","開啟","暫時無法播放"],
 es:["Audio","Música","Efectos de sonido","Volumen","Desactivado","Activado","Audio no disponible"],
 "pt-BR":["Áudio","Música","Efeitos sonoros","Volume","Desligado","Ligado","Áudio indisponível"],
 ja:["サウンド","BGM","効果音","音量","オフ","オン","音声を再生できません"],
 de:["Audio","Musik","Soundeffekte","Lautstärke","Aus","Ein","Audio nicht verfügbar"],
 fr:["Audio","Musique","Effets sonores","Volume","Désactivé","Activé","Audio indisponible"],
 id:["Audio","Musik","Efek suara","Volume","Nonaktif","Aktif","Audio tidak tersedia"],
 ko:["오디오","배경 음악","효과음","볼륨","꺼짐","켜짐","오디오 사용 불가"]
};
const locale=()=>w.VQLocale?.get?.()||d.documentElement.lang||"en";
const copy=()=>words[locale()]||words.en;
let pref={music:false,fx:false,volume:45};
try{const x=JSON.parse(localStorage.getItem(KEY)||"null");if(x)pref={music:x.music===true,fx:x.fx===true,volume:Number.isFinite(x.volume)?Math.min(100,Math.max(0,x.volume)):45};}catch{}
let scene="theme",ctx=null,musicBus=null,fxBus=null,source=null,request=0,unlocked=false,hidden=d.hidden,unavailable=false,loadingScene=null;
const buffers=new Map(),media=new Set();
let ui=null;
const path=d.location.pathname;
if(path.endsWith("premium-curriculum.html")||path.endsWith("premium-library.html")||path.endsWith("free-library.html"))scene="focus";
const initQuery=new URLSearchParams(d.location.search).get("quiz");
if(initQuery==="midnight")scene="midnight";else if(initQuery==="twists")scene="twist";
function label(){const c=copy();return "♫ "+c[0]+" · "+(pref.music||pref.fx?c[5]:c[4]);}
function refresh(){if(!ui)return;const c=copy();ui.summary.textContent=label();ui.musicLabel.textContent=c[1];ui.fxLabel.textContent=c[2];ui.volumeLabel.textContent=c[3];ui.music.checked=pref.music;ui.fx.checked=pref.fx;ui.slider.value=String(pref.volume);ui.note.textContent=unavailable?c[6]:"";ui.note.hidden=!unavailable}
function save(){try{localStorage.setItem(KEY,JSON.stringify(pref))}catch{}refresh()}
function el(tag,cls,text){const x=d.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
function mount(){
 if(ui||!d.querySelector("main"))return;
 const details=el("details","vq-audio-controls");details.id="vq-audio-controls";
 const summary=el("summary","vq-audio-summary");details.append(summary);
 const panel=el("div","vq-audio-panel");
 function check(name){const l=el("label","vq-audio-check"),input=el("input"),span=el("span");input.type="checkbox";l.append(input,span);panel.append(l);input.addEventListener("change",()=>{pref[name]=input.checked;save();void gesture();void reconcile()});return [input,span]}
 const [music,musicLabel]=check("music"),[fx,fxLabel]=check("fx");
 const lv=el("label","vq-audio-volume"),volumeLabel=el("span"),slider=el("input");slider.type="range";slider.min="0";slider.max="100";slider.step="5";lv.append(volumeLabel,slider);panel.append(lv);
 slider.addEventListener("input",()=>{pref.volume=Number(slider.value);save();levels()});
 const note=el("p","vq-audio-note");note.setAttribute("role","status");panel.append(note);details.append(panel);
 const main=d.querySelector("main"),header=main.querySelector("header");if(header)header.after(details);else main.prepend(details);
 ui={summary,music,fx,musicLabel,fxLabel,volumeLabel,slider,note};refresh();
 if(pref.music||pref.fx)summary.addEventListener("click",()=>void gesture());
 // Explicit locale switch or persisted language reload both refresh the controls.
 d.addEventListener("change",e=>{if(e.target?.matches?.("select[data-locale-selector]"))queueMicrotask(refresh)});
 if(typeof MutationObserver==="function")new MutationObserver(refresh).observe(d.documentElement,{attributes:true,attributeFilter:["lang"]});
}
function context(){
 if(ctx)return ctx;
 const AC=w.AudioContext||w.webkitAudioContext;if(!AC){unavailable=true;refresh();return null}
 try{ctx=new AC();musicBus=ctx.createGain();fxBus=ctx.createGain();musicBus.gain.value=0;fxBus.gain.value=0;musicBus.connect(ctx.destination);fxBus.connect(ctx.destination);return ctx}catch{unavailable=true;refresh();return null}
}
function levels(){
 if(!ctx||!musicBus)return;
 const v=pref.volume/100,quiet=hidden||media.size>0;
 musicBus.gain.setTargetAtTime(pref.music&&!quiet ? .34*v : 0,ctx.currentTime,.085);
 fxBus.gain.setTargetAtTime(pref.fx&&!quiet ? .30*v : 0,ctx.currentTime,.045);
}
function stopMusic(){
 ++request;loadingScene=null;
 const s=source;source=null;if(!s||!ctx)return;
 try{s.gain.gain.cancelScheduledValues(ctx.currentTime);s.gain.gain.setTargetAtTime(0,ctx.currentTime,.09);s.node.stop(ctx.currentTime+.42)}catch{}
}
async function buffer(name){
 if(!buffers.has(name)){
  const task=(async()=>{const response=await fetch(new URL(tracks[name],d.baseURI),{cache:"force-cache",credentials:"same-origin"});if(!response.ok)throw Error("score unavailable");return await ctx.decodeAudioData(await response.arrayBuffer())})();
  buffers.set(name,task);task.catch(()=>{if(buffers.get(name)===task)buffers.delete(name)});
 }
 return buffers.get(name);
}
async function reconcile(){
 levels();
 if(!pref.music){stopMusic();return;}
 if(!unlocked||!ctx||hidden||ctx.state!=="running")return;
 if(source?.name===scene||loadingScene===scene)return;
 const name=scene,n=++request;loadingScene=name;
 try{
  const audio=await buffer(name);
  if(n!==request||scene!==name||!pref.music||hidden||ctx.state!=="running")return;
  const prev=source,node=ctx.createBufferSource(),gain=ctx.createGain();
  node.buffer=audio;node.loop=true;node.connect(gain);gain.connect(musicBus);gain.gain.value=0;
  source={name,node,gain};node.start();gain.gain.setTargetAtTime(1,ctx.currentTime,.15);
  if(prev){try{prev.gain.gain.cancelScheduledValues(ctx.currentTime);prev.gain.gain.setTargetAtTime(0,ctx.currentTime,.13);prev.node.stop(ctx.currentTime+.55)}catch{}}
  unavailable=false;refresh();
 }catch{if(n===request){unavailable=true;refresh();}}
 finally{if(n===request)loadingScene=null}
}
async function gesture(){
 if(hidden||(!pref.music&&!pref.fx))return;
 const a=context();if(!a)return;
 try{if(a.state!=="running")await a.resume();unlocked=a.state==="running";if(unlocked){unavailable=false;levels();await reconcile()}}catch{unavailable=true;refresh()}
}
function setScene(name){
 if(!(name in tracks))return;
 if(scene!==name){scene=name;void reconcile()}
}
function tone(freq,when,len,amp,type="sine",end){
 if(!ctx||!fxBus)return;
 const o=ctx.createOscillator(),g=ctx.createGain(),a=ctx.currentTime+when;
 o.type=type;o.frequency.setValueAtTime(freq,a);
 if(end)o.frequency.exponentialRampToValueAtTime(end,a+len);
 g.gain.setValueAtTime(.0001,a);g.gain.linearRampToValueAtTime(Math.max(.001,amp),a+.016);g.gain.exponentialRampToValueAtTime(.0001,a+len);
 o.connect(g);g.connect(fxBus);o.start(a);o.stop(a+len+.02);
}
function effect(kind){
 if(!pref.fx||!unlocked||hidden||media.size>0||ctx?.state!=="running")return;
 if(kind==="correct"){tone(523.25,0,.24,.22);tone(659.25,.09,.22,.16);tone(783.99,.18,.29,.12)}
 else if(kind==="wrong"){tone(294,0,.18,.16,"sine",263);tone(247,.13,.28,.12)}
 else if(kind==="timeout"){tone(330,0,.15,.12);tone(294,.15,.18,.1)}
 else if(kind==="finish"){[392,523.25,659.25,783.99].forEach((f,i)=>tone(f,i*.09,.38,.14))}
 else if(kind==="reveal"){tone(392,0,.25,.13,"sine",587);tone(784,.11,.24,.13)}
 else if(kind==="start"){tone(440,0,.21,.12,"sine",660)}
 else if(kind==="neutral"){tone(440,0,.16,.11)}
}
function evidence(id){
 if(!pref.fx||!unlocked||hidden||media.size>0||ctx?.state!=="running")return;
 if(id==="empty-corridor"){[0,.45,.90].forEach((t,i)=>tone(300,t,.18,.16*(1-i*.23),"triangle"))}
 else if(id==="fourth-bell"){[466,466,392,392,587,392].forEach((f,i)=>tone(f,i*.4,.38,.13))}
 else if(id==="silent-applause"){[0,.45,.9,1.35].forEach(t=>{tone(160,t,.075,.15,"triangle",90);tone(840,t+.01,.07,.045,"triangle",310)})}
 else effect("reveal");
}
function roundStart(category){
 const active=d.querySelector("#app .tw-shell")?"twist":d.querySelector("#app .mn-frame")?"midnight":null;
 setScene(active||(["memory","reflex","speed","visual","fortune"].includes(category)?"twist":["personality","couple"].includes(category)?"theme":"focus"));
 effect("start");
}
function answer(correct,timedOut,neutral=false){effect(neutral?"neutral":timedOut?"timeout":correct?"correct":"wrong")}
function roundEnd(completed,count=5){if(completed&&count>1)effect("finish")}
function visibility(){
 hidden=d.hidden;if(hidden)for(const v of d.querySelectorAll(".vq-film-video"))v.pause();levels();
 if(hidden){++request;loadingScene=null;if(ctx?.state==="running")void ctx.suspend().catch(()=>{});}
 else if(unlocked&&ctx&&(pref.music||pref.fx))void ctx.resume().then(()=>reconcile()).catch(()=>{});
}
d.addEventListener("visibilitychange",visibility);
w.addEventListener("pagehide",()=>{hidden=true;levels();++request;loadingScene=null;if(ctx?.state==="running")void ctx.suspend().catch(()=>{})});
w.addEventListener("pageshow",()=>{visibility()});
w.addEventListener("vq:home",()=>setScene("theme"));
d.addEventListener("pointerdown",()=>{if(!unlocked&&(pref.music||pref.fx))void gesture()},{capture:true,passive:true});
d.addEventListener("keydown",()=>{if(!unlocked&&(pref.music||pref.fx))void gesture()},{capture:true});
d.addEventListener("play",e=>{if(e.target?.tagName==="VIDEO"||e.target?.tagName==="AUDIO"){media.add(e.target);levels()}},true);
for(const name of ["pause","ended","emptied","error"])d.addEventListener(name,e=>{if(media.delete(e.target))levels()},true);
// A video removed from the game DOM must never leave the soundtrack muted.
if(typeof MutationObserver==="function"){const observe=()=>new MutationObserver(()=>{let changed=false;for(const x of media)if(!x.isConnected){media.delete(x);if(x.matches?.(".vq-film-video"))x.pause();changed=true}if(changed)levels()}).observe(d.body,{childList:true,subtree:true});if(d.body)observe();else d.addEventListener("DOMContentLoaded",observe,{once:true})}
w.VQGameAudio=Object.freeze({setScene,roundStart,answer,roundEnd,effect,evidence,status:()=>({scene,playing:source?.name||null,unlocked,music:pref.music,fx:pref.fx,volume:pref.volume,hidden,ducked:media.size>0})});
if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
