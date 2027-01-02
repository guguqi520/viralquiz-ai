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
function makeLoop(rand, count, steps) {
  const heading=rand(4), hand=rand(2)?1:3;
  let walk=[0,1,2,3].map(i=>(heading+hand*i)%4);
  const expansions=(steps-4)/2;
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
  // A 1 × n rectangle has two uninterrupted horizontal runs. Reverse
  // steps on the first run only. Any other repair must either backtrack
  // on one of the runs or reverse the entire width of both runs.
  const width=steps/2-1, edge=Array(width).fill(1);
  const rect=[0,...edge,2,...edge.map(()=>3)].map(d=>(d+heading)%4);
  const solution=count===1?[1]:[1,2];
  return {broken:flipped(rect,solution),solution};
}
games.route=function(ctx) {
  const {root,pro,rand,tr,el,button,finish,signal,active}=ctx;
  const stage=ctx.stage??Math.floor((ctx.index||0)/(pro?10:2));
  const limit=pro?2:1, steps=(pro?12:6)+stage*2;
  const {broken,solution}=makeLoop(rand,limit,steps);
  if(pro){
   const fixed=flipped(broken,solution);
   const balance=code=>[[1,3],[0,2]].map(([a,b])=>{
     const x=code.filter(d=>d===a).length,y=code.filter(d=>d===b).length;
     return "("+arrows[a]+" − "+arrows[b]+")  "+x+" − "+y+" = "+(x-y);
   }).join("    ·    ");
   const example=tr("Arrow counts before and after","改动前、后的箭头计数","調整前後的箭頭數","Recuento antes y después","Contagem antes e depois","変更前と変更後の矢印の数","Pfeile vorher und nachher","Nombre de flèches avant et après","Jumlah panah sebelum dan sesudah","수정 전후 화살표 수");
   const [dx,dy]=trace(broken).points[broken.length];
   const oppositeNeighbours=broken.some((d,i)=>(d+2)%4===broken[(i+1)%broken.length]);
   const method=dx===0&&dy===0?tr(
    "The route already ends at home. To keep that endpoint, reverse two arrows pointing in opposite directions. Check each pair for repeated squares before the last step.",
    "原路线的终点已经是家。要保持终点不变，反转的两个箭头必须方向相反。逐对试走，排除最后一步之前就走到重复格子的路线。",
    "原本的路線已經會回到家。要讓終點不變，反轉的兩個箭頭必須方向相反。逐對試走，排除最後一步之前就重複經過同一格的路線。",
    "La ruta ya termina en casa. Para conservar el destino, invierte dos flechas que apunten en sentidos opuestos. Descarta los pares que repitan alguna casilla antes del último paso.",
    "A rota já termina em casa. Para manter esse destino, inverta duas setas que apontem em sentidos opostos. Descarte os pares que façam você repetir uma casa antes do último passo.",
    "元の経路でも最後は家に着く。ゴールを変えないよう、互いに逆向きの矢印を2本選んで反転しよう。最後の一歩より前に同じマスを通る組は除こう。",
    "Der Weg endet schon zu Hause. Damit das so bleibt, kehre zwei Pfeile um, die in entgegengesetzte Richtungen zeigen. Streiche Paare, bei denen du vor dem letzten Schritt ein Feld zweimal betrittst.",
    "Le trajet se termine déjà à la maison. Pour garder le même point d’arrivée, inverse deux flèches de sens opposés. Écarte les paires qui te font repasser sur une case avant le dernier pas.",
    "Rute awal sudah berakhir di rumah. Agar tujuan tetap sama, balik dua panah yang arahnya berlawanan. Singkirkan pasangan yang membuatmu menginjak petak yang sama dua kali sebelum langkah terakhir.",
    "원래 경로도 집에서 끝나요. 도착점을 그대로 유지하려면 서로 반대 방향을 가리키는 화살표 두 개를 뒤집으세요. 마지막 걸음 전에 같은 칸을 다시 지나는 조합은 제외하세요."
   ):!oppositeNeighbours?tr(
    "Compare right with left and up with down. Each reversal changes one difference by two. Try pairs that make both differences zero, then check for repeated squares before the last step.",
    "分别比较左右箭头和上下箭头的数量。每反转一个箭头，其中一组的数量差就会改变 2。只试能让两组数量差都变成 0 的组合，再检查最后一步之前有没有重复经过同一格。",
    "分別比較左右箭頭和上下箭頭的數量。每反轉一個箭頭，其中一組的數量差就會改變 2。只試能讓兩組數量差都變成 0 的組合，再檢查最後一步之前有沒有重複經過同一格。",
    "Compara las flechas de derecha e izquierda y las de arriba y abajo. Cada inversión cambia una diferencia en dos unidades. Prueba los pares que dejen ambas diferencias en cero y comprueba si repites casillas antes del último paso.",
    "Compare as setas para a direita e para a esquerda, depois as de cima e de baixo. Cada inversão altera uma das diferenças em duas unidades. Teste os pares que zeram ambas e veja se alguma casa se repete antes do último passo.",
    "左右と上下で矢印の本数を比べよう。1本反転すると、どちらかの差が2変わる。両方の差がゼロになる組を試し、最後の一歩より前に同じマスを通らないか確認しよう。",
    "Vergleiche die Anzahl der Pfeile nach rechts und links, dann nach oben und unten. Jede Umkehr ändert eine Differenz um zwei. Teste die Paare, die beide Differenzen auf null bringen. Betrittst du vor dem letzten Schritt ein Feld zweimal?",
    "Compare le nombre de flèches vers la droite et vers la gauche, puis vers le haut et vers le bas. Chaque inversion modifie un écart de deux unités. Teste les paires qui annulent les deux écarts et vérifie si tu repasses sur une case avant le dernier pas.",
    "Bandingkan jumlah panah kanan dan kiri, lalu atas dan bawah. Setiap pembalikan mengubah satu selisih sebesar dua. Uji pasangan yang membuat kedua selisih nol, lalu periksa apakah ada petak yang dilewati dua kali sebelum langkah terakhir.",
    "좌우와 위아래 화살표 수를 각각 비교하세요. 화살표 하나를 뒤집으면 한쪽 차이가 2만큼 변해요. 두 차이가 모두 0이 되는 조합을 고르고 마지막 걸음 전에 같은 칸을 다시 지나는지 확인하세요."
  ):tr(
    "Treat the last and first arrows as neighbours too. Opposite neighbours must have exactly one reversed or the robot doubles back. Trace the remaining candidates one step at a time.",
    "把末尾和开头也当成相邻两步。方向相反的相邻箭头必须恰好反转一个，否则会原路折返。再单步验证剩下的组合。",
    "把結尾和開頭也視為相鄰兩步。方向相反的相鄰箭頭必須恰好反轉一個，否則會原路折返。再逐步驗證剩下的組合。",
    "La última y la primera flecha también son vecinas. De dos vecinas opuestas debes invertir solo una para no desandar el paso. Comprueba las opciones restantes paso a paso.",
    "A última e a primeira seta também são vizinhas. Se duas vizinhas são opostas, inverta exatamente uma para evitar voltar pelo mesmo caminho. Teste as opções restantes passo a passo.",
    "末尾と先頭も隣同士。隣り合う逆向きの矢印は片方だけ反転しないと引き返してしまう。残る候補を一歩ずつ確かめよう。",
    "Auch der letzte und der erste Pfeil sind Nachbarn. Bei entgegengesetzten Nachbarn muss genau einer umgedreht werden, sonst geht es sofort zurück. Prüfe die übrigen Paare Schritt für Schritt.",
    "La dernière et la première flèche sont aussi voisines. Si deux voisines s’opposent, inverse exactement l’une des deux pour éviter un aller-retour. Teste le reste pas à pas.",
    "Panah terakhir dan pertama juga bertetangga. Jika dua panah bersebelahan berlawanan arah, balik tepat satu agar tidak langsung berbalik arah. Uji sisanya selangkah demi selangkah.",
    "마지막과 첫 화살표도 이웃해요. 서로 반대인 이웃 화살표는 하나만 뒤집어야 바로 되돌아가지 않아요. 남은 후보는 한 걸음씩 확인하세요."
   );
   ctx.teach?.(method+"\n"+example+"\n"+balance(broken)+"\n"+balance(fixed)+"\n"+fixed.map(d=>arrows[d]).join(" "));
  }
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
// Start with a measured delay, then intersect the stated time window with
// a range of possible delays. Two logs constrain an interior minute from
// opposite sides. Later stages require deriving clock errors from readings.
games.bell=function(ctx){
  const {root,pro,rand,tr,el,button,finish,active}=ctx;
  const stage=ctx.stage??Math.floor((ctx.index||0)/(pro?10:2));
  const twoLogs=pro||stage>=3, sync=stage>=(pro?1:2), relay=stage>=(pro?3:4);
  const answer=(8+rand(14))*60+rand(60);
  const length=(pro?[12,17,23,31,42]:[6,8,11,15,21])[stage];
  const early=!!rand(2), exact=!pro&&stage===0;
  const margin=2+stage;
  const base=answer-(twoLogs||exact?margin+rand(length-2*margin+1):early?1:length-1);
  const span=exact?0:(pro?4:1)+stage*2+rand(2);
  const wait=2+rand(3+stage*2), lag=2+rand(3+stage*2);
  const error=2+stage*(pro?4:2), sign=rand(2)?1:-1;
  const diffA=(error+rand(3))*sign, diffB=-(error+rand(4))*sign;
  const alarm=answer+wait+(early?0:span), warning=answer-lag-(early?0:span);
  const ref=base-7, ref2=ref-17;
  if(pro){
   const verify=tr("Check both delays","代回实际时刻，验证两段间隔","代回實際時刻，驗算兩段間隔","Comprueba los dos intervalos","Confira os dois intervalos","両方の時間差を検算","Beide Zeitspannen prüfen","Vérifie les deux intervalles","Periksa kedua selang waktu","두 시간 간격 검산");
   const unit=tr("min","分钟","分鐘","min","min","分","Min.","min","menit","분");
   const elapsed=(last,first,min)=>clockTime(last)+" − "+clockTime(first)+" = "+(last-first)+" "+unit+"  ∈  ["+min+", "+(min+span)+"] "+unit;
   ctx.teach?.((relay?tr(
    "Find A’s offset using the real time. In the row with both clocks, correct A’s reading to find the real time for B. Then correct both event logs and apply the delays.",
    "先用实际时间算出 A 钟快慢多少。再看同时记录 A 和 B 的那一行，校正 A 的读数，就能算出 B 的误差。最后校正两条事件记录，推算开门时间。",
    "先用實際時間算出 A 鐘快慢多少。再看同時記錄 A 和 B 的那一列，校正 A 的讀數，就能算出 B 的誤差。最後校正兩筆事件紀錄，推算開門時間。",
    "Calcula el desfase de A con la hora real. En la fila con ambos relojes, corrige la lectura de A para hallar el desfase de B. Corrige los dos registros y aplica los intervalos.",
    "Calcule o desvio de A pela hora real. Na linha com os dois relógios, corrija a leitura de A para descobrir o desvio de B. Corrija os dois registros e aplique os intervalos.",
    "実際の時刻からAのずれを求めよう。AとBが並ぶ行でAの表示を補正すれば、Bのずれも分かる。両方の記録を補正してから時間差を使おう。",
    "Bestimme die Abweichung von A anhand der tatsächlichen Uhrzeit. Korrigiere in der Zeile mit beiden Uhren die Anzeige von A, um die Abweichung von B zu bestimmen. Korrigiere beide Ereigniszeiten und rechne mit den Zeitspannen weiter.",
    "Calcule le décalage de A à partir de l’heure réelle. Sur la ligne des deux horloges, corrige la lecture de A pour trouver le décalage de B. Corrige les deux relevés puis applique les intervalles.",
    "Hitung selisih jam A dari waktu sebenarnya. Pada baris yang memuat kedua jam, koreksi bacaan A untuk mencari selisih jam B. Koreksi kedua catatan lalu gunakan rentang jeda.",
    "실제 시각으로 A의 오차를 구하세요. 두 시계가 함께 기록된 줄에서 A의 시각을 보정하면 B의 오차도 알 수 있어요. 두 기록을 모두 보정한 뒤 시간 간격을 적용하세요."
  ):tr(
    "Correct the clocks first. Work backward from the bell and forward from the sensor. Test the shared minute against both delays, including their endpoints.",
    "先校正两只钟。从铃声往前倒推，从感应器往后顺推。将重合的分钟代回两段间隔验算，别漏掉端点。",
    "先校正兩個時鐘。從鈴聲往前推，從感應器往後推。將重疊的分鐘代回兩段間隔驗算，別漏掉端點。",
    "Corrige los relojes. Retrocede desde el timbre y avanza desde el sensor. Verifica el minuto común en ambos intervalos, incluidos los extremos.",
    "Corrija os relógios. Volte no tempo a partir da campainha e avance a partir do sensor. Confira o minuto comum nos dois intervalos, incluindo os extremos.",
    "まず時計のずれを直そう。ベルからはさかのぼり、センサーからは先に進む。重なる時刻が両方の範囲に入るか、両端も含めて確認しよう。",
    "Korrigiere die Uhren. Rechne von der Glocke zurück und vom Sensor vorwärts. Prüfe die gemeinsame Minute in beiden Zeitspannen einschließlich der Grenzen.",
    "Corrige les horloges. Remonte le temps depuis la sonnerie et avance depuis le capteur. Vérifie la minute commune dans les deux intervalles, bornes incluses.",
    "Koreksi kedua jam. Hitung mundur dari bel dan maju dari sensor. Uji menit yang sama pada kedua rentang, termasuk batasnya.",
    "두 시계를 먼저 보정하세요. 벨에서는 거꾸로, 센서에서는 앞으로 계산하세요. 양 끝을 포함해 겹치는 시각이 두 범위에 모두 맞는지 확인하세요."
   ))+"\n"+verify+"\nA · "+elapsed(alarm,answer,wait)+"\nB · "+elapsed(answer,warning,lag));
  }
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
  const witness=tr("Opening time · All ranges include both ends","开门时间范围（所有范围都含两端）","開門時間範圍（所有範圍都包含兩端）","Hora de apertura · Todos los intervalos incluyen ambos extremos","Hora de abertura · Todos os intervalos incluem os dois extremos","開いた時刻の範囲（どの範囲も両端を含む）","Öffnungszeit · Alle Zeitbereiche schließen beide Grenzen ein","Heure d’ouverture · Les bornes de chaque intervalle sont incluses","Waktu pembukaan · Semua rentang mencakup kedua batasnya","열린 시각 범위 (모든 범위는 양 끝값 포함)");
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
  if(sync){
    const check=tr(
    "Clock check at the same instant","同一时刻的对时记录","同一時刻的校時紀錄","Lecturas simultáneas","Leituras no mesmo instante","同じ瞬間の時計表示","Gleichzeitige Uhranzeigen","Relevés au même instant","Pembacaan serentak","같은 순간의 시계 표시"
    );
    const direct=actual+" "+clockTime(ref)+" / A "+clockTime(ref+diffA);
    clues.append(el("p","tp-sync",check+" · "+direct+(twoLogs&&!relay?" / B "+clockTime(ref+diffB):"")));
    if(relay){
      const earlier=tr("Earlier simultaneous readings","更早一次的同时读数","較早一次的同步讀數","Lecturas simultáneas anteriores","Leituras simultâneas anteriores","それより前に同時に記録した時刻","Frühere gleichzeitige Ablesung","Relevés simultanés antérieurs","Pembacaan serentak sebelumnya","그보다 앞서 동시에 기록한 시각");
      clues.append(el("p","tp-sync",earlier+" · A "+clockTime(ref2+diffA)+" / B "+clockTime(ref2+diffB)));
    }
  }
  function record(letter,event,log,delay,relative){
    const row=el("div","tp-log");
    const name=el("div","tp-head");
    name.append(el("strong","",letter+" · "+event),el("b","",clockTime(log)));
    row.append(name,el("div","tp-delay",relative+" · "+(span?delay+"–":"")+minutes(delay+span)));
    if(!sync){
      const diff=letter==="A"?diffA:diffB;
      const amount=minutes(Math.abs(diff)), direction=diff>0?fast:slow;
      const description=ctx.lang.startsWith("zh")?direction+" "+amount:amount+(ctx.lang==="ja"?"":" ")+direction;
      row.append(el("div","tp-offset",offset+" · "+description));
    }
    clues.append(row);
  }
  record("A",bell,alarm+diffA,wait,later);
  if(twoLogs)record("B",sensor,warning+diffB,lag,before);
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
    const interval=(a,b)=>a===b?clockTime(a):clockTime(a)+"–"+clockTime(b);
    const evidence=[];
    if(sync){
      const calibration=(letter,time,err)=>offset+" "+letter+" · "+clockTime(time+err)+" − "+clockTime(time)+" = "+(err>0?"+":"−")+minutes(Math.abs(err));
      evidence.push(calibration("A",ref,diffA));
      if(relay)evidence.push(actual+" · "+corrected(ref2,diffA));
      if(twoLogs)evidence.push(calibration("B",relay?ref2:ref,diffB));
    }
    evidence.push(actual+" A · "+corrected(alarm,diffA)+" → "+opening+" "+interval(alarm-wait-span,alarm-wait));
    if(twoLogs)evidence.push(actual+" B · "+corrected(warning,diffB)+" → "+opening+" "+interval(warning+lag,warning+lag+span));
    const overlap=tr("Only shared minute","唯一重合的时刻","唯一重疊的時刻","Único minuto en común","Único minuto em comum","重なる時刻は一つだけ","Einzige gemeinsame Minute","Seule minute commune","Satu-satunya menit yang cocok","유일하게 겹치는 시각");
    evidence.push(overlap+" · "+clockTime(answer));
    finish(base+Number(range.value)===answer,evidence.join(" · "));
  },"tw-go");
  board.append(el("p","tw-prompt",prompt),clues,dial,submit);
  root.append(board);update();
};
})(window);
