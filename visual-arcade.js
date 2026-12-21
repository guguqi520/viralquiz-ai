/* Original FREE visual arcade: drawn shapes and spatial patterns, not text-only
   arithmetic. Offline, all ages, no network, no personal analytics. */
(function(root){
"use strict";
const ITEMS=[
 {id:"odd-1",kind:"odd",prompt:["Spot the symbol that faces a different direction.","找出朝向不同的符号。"],cells:["↑","↑","↑","↑","↑","↑","↓","↑","↑"],answer:6,why:["One arrow points down while all the others point up.","只有一个箭头朝下，其他都朝上。"]},
 {id:"odd-2",kind:"odd",prompt:["One shape has an extra corner. Find it.","其中一个图形角数不同，找出来。"],cells:["◆","◆","◆","◆","■","◆","◆","◆","◆"],answer:4,why:["The square has four corners, while each diamond shown is a rotated square too. This is an invalid visual distinction.","这题存在歧义，暂不使用。"],disabled:true},
 {id:"odd-3",kind:"odd",prompt:["Find the differently coloured dot.","找出颜色不同的圆点。"],cells:["🔵","🔵","🔵","🔵","🔵","🔵","🔵","🟣","🔵"],answer:7,why:["The purple dot is different from the blue dots.","紫色圆点与其他蓝色圆点不同。"]},
 {id:"odd-4",kind:"odd",prompt:["Which arrow is tilted differently?","哪个箭头倾斜方向不同？"],cells:["↗","↗","↗","↗","↗","↖","↗","↗","↗"],answer:5,why:["One arrow points up and left. All the others point up and right.","只有一个箭头指向左上方，其余都指向右上方。"]},
 {id:"odd-5",kind:"odd",prompt:["Tap the smiley that is upside down.","点出唯一倒着的笑脸。"],cells:["🙂","🙂","🙂","🙂","🙂","🙃","🙂","🙂","🙂"],answer:5,why:["One smiley is upside down.","只有一个笑脸是倒过来的。"]},
 {id:"odd-6",kind:"odd",prompt:["Find the shape without a filled centre.","找出中心没有填满的形状。"],cells:["●","●","●","●","○","●","●","●","●"],answer:4,why:["One circle is hollow rather than filled.","只有中间一个圆是空心的，其他都是实心。"]},
 {id:"odd-7",kind:"odd",prompt:["Which triangle points a different way?","哪个三角形朝向不同？"],cells:["▲","▲","▲","▲","▲","▲","▲","▼","▲"],answer:7,why:["The down-pointing triangle is the odd one out.","唯一向下的三角形与其他向上的不同。"]},
 {id:"odd-8",kind:"odd",prompt:["Find the square that is not filled.","找出唯一不是实心的正方形。"],cells:["■","■","■","□","■","■","■","■","■"],answer:3,why:["The outlined square is the only hollow one.","只有轮廓正方形是空心的。"]},
 {id:"pattern-1",kind:"pattern",prompt:["Continue the direction pattern: ↑ → ↓ ← ?","继续方向规律：↑ → ↓ ← ?"],sequence:["↑","→","↓","←","?"],options:["↑","→","↓","←"],answer:0,why:["A 90° clockwise turn repeats, so the next arrow points up.","每次顺时针旋转90度，下一步重新朝上。"]},
 {id:"pattern-2",kind:"pattern",prompt:["Which shape comes next: ● ▲ ■ ● ▲ ?","图形规律：● ▲ ■ ● ▲ ?"],sequence:["●","▲","■","●","▲","?"],options:["◆","■","●","▲"],answer:1,why:["Circle, triangle, square repeats in groups of three.","圆形、三角形、正方形每三个一组重复。"]},
 {id:"pattern-3",kind:"pattern",prompt:["What completes the alternating pattern: ◐ ◑ ◐ ◑ ?","交替规律：◐ ◑ ◐ ◑ ?"],sequence:["◐","◑","◐","◑","?"],options:["●","◑","◐","○"],answer:2,why:["The half-filled circle alternates left, right, left, right.","半圆填充方向左右交替，接下来是左半边填充。"]},
 {id:"pattern-4",kind:"pattern",prompt:["Complete the arrows: ↗ ↘ ↙ ↖ ?","箭头规律：↗ ↘ ↙ ↖ ?"],sequence:["↗","↘","↙","↖","?"],options:["↖","↙","↘","↗"],answer:3,why:["Each arrow turns 90° clockwise, returning to the top-right.","箭头每次顺时针旋转90度，下一项回到右上方。"]},
 {id:"pattern-5",kind:"pattern",prompt:["Choose the next colour: 🔴 🔵 🔴 🔵 ?","颜色规律：🔴 🔵 🔴 🔵 ?"],sequence:["🔴","🔵","🔴","🔵","?"],options:["🔴","🟡","🟢","🔵"],answer:0,why:["Red and blue alternate, so red is next.","红蓝两色交替，因此下一项是红色。"]},
 {id:"pattern-6",kind:"pattern",prompt:["Continue the symbols: ★ ★ ☆ ★ ★ ☆ ?","符号规律：★ ★ ☆ ★ ★ ☆ ?"],sequence:["★","★","☆","★","★","☆","?"],options:["☆","★","●","■"],answer:1,why:["Two solid stars and one hollow star repeat.","两个实心星星接一个空心星星，重复循环。"]},
 {id:"pattern-7",kind:"pattern",prompt:["Finish the cycle: ◀ ▲ ▶ ▼ ?","完成循环：◀ ▲ ▶ ▼ ?"],sequence:["◀","▲","▶","▼","?"],options:["▲","▶","◀","▼"],answer:2,why:["The direction turns 90° clockwise, starting from left.","方向从左开始每次顺时针转90度，下一项回到左。"]},
 {id:"pattern-8",kind:"pattern",prompt:["What follows: ◆ ◇ ◆ ◇ ?","接下来是什么：◆ ◇ ◆ ◇ ?"],sequence:["◆","◇","◆","◇","?"],options:["◇","▲","■","◆"],answer:3,why:["Solid and outline diamonds alternate; solid is next.","实心菱形与空心菱形交替，下一项为实心。"]}
].filter(item=>!item.disabled);
let current=[],index=0,score=0,misses=0,selected=-1,clock=null,done=false,feedback=null;
const playedIds=new Set();
function selectNextFive(){
 const pick=[];
 const pool=[...ITEMS];
 for(let i=pool.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [pool[i],pool[j]]=[pool[j],pool[i]];
 }
 for(const item of pool){
  if(!playedIds.has(item.id)&&pick.length<5)pick.push(item);
 }
 // Once fewer than five unseen items remain, begin a new cycle without
 // repeating within this round. Do not waste the tail of the old deck.
 if(pick.length<5){
  playedIds.clear();
  for(const item of pick)playedIds.add(item.id);
  for(const item of pool){
   if(pick.length>=5)break;
   if(!playedIds.has(item.id)){pick.push(item);playedIds.add(item.id);}
  }
 }else{
  for(const item of pick)playedIds.add(item.id);
 }
 // Mix both visual mechanics within each round without selecting a duplicate.
 for(const kind of ["odd","pattern"]){
  if(pick.some(item=>item.kind===kind))continue;
  const fallback=pool.find(item=>item.kind===kind&&!playedIds.has(item.id)&&!pick.some(q=>q.id===item.id));
  if(fallback){
   const replaced=pick.pop();
   if(replaced)playedIds.delete(replaced.id);
   pick.push(fallback);
   playedIds.add(fallback.id);
  }
 }
 return pick;
}

function stop(){if(clock){clock.stop();clock=null;}}
function text(en,zh){return typeof t==="function"?t(en,zh):en;}
function start(){
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>start(),VQPlayer.route("visual-arcade")))return;
 stop();if(typeof quizClockStop==="function")quizClockStop();
 current=selectNextFive();
 index=0;score=misses=0;selected=-1;done=false;feedback=null;
 mode="visualArcade";
 if(typeof trackGame==="function")trackGame("visual-arcade","start");
 render();
}
function choose(i){
 if(done||mode!=="visualArcade"||selected!==-1)return;
 selected=i;stop();
 if(i===current[index].answer)score++;
 if(typeof VQPlayer!=="undefined")VQPlayer.answer(i===current[index].answer);
 render();
}
function expire(){
 if(done||mode!=="visualArcade"||selected!==-1)return;
 selected=-2;misses++;if(typeof VQPlayer!=="undefined")VQPlayer.answer(false,true);stop();render();
}
function advance(){
 if(mode!=="visualArcade"||selected===-1)return;
 stop();index++;selected=-1;
 if(index>=current.length)return finish();
 render();
}
function relabel(){
 if(mode!=="visualArcade")return;
 const seconds=selected===-1&&clock&&typeof clock.remaining==="function"
  ?Math.max(1,clock.remaining()):15;
 stop();
 render(seconds);
}
function render(seconds=15){
 if(!current.length)return;
 const q=current[index];
 const visible=q.kind==="odd"?q.cells:q.options;
 const correct=selected!==-1;
 const content=q.kind==="odd"
 ?'<div class="vq-visual-grid">'+visible.map((v,i)=>'<button type="button" class="vq-visual-cell'+(correct&&i===q.answer?' correct':'')+'" '+(correct?'disabled':'')+' onclick="VQVisualArcade.choose('+i+')" aria-label="'+text("Tile ","格子 ")+(i+1)+'">'+v+'</button>').join("")+'</div>'
 :'<div class="vq-visual-sequence" aria-label="'+text("Pattern to complete","待完成规律")+'">'+q.sequence.map(v=>'<span>'+v+'</span>').join("")+'</div><div class="vq-visual-options">'+visible.map((v,i)=>'<button type="button" class="'+(correct&&i===q.answer?'correct':'')+'" '+(correct?'disabled':'')+' onclick="VQVisualArcade.choose('+i+')">'+v+'</button>').join("")+'</div>';
 app.innerHTML='<section class="panel"><button class="secondary" onclick="home()">← '+text("Home","首页")+'</button><small>'+text("VISUAL ARCADE · FREE","视觉挑战 · 免费")+' · '+(index+1)+'/5</small><div class="bar"><i style="width:'+((index+(correct?1:0))*20)+'%"></i></div><p id="vq-visual-time" class="quiz-countdown" role="timer">'+text("Time left: ","剩余时间：")+seconds+text(" seconds"," 秒")+'</p><h2>'+text(q.prompt[0],q.prompt[1])+'</h2>'+content+(correct?'<p role="status" class="muted">'+(selected===-2?text("Time up!","时间到！"):selected===q.answer?text("Nicely spotted!","眼力不错！"):text("Not quite!","差一点！"))+' '+text(q.why[0],q.why[1])+'</p><button onclick="VQVisualArcade.advance()">'+(index===4?text("See my score →","查看成绩 →"):text("Next →","下一题 →"))+'</button>':'')+'</section>';
 root.VQQuestionFeedback?.attach(app.firstElementChild,{surface:"visual-arcade",mode:"visual-arcade",questionRef:"visual-arcade:v1:"+q.id,timed:!correct});
 if(correct)document.getElementById("vq-visual-time").textContent=text("Round complete","本题结束");
 else if(typeof VQQuizClock!=="undefined"){
  clock=VQQuizClock.createQuizCountdown({seconds,onTick:left=>{
   const node=document.getElementById("vq-visual-time");
   if(node){node.textContent=text("Time left: ","剩余时间：")+left+text(" seconds"," 秒");node.classList.toggle("is-urgent",left<=5);}
  },onExpire:expire});
  clock.start();
 }
}
function renderResult(){
 if(mode!=="visualArcadeResult"||!feedback)return;
 app.innerHTML='<section class="panel"><small>'+text("YOUR VISUAL SCORE","你的观察力成绩")+'</small><h1>'+score+'/5</h1><p class="result-encouragement">'+(root.VQLocale?root.VQLocale.pair(feedback):text(feedback[0],feedback[1]))+'</p><div class="actions"><button onclick="VQVisualArcade.start()">'+text("Try another five","再挑战五题")+'</button><button class="secondary" onclick="home()">'+text("Other free games","其他免费挑战")+'</button></div></section>';
 root.VQPlayPicks?.recommend?.(app.querySelector(".panel"));
}
function finish(){
 stop();done=true;mode="visualArcadeResult";
 if(typeof trackGame==="function")trackGame("visual-arcade","finish");
 feedback=typeof VQCoach!=="undefined"?VQCoach.make({score,timeouts:misses}):
 ["Nice round!","挑战完成！"];
 renderResult();
}
root.VQVisualArcade=Object.freeze({start,choose,advance,relabel,renderResult,stop,items:ITEMS});
})(typeof window!=="undefined"?window:{});
