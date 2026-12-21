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
// The two dialogue-free films are optional. No video URL is attached until play.
// Order: play, titles, prompts, debrief, answer, captions, media fallback.
const films={
 en:["Play with sound","Sleight of Time","The Corridor Rule","Three cascades. Which one ran backwards?","She hears a whisper. Who else is in the library?","Check your guess","The second one. At 0:05 the cards spring from the lower hand back to the upper one.","Cards flutter","Clock ticking","Cards fan out","Footsteps","A book slides out","Shh…","Two echoes","Open video"],
 "zh-CN":["有声播放","倒流的牌","走廊禁语","三次飞牌，哪一次时间倒流了？","书架后传来一声「嘘」。图书馆里还有谁？","看看猜对了吗","第二次。回到第 5 秒，盯住下方那只手。牌从它的掌心飞回了上方。","纸牌接连弹响","钟表滴答声","纸牌刷地展开","脚步声","书从架上抽出","嘘……","两声回响","打开视频"],
 "zh-TW":["有聲播放","倒流的牌","走廊禁語","三次飛牌，哪一次時間倒流了？","書架後傳來一聲「噓」。圖書館裡還有誰？","看看猜對了嗎","第二次。回到第 5 秒，盯住下方那隻手。牌從它的掌心飛回了上方。","紙牌接連彈響","時鐘滴答聲","紙牌唰地展開","腳步聲","書從架上抽出","噓……","兩聲回響","開啟影片"],
 es:["Reproducir con sonido","Cartas a contratiempo","La regla del pasillo","Tres cascadas de cartas. ¿Cuál va al revés?","Oye un susurro. ¿Quién más está en la biblioteca?","Ver la solución","La segunda. En el segundo 5, las cartas vuelven de la mano de abajo a la de arriba.","Crujir de cartas","Tictac","Se abre el abanico de cartas","Pasos","Un libro se desliza","Chis…","Dos ecos","Abrir vídeo"],
 "pt-BR":["Reproduzir com som","Cartas contra o tempo","A regra do corredor","Três cascatas de cartas. Qual delas está de trás para a frente?","Ela ouve um sussurro. Quem mais está na biblioteca?","Conferir a resposta","A segunda. Aos 5 segundos, as cartas voltam da mão de baixo para a de cima.","Som das cartas","Tique-taque","As cartas se abrem em leque","Passos","Um livro sai da estante","Psiu…","Dois ecos","Abrir vídeo"],
 ja:["音声付きで再生","時を戻すカード","廊下の決まり","カードが流れるのは3回。時間が逆に進むのは何回目？","本棚の向こうで「シーッ」。図書館にはほかに誰がいる？","答えを見る","2回目。5秒あたりで、下の手から上の手へカードが戻ります。","カードが弾ける音","時計の音","カードを広げる音","足音","本を抜く音","シーッ…","2回の反響","動画を開く"],
 de:["Mit Ton abspielen","Zeittrick","Die Flurregel","Drei Kartenkaskaden. Welche läuft rückwärts?","Ein Flüstern. Wer ist noch in der Bibliothek?","Lösung ansehen","Die zweite. Ab Sekunde 5 springen die Karten von der unteren Hand zurück in die obere.","Karten flattern","Eine Uhr tickt","Karten fächern sich auf","Schritte","Ein Buch wird herausgezogen","Psst…","Zwei Echos","Video öffnen"],
 fr:["Lire avec le son","Le temps d’un tour","La règle du couloir","Trois cascades de cartes. Laquelle passe à l’envers ?","Un murmure. Qui d’autre se trouve dans la bibliothèque ?","Voir la réponse","La deuxième. À la cinquième seconde, les cartes remontent de la main du bas vers celle du haut.","Bruissement des cartes","Tic-tac","Les cartes se déploient","Des pas","Un livre glisse","Chut…","Deux échos","Ouvrir la vidéo"],
 id:["Putar dengan suara","Kartu pemutar waktu","Aturan lorong","Tiga kali kartu meluncur. Mana yang diputar mundur?","Ia mendengar bisikan. Siapa lagi yang ada di perpustakaan?","Lihat jawaban","Yang kedua. Pada detik ke-5, kartu melompat dari tangan di bawah kembali ke tangan di atas.","Desir kartu","Detak jam","Kartu terbuka seperti kipas","Langkah kaki","Buku ditarik dari rak","Ssst…","Dua gema","Buka video"],
 ko:["소리와 함께 재생","시간을 거스르는 카드","복도의 규칙","카드가 세 번 쏟아집니다. 몇 번째가 역재생일까요?","책장 너머에서 들리는 쉿 소리. 도서관에 누가 더 있을까요?","정답 보기","두 번째예요. 5초쯤 아래쪽 손에 있던 카드가 위쪽 손으로 되돌아갑니다.","카드가 튕기는 소리","시계 초침 소리","카드가 펼쳐지는 소리","발소리","책을 꺼내는 소리","쉿…","메아리 두 번","영상 열기"]
};
function film(name,lang,storyTitle){
 const c=films[lang]||films.en,echo=name==="echo",title=storyTitle||c[echo?2:1],prompt=c[echo?4:3];
 const path="vq-film-"+(echo?"echo":"sleight"),box=el("figure","vq-film");
 const start=el("button","vq-film-start"),still=el("span","vq-film-still"),poster=el("img","vq-film-poster");
 box.lang=lang;start.type="button";poster.alt="";poster.src=path+".webp";poster.decoding="async";
 const copy=el("span","vq-film-copy"),action=el("span","vq-film-play",c[0]+"  ·  0:16");
 copy.append(action);if(!echo)copy.append(el("strong","",title));copy.append(el("span","vq-film-hook",prompt));
 still.append(poster);start.append(still,copy);box.append(start);
 start.addEventListener("click",()=>{
  const v=el("video","vq-film-video"),caption=el("figcaption","vq-film-caption");
  v.controls=true;v.playsInline=true;v.preload="none";v.poster=poster.src;v.setAttribute("aria-label",title);
  v.src=path+".mp4";caption.append(el("strong","",title),el("span","",prompt));
  box.replaceChildren(v,caption);
  // Native CC is optional. Keep the puzzle playable with the sound off.
  if(typeof w.VTTCue==="function"&&v.addTextTrack){
   const track=v.addTextTrack("captions",title,lang);track.mode="hidden";
   const cues=echo?[[.31,3.54,10],[6.21,8.65,11],[8.82,9.6,10],[10.1,10.54,12],[10.55,11.53,13]]:
      [[.74,1.62,7],[2.1,4.19,8],[5.31,6.26,7],[7.88,8.87,7],[10.95,12.49,9]];
   for(const [s,e,i] of cues)track.addCue(new w.VTTCue(s,e,"["+c[i]+"]"));
  }
  if(!echo)v.addEventListener("ended",()=>{
   const reveal=el("details","vq-film-reveal");
   reveal.append(el("summary","",c[5]),el("p","",c[6]));caption.append(reveal)
  },{once:true});
  function fallback(){
   if(!v.isConnected||caption.querySelector("a"))return;
   const link=el("a","",c[14]);link.href=path+".mp4";caption.append(link);
  }
  v.addEventListener("error",fallback,{once:true});
  v.focus({preventScroll:true});v.scrollIntoView({block:"nearest"});v.play()?.catch(e=>{if(e?.name!=="AbortError")fallback()});
 },{once:true});
 return box
}
w.VQGameFilm=film;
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
