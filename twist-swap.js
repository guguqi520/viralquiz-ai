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
  const stage = (ctx, prompt) => {
    const section = ctx.el('div','swx-stage');
    section.append(ctx.el('p','tw-prompt',prompt));
    ctx.root.append(section);
    return section;
  };
  games.coffee = ctx => {
    const {el,button,tr:t,pro,rand} = ctx;
    const milk = t('Milk','牛奶','牛奶','Leche','Leite','牛乳','Milch','Lait','Susu','우유');
    const coffee = t('Coffee','咖啡','咖啡','Café','Café','コーヒー','Kaffee','Café','Kopi','커피');
    const initial = [150 + rand(7)*10, 140 + rand(7)*10];
    const first = 25 + rand(5)*5;
    const steps = pro ? [first,20+rand(6)*5,15+rand(7)*5,25+rand(6)*5] : [first,first+(rand(3)-1)*10];
    const change = steps.reduce((sum,v,i)=>sum+(i%2?-v:v),0);
    const s = stage(ctx,t(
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
    ));
    const labels = [milk,coffee], names=['A','B'];
    const board=el('div','swx-cafe'), cups=[], liquid=[];
    const start = t('At first','起初','一開始','Al inicio','Início','最初','Anfangs','Au départ','Awal','처음');
    for (let i=0;i<2;i++) {
      const unit=el('div','swx-unit');
      const caption=el('div','swx-label');
      caption.append(el('strong','',names[i]),el('span','',labels[i]));
      const cup=el('div','swx-glass'), fill=el('div','swx-drink');
      cup.setAttribute('aria-hidden','true');
      cup.append(fill,el('div','swx-glint'));
      unit.append(caption,cup,el('div','swx-init',start+' · '+initial[i]+' mL'));
      board.append(unit); cups.push(cup); liquid.push(fill);
    }
    const spoon=el('div','swx-spoon','⇄');
    spoon.setAttribute('aria-hidden','true'); board.append(spoon);
    const log=el('div','swx-log'), bar=el('div','swx-actions');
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
    const question=pro?t(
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
    const why=t(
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
    const opts = pro ? shuffled([...new Set([change,-change,0,change+5,change-10,change+15])].slice(0,4),rand) : [1,0,-1];
    const pourBtn=button('',pour,'tw-button tw-go');
    const reset=button(resetText(t),init,'tw-button tw-minor');
    bar.append(pourBtn,reset);
    function init(){
      if(done||!ctx.active())return;
      pos=0;spoon.textContent='⇄';volumes=initial.slice();milkIn=[initial[0],0]; quiz.replaceChildren();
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
          const label=pro?signed(value)+' mL':value>0?moreMilk:value<0?moreCoffee:same;
          const opt=button(label,()=>{
            if(done||!ctx.active())return;
            done=true; opt.setAttribute('aria-pressed','true');
            const expression=steps.map((v,i)=>(i?(i%2?' − ':' + '):'')+v).join('');
            ctx.finish(pro?value===change:value===Math.sign(change), answer+' · '+expression+' = '+signed(change)+' mL · '+why);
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
  const difference = a=>Number(a.slice(0,-2).join(''))-Number(a.slice(-2).join(''));
  function oneMove(a){
    const next=new Map();
    for (let i=0;i<a.length;i++) for (let j=0;j<a.length;j++) {
      if(i===j) continue;
      const b=shiftCard(a,i,j);next.set(b.join(''),b);
    }
    return next;
  }
  function deal(pro,rand){
    const digits=shuffled([1,2,3,4,5,6,7,8,9],rand).slice(0,pro?5:4);
    const rows=arrangements(digits), counts=new Map();
    for(const row of rows){
      const score=difference(row);counts.set(score,(counts.get(score)||0)+1);
    }
    const pool=rows.filter(row=>difference(row)>0&&counts.get(difference(row))===1);
    const solution=pool[rand(pool.length)], near=oneMove(solution),starts=[];
    for(const row of near.values()){
      if(!pro)starts.push(row);
      else for (const [k,a] of oneMove(row)) {
        if(k!==solution.join('')&&!near.has(k))starts.push(a);
      }
    }
    return {initial:starts[rand(starts.length)],target:difference(solution),solution};
  }
  games.cards = ctx => {
    const {el,button,tr:t,pro,rand}=ctx;
    const {initial,target,solution}=deal(pro,rand), limit=pro?2:1;
    const s=stage(ctx,t(
      'Make the subtraction match the target. Pick a card, then tap its new position. Other cards slide over. The minus sign stays put.',
      '让减法结果等于目标数。先选一张牌，再点它要去的位置。其余牌依次挪动，减号不动。',
      '讓減法結果等於目標數。先選一張牌，再點它要去的位置。其餘牌依序移動，減號不動。',
      'Haz que la resta dé el objetivo. Elige una carta y toca su nueva posición. Las demás se desplazan. El signo menos no se mueve.',
      'Faça a subtração dar o valor alvo. Escolha uma carta e toque na posição final dela. As outras deslizam. O sinal de menos fica fixo.',
      '引き算の答えを目標の数にしよう。カードを選び、移動先をタップ。ほかのカードは順にずれ、マイナス記号は動かない。',
      'Erreiche mit der Subtraktion den Zielwert. Wähle eine Karte und dann ihren neuen Platz. Die anderen rücken nach. Das Minus bleibt fest.',
      'Obtiens la valeur cible en faisant la soustraction. Choisis une carte, puis sa nouvelle place. Les autres glissent. Le signe moins reste fixe.',
      'Buat hasil pengurangan sesuai target. Pilih kartu lalu ketuk posisi barunya. Kartu lain bergeser. Tanda minus tetap di tempatnya.',
      '뺄셈의 결과를 목표 숫자와 맞춰 보세요. 카드를 고른 다음 옮길 자리를 누르면 다른 카드가 밀려나요. 빼기 기호는 고정이에요.'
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
      if(i===initial.length-2)row.append(el('span','swx-minus','−'));
      const card=button('',()=>pick(i),'swx-card');
      card.append(el('span'),el('b'));
      row.append(card);return card;
    });
    const controls=el('div','swx-actions');
    const submit=button(check,()=>{
      if(done||!ctx.active()||used!==limit)return;
      done=true;
      const equation=solution.slice(0,-2).join('')+' − '+solution.slice(-2).join('')+' = '+target;
      const explain=t('Only one arrangement gives this difference.','只有这一种排列能得到目标差值。','只有這一種排列能得到目標差值。','Solo este orden da la diferencia buscada.','Só esta ordem dá a diferença desejada.','目標の差になる並べ方はこれだけ。','Nur diese Reihenfolge ergibt die gesuchte Differenz.','Seul cet ordre donne la différence voulue.','Hanya susunan ini yang menghasilkan selisih yang diminta.','목표한 차이가 나오는 배열은 이 하나뿐이에요.');
      help.textContent=equation;
      ctx.finish(difference(deck)===target,equation+'. '+explain);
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
        card.style.setProperty('--swx-hue',String([39,161,263,24,199][initial.indexOf(deck[i])]));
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
