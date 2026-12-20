/* Procedural loop repairs and clock reconstructions. */
(function (w) {
"use strict";
const games = w.VQTwists = w.VQTwists || {};
function svgNode(tag, attrs, parent) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
  if (parent) parent.append(node);
  return node;
}
const directions = [[0,-1],[1,0],[0,1],[-1,0]], arrows = ["↑","→","↓","←"];
function trace(program) {
  const points=[[0,0]], seen=new Set(["0,0"]);
  let collision=0;
  for (const d of program) {
    const [x,y]=points[points.length-1], [dx,dy]=directions[d], next=[x+dx,y+dy];
    if (!collision && seen.has(String(next)) && !(points.length===program.length && String(next)==="0,0")) collision=points.length;
    points.push(next);
    seen.add(String(next));
  }
  return {points, collision, valid:!collision && String(points[program.length])==="0,0"};
}
function flipped(program, edits) {
  return program.map((d,i)=>edits.includes(i)?(d+2)%4:d);
}
// Grow a closed walk by replacing one edge with the other three sides of a square.
// Reject self intersections, then admit corruptions with exactly one valid repair.
function makeLoop(rand, count) {
  const heading=rand(4), hand=rand(2)?1:3;
  let walk=[0,1,2,3].map(i=>(heading+hand*i)%4);
  const expansions=(count===1?2:4)+rand(2);
  for(let k=0;k<expansions;k++){
    const variants=[];
    walk.forEach((d,i)=>{
      for(const turn of [1,3]){
        const test=walk.slice();
        test.splice(i,1,(d+turn)%4,d,(d+4-turn)%4);
        if(trace(test).valid) variants.push(test);
      }
    });
    walk=variants[rand(variants.length)];
  }
  const repairs=[];
  for(let i=0;i<walk.length;i++){
    if(count===1) repairs.push([i]);
    else for(let j=i+1;j<walk.length;j++) repairs.push([i,j]);
  }
  const offset=rand(repairs.length);
  for(let i=0;i<repairs.length;i++){
    const solution=repairs[(offset+i)%repairs.length], broken=flipped(walk,solution);
    if(trace(broken).valid) continue;
    if(!repairs.some(edit=>edit!==solution && trace(flipped(broken,edit)).valid)) return {broken,solution};
  }
  // A rectangle has a uniquely repairable pair of perpendicular corner steps.
  const rect=Array.from({length:count===1?8:12},(_,i)=>(heading+Math.floor(i/(count+1)))%4);
  const solution=count===1?[0]:[0,3];
  return {broken:flipped(rect,solution),solution};
}
games.route=function(ctx) {
  const {root,pro,rand,tr,el,button,finish,signal,active}=ctx;
  const limit=pro?2:1, {broken,solution}=makeLoop(rand,limit);
  const box=el("div","tp-stage"), screen=el("div","tp-monitor");
  const prompt=tr(
    "Reverse "+limit+" arrow"+(pro?"s":"")+" to get home on the last move. No earlier revisits.",
    "反转"+limit+"个箭头，让小车在最后一步回家。此前不能重复经过任何格子。",
    "反轉"+limit+"個箭頭，讓小車在最後一步回家。之前不能重複經過任何格子。",
    "Invierte "+limit+(pro?" flechas":" flecha")+" para volver a casa en el último paso. No repitas casillas antes.",
    "Inverta "+limit+(pro?" setas":" seta")+" para voltar para casa no último passo. Não repita casas antes disso.",
    "矢印を"+limit+"本反転し、最後の一歩で家に戻ろう。それまで同じマスは通れない。",
    "Kehre "+limit+(pro?" Pfeile":" Pfeil")+" um. Erst im letzten Schritt geht es zurück nach Hause. Vorher kein Feld zweimal betreten.",
    "Inverse "+limit+(pro?" flèches":" flèche")+" pour rentrer au dernier pas. Ne repasse sur aucune case avant.",
    "Balik "+limit+" panah agar pulang tepat pada langkah terakhir. Jangan lewati petak yang sama sebelumnya.",
    "화살표 "+limit+"개를 반대로 바꿔 마지막 걸음에 집으로 돌아오세요. 그전에는 같은 칸을 두 번 지나지 마세요.");
  const step=tr("Step","单步","單步","Paso","Passo","一歩","Schritt","Pas","Langkah","한 걸음");
  const play=tr("Play","播放","播放","Reproducir","Reproduzir","再生","Abspielen","Lecture","Putar","재생");
  const pause=tr("Pause","暂停","暫停","Pausa","Pausar","一時停止","Pause","Pause","Jeda","일시 정지");
  const reset=tr("Reset","重置","重設","Reiniciar","Reiniciar","リセット","Zurücksetzen","Réinitialiser","Atur ulang","초기화");
  const turn=tr("Reversed","已反转","已反轉","Invertidas","Invertidas","反転","Umgekehrt","Inversées","Dibalik","반전");
  const repeat=tr("Repeated square","重复格子","重複格子","Casilla repetida","Casa repetida","重複マス","Feld wiederholt","Case répétée","Petak berulang","중복 칸");
  const home=tr("Home","家","家","Casa","Casa","家","Zuhause","Maison","Rumah","집");
  const stats=el("div","tp-stats"), progress=el("span"), flippedCount=el("span");
  stats.append(progress,flippedCount);
  const board=svgNode("svg",{viewBox:"0 0 360 212","aria-hidden":"true",class:"tp-plot"});
  const track=el("div","tp-program"), controls=el("div","tp-controls");
  const tools=el("div","tp-tools"), status=el("span","tp-status");
  status.setAttribute("aria-live","polite");
  let edits=[], cursor=0, timer=null, run, robot, dots, finished=false;
  const switches=broken.map((_,i)=>{
    const sw=button("",()=>{
      if(finished || !active())return;
      stop();
      if(edits.includes(i)) edits=edits.filter(j=>j!==i);
      else if(limit===1) edits=[i];
      else if(edits.length<limit) edits.push(i);
      else return;
      cursor=0; draw();
    },"tp-arrow");
    sw.append(el("small","",String(i+1)),el("span"));
    track.append(sw);
    return sw;
  });
  function stop(){
    if(timer!==null) clearInterval(timer);
    timer=null;
    playButton.textContent="▶ "+play;
  }
  function renderStep(){
    const collided=run.collision && cursor>=run.collision;
    const label=collided?repeat:!cursor || String(run.points[cursor])==="0,0"?home:step;
    status.textContent=label+" · "+cursor+"/"+broken.length;
    status.classList.toggle("tp-alert",!!collided);
    progress.textContent=step+" "+cursor+" / "+broken.length;
    switches.forEach((sw,i)=>sw.classList.toggle("tp-live",i===cursor-1));
    dots.forEach((part,i)=>{
      part.setAttribute("opacity",i<cursor?"1":"0.19");
      if(i<cursor && collided && i>=run.collision-1)part.setAttribute("stroke","#ffae83");
      else part.setAttribute("stroke","#65e0d3");
    });
    robot.style.transform="translate("+run.xy[cursor][0]+"px,"+run.xy[cursor][1]+"px)";
    if(cursor===broken.length)stop();
  }
  function draw(){
    const code=flipped(broken,edits);
    run=trace(code);
    board.replaceChildren();
    const xs=run.points.map(p=>p[0]), ys=run.points.map(p=>p[1]);
    const left=Math.min(...xs), right=Math.max(...xs), top=Math.min(...ys), bottom=Math.max(...ys);
    const size=Math.min(42,310/(right-left || 1),164/(bottom-top || 1));
    const x0=180-(left+right)*size/2, y0=106-(top+bottom)*size/2;
    run.xy=run.points.map(([x,y])=>[x0+x*size,y0+y*size]);
    for(let x=x0%size;x<360;x+=size)for(let y=y0%size;y<212;y+=size)
      svgNode("circle",{cx:x,cy:y,r:1.7,fill:"#525c80"},board);
    dots=run.xy.slice(1).map(([x,y],i)=>svgNode("line",{x1:run.xy[i][0],y1:run.xy[i][1],x2:x,y2:y,"stroke-width":4,"stroke-linecap":"round"},board));
    const origin=svgNode("g",{transform:"translate("+x0+" "+y0+")"},board);
    svgNode("circle",{r:18,fill:"#24294c",stroke:"#c8f76a","stroke-width":2},origin);
    svgNode("path",{d:"M-11 -1 L0 -11 L11 -1 L8 -1 V9 H2 V2 H-2 V9 H-8 V-1Z",fill:"#c8f76a"},origin);
    robot=svgNode("g",{class:"tp-robot"},board);
    svgNode("rect",{x:-11,y:-9,width:22,height:18,rx:6,fill:"#faf7ff",stroke:"#121933","stroke-width":2},robot);
    svgNode("rect",{x:-8,y:-5,width:16,height:10,rx:4,fill:"#28253e"},robot);
    for(const cx of [-4,4])svgNode("circle",{cx,cy:0,r:1.9,fill:"#65e0d3"},robot);
    flippedCount.textContent=turn+" "+edits.length+" / "+limit;
    switches.forEach((sw,i)=>{
      sw.lastChild.textContent=arrows[code[i]];
      sw.setAttribute("aria-pressed",String(edits.includes(i)));
      sw.setAttribute("aria-label",step+" "+(i+1)+" "+arrows[code[i]]);
      sw.disabled=limit===2 && edits.length===limit && !edits.includes(i);
    });
    submit.disabled=edits.length!==limit;
    renderStep();
  }
  function advance(){
    if(!active()||finished){stop();return;}
    cursor=cursor===broken.length?1:cursor+1;
    renderStep();
  }
  const playButton=button("▶ "+play,()=>{
    if(timer!==null){stop();return;}
    if(cursor===broken.length){cursor=0;renderStep();}
    playButton.textContent="Ⅱ "+pause;
    timer=setInterval(advance,455);
    advance();
  },"tw-minor");
  controls.append(playButton,button("↦ "+step,()=>{stop();advance();},"tw-minor"),button("↺ "+reset,()=>{stop();cursor=0;edits=[];draw();},"tw-minor"));
  const submit=button(tr("Confirm route","确认路线","確認路線","Confirmar ruta","Confirmar rota","ルートを決定","Weg bestätigen","Valider le trajet","Konfirmasi rute","경로 확정"),()=>{
    if(finished || !active() || edits.length!==limit)return;
    finished=true;stop();cursor=broken.length;renderStep();
    const repair=solution.map(i=>(i+1)+" ("+arrows[broken[i]]+" → "+arrows[(broken[i]+2)%4]+")").join(", ");
    const why=tr("Only these reversals make a single loop","只有这些改动能走出一条不重复的闭合路线","只有這些改動能走出不重複的封閉路線","Solo estos cambios forman un único circuito sin repeticiones","Só estas inversões fecham o percurso sem repetir casas","重複せず一周できる反転箇所","Nur so schließt sich der Weg ohne Wiederholung","Seules ces inversions forment une boucle sans répétition","Hanya pembalikan ini membentuk satu putaran tanpa pengulangan","중복 없이 한 바퀴 도는 유일한 반전 위치");
    finish(run.valid,why+" · "+repair);
  },"tw-go");
  signal.addEventListener("abort",stop,{once:true});
  screen.append(stats,board,status);
  tools.append(controls,track);
  box.append(el("p","tw-prompt",prompt),screen,tools,submit);
  root.append(box);
  draw();
};
function clockTime(t){
  const v=(1440+t)%1440;
  return String(Math.floor(v/60)).padStart(2,"0")+":"+String(v%60).padStart(2,"0");
}
// A witness window intersects the alarm interval at one endpoint. For pro,
// two independent corrected clocks constrain the interior of a wider window.
games.bell=function(ctx){
  const {root,pro,rand,tr,el,button,finish,active}=ctx;
  const base=(9+rand(14))*60+10+rand(27), length=pro?12:7+rand(3);
  const early=!!rand(2), answer=base+(pro?3+rand(7):early?1:length-1);
  const span=3+rand(3), wait=2+rand(3), lag=2+rand(3);
  const diffA=(2+rand(4))*(rand(2)?1:-1), diffB=(2+rand(4))*-Math.sign(diffA);
  const alarm=answer+wait+(early?0:span), warning=answer-lag-(early?0:span);
  const ref=base-7;
  const board=el("div","tp-stage"), clues=el("div","tp-evidence");
  const prompt=tr(
    "Find the actual time the vault opened, to the minute. Each clock’s offset stays constant.",
    "推算金库开门的实际时刻，精确到分钟。每只钟与实际时间的偏差保持不变。",
    "推算金庫開門的實際時刻，精確到分鐘。每個時鐘與實際時間的偏差保持不變。",
    "Averigua la hora real en que se abrió la caja fuerte, al minuto exacto. El desfase de cada reloj es constante.",
    "Descubra a hora real em que o cofre foi aberto, com precisão de um minuto. O desvio de cada relógio é constante.",
    "金庫が実際に開いた時刻を分単位で答えよう。各時計のずれは一定です。",
    "Wann wurde der Tresor tatsächlich geöffnet? Gib die genaue Uhrzeit in Stunden und Minuten an. Die Abweichung jeder Uhr bleibt konstant.",
    "Trouve l’heure réelle de l’ouverture du coffre à la minute près. Le décalage de chaque horloge reste constant.",
    "Tentukan waktu sebenarnya saat brankas dibuka hingga hitungan menit. Selisih setiap jam terhadap waktu sebenarnya tetap.",
    "금고가 실제로 열린 시각을 분 단위로 맞춰 보세요. 각 시계의 오차는 일정해요."
  );
  const windowStart=clockTime(base+1), windowEnd=clockTime(base+length-1);
  const witness=tr("Possible minutes, endpoints included","可选开门时间，含首尾","開門時間範圍，含首尾","Minutos posibles, incluidos ambos extremos","Minutos possíveis, incluindo os extremos","開いた時刻の範囲（両端を含む）","Mögliche Uhrzeiten, beide Grenzen inklusive","Plage possible, bornes incluses","Waktu yang mungkin, termasuk kedua batas","가능한 시각 범위, 양 끝 포함");
  const bell=tr("Bell","铃响","響鈴","Timbre","Campainha","ベル","Glocke","Sonnerie","Bel","벨");
  const sensor=tr("Sensor","感应器","感應器","Sensor","Sensor","センサー","Sensor","Capteur","Sensor","센서");
  const offset=tr("Clock error","钟表误差","時鐘誤差","Desajuste","Desvio","時計のずれ","Abweichung","Décalage","Selisih jam","시계 오차");
  const fast=tr("fast","快","快","de adelanto","adiantado","進み","vor","d’avance","lebih cepat","빠름");
  const slow=tr("slow","慢","慢","de retraso","atrasado","遅れ","nach","de retard","lebih lambat","느림");
  const unit=tr("min","分钟","分鐘","min","min","分","Min.","min","menit","분");
  const minutes=n=>n+(/^(ja|ko)$/.test(ctx.lang)?"":" ")+unit;
  const later=tr("after opening","开门后","開門後","tras abrirse","após a abertura","開いた後","nach Öffnung","après ouverture","setelah dibuka","열린 후");
  const before=tr("before opening","开门前","開門前","antes de abrirse","antes da abertura","開く前","vor Öffnung","avant ouverture","sebelum dibuka","열리기 전");
  const actual=tr("Real time","实际时间","實際時間","Hora real","Hora real","実際の時刻","Echte Uhrzeit","Heure réelle","Waktu sebenarnya","실제 시각");
  const opening=tr("Opening","开门","開門","Apertura","Abertura","開いた時刻","Öffnung","Ouverture","Dibuka","열린 시각");
  const inspector=el("div","tp-window");
  inspector.append(el("span","",witness),el("b","",windowStart+" – "+windowEnd));
  clues.append(inspector);
  if(pro)clues.append(el("p","tp-sync",tr(
    "Clock check at the same instant","同一时刻的对时记录","同一時刻的校時紀錄","Lecturas simultáneas","Leituras no mesmo instante","同じ瞬間の時計表示","Gleichzeitige Uhranzeigen","Relevés au même instant","Pembacaan serentak","같은 순간의 시계 표시"
  )+" · "+actual+" "+clockTime(ref)+" / A "+clockTime(ref+diffA)+" / B "+clockTime(ref+diffB)));
  function record(letter,event,log,delay,relative){
    const row=el("div","tp-log");
    const name=el("div","tp-head");
    name.append(el("strong","",letter+" · "+event),el("b","",clockTime(log)));
    row.append(name,el("div","tp-delay",relative+" · "+delay+"–"+minutes(delay+span)));
    if(!pro){
      const amount=minutes(Math.abs(diffA)), direction=diffA>0?fast:slow;
      const description=ctx.lang.startsWith("zh")?direction+" "+amount:amount+(ctx.lang==="ja"?"":" ")+direction;
      row.append(el("div","tp-offset",offset+" · "+description));
    }
    clues.append(row);
  }
  record("A",bell,alarm+diffA,wait,later);
  if(pro)record("B",sensor,warning+diffB,lag,before);
  const dial=el("div","tp-dial"), cluster=el("div","tp-cluster");
  const clock=svgNode("svg",{viewBox:"0 0 160 160","aria-hidden":"true",class:"tp-clock"});
  svgNode("circle",{cx:80,cy:80,r:76,fill:"#131b35",stroke:"#495679","stroke-width":2},clock);
  for(let i=0;i<60;i++)svgNode("line",{x1:80,x2:80,y1:10,y2:i%5?13:18,transform:"rotate("+i*6+" 80 80)",stroke:i%5?"#4b5679":"#c0c8e2","stroke-width":i%5?1.5:3,"stroke-linecap":"round"},clock);
  for(let i=1;i<=12;i++){
    const r=i*Math.PI/6;
    svgNode("text",{x:80+48*Math.sin(r),y:84-48*Math.cos(r),"text-anchor":"middle",fill:"#c3cdea","font-size":12,"font-weight":600},clock).textContent=i;
  }
  const hand=(end,width,color)=>svgNode("line",{x1:80,y1:85,x2:80,y2:end,stroke:color,"stroke-width":width,"stroke-linecap":"round"},clock);
  const hour=hand(50,6,"#b89aff"), minute=hand(23,4,"#65e0d3");
  svgNode("circle",{cx:80,cy:80,r:4,fill:"#fff"},clock);
  const picker=el("div","tp-picker"), reading=el("output","tp-time"), nudges=el("div","tp-nudges");
  const range=el("input","tp-range");
  range.type="range"; range.min="1"; range.max=String(length-1); range.step="1";
  range.value=String(Math.floor(length/2));
  range.setAttribute("aria-label",opening);
  function update(){
    const time=base+Number(range.value);
    reading.textContent=clockTime(time);
    range.setAttribute("aria-valuetext",clockTime(time));
    range.style.setProperty("--tp-fill",100*(Number(range.value)-1)/(length-2)+"%");
    hour.setAttribute("transform","rotate("+time/2+" 80 80)");
    minute.setAttribute("transform","rotate("+time*6+" 80 80)");
    minus.disabled=+range.value===1;
    plus.disabled=+range.value===length-1;
  }
  range.addEventListener("input",update);
  const minus=button("−1",()=>{range.stepDown();update();},"tw-minor");
  const plus=button("+1",()=>{range.stepUp();update();},"tw-minor");
  minus.setAttribute("aria-label","−"+minutes(1));plus.setAttribute("aria-label","+"+minutes(1));
  nudges.append(minus,plus);
  picker.append(el("span","",opening),reading,nudges);
  cluster.append(clock,picker);
  const ends=el("div","tp-ends");
  ends.append(el("span","",windowStart),el("span","",windowEnd));
  dial.append(cluster,range,ends);
  let done=false;
  const submit=button(tr("Confirm time","确认时间","確認時間","Confirmar hora","Confirmar horário","時刻を決定","Uhrzeit bestätigen","Valider l’heure","Konfirmasi waktu","시각 확정"),()=>{
    if(!active() || done)return;
    done=true;
    const corrected=(stamp,offset)=>clockTime(stamp+offset)+(offset>0?" − ":" + ")+minutes(Math.abs(offset))+" = "+clockTime(stamp);
    const interval=(a,b)=>clockTime(a)+"–"+clockTime(b);
    const evidence=[actual+" A · "+corrected(alarm,diffA)+" → "+opening+" "+interval(alarm-wait-span,alarm-wait)];
    if(pro)evidence.push(actual+" B · "+corrected(warning,diffB)+" → "+opening+" "+interval(warning+lag,warning+lag+span));
    const overlap=tr("Only shared minute","唯一重合的时刻","唯一重疊的時刻","Único minuto en común","Único minuto em comum","重なる時刻は一つだけ","Einzige gemeinsame Minute","Seule minute commune","Satu-satunya menit yang cocok","유일하게 겹치는 시각");
    evidence.push(overlap+" · "+clockTime(answer));
    finish(base+Number(range.value)===answer,evidence.join(" · "));
  },"tw-go");
  board.append(el("p","tw-prompt",prompt),clues,dial,submit);
  root.append(board);update();
};
})(window);
