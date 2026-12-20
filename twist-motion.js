/* Original compass-memory and reflective sign puzzles. One isolated board per run. */
(function () {
  "use strict";
  const games = window.VQTwists = window.VQTwists || {};
  const glyphs = ["↑","↗","→","↘","↓","↙","←","↖"];
  const wrap = a => ((a % 8) + 8) % 8;
  const readable = list => list.map(i => glyphs[i]).join(" ");
  function svg(tag, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }
  function arrow(d) {
    const node = svg("svg", { viewBox:"0 0 40 40", "aria-hidden":"true", class:"tm-arrow" });
    node.append(svg("path", {d:"M20 3 L35 19 L25 17 L24 35 L16 35 L15 17 L5 19 Z",fill:"currentColor",transform:"rotate("+d*45+" 20 20)"}));
    return node;
  }
  function names(t) {
    return [
      t("Up","上","上","Arriba","Para cima","上","Oben","Haut","Atas","위"),
      t("Up-right","右上","右上","Arriba a la derecha","Superior direita","右上","Oben rechts","En haut à droite","Kanan atas","오른쪽 위"),
      t("Right","右","右","Derecha","Direita","右","Rechts","Droite","Kanan","오른쪽"),
      t("Down-right","右下","右下","Abajo a la derecha","Inferior direita","右下","Unten rechts","En bas à droite","Kanan bawah","오른쪽 아래"),
      t("Down","下","下","Abajo","Para baixo","下","Unten","Bas","Bawah","아래"),
      t("Down-left","左下","左下","Abajo a la izquierda","Inferior esquerda","左下","Unten links","En bas à gauche","Kiri bawah","왼쪽 아래"),
      t("Left","左","左","Izquierda","Esquerda","左","Links","Gauche","Kiri","왼쪽"),
      t("Up-left","左上","左上","Arriba a la izquierda","Superior esquerda","左上","Oben links","En haut à gauche","Kiri atas","왼쪽 위")
    ];
  }

  // A selected slot can be overwritten without replaying the entire puzzle.
  function strip(ctx, host, goal, reasoning) {
    const {el,button,tr:t} = ctx, labels = names(t);
    const answers = Array(goal.length).fill(null);
    const line = el("div","tm-line tm-edit");
    if (goal.length > 6) line.classList.add("tm-long");
    const empty = t("Empty","空格","空格","Vacío","Vazio","空欄","Leer","Vide","Kosong","빈칸");
    let focus = 0, locked = false, sent = false;
    const cells = answers.map((_,i) => {
      const cell = button("", () => {
        if (!locked && !sent && ctx.active()) { focus=i; render(); }
      },"tm-cell");
      line.append(cell);
      return cell;
    });
    const submit = button(t("Check","提交","送出","Comprobar","Conferir","答え合わせ","Prüfen","Vérifier","Periksa","정답 확인"), () => {
      if (!ctx.active() || locked || sent || answers.includes(null)) return;
      sent = true;
      const correct = answers.every((d,i) => d===goal[i]);
      for (const [i,cell] of cells.entries()) {
        cell.removeAttribute("aria-pressed");
        cell.classList.add(answers[i]===goal[i]?"tm-right":"tm-miss");
        cell.append(el("span","tm-flag",answers[i]===goal[i]?"✓":"×"));
      }
      ctx.finish(correct, reasoning + " " + readable(goal));
    }, "tw-button tw-go tm-submit");
    function render() {
      cells.forEach((cell,i) => {
        const d=answers[i];
        cell.replaceChildren(d===null?el("span","tm-num",String(i+1)):arrow(d));
        cell.setAttribute("aria-pressed",String(i===focus));
        cell.setAttribute("aria-label",(i+1)+" · "+(d===null?empty:labels[d]));
        cell.disabled=locked;
      });
      submit.disabled=locked || answers.includes(null);
    }
    host.append(line,submit);
    render();
    return {
      lock(on) {locked=on; render();},
      add(d) {
        if (!ctx.active() || locked || sent) return;
        answers[focus]=d;
        const next=answers.indexOf(null,focus+1);
        focus=next>=0?next:answers.includes(null)?answers.indexOf(null):(focus+1)%goal.length;
        render();
      }
    };
  }

  // Extra rotations are counted on the answer row after the base transform.
  function extraTurn(t, stage, pro) {
    if (!pro || stage < 3) return { text:"", apply: d => d };
    const alternating=stage===4;
    const text=alternating?
      t("Finally, turn odd answer slots 45° clockwise and even slots 45° anticlockwise. Count from 1 on the left.","最后，从左起第1格开始，奇数格再顺时针转45°，偶数格再逆时针转45°。","最後，從左起第1格開始，奇數格再順時針轉45°，偶數格再逆時針轉45°。","Por último, desde la izquierda, gira las flechas de las casillas impares 45° en sentido horario y las pares 45° en sentido antihorario. Empieza en 1.","Por fim, contando da esquerda a partir de 1, gire as setas das casas ímpares 45° no sentido horário e as pares 45° no anti-horário.","最後に、左端を1番として、答えの奇数番は時計回り、偶数番は反時計回りにさらに45°回す。","Zuletzt von links ab 1 zählen. Drehe ungerade Antwortpfeile um weitere 45° im Uhrzeigersinn, gerade um 45° dagegen.","Enfin, compte à partir de 1 à gauche. Tourne les flèches des cases impaires de 45° dans le sens horaire et celles des cases paires de 45° en sens inverse.","Terakhir, hitung dari kiri mulai dari 1. Putar panah di kotak ganjil 45° searah jarum jam dan di kotak genap 45° berlawanan arah jarum jam.","마지막으로 왼쪽부터 1번으로 세어 홀수 칸의 화살표는 시계 방향으로, 짝수 칸은 반시계 방향으로 45° 더 돌리세요."):
      t("Finally, turn only the arrows in answer slots 1, 3, 5 and 7 another 45° clockwise.","最后，仅将答案第1、3、5、7格的箭头再顺时针转45°。","最後，只將答案第1、3、5、7格的箭頭再順時針轉45°。","Por último, gira solo las flechas de las casillas 1, 3, 5 y 7 otros 45° en sentido horario.","Por fim, gire apenas as setas das casas 1, 3, 5 e 7 mais 45° no sentido horário.","最後に、答えの1・3・5・7番目の矢印だけをさらに時計回りに45°回す。","Drehe zuletzt nur die Pfeile in den Antwortfeldern 1, 3, 5 und 7 um weitere 45° im Uhrzeigersinn.","Enfin, tourne uniquement les flèches des cases 1, 3, 5 et 7 de 45° de plus dans le sens horaire.","Terakhir, putar lagi hanya panah di kotak jawaban 1, 3, 5 dan 7 sejauh 45° searah jarum jam.","마지막으로 답의 1, 3, 5, 7번째 화살표만 시계 방향으로 45° 더 돌리세요.");
    return { text, apply:(d,i) => wrap(d + (i%2===0 ? 1 : alternating ? -1 : 0)) };
  }

  games.rotate = function(ctx) {
    const {el,button,root,pro,tr:t,rand}=ctx;
    const labels=names(t);
    const stage=ctx.stage??Math.floor((ctx.index||0)/(pro?10:2));
    const count=(pro?4:2)+stage;
    const backwards=pro || stage>=3;
    const extra=extraTurn(t,stage,pro);
    const turns=[],stops=[];
    let angle=rand(8);
    for(let i=0;i<count;i++) {
      // Every stop differs from the previous one, even after wrapping.
      const step=(rand(2)?1:-1)*(2+rand(5));
      angle+=step;
      turns.push(step); stops.push(wrap(angle));
    }
    const sequence=backwards?stops.slice().reverse():stops;
    const opposite=sequence.map(d=>wrap(d+4));
    const goal=opposite.map(extra.apply);
    const prompt=backwards?
      t("Remember each stop. Start with the last and enter the opposite direction for each, in reverse order.","记住每次停下的方向。从最后一次开始，倒序填入各自的反方向。","記住每次停下的方向。從最後一次開始，倒序填入各自的反方向。","Memoriza las paradas. Desde la última hasta la primera, indica la dirección opuesta de cada una.","Memorize as paradas. Da última à primeira, indique a direção oposta de cada uma.","針が止まるたびに向きを覚え、最後から逆順にそれぞれの反対方向を入力。","Merke dir die Stopps. Gib vom letzten zum ersten jeweils die Gegenrichtung ein.","Mémorise les arrêts. Du dernier au premier, indique la direction opposée de chacun.","Ingat setiap arah saat jarum berhenti. Dari yang terakhir ke yang pertama, masukkan arah kebalikannya.","바늘이 멈춘 방향을 기억하세요. 마지막부터 거꾸로 각 방향의 정반대를 입력하세요."):
      t("Watch the stops. Enter the opposite of each direction in the same order.","观察每次停下的方向，按原顺序填入各自的反方向。","觀察每次停下的方向，按原順序填入各自的反方向。","Observa las paradas. En el mismo orden, indica la dirección opuesta a cada una.","Observe as paradas. Na mesma ordem, indique a direção oposta a cada uma.","針が止まった順に、それぞれの反対方向を入力。","Merke dir die Stopps. Gib in derselben Reihenfolge die Gegenrichtungen ein.","Observe les arrêts. Dans le même ordre, indique chaque direction opposée.","Amati arah saat jarum berhenti. Masukkan arah kebalikan masing-masing sesuai urutan.","바늘이 멈춘 순서대로 각 방향의 정반대를 입력하세요.");
    const board=el("div","tm-board tm-compass"),dial=el("div","tm-dial");
    const graphic=svg("svg",{viewBox:"0 0 300 300","aria-hidden":"true",class:"tm-face"});
    graphic.append(svg("circle",{cx:150,cy:150,r:97,fill:"#101830",stroke:"#556080","stroke-width":1}),
      svg("circle",{cx:150,cy:150,r:72,fill:"none",stroke:"#3a486b","stroke-dasharray":"2 6"}));
    for(let i=0;i<48;i++){
      const major=i%6===0;
      graphic.append(svg("path",{d:"M150 56 V"+(major?71:62),stroke:major?"#a4bdea":"#53617e","stroke-width":major?2.7:1.2,transform:"rotate("+i*7.5+" 150 150)"}));
    }
    const sweep=svg("circle",{cx:150,cy:150,r:96,fill:"none",stroke:"#65e0d3","stroke-width":4,"stroke-linecap":"round",class:"tm-sweep"});
    const needle=svg("g",{class:"tm-needle"});
    needle.append(svg("path",{d:"M150 69 L168 113 L156 108 L156 150 L144 150 L144 108 L132 113 Z",fill:"#c8f76a"}),
      svg("path",{d:"M150 69 L168 113 L156 108 L150 108 Z",fill:"#91bc42"}),
      svg("path",{d:"M143 154 H157 V176 H143 Z",fill:"#b89aff"}),
      svg("circle",{cx:150,cy:150,r:12,fill:"#101830",stroke:"#f5ffdf","stroke-width":3}));
    graphic.append(sweep,needle);
    const playLabel=t("Watch","开始观察","開始觀察","Ver","Observar","スタート","Start","Observer","Mulai","시작");
    const replayLabel=t("Replay","重播","重播","Repetir","Repetir","もう一度","Wiederholen","Revoir","Putar ulang","다시 보기");
    const select=t("Your turn","轮到你了","換你了","Tu turno","Sua vez","あなたの番","Du bist dran","À toi","Giliranmu","이제 직접 해 보세요");
    const status=el("div","tm-status");status.setAttribute("role","status");
    status.textContent="0 / "+count;
    const cover=el("div","tm-cover","?");
    const play=button(playLabel,run,"tw-button tw-minor tm-replay");
    const tools=el("div","tm-tools");tools.append(status,play);
    dial.append(graphic,cover);
    const arrows=labels.map((label,i)=>{
      const b=button("",()=>input.add(i),"tm-dir");
      const radians=Math.PI*i/4;
      b.style.left=(50+41.2*Math.sin(radians))+"%";
      b.style.top=(50-41.2*Math.cos(radians))+"%";
      b.setAttribute("aria-label",label); b.append(arrow(i)); b.disabled=true;
      dial.append(b);return b;
    });
    board.append(tools,dial);
    root.append(el("p","tw-prompt",prompt));
    if(extra.text) root.append(el("p","tw-prompt tm-second",extra.text));
    root.append(board);
    const why=readable(stops)+" · "+(backwards?
      t("Reverse the order, then turn each arrow 180°.","倒序排列，再把每根箭头转 180°。","倒序排列，再把每根箭頭轉 180°。","Invierte el orden y gira cada flecha 180°.","Inverta a ordem e gire cada seta 180°.","順番を逆にし、各矢印を180°回転。","Reihenfolge umkehren und jeden Pfeil um 180° drehen.","Inverse l’ordre et tourne chaque flèche de 180°.","Balik urutannya, lalu putar tiap panah 180°.","순서를 뒤집고 각 화살표를 180° 돌리세요."):
      t("Turn each arrow 180° in order.","依次将箭头转 180°。","依序將箭頭轉 180°。","Gira cada flecha 180° en orden.","Na mesma ordem, gire cada seta 180°.","順番に各矢印を180°回転。","Jeden Pfeil der Reihe nach um 180° drehen.","Tourne chaque flèche de 180° dans l’ordre.","Putar tiap panah 180° sesuai urutan.","각 화살표를 순서대로 180° 돌리세요."));
    if(pro) ctx.teach?.(extra.text?
      t("First fill the reversed opposites. Then count slots from the left, not stops in time. Undo the extra turns to check this intermediate line:","先倒序填入反方向，再从答案左侧数格子，不要按停顿的先后编号。撤销最后的附加旋转，应还原这一行：","先倒序填入反方向，再從答案左側數格子，別按停頓的先後編號。撤銷最後的額外旋轉，應還原這一排：","Primero invierte el orden y busca los opuestos. Cuenta las casillas desde la izquierda. Deshaz los giros extra para comprobar esta fila:","Primeiro inverta a ordem e encontre as direções opostas. Conte as casas da esquerda. Desfaça os giros extras para conferir esta linha:","逆順に反対向きを並べ、答えの左端から番号を付ける。追加の回転だけを戻して、この並びと照合しよう。","Erst rückwärts die Gegenrichtungen eintragen. Zähle die Felder von links. Nach Rücknahme der Zusatzdrehungen muss diese Reihe entstehen:","Inverse l’ordre et trouve les directions opposées. Compte les cases depuis la gauche. Annule les rotations supplémentaires pour vérifier cette ligne :","Balik urutan lalu cari arah lawannya. Hitung kotak dari kiri. Batalkan putaran tambahan untuk memeriksa baris ini:","역순으로 반대 방향을 놓은 뒤 답의 왼쪽부터 번호를 매기세요. 추가 회전만 되돌리면 다음 순서가 나와야 합니다.")+" "+readable(opposite):
      t("Ignore the spinning arc. Remember stops in pairs. Check the first answer against the last stop by looking straight across the centre.","忽略旋转轨迹，两个停点一组记忆。核对第一格时，从最后一个停点穿过圆心找对面。","忽略旋轉軌跡，兩個停點一組記憶。核對第一格時，從最後一個停點穿過圓心找對面。","Ignora el giro y agrupa las paradas de dos en dos. Para comprobar la primera respuesta, cruza el centro desde la última parada.","Ignore o giro e agrupe as paradas em pares. Confira a primeira resposta cruzando o centro a partir da última parada.","回転中は追わず、停止位置を2つずつ覚える。最後の位置から中心を通った先が最初の答えになる。","Merke dir nur die Stopps in Paaren. Prüfe die erste Antwort, indem du vom letzten Stopp durch die Mitte auf die Gegenseite gehst.","Retiens les arrêts par paires sans suivre la rotation. Vérifie la première réponse en traversant le centre depuis le dernier arrêt.","Abaikan putarannya. Ingat posisi berhenti berpasangan. Cek jawaban pertama dengan menarik garis dari titik terakhir melewati pusat.","회전은 무시하고 멈춘 위치를 둘씩 기억하세요. 마지막 위치에서 중심을 지나 반대쪽을 찾으면 첫 답을 확인할 수 있어요.")+" "+readable([stops[count-1]])+" → "+readable([goal[0]]));
    const input=strip(ctx,board,goal,why+(extra.text?" "+readable(opposite)+" · "+extra.text:""));
    input.lock(true);
    const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let timer,playing=false;
    const animations=[];
    function cancelMotion() {
      clearTimeout(timer);
      for(const animation of animations.splice(0)) animation.cancel();
    }
    ctx.signal.addEventListener("abort",cancelMotion,{once:true});
    function delay(fn,ms){timer=setTimeout(()=>{if(ctx.active()&&!ctx.signal.aborted)fn();},ms);}
    function run() {
      if(playing||!ctx.active())return;
      playing=true;play.disabled=true;
      input.lock(true);arrows.forEach(b=>{b.disabled=true;});
      cover.hidden=true;
      function move(i) {
        if(i===count){
          cancelMotion();cover.hidden=false;cover.textContent="?";
          status.textContent=select;
          play.textContent=replayLabel;play.disabled=false;playing=false;
          arrows.forEach(b=>{b.disabled=false;});input.lock(false);return;
        }
        const step=turns[i],end=stops[i]*45,start=end-step*45;
        const rotation=a=>"rotate("+a+"deg)";
        const animate=!reduced&&typeof needle.animate==="function";
        status.textContent="… "+(i+1)+" / "+count;
        cancelMotion();
        needle.style.transform=rotation(end);
        const arc=2*Math.PI*96*Math.abs(step)/8;
        sweep.setAttribute("stroke-dasharray",arc+" 610");
        sweep.setAttribute("transform","rotate("+(start-90)+" 150 150)"+(step<0?" translate(0 300) scale(1 -1)":""));
        if(animate){
          const timing={duration:560,easing:"cubic-bezier(.36,0,.23,1)"};
          animations.push(needle.animate([{transform:rotation(start)},{transform:rotation(end)}],timing),
            sweep.animate([{strokeDashoffset:arc+"px"},{strokeDashoffset:"0px"}],timing));
        }
        delay(()=>{
          status.textContent=(i+1)+" / "+count+" · "+labels[stops[i]];
          delay(()=>move(i+1),1130-stage*65-(pro?60:0));
        },animate?560:10);
      }
      move(0);
    }
  };

  games.mirror = function(ctx) {
    const {el,button,root,pro,tr:t,rand}=ctx;
    const labels=names(t);
    const stage=ctx.stage??Math.floor((ctx.index||0)/(pro?10:2));
    const diagonal=pro?stage>=1:stage>=2;
    const extra=extraTurn(t,stage,pro);
    const original=Array.from({length:(pro?5:3)+stage},()=>diagonal?rand(8):2*rand(4));
    // Force both horizontal and vertical arrows; distinguish reversing order
    // from turning arrows in place, even with a constant test RNG.
    original[0]=rand(2)?2:6;
    original[original.length-1]=rand(2)?0:4;
    if(diagonal) original[1+rand(original.length-2)]=2*rand(4)+1;
    const quarter=(pro||stage>=3)?(rand(2)?2:6):0;
    const mirrored=original.slice().reverse().map(d=>wrap(-d));
    const rotated=mirrored.map(d=>wrap(d+quarter));
    const goal=rotated.map(extra.apply);
    const prompt=t("Mirror the entire sign left to right. Build the result one arrow at a time.","将整块路牌左右镜像翻转，逐个点选箭头拼出结果。","將整塊路牌左右鏡射翻轉，逐一點選箭頭拼出結果。","Refleja todo el cartel de izquierda a derecha. Forma el resultado flecha a flecha.","Espelhe a placa inteira da esquerda para a direita. Monte o resultado seta por seta.","標識全体を左右反転し、矢印を1本ずつ選んで再現しよう。","Spiegle das ganze Schild an einer senkrechten Achse. Setze das Ergebnis Pfeil für Pfeil zusammen.","Reproduis le reflet du panneau entier par symétrie autour d’un axe vertical. Recompose le résultat flèche par flèche.","Cerminkan seluruh papan dari kiri ke kanan. Susun hasilnya satu panah demi satu.","표지판 전체를 좌우로 뒤집으세요. 화살표를 하나씩 골라 결과를 만드세요.");
    const turn=quarter===2?
      t("Then turn each arrow 90° clockwise in place.","再将每根箭头原地顺时针转 90°。","再將每根箭頭原地順時針轉 90°。","Después gira cada flecha 90° a la derecha sin moverla de sitio.","Depois gire cada seta 90° no sentido horário sem mudar sua posição.","さらに各矢印をその場で時計回りに90°回転。","Drehe danach jeden Pfeil an seinem Platz um 90° im Uhrzeigersinn.","Puis tourne chaque flèche sur place de 90° dans le sens horaire.","Lalu putar setiap panah di tempat 90° searah jarum jam.","그런 다음 각 화살표를 제자리에서 시계 방향으로 90° 돌리세요."):
      t("Then turn each arrow 90° anticlockwise in place.","再将每根箭头原地逆时针转 90°。","再將每根箭頭原地逆時針轉 90°。","Después gira cada flecha 90° a la izquierda sin moverla de sitio.","Depois gire cada seta 90° no sentido anti-horário sem mudar sua posição.","さらに各矢印をその場で反時計回りに90°回転。","Drehe danach jeden Pfeil an seinem Platz um 90° gegen den Uhrzeigersinn.","Puis tourne chaque flèche sur place de 90° dans le sens antihoraire.","Lalu putar setiap panah di tempat 90° berlawanan arah jarum jam.","그런 다음 각 화살표를 제자리에서 반시계 방향으로 90° 돌리세요.");
    const why=t("Reverse the order and swap left with right. Up and down stay unchanged.","把箭头倒排，再互换左右方向。上下不变。","把箭頭倒排，再交換左右方向。上下不變。","Invierte el orden e intercambia izquierda y derecha. Arriba y abajo no cambian.","Inverta a ordem e troque esquerda e direita. Cima e baixo não mudam.","順序を逆にし、左右の向きだけを入れ替えます。上下はそのままです。","Kehre die Reihenfolge um und vertausche links und rechts. Oben und unten bleiben gleich.","Inverse l’ordre et échange gauche et droite. Le haut et le bas ne changent pas.","Balik urutan dan tukar arah kiri dan kanan. Arah atas dan bawah tetap.","순서를 뒤집고 좌우 방향을 바꿉니다. 위아래 방향은 그대로입니다.");
    const tip=t("Tap a slot to edit it.","点格子可修改。","點選格子即可修改。","Toca una casilla para editarla.","Toque numa casa para editar.","マスをタップして修正できます。","Zum Ändern ein Feld antippen.","Touche une case pour la modifier.","Ketuk kotak untuk mengubahnya.","칸을 누르면 수정할 수 있습니다.");
    const board=el("div","tm-board tm-mirror");
    const sign=el("div","tm-sign tm-line");
    sign.setAttribute("role","img"); sign.setAttribute("aria-label",original.map(d=>labels[d]).join(", "));
    original.forEach(d=>{
      const cell=el("span","tm-tile");cell.append(arrow(d));sign.append(cell);
    });
    const op=el("div","tm-op");
    op.setAttribute("aria-hidden","true");
    const mirror=svg("svg",{viewBox:"0 0 72 42",class:"tm-demo"});
    mirror.append(svg("path",{d:"M36 1V41",stroke:"#eaeaff","stroke-width":"1.6","stroke-dasharray":"3 3"}),
      svg("path",{d:"M5 33V8L27 27H14V33Z",fill:"#65e0d3"}),
      svg("path",{d:"M67 33V8L45 27H58V33Z",fill:"#b89aff",class:"tm-reflection"}));
    op.append(mirror);
    if(quarter)op.append(el("span","tm-turn",quarter===2?"→   ↻ 90°":"→   ↺ 90°"));
    root.append(el("p","tw-prompt",prompt));
    if(quarter) root.append(el("p","tw-prompt tm-second",turn));
    if(extra.text) root.append(el("p","tw-prompt tm-second",extra.text));
    root.append(board);board.append(sign,op);
    if(pro) ctx.teach?.(extra.text?
      t("Work backwards to check. Undo the extra turns by answer slot, then undo the quarter turn. You should see this mirror image:","倒推核对。按答案格号撤销附加旋转，再撤销90°旋转，得到的应该是这个镜像：","倒推核對。依答案格號撤銷額外旋轉，再撤銷90°旋轉，得到的應是這個鏡像：","Comprueba al revés. Deshaz los giros extra según la casilla y luego el giro de 90°. Debe quedar este reflejo:","Confira de trás para a frente. Desfaça os giros extras de cada casa e depois o giro de 90°. Deve restar este reflexo:","答えのマスごとに追加の回転を戻し、さらに90°の回転を戻して検算。この鏡像になるはず。","Prüfe rückwärts. Nimm zuerst die Zusatzdrehung je Feld, dann die 90°-Drehung zurück. Es bleibt dieses Spiegelbild:","Vérifie à rebours. Annule les rotations supplémentaires par case, puis celle de 90°. Tu dois retrouver ce reflet :","Periksa dari akhir. Batalkan putaran tambahan tiap kotak, lalu batalkan putaran 90°. Hasilnya harus seperti bayangan ini:","답의 각 칸에서 추가 회전을 되돌린 뒤 90° 회전도 되돌리세요. 이 거울상이 나와야 해요.")+" "+readable(mirrored):
      t("Use the two ends as anchors. Swap their positions and flip only their horizontal components. Check both before turning the arrows.","先看两端，交换位置，只翻转左右分量。先核对镜像的两端，再旋转箭头。","先看兩端，交換位置，只翻轉左右分量。先核對鏡像的兩端，再旋轉箭頭。","Empieza por los extremos. Intercámbialos e invierte solo el componente horizontal. Comprueba ambos antes de girar.","Comece pelas pontas. Troque suas posições e inverta apenas a componente horizontal. Confira as duas antes de girar.","両端の位置を入れ替えて、左右の向きだけを反転。両端を確かめてから回転しよう。","Tausche zuerst die beiden Enden und spiegle nur die waagerechte Richtung. Prüfe beide Enden vor der Drehung.","Intervertis les extrémités et inverse seulement leur composante horizontale. Vérifie les deux avant de tourner.","Tukar kedua ujung dan balik arah mendatarnya saja. Periksa keduanya sebelum memutar panah.","양 끝의 자리를 바꾸고 좌우 방향만 뒤집으세요. 회전하기 전에 양 끝부터 확인하세요.")+" "+glyphs[mirrored[0]]+" … "+glyphs[mirrored[mirrored.length-1]]);
    const input=strip(ctx,board,goal,why+(quarter?" "+readable(mirrored)+". "+turn:"")+(extra.text?" "+readable(rotated)+ " · "+extra.text:""));
    const pad=el("div","tm-pad");
    if(diagonal)pad.classList.add("tm-pad-eight");
    for(const d of diagonal?[7,0,1,6,2,5,4,3]:[6,0,4,2]){
      const key=button("",()=>input.add(d),"tm-key");
      key.setAttribute("aria-label",labels[d]);key.append(arrow(d));pad.append(key);
    }
    board.insertBefore(pad,board.lastElementChild);
    board.insertBefore(el("p","tw-note tm-tip",tip),board.lastElementChild);
  };
})();
