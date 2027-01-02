/* Original FREE visual arcade: drawn shapes and spatial patterns, not text-only
   arithmetic. Offline, all ages, no network, no personal analytics. */
(function(root){
"use strict";
// The diagram is rendered by the sequence component. Only the rule belongs in the heading.
const visualCopy={
 "en": {
  "p1": "The arrow turns 90° clockwise each time. Which way will it point next?",
  "p2": "The same three shapes repeat in order. Which shape comes next?",
  "p3": "The shaded side switches each time. Which circle comes next?",
  "p4": "The arrow turns 90° clockwise each time. Which corner will it point to next?",
  "p5": "The two colours alternate. Which comes next?",
  "p6": "The same three stars repeat in order. Which star comes next?",
  "p7": "The triangle rotates 90° clockwise each time. Which way will it point next?",
  "p8": "Solid and hollow diamonds alternate. Which comes next?",
  "w1": "The last arrow points left. A quarter turn clockwise makes it point up.",
  "w4": "The last arrow points up and left. A quarter turn clockwise makes it point up and right.",
  "circle": "Which circle is hollow?",
  "circleWhy": "Only the circle in the centre is hollow.",
  "triangleWhy": "Only one triangle points down. All the others point up.",
  "square": "Which square is hollow?",
  "squareWhy": "Only the square on the left of the middle row is hollow."
 },
 "zh-CN": {
  "p1": "箭头每次顺时针转四分之一圈。下一个箭头指向哪边？",
  "p2": "这三种图形按同样的顺序重复出现。下一个是什么？",
  "p3": "圆的左半边和右半边交替涂色。下一个圆是哪一个？",
  "p4": "箭头每次顺时针转 90 度。下一个箭头指向哪个角？",
  "p5": "两种颜色交替出现。下一个圆点是什么颜色？",
  "p6": "星星每三颗一组，按同样的顺序重复。下一颗是哪一种？",
  "p7": "三角形每次顺时针转四分之一圈。接下来它的尖角朝哪边？",
  "p8": "实心和空心菱形交替出现。下一个是哪一种？",
  "w1": "最后一个箭头朝左，顺时针转四分之一圈后就朝上。",
  "w4": "最后一个箭头指向左上方，顺时针转 90 度后指向右上方。",
  "circle": "找出唯一的空心圆。",
  "circleWhy": "只有正中间的圆是空心的，其他圆都是实心的。",
  "triangleWhy": "只有一个三角形朝下，其余都朝上。",
  "square": "找出唯一的空心正方形。",
  "squareWhy": "只有第二行最左边的正方形是空心的。"
 },
 "zh-TW": {
  "p1": "箭頭每次順時針轉四分之一圈。下一個箭頭指向哪邊？",
  "p2": "這三種圖形按相同的順序重複出現。下一個是什麼？",
  "p3": "圓的左半邊和右半邊交替塗色。下一個圓是哪一個？",
  "p4": "箭頭每次順時針轉 90 度。下一個箭頭指向哪個角？",
  "p5": "兩種顏色交替出現。下一個圓點是什麼顏色？",
  "p6": "星星每三顆一組，按相同的順序重複。下一顆是哪一種？",
  "p7": "三角形每次順時針轉四分之一圈。接下來它的尖角朝哪邊？",
  "p8": "實心和空心菱形交替出現。下一個是哪一種？",
  "w1": "最後一個箭頭朝左，順時針轉四分之一圈後就朝上。",
  "w4": "最後一個箭頭指向左上方，順時針轉 90 度後指向右上方。",
  "circle": "找出唯一的空心圓。",
  "circleWhy": "只有正中間的圓是空心的，其他圓都是實心的。",
  "triangleWhy": "只有一個三角形朝下，其餘都朝上。",
  "square": "找出唯一的空心正方形。",
  "squareWhy": "只有第二排最左邊的正方形是空心的。"
 },
 "es": {
  "p1": "La flecha gira un cuarto de vuelta en sentido horario. ¿Hacia dónde apuntará ahora?",
  "p2": "Las tres figuras se repiten en el mismo orden. ¿Cuál sigue?",
  "p3": "La mitad sombreada cambia de lado cada vez. ¿Qué círculo sigue?",
  "p4": "La flecha gira 90° en sentido horario en cada paso. ¿A qué esquina apuntará ahora?",
  "p5": "Los dos colores se alternan. ¿Cuál sigue?",
  "p6": "Cada grupo de tres estrellas se repite en el mismo orden. ¿Qué estrella sigue?",
  "p7": "El triángulo gira un cuarto de vuelta en sentido horario cada vez. ¿Hacia dónde apuntará ahora?",
  "p8": "Se alternan rombos con relleno y sin él. ¿Cuál sigue?",
  "w1": "La última flecha apunta a la izquierda. Al girar un cuarto de vuelta en sentido horario, apunta hacia arriba.",
  "w4": "La última flecha apunta hacia arriba a la izquierda. Al girar 90° en sentido horario, apunta hacia arriba a la derecha.",
  "circle": "¿Qué círculo no tiene relleno?",
  "circleWhy": "Solo el círculo del centro está vacío.",
  "triangleWhy": "Solo un triángulo apunta hacia abajo. Los demás apuntan hacia arriba.",
  "square": "¿Qué cuadrado no tiene relleno?",
  "squareWhy": "Solo está vacío el cuadrado de la izquierda en la fila central."
 },
 "pt-BR": {
  "p1": "A seta gira um quarto de volta no sentido horário a cada passo. Para onde ela vai apontar agora?",
  "p2": "As três figuras se repetem na mesma ordem. Qual é a próxima?",
  "p3": "A metade pintada muda de lado a cada passo. Qual é o próximo círculo?",
  "p4": "A seta gira 90° no sentido horário a cada passo. Para qual canto ela vai apontar agora?",
  "p5": "As duas cores se alternam. Qual é a próxima?",
  "p6": "O grupo de três estrelas se repete na mesma ordem. Qual é a próxima estrela?",
  "p7": "O triângulo gira um quarto de volta no sentido horário a cada passo. Para onde vai apontar agora?",
  "p8": "Os losangos com e sem preenchimento se alternam. Qual é o próximo?",
  "w1": "A última seta aponta para a esquerda. Ao girar um quarto de volta no sentido horário, ela aponta para cima.",
  "w4": "A última seta aponta para o canto superior esquerdo. Ao girar 90° no sentido horário, ela aponta para o canto superior direito.",
  "circle": "Qual círculo está sem preenchimento?",
  "circleWhy": "Só o círculo do centro está sem preenchimento.",
  "triangleWhy": "Só um triângulo aponta para baixo. Os outros apontam para cima.",
  "square": "Qual quadrado está sem preenchimento?",
  "squareWhy": "Só o primeiro quadrado da segunda linha está sem preenchimento."
 },
 "de": {
  "p1": "Der Pfeil dreht sich jedes Mal um 90° im Uhrzeigersinn. Wohin zeigt er als Nächstes?",
  "p2": "Die drei Formen wiederholen sich in derselben Reihenfolge. Welche kommt als Nächstes?",
  "p3": "Die ausgefüllte Hälfte wechselt jedes Mal die Seite. Welcher Kreis folgt?",
  "p4": "Der Pfeil dreht sich jedes Mal um 90° im Uhrzeigersinn. In welche Ecke zeigt er als Nächstes?",
  "p5": "Die beiden Farben wechseln sich ab. Welche folgt?",
  "p6": "Die Dreiergruppe aus Sternen wiederholt sich. Welcher Stern kommt als Nächstes?",
  "p7": "Das Dreieck dreht sich jedes Mal um 90° im Uhrzeigersinn. Wohin zeigt es als Nächstes?",
  "p8": "Ausgefüllte und leere Rauten wechseln sich ab. Welche folgt?",
  "w1": "Der letzte Pfeil zeigt nach links. Nach einer Vierteldrehung im Uhrzeigersinn zeigt er nach oben.",
  "w4": "Der letzte Pfeil zeigt nach links oben. Nach einer Drehung um 90° im Uhrzeigersinn zeigt er nach rechts oben.",
  "circle": "Welcher Kreis ist nicht ausgefüllt?",
  "circleWhy": "Nur der Kreis in der Mitte ist nicht ausgefüllt.",
  "triangleWhy": "Nur ein Dreieck zeigt nach unten. Alle anderen zeigen nach oben.",
  "square": "Welches Quadrat ist nicht ausgefüllt?",
  "squareWhy": "Nur das linke Quadrat in der mittleren Reihe ist nicht ausgefüllt."
 },
 "fr": {
  "p1": "La flèche tourne d’un quart de tour dans le sens des aiguilles d’une montre à chaque étape. Où pointera-t-elle ensuite ?",
  "p2": "Les trois formes se répètent dans le même ordre. Quelle est la suivante ?",
  "p3": "La moitié coloriée change de côté à chaque étape. Quel cercle vient ensuite ?",
  "p4": "La flèche tourne de 90° dans le sens des aiguilles d’une montre à chaque étape. Vers quel coin pointera-t-elle ensuite ?",
  "p5": "Les deux couleurs alternent. Quelle est la suivante ?",
  "p6": "Le même groupe de trois étoiles se répète. Quelle étoile vient ensuite ?",
  "p7": "Le triangle tourne d’un quart de tour dans le sens des aiguilles d’une montre à chaque étape. Où pointera-t-il ensuite ?",
  "p8": "Les losanges pleins et vides alternent. Quel est le suivant ?",
  "w1": "La dernière flèche pointe vers la gauche. Après un quart de tour dans le sens des aiguilles d’une montre, elle pointe vers le haut.",
  "w4": "La dernière flèche pointe en haut à gauche. Après une rotation de 90° dans le sens des aiguilles d’une montre, elle pointe en haut à droite.",
  "circle": "Quel cercle est vide ?",
  "circleWhy": "Seul le cercle du centre est vide.",
  "triangleWhy": "Un seul triangle pointe vers le bas. Tous les autres pointent vers le haut.",
  "square": "Quel carré est vide ?",
  "squareWhy": "Seul le carré de gauche de la rangée du milieu est vide."
 },
 "ja": {
  "p1": "矢印は毎回時計回りに90度回ります。次はどちらを向く？",
  "p2": "3つの図形が同じ順番で繰り返されます。次はどれ？",
  "p3": "色のついた半分が左右交互に入れ替わります。次はどの丸？",
  "p4": "矢印は毎回時計回りに90度回ります。次はどの角を指す？",
  "p5": "2色が交互に並んでいます。次は何色？",
  "p6": "星が3つずつ同じ順番で繰り返されます。次はどの星？",
  "p7": "三角形は毎回時計回りに90度回ります。次はどちらを向く？",
  "p8": "塗りつぶしたひし形と白抜きのひし形が交互に並んでいます。次はどれ？",
  "w1": "最後の矢印は左向きです。時計回りに90度回すと上を向きます。",
  "w4": "最後の矢印は左上を指しています。時計回りに90度回すと右上を指します。",
  "circle": "白抜きの丸はどれ？",
  "circleWhy": "真ん中の丸だけが白抜きです。",
  "triangleWhy": "下向きの三角形は1つだけで、ほかはすべて上向きです。",
  "square": "白抜きの正方形はどれ？",
  "squareWhy": "真ん中の段の左端にある正方形だけが白抜きです。"
 },
 "ko": {
  "p1": "화살표가 매번 시계 방향으로 90도씩 돌아요. 다음에는 어디를 가리킬까요?",
  "p2": "세 도형이 같은 순서로 반복돼요. 다음은 어떤 도형일까요?",
  "p3": "원의 왼쪽과 오른쪽이 번갈아 색칠돼요. 다음은 어떤 원일까요?",
  "p4": "화살표가 매번 시계 방향으로 90도씩 돌아요. 다음에는 어느 모서리를 가리킬까요?",
  "p5": "두 색이 번갈아 나와요. 다음은 무슨 색일까요?",
  "p6": "별 세 개가 같은 순서로 반복돼요. 다음은 어떤 별일까요?",
  "p7": "삼각형이 매번 시계 방향으로 90도씩 돌아요. 다음에는 어느 쪽을 향할까요?",
  "p8": "속이 찬 마름모와 빈 마름모가 번갈아 나와요. 다음은 어느 쪽일까요?",
  "w1": "마지막 화살표는 왼쪽을 가리켜요. 시계 방향으로 90도 돌리면 위쪽을 가리켜요.",
  "w4": "마지막 화살표는 왼쪽 위를 가리켜요. 시계 방향으로 90도 돌리면 오른쪽 위를 가리켜요.",
  "circle": "속이 빈 원은 어느 것일까요?",
  "circleWhy": "가운데 원만 속이 비어 있어요.",
  "triangleWhy": "삼각형 하나만 아래를 향하고 나머지는 모두 위를 향해요.",
  "square": "속이 빈 정사각형은 어느 것일까요?",
  "squareWhy": "가운데 줄 맨 왼쪽 정사각형만 속이 비어 있어요."
 },
 "id": {
  "p1": "Panah berputar seperempat putaran searah jarum jam setiap kali. Ke mana arah panah berikutnya?",
  "p2": "Ketiga bentuk berulang dalam urutan yang sama. Bentuk apa yang muncul berikutnya?",
  "p3": "Sisi lingkaran yang diarsir bergantian antara kiri dan kanan. Lingkaran mana yang berikutnya?",
  "p4": "Panah berputar 90° searah jarum jam setiap kali. Sudut mana yang ditunjuk panah berikutnya?",
  "p5": "Kedua warna muncul bergantian. Apa warna berikutnya?",
  "p6": "Kelompok tiga bintang berulang dalam urutan yang sama. Bintang mana yang berikutnya?",
  "p7": "Segitiga berputar seperempat putaran searah jarum jam setiap kali. Ke mana arah segitiga berikutnya?",
  "p8": "Belah ketupat berisi dan kosong muncul bergantian. Mana yang berikutnya?",
  "w1": "Panah terakhir mengarah ke kiri. Setelah diputar seperempat putaran searah jarum jam, panah mengarah ke atas.",
  "w4": "Panah terakhir mengarah ke kiri atas. Setelah diputar 90° searah jarum jam, panah mengarah ke kanan atas.",
  "circle": "Lingkaran mana yang kosong?",
  "circleWhy": "Hanya lingkaran di tengah yang kosong.",
  "triangleWhy": "Hanya satu segitiga mengarah ke bawah. Yang lain mengarah ke atas.",
  "square": "Persegi mana yang kosong?",
  "squareWhy": "Hanya persegi paling kiri di baris tengah yang kosong."
 }
};
root.VQLocale?.register?.("visualRules",visualCopy);
function copy(key){return [visualCopy.en[key],visualCopy["zh-CN"][key]];}
const ITEMS=[
 {id:"odd-1",kind:"odd",prompt:["Spot the symbol that faces a different direction.","找出朝向不同的符号。"],cells:["↑","↑","↑","↑","↑","↑","↓","↑","↑"],answer:6,why:["One arrow points down while all the others point up.","只有一个箭头朝下，其他都朝上。"]},
 {id:"odd-2",kind:"odd",prompt:["One shape has an extra corner. Find it.","其中一个图形角数不同，找出来。"],cells:["◆","◆","◆","◆","■","◆","◆","◆","◆"],answer:4,why:["The square has four corners, while each diamond shown is a rotated square too. This is an invalid visual distinction.","这题存在歧义，暂不使用。"],disabled:true},
 {id:"odd-3",kind:"odd",prompt:["Find the differently coloured dot.","找出颜色不同的圆点。"],cells:["🔵","🔵","🔵","🔵","🔵","🔵","🔵","🟣","🔵"],answer:7,why:["The purple dot is different from the blue dots.","紫色圆点与其他蓝色圆点不同。"]},
 {id:"odd-4",kind:"odd",prompt:["Which arrow is tilted differently?","哪个箭头倾斜方向不同？"],cells:["↗","↗","↗","↗","↗","↖","↗","↗","↗"],answer:5,why:["One arrow points up and left. All the others point up and right.","只有一个箭头指向左上方，其余都指向右上方。"]},
 {id:"odd-5",kind:"odd",prompt:["Tap the smiley that is upside down.","点出唯一倒着的笑脸。"],cells:["🙂","🙂","🙂","🙂","🙂","🙃","🙂","🙂","🙂"],answer:5,why:["One smiley is upside down.","只有一个笑脸是倒过来的。"]},
 {id:"odd-6",kind:"odd",prompt:copy("circle"),cells:["●","●","●","●","○","●","●","●","●"],answer:4,why:copy("circleWhy")},
 {id:"odd-7",kind:"odd",prompt:["Which triangle points a different way?","哪个三角形朝向不同？"],cells:["▲","▲","▲","▲","▲","▲","▲","▼","▲"],answer:7,why:copy("triangleWhy")},
 {id:"odd-8",kind:"odd",prompt:copy("square"),cells:["■","■","■","□","■","■","■","■","■"],answer:3,why:copy("squareWhy")},
 {id:"pattern-1",kind:"pattern",prompt:copy("p1"),sequence:["↑","→","↓","←","?"],options:["↑","→","↓","←"],answer:0,why:copy("w1")},
 {id:"pattern-2",kind:"pattern",prompt:copy("p2"),sequence:["●","▲","■","●","▲","?"],options:["◆","■","●","▲"],answer:1,why:["Circle, triangle, square repeats in groups of three.","圆形、三角形、正方形每三个一组重复。"]},
 {id:"pattern-3",kind:"pattern",prompt:copy("p3"),sequence:["◐","◑","◐","◑","?"],options:["●","◑","◐","○"],answer:2,why:["The half-filled circle alternates left, right, left, right.","半圆填充方向左右交替，接下来是左半边填充。"]},
 {id:"pattern-4",kind:"pattern",prompt:copy("p4"),sequence:["↗","↘","↙","↖","?"],options:["↖","↙","↘","↗"],answer:3,why:copy("w4")},
 {id:"pattern-5",kind:"pattern",prompt:copy("p5"),sequence:["🔴","🔵","🔴","🔵","?"],options:["🔴","🟡","🟢","🔵"],answer:0,why:["Red and blue alternate, so red is next.","红蓝两色交替，因此下一项是红色。"]},
 {id:"pattern-6",kind:"pattern",prompt:copy("p6"),sequence:["★","★","☆","★","★","☆","?"],options:["☆","★","●","■"],answer:1,why:["Two solid stars and one hollow star repeat.","两个实心星星接一个空心星星，重复循环。"]},
 {id:"pattern-7",kind:"pattern",prompt:copy("p7"),sequence:["◀","▲","▶","▼","?"],options:["▲","▶","◀","▼"],answer:2,why:["The direction turns 90° clockwise, starting from left.","方向从左开始每次顺时针转90度，下一项回到左。"]},
 {id:"pattern-8",kind:"pattern",prompt:copy("p8"),sequence:["◆","◇","◆","◇","?"],options:["◇","▲","■","◆"],answer:3,why:["Solid and outline diamonds alternate; solid is next.","实心菱形与空心菱形交替，下一项为实心。"]}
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
 const q=current[index];
 if(!Number.isInteger(i)||i<0||i>=(q.cells||q.options).length)return;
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
 app.innerHTML='<section class="panel"><button class="secondary" onclick="home()">← '+text("Home","首页")+'</button><small>'+text("VISUAL ARCADE · FREE","视觉挑战 · 免费")+' · '+(index+1)+'/5</small><div class="bar"><i style="width:'+((index+(correct?1:0))*20)+'%"></i></div>'+(correct?'':'<p id="vq-visual-time" class="quiz-countdown" role="timer">'+text("Time left: ","剩余时间：")+seconds+text(" seconds"," 秒")+'</p>')+'<h2>'+text(q.prompt[0],q.prompt[1])+'</h2>'+content+(correct?'<p role="status" class="muted">'+(selected===-2?text("Time up!","时间到！"):selected===q.answer?text("Nicely spotted!","眼力不错！"):text("Not quite!","差一点！"))+' '+text(q.why[0],q.why[1])+'</p><button onclick="VQVisualArcade.advance()">'+(index===4?text("See my score →","查看成绩 →"):text("Next →","下一题 →"))+'</button>':'')+'</section>';
 root.VQQuestionFeedback?.attach(app.firstElementChild,{surface:"visual-arcade",mode:"visual-arcade",questionRef:"visual-arcade:v1:"+q.id,timed:!correct});
 if(!correct&&typeof VQQuizClock!=="undefined"){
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
 ["Round complete","挑战完成！"];
 renderResult();
}
root.VQVisualArcade=Object.freeze({start,choose,advance,relabel,renderResult,stop,items:ITEMS});
})(typeof window!=="undefined"?window:{});
