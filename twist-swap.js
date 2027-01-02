(() => {
  'use strict';
  const games = window.VQTwists = window.VQTwists || {};
  const shuffled = (items, rand) => {
    const result = items.slice();
    for (let end = result.length - 1; end > 0; end--) {
      const next = rand(end + 1);
      [result[end], result[next]] = [result[next], result[end]];
    }
    return result;
  };
  const motion = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const resetText = t => t('Reset','重置','重設','Reiniciar','Reiniciar','やり直す','Zurücksetzen','Recommencer','Atur ulang','초기화');
  const makeStage = (ctx, prompt) => {
    const section = ctx.el('div','swx-stage');
    section.append(ctx.el('p','tw-prompt',prompt));
    ctx.root.append(section);
    return section;
  };
  games.coffee = ctx => {
    const {el,button,tr:t,pro,rand} = ctx;
    const milk = t('Milk','牛奶','牛奶','Leche','Leite','牛乳','Milch','Lait','Susu','우유');
    const coffee = t('Coffee','咖啡','咖啡','Café','Café','コーヒー','Kaffee','Café','Kopi','커피');
    const stage=ctx.stage??Math.floor((ctx.index||0)/(pro?10:2));
    const numeric=pro||stage>=2, premix=pro&&stage>=2, percent=pro&&stage===4;
    const initial = [140 + rand(5)*10, 140 + rand(5)*10];
    const coffeePct=pro&&stage>=3?10*(1+rand(3)):0, milkPct=premix?10*(1+rand(3)):0;
    const coffeeA=initial[0]*coffeePct/100, milkB=initial[1]*milkPct/100;
    const count=(pro?[5,6,6,7,8]:[2,3,3,4,5])[stage];
    const steps=Array.from({length:count},()=>!pro&&stage<4?15+rand(6)*5:15+rand(26));
    const change=steps.reduce((sum,v,i)=>sum+(i%2?-v:v),milkB-coffeeA);
    const s = makeStage(ctx,t(
      'Pour in order. Mix thoroughly after each pour. Nothing spills, and the volumes add up exactly.',
      '按顺序倒，每次倒完都混匀。假设没有洒出，混合后的体积等于各部分体积之和。',
      '依序倒入，每次倒完都混勻。假設沒有灑出，混合後的體積等於各部分體積之和。',
      'Vierte las cantidades en orden y mezcla bien cada vez. No se derrama nada y los volúmenes se suman.',
      'Despeje as medidas na ordem indicada e misture bem a cada vez. Nada se perde e os volumes se somam.',
      '指定量を順番に移し、毎回よくかき混ぜよう。こぼれず、混ぜた後の体積は混ぜる前の体積の合計とする。',
      'Gieße die Mengen der Reihe nach um und mische jedes Mal gut. Nichts geht verloren und die Volumina addieren sich.',
      'Verse les doses dans l’ordre et mélange bien à chaque fois. Rien ne se perd et les volumes s’additionnent.',
      'Tuang sesuai urutan dan aduk rata setiap kali. Tidak ada yang tumpah. Volume campuran sama dengan jumlah volume bahan.',
      '순서대로 정해진 양을 옮기고 매번 잘 섞어요. 한 방울도 흘리지 않고, 섞은 뒤의 부피는 섞기 전 각 부피의 합과 같아요.'
    ) + (percent ? t(
      ' Percentages show each ingredient’s share of the starting volume in its cup.',
      '百分比表示每种成分占该杯初始总体积的比例。',
      '百分比表示每種成分占該杯初始總體積的比例。',
      ' Los porcentajes indican qué parte del volumen inicial de cada vaso corresponde a cada ingrediente.',
      ' As porcentagens indicam a parte de cada ingrediente no volume inicial de cada copo.',
      '割合は各カップの最初の体積を100％とした値です。',
      ' Die Prozentangaben beziehen sich auf das Anfangsvolumen im jeweiligen Glas.',
      ' Les pourcentages indiquent la part de chaque ingrédient dans le volume initial de chaque verre.',
      ' Persentase menunjukkan porsi tiap bahan dalam volume awal masing-masing gelas.',
      '각 재료의 비율은 컵마다 처음 담긴 전체 부피를 기준으로 해요.'
    ) : ''));
    const composition=(other,amount,pct)=>other+' '+(percent?pct+'%':amount+' mL');
    const labels = [milk,coffee], names=['A','B'];
    if(coffeeA)labels[0]=composition(milk,initial[0]-coffeeA,100-coffeePct)+' + '+composition(coffee,coffeeA,coffeePct);
    if(milkB)labels[1]=composition(coffee,initial[1]-milkB,100-milkPct)+' + '+composition(milk,milkB,milkPct);
    const board=el('div','swx-cafe'), cups=[], liquid=[];
    const start = t('At first','起初','一開始','Al inicio','No início','最初','Anfangs','Au départ','Awalnya','처음');
    for (let i=0;i<2;i++) {
      const unit=el('div','swx-unit');
      const caption=el('div','swx-label');
      caption.append(el('strong','',names[i]),el('span','',premix?start+' · '+labels[i]:labels[i]));
      const cup=el('div','swx-glass'), fill=el('div','swx-drink');
      cup.setAttribute('aria-hidden','true');
      cup.append(fill,el('div','swx-glint'));
      unit.append(caption,cup,el('div','swx-init',start+' · '+initial[i]+' mL'));
      board.append(unit); cups.push(cup); liquid.push(fill);
    }
    const spoon=el('div','swx-spoon','⇄');
    spoon.setAttribute('aria-hidden','true'); board.append(spoon);
    const log=el('div','swx-log'), bar=el('div','swx-actions');
    if(steps.length>4)log.classList.add('swx-many');
    const entries=steps.map((v,i)=>{
      const item=el('div','swx-measure');
      item.append(el('span','',i%2?'B → A':'A → B'),el('b','',v+' mL'));
      log.append(item);
      return item;
    });
    const live=el('div','swx-live'); live.setAttribute('role','status');
    const quiz=el('div','swx-quiz');
    s.append(board,log,bar,live,quiz);
    const pourText=t('Pour','倒入','倒入','Verter','Despejar','移す','Umgießen','Verser','Tuang','옮기기');
    const moreMilk=t('More milk in B','B里的牛奶更多','B裡的牛奶較多','Más leche en B','Mais leite em B','Bの中の牛乳が多い','Mehr Milch in B','Plus de lait dans B','Lebih banyak susu di B','B 안의 우유가 더 많아요');
    const moreCoffee=t('More coffee in A','A里的咖啡更多','A裡的咖啡較多','Más café en A','Mais café em A','Aの中のコーヒーが多い','Mehr Kaffee in A','Plus de café dans A','Lebih banyak kopi di A','A 안의 커피가 더 많아요');
    const same=t('Equal amounts','一样多','一樣多','Cantidades iguales','Quantidades iguais','同じ量','Gleich viel','Même quantité','Sama banyak','양이 같아요');
    const question=numeric?t(
      'Milk in B minus coffee in A. What is the difference in mL, including its sign?',
      'B中的牛奶量减去A中的咖啡量，结果是多少毫升？注意正负号。',
      'B中的牛奶量減去A中的咖啡量，結果是多少毫升？請留意正負號。',
      'Resta el café de A a la leche de B. ¿Qué resultado obtienes en mL, con su signo?',
      'Quanto dá o volume de leite em B menos o de café em A, em mL? Atenção ao sinal.',
      'Bに入った牛乳の量からAに入ったコーヒーの量を引くと何mL？ 符号に注意。',
      'Milch in B minus Kaffee in A. Wie viel ist das in mL? Achte auf das Vorzeichen.',
      'Du volume de lait dans B, retire le volume de café dans A. Quel résultat en mL, signe compris ?',
      'Volume susu di B dikurangi volume kopi di A. Berapa hasilnya dalam mL? Perhatikan tandanya.',
      'B에 든 우유의 양에서 A에 든 커피의 양을 빼면 몇 mL일까요? 부호에 주의하세요.'
    ):t('Which is greater by volume, the milk in B or the coffee in A?','按体积比较，B里的牛奶和A里的咖啡，哪种更多？','比較體積，B裡的牛奶和A裡的咖啡，哪一種較多？','¿Qué ocupa más volumen, la leche en B o el café en A?','Qual é o maior volume, o de leite em B ou o de café em A?','Bの中の牛乳とAの中のコーヒー、体積が大きいのは？','Was hat das größere Volumen, die Milch in B oder der Kaffee in A?','Quel volume est le plus grand, le lait dans B ou le café dans A ?','Mana yang volumenya lebih besar, susu di B atau kopi di A?','B에 든 우유와 A에 든 커피 중 어느 쪽의 부피가 더 클까요?');
    const why=premix?t(
      'Start with milk in B minus coffee in A. Each mL poured from A to B increases this difference by 1 mL. The reverse pour decreases it by the same amount.',
      '先算起初 B 中的牛奶减去 A 中的咖啡。A 每倒给 B 1 毫升，差值就增加 1 毫升。反向倒则相应减少。',
      '先算起初 B 中的牛奶減去 A 中的咖啡。A 每倒給 B 1 毫升，差值就增加 1 毫升。反向倒則相應減少。',
      'Empieza con la leche en B menos el café en A. Cada mL que pasa de A a B aumenta la diferencia en 1 mL. En sentido inverso, la reduce en 1 mL.',
      'Comece com o leite em B menos o café em A. Cada mL transferido de A para B aumenta a diferença em 1 mL. No sentido inverso, diminui em 1 mL.',
      '最初のBの牛乳の量からAのコーヒーの量を引く。AからBへ1mL移すごとに差は1mL増え、逆なら1mL減る。',
      'Beginne mit der Milch in B minus dem Kaffee in A. Jeder mL von A nach B erhöht die Differenz um 1 mL. In Gegenrichtung sinkt sie um 1 mL.',
      'Au départ, soustrais le volume de café dans A du volume de lait dans B. Chaque mL versé de A vers B augmente cet écart de 1 mL. Dans l’autre sens, il diminue de 1 mL.',
      'Mulai dari volume susu di B dikurangi volume kopi di A. Tiap 1 mL dari A ke B menambah selisih 1 mL. Arah sebaliknya mengurangi selisih 1 mL.',
      '처음 B의 우유 양에서 A의 커피 양을 빼세요. A에서 B로 1mL씩 옮길 때마다 차이는 1mL씩 늘고, 반대 방향이면 1mL씩 줄어요.'
    ):t(
      'All the milk missing from A is in B. Subtract the coffee in A from that amount to get A’s initial volume minus its final volume.',
      'A 少掉的牛奶都在 B 里。用这部分牛奶的体积减去 A 中咖啡的体积，正好等于 A 的初始体积减去最终体积。',
      'A 少掉的牛奶都在 B 裡。用這部分牛奶的體積減去 A 中咖啡的體積，正好等於 A 的初始體積減去最終體積。',
      'Toda la leche que falta en A está en B. Al restarle el volumen de café en A, obtienes el volumen inicial de A menos el final.',
      'Todo o leite que saiu de A e não voltou está em B. Desse volume, subtraia o de café em A. O resultado é o volume inicial de A menos o final.',
      'Aで減った分の牛乳はすべてBにある。その量からAに入っているコーヒーの量を引くと、Aの最初の体積から最後の体積を引いた値になる。',
      'Die Milch, die in A fehlt, ist in B. Zieht man davon das Volumen des Kaffees in A ab, erhält man das Anfangsvolumen von A minus das Endvolumen von A.',
      'Tout le lait qui manque dans A se trouve dans B. En retirant de cette quantité le volume de café dans A, on obtient le volume initial de A moins son volume final.',
      'Semua susu yang berkurang dari A ada di B. Kurangi volume susu itu dengan volume kopi di A. Hasilnya sama dengan volume awal A dikurangi volume akhir A.',
      'A에서 줄어든 우유는 모두 B에 있어요. 그 양에서 A에 든 커피의 양을 빼면 A의 처음 부피에서 마지막 부피를 뺀 값과 같아요.'
    );
    let pos=0, volumes, milkIn, done=false, choices;
    const signed=n=>n<0?'−'+Math.abs(n):String(n);
    const answer=change===0?same:(change>0?moreMilk:moreCoffee);
    const opts = numeric ? shuffled([...new Set([change,change-milkB+coffeeA,-change,0,change+5,change-10,change+15])].slice(0,4),rand) : [1,0,-1];
    const pourBtn=button('',pour,'tw-button tw-go');
    const reset=button(resetText(t),init,'tw-button tw-minor');
    bar.append(pourBtn,reset);
    function init(){
      if(done||!ctx.active())return;
      pos=0;spoon.textContent='⇄';volumes=initial.slice();milkIn=[initial[0]-coffeeA,milkB]; quiz.replaceChildren();
      for (const node of [...cups,...liquid,spoon]) node.getAnimations?.().forEach(a=>a.cancel());
      paint();live.textContent='';
    }
    function paint(){
      liquid.forEach((node,i)=>{
        const fraction=milkIn[i]/volumes[i];
        const channels=[75,36,30].map((d,k)=>Math.round(d+([255,245,211][k]-d)*fraction));
        node.style.height=(100*volumes[i]/300)+'%';
        node.style.backgroundColor='rgb('+channels.join(',')+')';
      });
      entries.forEach((node,i)=>{
        node.classList.toggle('swx-past',pos>i);
        node.classList.toggle('swx-next',pos===i);
        node.firstChild.textContent=(pos>i?'✓ ':'')+(i%2?'B → A':'A → B');
      });
      pourBtn.hidden=pos===steps.length;
      if(!pourBtn.hidden)pourBtn.textContent=pourText+' '+steps[pos]+' mL · '+(pos%2?'B → A':'A → B');
      reset.disabled=pos===0;
    }
    function pour(){
      if(done||!ctx.active()||pos>=steps.length)return;
      const from=pos%2,to=1-from,amount=steps[pos],dose=milkIn[from]*amount/volumes[from];
      milkIn[from]-=dose; milkIn[to]+=dose; volumes[from]-=amount; volumes[to]+=amount;
      pos++;paint();live.textContent=pos+' / '+steps.length+' · '+names[from]+' → '+names[to]+' · '+amount+' mL';
      if(motion()&&spoon.animate){
        const sign=from?1:-1;
        spoon.textContent=from?'←':'→';
        spoon.animate([{transform:'translateX('+sign*24+'px) scale(.8)'},{transform:'translateY(-17px) scale(1.12)'},{transform:'translateX('+(-sign)*24+'px) scale(.8)'}],{duration:460});
        cups[from].animate([{transform:'rotate(0)'},{transform:'rotate('+(-sign)*12+'deg)'},{transform:'rotate(0)'}],{duration:400});
        liquid[to].animate([{transform:'scaleY(.9)'},{transform:'scaleY(1.07)'},{transform:'scaleY(1)'}],{duration:490});
      }
      if(pos===steps.length){
        const q=el('p','tw-prompt',question);q.tabIndex=-1;
        choices=el('div','tw-options');
        for(const value of opts){
          const label=numeric?signed(value)+' mL':value>0?moreMilk:value<0?moreCoffee:same;
          const opt=button(label,()=>{
            if(done||!ctx.active())return;
            done=true; opt.setAttribute('aria-pressed','true');
            const expression=steps.map((v,i)=>(i?(i%2?' − ':' + '):'')+v).join('');
            const starting=percent?initial[1]+' × '+milkPct+'% − '+initial[0]+' × '+coffeePct+'%':milkB+' − '+coffeeA;
            const full=(premix?starting+' + ':'')+expression+' = '+signed(change)+' mL';
            if(pro)ctx.teach?.((premix?t(
              'Check the starting mix first. Total milk minus the final volume in A gives the same signed result. Include milk already in B.',
              '先核对起始配比。把两杯的牛奶总量减去 A 的最终体积，就能核对正负号。别漏掉 B 原有的牛奶。',
              '先核對起始比例。把兩杯的牛奶總量減去 A 的最終體積，就能核對正負號。別漏掉 B 原有的牛奶。',
              'Revisa la mezcla inicial. Resta el volumen final de A al total de leche, incluida la de B, para comprobar el signo.',
              'Confira a mistura inicial. Subtraia o volume final de A do total de leite, inclusive o que já estava em B, para conferir o sinal.',
              '初めの配合を確認しよう。Bに元からあった牛乳も含めて、牛乳の総量から最後のAの体積を引くと符号も確かめられる。',
              'Prüfe die Anfangsmischung. Ziehe das Endvolumen von A von der gesamten Milchmenge ab. Zähle die Milch in B mit und prüfe das Vorzeichen.',
              'Vérifie le mélange initial. Soustrais le volume final de A au volume total de lait, y compris celui de B, pour confirmer le signe.',
              'Cek campuran awal. Kurangi total susu, termasuk yang semula di B, dengan volume akhir A untuk memastikan tandanya.',
              '처음 섞인 비율을 확인하세요. B에 원래 있던 우유까지 합한 전체 우유량에서 A의 마지막 부피를 빼면 부호도 확인할 수 있어요.'
            ):t(
              'Group the pours by direction. If A ends fuller than it started, the result must be negative. Check it with the two volumes of A.',
              '按方向分组求和。若 A 最后比起初更满，结果一定为负。再用 A 前后的体积验算。',
              '按方向分組加總。若 A 最後比起初更滿，結果一定為負。再用 A 前後的體積驗算。',
              'Agrupa los trasvases por sentido. Si A termina con más líquido, el resultado es negativo. Comprueba los volúmenes de A.',
              'Agrupe as transferências por sentido. Se A terminar com mais líquido, o resultado é negativo. Confira os volumes de A.',
              '移す方向ごとに合計しよう。Aの体積が最初より増えたら答えは負。Aの前後の体積で検算できる。',
              'Addiere die Mengen je Richtung. Ist A am Ende voller als zu Beginn, ist das Ergebnis negativ. Prüfe beide Volumina von A.',
              'Regroupe les doses par sens. Si A finit plus rempli qu’au début, le résultat est négatif. Vérifie les deux volumes de A.',
              'Jumlahkan tiap arah secara terpisah. Jika A lebih penuh di akhir, hasilnya negatif. Cek volume awal dan akhir A.',
              '옮긴 방향별로 양을 더하세요. A의 양이 처음보다 늘었다면 결과는 음수예요. A의 처음과 마지막 부피로 확인하세요.'
            ))+' '+(initial[0]-coffeeA+milkB)+' − '+volumes[0]+' = '+signed(change)+' mL');
            ctx.finish(numeric?value===change:value===Math.sign(change), answer+' · '+full+' · '+why);
          });
          choices.append(opt);
        }
        quiz.append(q,choices);q.focus({preventScroll:true});
      }
    }
    ctx.signal.addEventListener('abort',()=>{for (const n of [...cups,...liquid,spoon]) n.getAnimations?.().forEach(a=>a.cancel());},{once:true});
    init();
  };
  // Each digit is distinct. Count valid terminal arrangements before choosing a target.
  const arrangements = a => a.length===1?[a]:a.flatMap((d,i)=>arrangements(a.slice(0,i).concat(a.slice(i+1))).map(p=>[d,...p]));
  function shiftCard(a,from,to){
    const out=a.slice();
    out.splice(to,0,out.splice(from,1)[0]);
    return out;
  }
  const rightSize = a=>a.length>5?3:2;
  const difference = a=>Number(a.slice(0,-rightSize(a)).join(''))-Number(a.slice(-rightSize(a)).join(''));
  // Unmoved cards keep their relative order. A longest common subsequence
  // is the largest set that can stay, so its complement is the exact cost.
  function distance(row,goal){
    const ranks=row.map(d=>goal.indexOf(d)), lengths=row.map(()=>1);
    for(let i=1;i<row.length;i++)for(let j=0;j<i;j++){
      if(ranks[j]<ranks[i])lengths[i]=Math.max(lengths[i],lengths[j]+1);
    }
    return row.length-Math.max(...lengths);
  }
  function deal(pro,rand,stage){
    const [size,limit]=pro?[[5,2],[5,3],[6,3],[6,4],[7,4]][stage]:[[4,1],[4,1],[4,2],[5,2],[5,3]][stage];
    const digits=shuffled([1,2,3,4,5,6,7,8,9],rand).slice(0,size);
    const rows=arrangements(digits), counts=new Map();
    for(const row of rows){
      const score=difference(row);counts.set(score,(counts.get(score)||0)+1);
    }
    const pool=rows.filter(row=>difference(row)>0&&counts.get(difference(row))===1);
    const solution=pool[rand(pool.length)];
    const starts=rows.filter(row=>{
      if(distance(row,solution)!==limit)return false;
      if(limit!==1)return true;
      const displaced=row.filter((d,j)=>d!==solution[j]).length;
      return stage===0?displaced===2:displaced>2;
    });
    const initial=starts[rand(starts.length)];
    let row=initial;
    const route=[initial.join('')];
    for(let remaining=limit;remaining>0;remaining--){
      search: for(let i=0;i<size;i++)for(let j=0;j<size;j++){
        const next=shiftCard(row,i,j);
        if(distance(next,solution)===remaining-1){
          row=next;route.push(row.join(''));break search;
        }
      }
    }
    return {initial,target:difference(solution),solution,limit,route};
  }
  games.cards = ctx => {
    const {el,button,tr:t,pro,rand}=ctx;
    const stage=ctx.stage??Math.floor((ctx.index||0)/(pro?10:2));
    const {initial,target,solution,limit,route}=deal(pro,rand,stage);
    const right=rightSize(initial);
    const s=makeStage(ctx,t(
      'Make the subtraction match the target. Tap a card, then its new slot. Other cards slide over. The minus sign stays put. Use all your moves to enable Check.',
      '让减法结果等于目标数。先点一张牌，再点新位置。其余牌依次挪动，减号不动。用完规定步数才能提交。',
      '讓減法結果等於目標數。先點一張牌，再點新位置。其餘牌依序移動，減號不動。用完指定步數才能送出。',
      'Haz que la resta dé el objetivo. Toca una carta y luego su nueva posición. Las demás se desplazan. El signo menos queda fijo. Usa todos los movimientos para poder comprobar el resultado.',
      'Faça a subtração dar o valor desejado. Toque numa carta e depois na posição de destino. As outras deslizam. O sinal de menos fica fixo. Use todos os movimentos para poder conferir.',
      '引き算の答えを目標の数にしよう。カードを選び、移動先をタップ。ほかのカードは順にずれ、マイナス記号は動かない。決められた手数を使い切ると判定できるよ。',
      'Erreiche mit der Subtraktion den Zielwert. Tippe auf eine Karte und dann auf ihren neuen Platz. Die anderen rücken nach. Das Minus bleibt fest. Erst nach dem letzten Zug kannst du prüfen.',
      'Atteins la cible avec la soustraction. Touche une carte, puis sa nouvelle place. Les autres glissent. Le signe moins reste fixe. Tu pourras vérifier après avoir joué tous tes coups.',
      'Buat hasil pengurangan sesuai target. Ketuk kartu lalu posisi barunya. Kartu lain bergeser. Tanda minus tetap di tempatnya. Gunakan semua langkah agar bisa memeriksa jawaban.',
      '뺄셈 결과를 목표값에 맞춰 보세요. 카드와 옮길 자리를 차례로 누르면 다른 카드가 밀려나요. 빼기 기호는 고정돼요. 이동 횟수를 모두 써야 정답을 확인할 수 있어요.'
    ));
    const moves=t('Moves','移动次数','移動次數','Movimientos','Movimentos','手数','Züge','Coups','Langkah','이동 횟수');
    const goal=t('Target','目标数','目標數','Objetivo','Alvo','目標','Ziel','Cible','Target','목표');
    const choose=t('Pick a card','选一张牌','選一張牌','Elige una carta','Escolha uma carta','カードを選ぶ','Karte wählen','Choisis une carte','Pilih kartu','카드를 골라요');
    const destination=t('Choose its final slot','选择新位置','選擇新位置','Elige su lugar final','Escolha a posição final','移動先を選ぶ','Neuen Platz wählen','Choisis sa place','Pilih posisi akhir','옮길 자리를 골라요');
    const check=t('Check','提交','送出','Comprobar','Conferir','判定する','Prüfen','Vérifier','Periksa','정답 확인');
    const area=el('div','swx-table');
    const heading=el('div','swx-head'), count=el('b','swx-count');
    const targetLabel=el('div','swx-goal',goal);targetLabel.append(el('strong','',String(target)));
    heading.append(targetLabel,count);
    const row=el('div','swx-row'), help=el('div','swx-help');
    help.setAttribute('role','status');
    const slots=initial.map((digit,i)=>{
      if(i===initial.length-right)row.append(el('span','swx-minus','−'));
      const card=button('',()=>pick(i),'swx-card');
      card.append(el('span'),el('b'));
      row.append(card);return card;
    });
    const controls=el('div','swx-actions');
    const submit=button(check,()=>{
      if(done||!ctx.active()||used!==limit)return;
      done=true;
      const equation=solution.slice(0,-right).join('')+' − '+solution.slice(-right).join('')+' = '+target;
      const explain=t(
        'Only this arrangement works. Here’s one way to reach it.',
        '只有这种排列符合目标。下面是一种移牌方法。',
        '只有這種排列符合目標。以下是一種移牌方法。',
        'Solo este orden da el resultado buscado. Así puedes conseguirlo.',
        'Só esta ordem dá o resultado desejado. Veja uma forma de chegar a ela.',
        '目標の差になる並べ方はこれだけ。動かし方の一例を見てみよう。',
        'Nur diese Reihenfolge stimmt. So kannst du sie erreichen.',
        'Seul cet ordre donne le résultat voulu. Voici une façon d’y arriver.',
        'Hanya susunan ini yang tepat. Berikut salah satu cara untuk mencapainya.',
        '이 배열만 목표값을 만들 수 있어요. 카드를 옮기는 한 가지 방법을 볼까요?'
      );
      help.textContent=equation;
      if(pro)ctx.teach?.((right===2?t(
        'Try the two-digit number on the right. Add it to the target and reject any sum that repeats a card or needs a missing digit.',
        '先试右边的两位数，加上目标数得到左边的数。凡是重复用牌或需要手里没有的数字，都可以排除。',
        '先試右邊的兩位數，加上目標數得到左邊的數。凡是重複用牌或需要手上沒有的數字，都可以排除。',
        'Prueba las dos cifras de la derecha. Suma ese número al objetivo y descarta las sumas que repitan una carta o necesiten una cifra ausente.',
        'Teste o número de dois algarismos à direita. Some ao alvo e descarte os resultados que repetem uma carta ou exigem um algarismo ausente.',
        '右の2桁を仮に決めて目標に足そう。カードの重複や手元にない数字が出る組み合わせは除外できる。',
        'Probiere rechts eine zweistellige Zahl und addiere sie zum Zielwert. Verwirf Summen, die eine Karte doppelt oder eine fehlende Ziffer benötigen.',
        'Essaie un nombre à deux chiffres à droite. Ajoute-le à la cible et élimine les sommes qui réutilisent une carte ou demandent un chiffre absent.',
        'Coba bilangan dua digit di kanan. Tambahkan ke target. Singkirkan hasil yang memakai kartu dua kali atau membutuhkan digit yang tidak tersedia.',
        '오른쪽 두 자리 수를 정해 목표값에 더해 보세요. 카드를 다시 써야 하거나 없는 숫자가 필요한 경우는 제외하세요.'
      ):t(
        'Start with the units. Add the rightmost digit to the target’s last digit. Keep only pairs whose sum ends in the left number’s last digit. Carry into the tens.',
        '从个位突破。目标数个位加上右边个位，和的末位必须是左边个位。筛出可用数字后，别忘了把进位带到十位。',
        '從個位開始。目標數個位加上右邊個位，和的末位必須是左邊個位。篩出可用數字後，記得把進位帶到十位。',
        'Empieza por las unidades. Suma las del objetivo y las del número de la derecha. La última cifra debe coincidir con las unidades del de la izquierda. Ten en cuenta las llevadas.',
        'Comece pelas unidades. Some as do alvo e as do número à direita. O último algarismo deve ser o das unidades à esquerda. Se a soma chegar a dez, leve um para as dezenas.',
        '一の位から考えよう。目標と右の数の一の位を足した末尾が、左の数の一の位と合う組だけ残す。十の位への繰り上がりに注意。',
        'Beginne bei den Einern. Addiere die Einer des Zielwerts und der rechten Zahl. Die letzte Ziffer muss zur linken Zahl passen. Beachte den Übertrag zu den Zehnern.',
        'Commence par les unités. Additionne celles de la cible et du nombre de droite. Le dernier chiffre doit être celui du nombre de gauche. Pense à la retenue pour les dizaines.',
        'Mulai dari satuan. Jumlahkan satuan target dan bilangan kanan. Digit terakhir harus sama dengan satuan bilangan kiri. Ingat angka simpanan untuk puluhan.',
        '일의 자리부터 보세요. 목표값과 오른쪽 수의 일의 자리를 더한 끝자리가 왼쪽 수의 일의 자리와 일치해야 해요. 십의 자리로 올림이 있는지도 확인하세요.'
      ))+' '+target+' + '+solution.slice(-right).join('')+' = '+solution.slice(0,-right).join(''));
      const steps=route.map(digits=>digits.slice(0,-right)+' − '+digits.slice(-right));
      ctx.finish(difference(deck)===target,equation+' · '+explain+' '+steps.join(' → '));
    },'tw-button tw-go');
    const reset=button(resetText(t),()=>{
      if(done||!ctx.active())return;
      slots.forEach(n=>n.getAnimations?.().forEach(a=>a.cancel()));deck=initial.slice();used=0;selected=-1;draw();slots[0].focus({preventScroll:true});
    },'tw-button tw-minor');
    controls.append(submit,reset);area.append(heading,row,help);s.append(area,controls);
    let deck=initial.slice(),selected=-1,used=0,done=false;
    function draw(){
      count.textContent=moves+' '+used+' / '+limit;
      help.textContent=used===limit?check:selected<0?choose:deck[selected]+'  →  '+destination;
      slots.forEach((card,i)=>{
        card.setAttribute('aria-pressed',String(i===selected));
        card.firstChild.textContent=String(i+1);
        card.firstChild.setAttribute('aria-hidden','true');
        card.lastChild.textContent=String(deck[i]);
        card.style.setProperty('--swx-hue',String([39,161,263,24,199,322,80][initial.indexOf(deck[i])]));
        card.disabled=used===limit;
      });
      submit.disabled=used!==limit;
      reset.disabled=!used&&selected<0;
    }
    function pick(i){
      if(done||used===limit||!ctx.active())return;
      if(selected===-1||selected===i){selected=selected===i?-1:i;draw();return;}
      const previous=deck,from=selected;
      deck=shiftCard(deck,from,i);used++;selected=-1;draw();
      if(motion()&&slots[0].animate){
        const left=slots.map(n=>n.getBoundingClientRect().left);
        slots.forEach((node,j)=>{
          const distance=left[previous.indexOf(deck[j])]-left[j];
          if(!distance)return;
          node.getAnimations().forEach(a=>a.cancel());
          node.animate([{transform:'translateX('+distance+'px)'},{transform:'translate('+distance/2+'px,'+(i===j?-16:0)+'px)'},{transform:'translateX(0px)'}],{duration:270,easing:'ease-out'});
        });
      }
      if(used===limit)submit.focus({preventScroll:true});
    }
    ctx.signal.addEventListener('abort',()=>slots.forEach(n=>n.getAnimations?.().forEach(a=>a.cancel())),{once:true});
    draw();
  };
})();
