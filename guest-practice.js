/* Five public, local-only puzzles. The guest round never touches the player session. */
(() => {
  'use strict';
  if (window.Capacitor || window.VQNative || window.VQNativeSession) return;
  const languages = ['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','ko','id'];
  // Each row follows languages above. All substitutions are derived from the puzzle.
  const copy = {
    title: 'Free play · No sign-in|免登录试玩|免登入試玩|Juega sin registrarte|Jogue sem cadastro|登録不要の無料プレイ|Ohne Anmeldung spielen|Jouer sans inscription|로그인 없이 무료로 풀기|Main tanpa masuk',
    archive: 'Choose a daily set|选择每日精选|選擇每日精選|Elige una ronda diaria|Escolha a rodada do dia|日付を選択|Tagesrunde wählen|Choisir la série du jour|날짜별 문제 선택|Pilih set harian',
    today: 'Today’s picks|今日精选|今日精選|Selección de hoy|Seleção de hoje|今日のおすすめ|Auswahl des Tages|Sélection du jour|오늘의 추천|Pilihan hari ini',
    score: 'Score|得分|得分|Puntos|Pontos|スコア|Punkte|Score|점수|Skor',
    yes: 'Correct!|答对了！|答對了！|¡Correcto!|Acertou!|正解！|Richtig!|Bravo !|정답이에요!|Benar!',
    no: 'Answer|正确选项|正確選項|Respuesta|Resposta|正解|Lösung|Réponse|정답|Jawaban',
    next: 'Next puzzle|下一题|下一題|Siguiente reto|Próximo desafio|次の問題|Weiter|Énigme suivante|다음 문제|Soal berikutnya',
    retry: 'Play again|再玩一次|再玩一次|Repetir|Jogar de novo|もう一度|Noch mal spielen|Rejouer|다시 풀기|Main lagi',
    related: 'Related technique|相关技巧|相關技巧|Técnica relacionada|Técnica relacionada|関連するコツ|Passende Technik|Méthode associée|관련 풀이법|Teknik terkait',
    guide: 'Explore solving techniques|学几招解题技巧|學幾招解題技巧|Ver técnicas de resolución|Conheça as estratégias|解き方のコツを見る|Lösungswege entdecken|Découvrir les méthodes|풀이 요령 알아보기|Pelajari cara memecahkan soal',
    save: 'This score is temporary. Sign in to track future challenges.|本轮不保存。登录后可记录今后的正式挑战成绩。|本輪不儲存。登入後可記錄日後的正式挑戰成績。|Esta ronda no se guarda. Inicia sesión para registrar tus próximos retos.|Esta rodada não fica salva. Entre para acompanhar os próximos desafios.|この結果は保存されません。次回からのチャレンジを記録するにはログインしてください。|Diese Runde wird nicht gespeichert. Melde dich an, um künftige Herausforderungen zu verfolgen.|Ce score est temporaire. Connectez-vous pour suivre vos prochains défis.|이번 점수는 저장되지 않아요. 다음 도전부터 기록하려면 로그인하세요.|Skor ini tidak disimpan. Masuk untuk mencatat tantangan berikutnya.',
    login: 'Sign in|登录|登入|Iniciar sesión|Entrar|ログイン|Anmelden|Se connecter|로그인|Masuk',
    // The tray always contains two different shapes. Count only the solid diamonds.
    hunt: 'How many solid diamonds (◆) are there?|图中有几个实心菱形（◆）？|圖中有幾個實心菱形（◆）？|¿Cuántos rombos rellenos (◆) hay?|Quantos losangos preenchidos (◆) há?|塗りつぶしたひし形（◆）はいくつ？|Wie viele ausgefüllte Rauten (◆) siehst du?|Combien y a-t-il de losanges pleins (◆) ?|채워진 마름모(◆)는 몇 개인가요?|Berapa banyak belah ketupat penuh (◆)?',
    huntTip: 'Count each row separately. Skip the outlines.|逐行数一遍，跳过空心图形。|逐列計數，略過空心圖形。|Cuenta por filas y omite los rombos huecos.|Conte por linha e ignore os contornos.|横一列ずつ数え、白抜きは飛ばします。|Zähle zeilenweise und überspringe die leeren Rauten.|Comptez ligne par ligne en sautant les losanges vides.|한 줄씩 세고 빈 마름모는 건너뛰세요.|Hitung per baris dan lewati bentuk kosong.',
    spin: 'Turn the arrow clockwise by {0}°. Where does it point?|箭头顺时针转 {0}° 后指向哪里？|箭頭順時針轉 {0}° 後指向哪裡？|Gira la flecha {0}° en sentido horario. ¿Adónde apunta?|Gire a seta {0}° no sentido horário. Para onde ela aponta?|矢印を時計回りに {0}° 回すと、どの向きになる？|Drehe den Pfeil um {0}° im Uhrzeigersinn. Wohin zeigt er?|Tournez la flèche de {0}° dans le sens horaire. Où pointe-t-elle ?|화살표를 시계 방향으로 {0}° 돌리면 어디를 가리킬까요?|Putar panah {0}° searah jarum jam. Ke mana arahnya?',
    spinTip: 'Skip full turns of 360°. Each step below is 90°.|先去掉整圈的 360°，再按每步 90° 转。|先去掉整圈的 360°，再按每步 90° 轉。|Descarta las vueltas de 360°. Cada paso equivale a 90°.|Desconte as voltas de 360°. Cada passo vale 90°.|360° の回転は省き、90° ずつ進みます。|Lass volle 360° weg. Jeder Schritt entspricht 90°.|Ignorez les tours de 360°. Chaque étape vaut 90°.|한 바퀴인 360°를 빼고 90°씩 돌려 보세요.|Abaikan putaran penuh 360°. Tiap langkah bernilai 90°.',
    sequence: 'Two different jumps alternate. What comes next?|两种不同的增量交替出现。下一个数是多少？|兩種不同的增量交替出現。下一個數是多少？|Se alternan dos saltos distintos. ¿Qué número sigue?|Dois saltos diferentes se alternam. Qual é o próximo número?|異なる二つの幅で交互に増えます。次の数は？|Zwei Schrittweiten wechseln sich ab. Welche Zahl folgt?|Deux écarts différents alternent. Quel nombre suit ?|두 가지 간격이 번갈아 나와요. 다음 수는 무엇일까요?|Dua selisih berbeda muncul bergantian. Berapa angka berikutnya?',
    sequenceTip: 'Compare consecutive terms. Switch jumps after every step.|比较相邻两项，每一步都要换一种增量。|比較相鄰兩項，每一步都要換一種增量。|Compara los vecinos y cambia el salto en cada paso.|Compare os vizinhos e alterne o salto a cada passo.|隣り合う数の差を出し、増え幅を毎回切り替えます。|Vergleiche die Nachbarzahlen und wechsle nach jedem Schritt.|Comparez les voisins et changez d’écart à chaque pas.|이웃한 수의 차를 구하고 매번 간격을 바꾸세요.|Cari selisih antarangka dan ganti selisih tiap langkah.',
    frame: 'How many tiles make up the outermost frame?|最外圈共有多少个方格？|最外圈共有多少個方格？|¿Cuántas casillas forman el borde exterior?|Quantos quadrados formam a borda externa?|一番外側の枠は全部で何マス？|Wie viele Felder bilden den äußeren Rand?|Combien de cases forment le bord extérieur ?|가장 바깥 테두리의 칸은 모두 몇 개일까요?|Berapa petak pada bingkai terluar?',
    frameTip: 'Count both full rows. Skip the corners on the sides.|上下两行全数，左右两边各减去两个角。|上下兩排全數，左右兩邊各減去兩個角。|Cuenta las dos filas completas y omite las esquinas en los lados.|Conte as duas linhas inteiras e pule os cantos nas laterais.|上下の列を全部数え、左右では四隅を除きます。|Zähle oben und unten alle Felder, an den Seiten ohne die Ecken.|Comptez les rangées du haut et du bas, puis les côtés sans les coins.|위아래 줄을 모두 세고 양옆에서 모서리를 빼세요.|Hitung baris atas dan bawah, lalu kedua sisi tanpa sudut.',
    balance: 'What is the value of the circle?|圆形代表几？|圓形代表幾？|¿Cuánto vale el círculo?|Qual é o valor do círculo?|丸の値は？|Welchen Wert hat der Kreis?|Quelle est la valeur du cercle ?|원의 값은 얼마일까요?|Berapa nilai lingkaran?',
    balanceTip: 'Subtract the gap from the total. What remains is two circles.|总和减去差，剩下的是两个圆的值。|總和減去差，剩下的是兩個圓的值。|Resta la diferencia del total. Quedan dos círculos.|Subtraia a diferença do total. Sobram dois círculos.|合計から差を引くと、丸二つ分が残ります。|Ziehe die Differenz von der Summe ab. Es bleiben zwei Kreise.|Retirez la différence du total. Il reste deux cercles.|합에서 차를 빼면 원 두 개의 값이 남아요.|Kurangi jumlah dengan selisihnya. Sisanya senilai dua lingkaran.',
    mirror: 'A mirror stands on the right. Which row appears in it?|右侧放一面竖直的镜子，镜中是哪一排？|右側放一面直立的鏡子，鏡中是哪一排？|Hay un espejo a la derecha. ¿Qué fila refleja?|Há um espelho à direita. Qual fileira aparece nele?|右側に鏡があります。鏡にはどう映る？|Rechts steht ein Spiegel. Welche Reihe siehst du darin?|Un miroir se trouve à droite. Quelle suite reflète-t-il ?|오른쪽에 거울이 있어요. 거울에는 어떤 순서로 보일까요?|Ada cermin di kanan. Baris mana yang tampak di cermin?',
    mirrorTip: 'Reverse the order, then swap left and right. Up and down stay the same.|先倒序，再对调左右方向。上下方向不变。|先倒序，再對調左右方向。上下方向不變。|Invierte el orden e intercambia izquierda y derecha. Arriba y abajo se mantienen.|Inverta a ordem e troque esquerda e direita. Cima e baixo permanecem iguais.|順番を逆にし、左右を入れ替えます。上下はそのままです。|Kehre die Reihenfolge um und tausche links und rechts. Oben und unten bleiben gleich.|Inversez l’ordre puis échangez gauche et droite. Le haut et le bas ne changent pas.|순서를 뒤집고 좌우를 바꾸세요. 위아래는 그대로예요.|Balik urutannya, lalu tukar kiri dan kanan. Atas dan bawah tetap sama.',
    pairs: 'Each dot connects to every other dot once. How many lines?|每两点间只连一条线，全部连完共几条？|每兩點間只連一條線，全部連完共幾條？|Une cada par de puntos una vez. ¿Cuántas líneas hay?|Ligue cada par de pontos uma vez. Quantas linhas há?|すべての点の組を一度ずつ結ぶと線は何本？|Verbinde jedes Punktepaar einmal. Wie viele Linien sind es?|Reliez chaque paire de points une fois. Combien de traits faut-il ?|두 점을 한 번씩 모두 연결하면 선은 몇 개일까요?|Hubungkan tiap pasangan titik sekali. Berapa banyak garis?',
    pairsTip: 'Exclude the dot itself. Divide by two because both ends count the same line.|不连自己。每条线在两端各算了一次，所以要除以二。|不連自己。每條線在兩端各算了一次，所以要除以二。|Omite el propio punto. Divide entre dos porque ambos extremos cuentan la misma línea.|Exclua o próprio ponto. Divida por dois, pois as duas pontas contam a mesma linha.|自分自身は除きます。両端で同じ線を数えるので、最後に二で割ります。|Lass den Punkt selbst aus. Beide Enden zählen dieselbe Linie, also teile durch zwei.|Excluez le point lui-même. Divisez par deux car chaque extrémité compte le même trait.|자기 자신은 빼세요. 양 끝에서 같은 선을 세므로 둘로 나눠요.|Jangan hubungkan titik ke dirinya sendiri. Bagi dua karena satu garis terhitung di kedua ujung.'
  };
  for (const key of Object.keys(copy)) copy[key] = copy[key].split('|');
  const arrows = ['↑','→','↓','←'];
  const targets = {hunt:'spot',spin:'arrows',sequence:'sequence',frame:'checks',balance:'exchange',mirror:'mirror',pairs:'pairs'};
  const dayMs = 86400000;
  function calendarDay() {
    const d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()) / dayMs);
  }
  function puzzle(kind, day) {
    const answerSlot = (day * 3 + Math.floor(day / 7) + Object.keys(targets).indexOf(kind) * 5) % 4;
    const variant = day % 7;
    function card(prompt, answer, distractors, steps, degrees) {
      const choices = distractors.map(String);
      if (day % 2 === 0) choices.reverse();
      const pivot = (Math.floor(day/5) + kind.length) % 3;
      choices.push(...choices.splice(0,pivot));
      choices.splice(answerSlot, 0, String(answer));
      return {kind, prompt, answerSlot, choices, steps, degrees};
    }
    if (kind === 'hunt') {
      // Permute the 21 cells with a stride coprime to 21.
      const n = 6 + variant, stride = [5,8,11,13,16,17,19][variant];
      const cells = Array.from({length:21}, (_,i) => (i * stride + day) % 21 < n ? '◆' : '◇');
      const rows = [0,7,14].map(i => cells.slice(i,i+7));
      return card(rows.map(row => row.join(' ')).join('\n'), n, [n-1,n+1,n+2],
        rows.map(row => row.filter(c => c === '◆').length).join(' + ')+' = '+n);
    }
    if (kind === 'spin') {
      const turns = 1 + (day % 8), initial = (Math.floor(day / 3) + variant) % 4;
      const steps = Array.from({length:1+turns%4}, (_,i) => arrows[(initial+i)%4]);
      const answer = steps[steps.length - 1];
      return card(arrows[initial],answer,arrows.filter(c => c !== answer),
        turns+' × 90°   ·   '+steps.join('  ›  '),turns * 90);
    }
    if (kind === 'sequence') {
      const a = 2 + (day % 4), b = 7 + (Math.floor(day / 2) % 5);
      const jumps = variant % 2 ? [a,b] : [b,a];
      const nums = [3 + (day % 13)];
      for (let i = 0; i < 4; ++i) nums.push(nums[i] + jumps[i%2]);
      const last = nums[4], answer = last + jumps[0];
      return card(nums.join('  ·  ')+'  ·  ?',answer,[last+jumps[1],answer+1,answer-1],
        '+'+jumps[0]+'   +'+jumps[1]+'   +'+jumps[0]+'   +'+jumps[1]+'   +'+jumps[0]+'  →  '+answer);
    }
    if (kind === 'frame') {
      const width = 5 + (day % 5), height = 4 + (day % 4);
      const frame = Array.from({length:height}, (_,y) => Array.from({length:width},
        (_,x) => (y===0 || y===height-1 || x===0 || x===width-1) ? '■' : '□').join('')).join('\n');
      const count = 2 * (width + height - 2);
      return card(frame,count,[count+4,count+2,count-2],
        '2 × '+width+' + 2 × ('+height+' − 2) = '+count);
    }
    if (kind === 'balance') {
      const small = 5 + day % 11, gap = 1 + (day % 4), total = small*2 + gap;
      return card('▲ + ● = '+total+'\n▲ − ● = '+gap,small,[small+gap,small*2,small-1],
        '('+total+' − '+gap+') ÷ 2 = '+small);
    }
    if (kind === 'mirror') {
      const vertical = arrows[day % 2 ? 0 : 2], left = arrows[1 + 2*(Math.floor(day / 2)%2)];
      const right = arrows[1 + 2*(Math.floor(day / 4)%2)];
      const pattern = Math.floor(day / 8) % 2 ? [left,right,vertical] : [vertical,left,right];
      const rev = [...pattern].reverse();
      const swap = x => x === '←' ? '→' : x === '→' ? '←' : x;
      const reflected = rev.map(swap).join(' ');
      return card(pattern.join(' ')+'  ┃',reflected,
        [pattern.join(' '),rev.join(' '),pattern.map(swap).join(' ')],
        rev.join(' ')+'   ›   '+reflected);
    }
    const dots = 4 + variant, pairs = dots * (dots-1) / 2;
    // Five dots give ten pairs, so avoid using 2n as a distractor.
    return card(Array(dots).fill('●').join(' '),pairs,[dots*(dots-1),pairs-1,pairs+1],
      dots+' × '+(dots-1)+' ÷ 2 = '+pairs);
  }
  function round(day) {
    const shapes = ['spin','hunt','mirror'], logic = ['sequence','pairs','balance','frame'];
    const a = day % shapes.length, b = day % logic.length;
    return [shapes[a],logic[b],shapes[(a+1)%3],logic[(b+1)%4],logic[(b+2)%4]]
      .map(kind => puzzle(kind,day));
  }

  const mounted = new WeakMap();
  function draw(host, state, focus) {
    const lang = Math.max(0,languages.indexOf(document.documentElement.lang));
    const t = key => copy[key][lang];
    const q = state.cards[state.at];
    const done = state.pick !== null, last = state.at === state.cards.length - 1;
    const correct = state.pick === q.answerSlot;
    if (!host.firstElementChild || !host.querySelector('[data-gp-round]')) {
      host.innerHTML = '<div class="gp-top"><span></span><select data-gp-round></select></div><div class="gp-body"></div>';
    }
    const select = host.querySelector('[data-gp-round]');
    host.querySelector('.gp-top span').textContent = t('title');
    select.setAttribute('aria-label',t('archive'));
    if (state.lang !== lang || !select.options.length) {
      state.lang = lang;
      const fmt = new Intl.DateTimeFormat(languages[lang],{timeZone:'UTC',day:'numeric',month:'short',weekday:'short'});
      select.replaceChildren();
      for (let i = 0; i < 7; ++i) {
        const day = state.today-i;
        select.add(new Option(i ? fmt.format(new Date(day*dayMs)) : t('today'),String(day)));
      }
    }
    select.value = String(state.day);
    const main = host.querySelector('.gp-body');
    // All HTML below is assembled from fixed in-file copy, integer arithmetic and glyphs.
    const question = t(q.kind).replace('{0}',String(q.degrees));
    const choices = q.choices.map((choice,i) => {
      const ok = done && i === q.answerSlot, miss = done && !ok && i === state.pick;
      return '<button type="button" data-gp-answer="'+i+'"'+(done?' disabled':'')+
        (ok?' class="gp-right"':miss?' class="gp-wrong"':'')+'>'+
        (ok?'✓ ':miss?'× ':'')+choice+'</button>';
    }).join('');
    const feedback = done ? '<div class="gp-feedback" tabindex="-1"><strong>'+
      (correct?t('yes'):t('no')+' · '+q.choices[q.answerSlot])+'</strong> '+
      t(q.kind+'Tip')+'<div class="gp-steps">'+q.steps+'</div></div>' : '';
    const result = done && last ? '<div class="gp-finish"><div><b>'+t('score')+' '+state.score+' / 5</b> '+
      t('save')+' <a href="member-login.html?next=free-library.html">'+t('login')+'</a></div>'+
      '<button type="button" data-gp-replay>'+t('retry')+'</button></div>' : '';
    main.innerHTML = '<div class="gp-track" aria-hidden="true">'+state.cards.map((_,i) =>
      '<i class="'+(i < state.at || (done && i === state.at)?'gp-past':i===state.at?'gp-current':'')+'"></i>').join('')+
      '</div><h2 tabindex="-1"><small>'+(state.at+1)+' / 5</small> '+question+'</h2>'+
      '<div class="gp-question"><div dir="ltr" class="gp-art gp-'+q.kind+'">'+q.prompt+'</div>'+
      '<div class="gp-choices">'+choices+'</div></div>'+feedback+
      (done&&!last?'<button type="button" data-gp-next>'+t('next')+' →</button>':'')+result+
      '<div class="gp-links"><a href="puzzle-guide.html">'+t('guide')+' ↗</a>'+
      (done ? '<a href="field-guide.html#'+targets[q.kind]+'">'+t('related')+' ↗'+(lang>2?' (EN / 中文)':'')+'</a>' : '')+'</div>';
    if (focus) main.querySelector(done?'.gp-feedback':'h2').focus();
  }
  function start(day, today) {
    return {today, day, cards:round(day), at:0, pick:null, score:0};
  }
  function render(host, reset, focus) {
    let state = mounted.get(host);
    if (reset !== undefined || !state) {
      const today = state?.today ?? calendarDay();
      state = start(reset ?? today,today);
      mounted.set(host,state);
    }
    draw(host,state,focus);
  }
  function handleClick(event) {
    const button = event.target.closest('button');
    const host = event.currentTarget;
    if (!button || button.disabled || !host.contains(button)) return;
    const s = mounted.get(host);
    if (!s) return;
    const last = s.at === s.cards.length - 1;
    if (button.hasAttribute('data-gp-replay') && last && s.pick !== null) {
      render(host,s.day,true);
      return;
    }
    if (button.hasAttribute('data-gp-answer') && s.pick === null) {
      const pick = Number(button.dataset.gpAnswer);
      if (!Number.isInteger(pick) || pick < 0 || pick > 3) return;
      s.pick = pick;
      if (pick === s.cards[s.at].answerSlot) s.score++;
      if (event.isTrusted && (s.at === 0 || last)) {
        document.dispatchEvent(new CustomEvent('vq:practice',{detail:{stage:last?'complete':'start'}}));
      }
    } else if (button.hasAttribute('data-gp-next') && s.pick !== null && !last) {
      s.at++;
      s.pick = null;
    } else return;
    render(host,undefined,true);
  }
  function handleChange(event) {
    if (!event.target.matches('[data-gp-round]')) return;
    const host = event.currentTarget, state = mounted.get(host);
    const day = Number(event.target.value);
    if (Number.isInteger(day) && state.today-day >= 0 && state.today-day < 7 && state.day!==day) {
      render(host,day,false);
    }
  }
  function mount() {
    for (const host of document.querySelectorAll('[data-guest-practice]')) {
      const state = mounted.get(host);
      if (!state) {
        host.addEventListener('click',handleClick);
        host.addEventListener('change',handleChange);
      }
      if (!state || !host.querySelector('[data-gp-answer]') || languages[state.lang]!==document.documentElement.lang) {
        render(host);
      }
    }
  }
  window.VQGuestPractice = Object.freeze({mount});
  window.addEventListener('vq:home',mount);
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(mount).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  }
  mount();
})();
