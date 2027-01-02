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
    retry:'Replay this set|重玩本组|重玩本組|Repetir esta serie|Repetir série|もう一度|Erneut spielen|Rejouer|다시 풀기|Ulangi set',
    related: 'Related technique|相关技巧|相關技巧|Técnica relacionada|Técnica relacionada|関連するコツ|Passende Technik|Méthode associée|관련 풀이법|Teknik terkait',
    guide: 'Explore solving techniques|学几招解题技巧|學幾招解題技巧|Ver técnicas de resolución|Conheça as estratégias|解き方のコツを見る|Lösungswege entdecken|Découvrir les méthodes|풀이 요령 알아보기|Pelajari cara memecahkan soal',
    save:'Guest progress stays in this browser for 7 days.|试玩进度仅在本浏览器保留 7 天。|試玩進度僅在此瀏覽器保留 7 天。|El progreso se guarda aquí 7 días.|O progresso fica neste navegador por 7 dias.|進み具合はこのブラウザに7日間保存されます。|Fortschritt bleibt 7 Tage in diesem Browser.|Progression gardée 7 jours dans ce navigateur.|이 브라우저에 7일간 진행 상황이 저장됩니다.|Progres tersimpan di peramban ini selama 7 hari.',
    login: 'Sign in|登录|登入|Iniciar sesión|Entrar|ログイン|Anmelden|Se connecter|로그인|Masuk',
    hunt: 'How many solid diamonds (◆) are there?|图中有几个实心菱形（◆）？|圖中有幾個實心菱形（◆）？|¿Cuántos rombos rellenos (◆) hay?|Quantos losangos preenchidos (◆) há?|塗りつぶしたひし形（◆）はいくつ？|Wie viele ausgefüllte Rauten (◆) siehst du?|Combien y a-t-il de losanges pleins (◆) ?|채워진 마름모(◆)는 몇 개인가요?|Berapa banyak belah ketupat penuh (◆)?',
    huntTip: 'Count each row separately. Skip the outlines.|逐行数一遍，跳过空心图形。|逐列計數，略過空心圖形。|Cuenta por filas y omite los rombos huecos.|Conte por linha e ignore os contornos.|横一列ずつ数え、白抜きは飛ばします。|Zähle zeilenweise und überspringe die leeren Rauten.|Comptez ligne par ligne en sautant les losanges vides.|한 줄씩 세고 빈 마름모는 건너뛰세요.|Hitung per baris dan lewati bentuk kosong.',
    spin:'Follow all four turns, left to right on each row. Which way now?|从上到下，每行从左到右转动箭头，最后朝哪儿？|從上到下，每行從左到右轉動箭頭，最後朝哪裡？|Gira la flecha de izquierda a derecha, fila por fila. ¿Adónde apunta?|Gire da esquerda para a direita em cada linha. Para onde aponta?|上の段から左→右の順に4回転。最後の向きは？|Drehe zeilenweise von links nach rechts. Wohin zeigt der Pfeil?|Lis les rotations de gauche à droite, ligne par ligne. Où pointe la flèche ?|윗줄부터 왼쪽에서 오른쪽으로 돌리면 마지막 방향은?|Putar dari kiri ke kanan di setiap baris, mulai dari atas. Ke mana arah akhirnya?',
    spinTip:'↻ clockwise, ↺ counterclockwise. Trace one arrow per turn.|↻ 顺时针，↺ 逆时针。每转一次记下方向。|↻ 順時針，↺ 逆時針。每轉一次記下方向。|↻ horario, ↺ antihorario. Anota cada giro.|↻ horário, ↺ anti-horário. Anote cada giro.|↻ は右回り、↺ は左回り。毎回向きを確認。|↻ im Uhrzeigersinn, ↺ dagegen. Verfolge jede Drehung.|↻ sens horaire, ↺ sens inverse. Suis chaque étape.|↻ 시계 방향, ↺ 반시계 방향. 한 번씩 따라가세요.|↻ searah jarum jam, ↺ sebaliknya. Ikuti tiap putaran.',
    sequence: 'Two different jumps alternate. What comes next?|两种不同的增量交替出现。下一个数是多少？|兩種不同的增量交替出現。下一個數是多少？|Se alternan dos saltos distintos. ¿Qué número sigue?|Dois saltos diferentes se alternam. Qual é o próximo número?|異なる二つの幅で交互に増えます。次の数は？|Zwei Schrittweiten wechseln sich ab. Welche Zahl folgt?|Deux écarts différents alternent. Quel nombre suit ?|두 가지 간격이 번갈아 나와요. 다음 수는 무엇일까요?|Dua selisih berbeda muncul bergantian. Berapa angka berikutnya?',
    sequenceTip: 'Compare consecutive terms. Switch jumps after every step.|比较相邻两项，每一步都要换一种增量。|比較相鄰兩項，每一步都要換一種增量。|Compara los vecinos y cambia el salto en cada paso.|Compare os vizinhos e alterne o salto a cada passo.|隣り合う数の差を出し、増え幅を毎回切り替えます。|Vergleiche die Nachbarzahlen und wechsle nach jedem Schritt.|Comparez les voisins et changez d’écart à chaque pas.|이웃한 수의 차를 구하고 매번 간격을 바꾸세요.|Cari selisih antarangka dan ganti selisih tiap langkah.',
    frame:'Some tiles fell out. How many solid tiles (■) remain on the edge?|画框掉了几块，外圈还剩多少块实心砖（■）？|畫框掉了幾塊，外圈還剩幾塊實心磚（■）？|¿Cuántas piezas negras (■) quedan en el borde?|Quantas peças cheias (■) restam na borda?|外枠に黒いタイル（■）が何枚残った？|Wie viele volle Steine (■) sind noch am Rand?|Combien de cases pleines (■) restent sur le bord ?|테두리에 검은 타일(■)이 몇 개 남았나요?|Berapa ubin penuh (■) yang tersisa di tepi?',
    frameTip:'Count ■ on top and bottom, then both sides without corners.|先数上下两排的 ■，再数左右两边，角不要重复。|先數上下兩排的 ■，再數左右兩側，角不要重複。|Cuenta ■ arriba y abajo, luego en los lados sin esquinas.|Conte ■ em cima e embaixo, depois nas laterais sem os cantos.|上下の■を数え、左右は角を除く。|Zähle ■ oben und unten, dann seitlich ohne Ecken.|Compte les ■ en haut et en bas, puis les côtés sans les coins.|위아래의 ■부터 세고 양쪽은 모서리를 빼요.|Hitung ■ atas dan bawah, lalu kedua sisi tanpa sudut.',
    balance: 'What is the value of the circle?|圆形代表几？|圓形代表幾？|¿Cuánto vale el círculo?|Qual é o valor do círculo?|丸の値は？|Welchen Wert hat der Kreis?|Quelle est la valeur du cercle ?|원의 값은 얼마일까요?|Berapa nilai lingkaran?',
    balanceTip:'Subtract the second equation. The triangle disappears and you gain one circle.|上式减下式，三角形抵消，圆形反而多一个。|上式減下式，三角形抵消，圓形反而多一個。|Resta la segunda ecuación. El triángulo se cancela y se suma un círculo.|Subtraia a segunda equação. Sai o triângulo e entra mais um círculo.|上の式から下を引くと三角が消え、丸が1つ増えます。|Ziehe die zweite Gleichung ab. Das Dreieck fällt weg, ein Kreis kommt dazu.|Soustrais la seconde ligne. Le triangle disparaît et un cercle de plus apparaît.|윗식에서 아랫식을 빼면 삼각형이 사라지고 원이 하나 늘어요.|Kurangi dengan persamaan kedua. Segitiga hilang dan lingkaran bertambah satu.',
    mirror: 'A mirror stands on the right. Which row appears in it?|右侧放一面竖直的镜子，镜中是哪一排？|右側放一面直立的鏡子，鏡中是哪一排？|Hay un espejo a la derecha. ¿Qué fila refleja?|Há um espelho à direita. Qual fileira aparece nele?|右側に鏡があります。鏡にはどう映る？|Rechts steht ein Spiegel. Welche Reihe siehst du darin?|Un miroir se trouve à droite. Quelle suite reflète-t-il ?|오른쪽에 거울이 있어요. 거울에는 어떤 순서로 보일까요?|Ada cermin di kanan. Baris mana yang tampak di cermin?',
    mirrorTip: 'Reverse the order, then swap left and right. Up and down stay the same.|先倒序，再对调左右方向。上下方向不变。|先倒序，再對調左右方向。上下方向不變。|Invierte el orden e intercambia izquierda y derecha. Arriba y abajo se mantienen.|Inverta a ordem e troque esquerda e direita. Cima e baixo permanecem iguais.|順番を逆にし、左右を入れ替えます。上下はそのままです。|Kehre die Reihenfolge um und tausche links und rechts. Oben und unten bleiben gleich.|Inversez l’ordre puis échangez gauche et droite. Le haut et le bas ne changent pas.|순서를 뒤집고 좌우를 바꾸세요. 위아래는 그대로예요.|Balik urutannya, lalu tukar kiri dan kanan. Atas dan bawah tetap sama.',
    pairs:'Every A player faces every B player once. ✓ games are over. How many remain?|A 队每人与 B 队每人各比一场。✓ 是已赛场数，还剩几场？|A 隊每人與 B 隊每人各比一場。✓ 是已賽場數，還剩幾場？|Cada jugador de A se enfrenta una vez a cada jugador de B. ✓ ya jugados. ¿Cuántos faltan?|Cada jogador de A enfrenta cada um de B uma vez. ✓ já jogados. Quantos faltam?|Aの全員がBの全員と各1試合。✓は終了した試合数。残りは何試合？|Alle aus A spielen je einmal gegen alle aus B. ✓ sind vorbei. Wie viele fehlen?|Chaque membre de A joue une fois contre chaque membre de B. ✓ matchs joués. Combien restent ?|A팀 각자 B팀 모두와 한 번씩 경기해요. ✓는 끝난 경기 수예요. 몇 경기 남았나요?|Setiap pemain A melawan setiap pemain B sekali. ✓ sudah selesai. Tersisa berapa laga?',
    pairsTip:'Multiply the team sizes. Count each game once, then subtract ✓.|两队人数相乘，每场只算了一次，再减去 ✓。|兩隊人數相乘，每場只算一次，再減去 ✓。|Multiplica los tamaños de los equipos y resta ✓.|Multiplique os tamanhos das equipes e subtraia ✓.|両チームの人数を掛けて✓を引きます。|Multipliziere die Teamgrößen und ziehe ✓ ab.|Multiplie les deux effectifs puis retire ✓.|두 팀 인원수를 곱한 뒤 ✓를 빼세요.|Kalikan jumlah anggota kedua tim lalu kurangi ✓.',
    mix:'Daily five|每日五题|每日五題|Las 5 del día|5 do dia|今日の5問|Tagesmix|Défi du jour|오늘의 5문제|5 soal harian',
    iq:'IQ lab|IQ 推理|IQ 推理|Reto de lógica|Raciocínio|IQ 推理|IQ-Labor|Logique|IQ 추리|Logika IQ',
    lateral:'Brain teasers|脑筋急转弯|腦筋急轉彎|Acertijos|Charadas|ひらめき|Knobeleien|Devinettes|넌센스 퀴즈|Teka-teki',
    choose:'Choose a set|选择挑战|選擇挑戰|Elige una serie|Escolha uma série|コース選択|Runde wählen|Choisir une série|문제 선택|Pilih set',
    pack:'Next set|下一组|下一組|Siguiente serie|Próxima série|次のセット|Nächste Runde|Série suivante|다음 세트|Set berikutnya',
    done:'Complete|已完成|已完成|Completada|Concluído|クリア|Geschafft|Terminé|완료|Selesai',
    resume:'Continue where you left off|接着上次的进度玩|接著上次的進度玩|Sigue donde lo dejaste|Continue de onde parou|続きから挑戦|Hier weitermachen|Reprendre la partie|이어서 풀기|Lanjutkan permainan',
    review:'Replay · First score stays|回玩中 · 首次成绩保留|重玩中 · 保留首次成績|Repaso · Cuenta el primer resultado|Revisão · Vale a primeira nota|復習中・初回の成績はそのまま|Wiederholung · Erster Versuch zählt|Révision · Premier score conservé|복습 · 첫 점수 유지|Ulangan · Skor awal tetap',
    week:'Last 7 days|近 7 天|近 7 天|Últimos 7 días|Últimos 7 dias|直近7日間|Letzte 7 Tage|7 derniers jours|최근 7일|7 hari terakhir',
    goal:'Finish one set to mark today.|完成任意一组，点亮今天。|完成任一組，點亮今天。|Completa una serie para marcar hoy.|Conclua uma série para marcar o dia.|どれか1セットで今日の印がつきます。|Eine Runde genügt für heute.|Une série suffit pour valider la journée.|한 세트를 마치면 오늘 날짜에 표시돼요.|Selesaikan satu set untuk menandai hari ini.',
    goalDone:'Today complete|今日已点亮|今日已點亮|Día completado|Dia concluído|本日達成|Tagesziel erreicht|Objectif atteint|오늘 목표 달성|Target tercapai',
    tomorrow:'New puzzles tomorrow|明天换新题|明天換新題|Nuevos retos mañana|Novos desafios amanhã|明日は新しい問題|Morgen neue Rätsel|Nouveaux défis demain|내일은 새 문제|Soal baru besok',
    temporary:'Storage off · Progress lasts until you leave.|无法保存进度，离开页面后将重置。|無法儲存進度，離開後重設。|Sin guardar · Al salir se reinicia.|Sem armazenamento · Reinicia ao sair.|保存できません。ページを離れるとリセットされます。|Ohne Speicher · Nur bis zum Verlassen.|Stockage indisponible · Session temporaire.|저장 불가 · 페이지를 떠나면 초기화됩니다.|Tidak dapat disimpan · Hanya sesi ini.',
    share:'Copy challenge|复制挑战成绩|複製挑戰成績|Copiar reto|Copiar desafio|結果をコピー|Ergebnis kopieren|Copier le défi|도전 결과 복사|Salin tantangan',
    copied:'Copied!|已复制，未包含答案|已複製，不含答案|¡Copiado!|Copiado!|コピーしました|Kopiert!|Copié !|복사했어요!|Disalin!',
    mistakes:'Review missed puzzles|复盘错题|複習錯題|Repasar errores|Rever erros|間違いを復習|Fehler ansehen|Revoir les erreurs|오답 복습|Tinjau kesalahan',
    fresh:'New day · Fresh puzzles|新的一天，新题已到|新的一天，新題已到|Nuevo día y nuevos retos|Novo dia, novos desafios|新しい日の問題です|Neuer Tag, neue Rätsel|Nouveau jour, nouveaux défis|새로운 하루, 새로운 문제|Hari baru, soal baru',
    card:'Can you beat my score?|你能超过我吗？|你能超過我嗎？|¿Puedes superarme?|Consegue superar minha pontuação?|このスコアを超えられる？|Schaffst du mehr?|Tu peux faire mieux ?|내 기록을 깰 수 있나요?|Bisa kalahkan skorku?',
  };
  for (const key of Object.keys(copy)) copy[key] = copy[key].split('|');
  const arrows = ['↑','→','↓','←'];
  const targets = {hunt:'spot',spin:'arrows',sequence:'sequence',frame:'checks',balance:'exchange',mirror:'mirror',pairs:'pairs'};
  const dayMs = 86400000;
  function calendarDay() {
    const d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()) / dayMs);
  }
  // Eight deduction games. An affine walk over ordered samples, not a
  // random draw: the shortest cycle is 8 × (14 × 13 × 12) = 17,472 slots.
  function iqPuzzle(day, lang) {
    const cycle = Math.floor(day / 8);
    const mod = (a, m) => ((a % m) + m) % m;
    const rank = cycle * 113 + 57;
    const take = (pool, count, seed = rank) => {
      const rest = Array.from(pool);
      return Array.from({length:count}, () => {
        const index = mod(seed, rest.length);
        seed = Math.floor(seed / rest.length);
        return rest.splice(index, 1)[0];
      });
    };
    const grid = rows => rows.map(row => row.join(' ')).join('\n');
    const labels = '●▲★◆■▼♣♠♥';
    const [a,b,c,d,e] = take(labels,5);
    const local = row => row.split('|')[lang] || row.split('|')[0];
    function game(variant, question, prompt, answer, wrong, tip, steps) {
      return {variant, question:local(question), prompt, answer:String(answer),
        wrong:wrong.map(String), tip:local(tip), steps};
    }
    switch (mod(day + cycle * 3, 8)) {
      case 0: {
        const cells = [['?',b,c,'·'],[b,c,d,a],[c,d,a,b],['·',a,b,c]];
        const offset = mod(cycle,4);
        const rows = cells.map(row => row.slice(offset).concat(row.slice(0,offset)));
        const shift = mod(Math.floor(cycle/4),4);
        return game('tiles',
          'Each row and column needs all four shapes. Dots are blanks. What fits the question mark?|每行每列都要集齐四种图案。小点是空格，问号处该填什么？|每列每欄都要集齊四種圖案。小點是空格，問號處該填什麼？|Cada fila y columna debe tener las cuatro figuras. Los puntos son huecos. ¿Qué va en la incógnita?|Cada linha e coluna precisa das quatro figuras. Os pontos são espaços vazios. O que entra na interrogação?|各行と各列に4種類の図形を入れます。点は空欄です。？に入るのは？|Jede Zeile und Spalte braucht alle vier Formen. Punkte sind Lücken. Was ersetzt das Fragezeichen?|Chaque ligne et colonne doit contenir les quatre formes. Les points sont des cases vides. Que vaut le point d’interrogation ?|각 가로줄과 세로줄에 네 도형이 모두 있어야 해요. 점은 빈칸이에요. 물음표에 들어갈 도형은?|Setiap baris dan kolom harus memuat keempat bentuk. Titik berarti kosong. Apa pengganti tanda tanya?',
          grid(rows.slice(shift).concat(rows.slice(0,shift))),a,[b,c,d],
          'Fill the dots first. Each completes a line with three known shapes.|先填两个小点。它们各自都在一条只缺一种图案的直线上。|先填兩個小點。它們各自都在一條只缺一種圖案的直線上。|Completa los puntos primero. Cada uno cierra una línea con tres figuras conocidas.|Preencha primeiro os pontos. Cada um completa uma linha ou coluna com três figuras conhecidas.|まず点を埋めます。ほかの3つが判明している行や列に注目。|Fülle zuerst die Punkte. In einer Richtung stehen dort schon drei Formen fest.|Remplissez les points en premier. Dans un sens, les trois autres formes sont déjà connues.|먼저 점을 채워요. 각 점은 나머지 세 도형이 정해진 줄에 있어요.|Isi titik dulu. Di salah satu arah, tiga bentuk lainnya sudah diketahui.',
          '· = '+d+'     ? = '+a);
      }
      case 1: {
        const nums = take('123456789',9);
        const rows = [nums.slice(0,3),nums.slice(3,6),nums.slice(6)];
        const turn = 1 + mod(cycle,3);
        const sides = [[0,1,2],[6,3,0],[8,7,6],[2,5,8]].map(path=>path.map(i=>nums[i]).join(''));
        const trace = sides.map((row,i)=>90*i+'° '+row).slice(0,turn+1);
        const code = sides.splice(turn,1)[0];
        return game('dial',
          'Rotate the keypad clockwise by the angle shown. Digits stay upright. Read the new top row from left to right.|把键盘按图示角度顺时针旋转，数字始终正立。新的顶行从左到右是什么？|把鍵盤按圖示角度順時針旋轉，數字始終正立。新的最上排從左到右是什麼？|Gira el teclado en sentido horario el ángulo indicado. Las cifras siguen derechas. Lee la nueva fila superior de izquierda a derecha.|Gire o teclado no sentido horário pelo ângulo indicado. Os números ficam em pé. Leia a nova primeira linha da esquerda para a direita.|数字の向きは変えず、表示の角度だけキーの配置を時計回りに回します。新しい上段を左から読むと？|Drehe das Tastenfeld um den gezeigten Winkel im Uhrzeigersinn. Die Ziffern bleiben aufrecht. Lies die neue obere Reihe von links nach rechts.|Tournez le clavier dans le sens horaire de l’angle indiqué. Les chiffres restent droits. Lisez la nouvelle ligne du haut de gauche à droite.|숫자는 똑바로 둔 채 자판을 표시된 각도만큼 시계 방향으로 돌려요. 새 맨 윗줄을 왼쪽부터 읽으면?|Putar papan tombol searah jarum jam sesuai sudut tertera. Angka tetap tegak. Baca baris teratas yang baru dari kiri ke kanan.',
          grid(rows)+'\n'+(turn*90)+'°',code,sides,
          'Each quarter turn moves the left column to the top, bottom first.|每顺时针转四分之一圈，左列就变成顶行，最下面的数字排第一。|每順時針轉四分之一圈，左欄就變成最上排，最下面的數字排第一。|En cada cuarto de vuelta, la columna izquierda pasa arriba, de abajo hacia arriba.|A cada quarto de volta, a coluna da esquerda vira a primeira linha, começando por baixo.|90°ずつ回すたび、左端の列を下から読んだ順が上段になります。|Bei jeder Vierteldrehung wird die linke Spalte von unten nach oben zur obersten Reihe.|À chaque quart de tour, la colonne de gauche devient la première ligne en partant du bas.|90도마다 왼쪽 열을 아래에서 위로 읽은 순서가 맨 윗줄이 돼요.|Setiap seperempat putaran, kolom kiri menjadi baris teratas, dari bawah ke atas.',
          trace.join(' → '));
      }
      case 2: {
        const [u,v,w] = take(Array.from({length:14},(_,i)=>i+1),3);
        const lights = n => [8,4,2,1].map(bit=>n&bit?'●':'○').join('');
        const lines = [u,v,w].map(lights);
        const answer = lights(u^v^w);
        return game('lights',
          'Four lamps start off. Each row is a command. ● toggles the lamp in its column, ○ leaves it alone. Which lamps end up on (●)?|四盏灯起初全灭。每行是一轮操作，● 让对应列的灯切换亮灭，○ 不动。最后哪几盏亮着（●）？|四盞燈起初全滅。每排是一輪操作，● 讓對應位置的燈切換亮滅，○ 不動。最後哪幾盞亮著（●）？|Cuatro luces apagadas. Cada fila da una orden. ● cambia la luz de esa columna y ○ la deja igual. ¿Cuáles quedan encendidas (●)?|Quatro luzes começam apagadas. Cada linha é um comando. ● inverte a luz da coluna e ○ não faz nada. Quais ficam acesas (●)?|4つのランプはすべて消えています。各段の●で同じ列のランプを切り替え、○ならそのまま。最後に点灯するのは（●）？|Vier Lampen sind aus. Jede Zeile ist ein Befehl. ● schaltet die Lampe der Spalte um, ○ ändert nichts. Welche leuchten am Ende (●)?|Quatre lampes sont éteintes. Chaque ligne est une commande. ● inverse la lampe de la colonne, ○ ne change rien. Lesquelles finissent allumées (●) ?|불 네 개가 모두 꺼져 있어요. 한 줄씩 ●는 해당 열의 불을 켜거나 끄고 ○는 그대로 둬요. 마지막에 켜진 불(●)은?|Empat lampu awalnya mati. Tiap baris memberi perintah. ● membalik keadaan lampu di kolom itu, ○ tidak mengubahnya. Mana yang menyala (●)?',
          lines.join('\n'),answer,[u^v,v^w,w^u].map(lights),
          'Two flips cancel. Count the solid dots in each column. Odd means on.|切换两次就抵消。按列数实心点，奇数次才会亮。|切換兩次就抵銷。直著數實心點，奇數次才會亮。|Dos cambios se anulan. Cuenta los puntos negros por columna. Si es impar, se enciende.|Duas trocas se anulam. Conte os pontos cheios por coluna. Se der ímpar, acende.|2回の切り替えで元通り。各列の●が奇数なら点灯です。|Zweimal schalten hebt sich auf. Zähle die vollen Punkte je Spalte. Ungerade heißt an.|Deux inversions s’annulent. Comptez les points pleins par colonne. Un nombre impair allume la lampe.|두 번 바꾸면 원래대로예요. 열마다 검은 점의 개수가 홀수면 켜져요.|Dua perubahan saling meniadakan. Hitung titik penuh per kolom. Jika ganjil, lampu menyala.',
          Array.from(lines[0],(_,i)=>lines.filter(row=>row[i]==='●').length).join('  ')+'  →  '+answer);
      }
      case 3: {
        const board = take('12345678',8);
        board.splice(4,0,'★');
        const moves = Array.from('↑→↓↓←').map(x=>'↑→↓←'[mod('↑→↓←'.indexOf(x)+cycle,4)]);
        if(mod(cycle,8)>=4) for(let i=0;i<moves.length;i++) moves[i]=({'←':'→','→':'←'})[moves[i]]||moves[i];
        let pos = 4;
        const trace = moves.map(x=>board[pos+=({'↑':-3,'→':1,'↓':3,'←':-1})[x]]);
        return game('maze',
          'Start at the star. Follow the arrows left to right, one square each. Where do you land?|从星星出发，从左到右依次按箭头走，每次一格。最终停在哪个数字上？|從星星出發，從左到右依次按箭頭走，每次一格。最後停在哪個數字上？|Sal de la estrella y sigue las flechas de izquierda a derecha, una casilla por flecha. ¿Dónde terminas?|Saia da estrela e siga as setas da esquerda para a direita, uma casa por seta. Onde você para?|星から出発し、矢印を左から順に1マスずつ進むと、どこに着く？|Starte beim Stern. Folge den Pfeilen von links nach rechts, je ein Feld. Wo landest du?|Partez de l’étoile. Suivez les flèches de gauche à droite, une case à la fois. Où arrivez-vous ?|별에서 출발해 왼쪽 화살표부터 차례대로 한 칸씩 이동하면 어느 숫자에 도착할까요?|Mulai dari bintang. Ikuti panah dari kiri ke kanan, satu petak per panah. Di mana kamu berhenti?',
          grid([board.slice(0,3),board.slice(3,6),board.slice(6),moves]),board[pos],trace.slice(1,4),
          'Keep the map still. Check the number after every move.|地图不转，逐步核对每次踩到的数字。|地圖不轉，逐步核對每次踩到的數字。|No gires el mapa. Comprueba el número de cada paso.|Não gire o mapa. Confira o número de cada passo.|地図は回さず、通った数字を順に確かめます。|Drehe den Plan nicht. Prüfe die Zahl nach jedem Schritt.|Ne tournez pas la carte. Vérifiez le numéro à chaque pas.|지도를 돌리지 말고 이동할 때마다 숫자를 확인해요.|Jangan putar peta. Periksa angka di tiap langkah.',
          '★ → '+trace.join(' → '));
      }
      case 4: {
        const order = [a,b,c,d,e];
        const pairs = order.slice(1).map((x,i)=>order[i]+' → '+x);
        const clues = take(pairs,4,cycle*5+1);
        // Avoid showing the whole finishing order from top to bottom.
        if(clues.every((line,i)=>line===pairs[i])) clues.reverse();
        return game('race',
          'Five racers, no ties. The symbol before each arrow finished earlier than the one after it. Who took third place?|五位选手比赛，没有并列。每行箭头左边的选手比右边的先到。谁拿了第三名？|五位選手比賽，沒有並列。每排箭頭左邊的選手比右邊的先到。誰拿了第三名？|Cinco corredores sin empates. En cada fila, el símbolo de la izquierda llegó antes que el de la derecha. ¿Quién quedó en tercer lugar?|Cinco corredores sem empate. Em cada linha, o símbolo da esquerda chegou antes do da direita. Quem ficou em terceiro?|5人のレースで同着はありません。各行で矢印の左の選手が右の選手より先にゴール。3位は誰？|Fünf Läufer, keine Gleichstände. In jeder Zeile war das linke Symbol vor dem rechten im Ziel. Wer wurde Dritter?|Cinq concurrents, aucun ex æquo. Sur chaque ligne, le symbole à gauche est arrivé avant celui de droite. Qui a fini troisième ?|다섯 선수가 동점 없이 경주를 마쳤어요. 각 줄에서 왼쪽 선수가 오른쪽 선수보다 먼저 도착했어요. 3등은 누구일까요?|Lima pelari tanpa hasil seri. Di tiap baris, simbol di kiri finis sebelum simbol di kanan. Siapa yang finis ketiga?',
          clues.join('\n'),c,mod(cycle,2)?[a,b,d]:[b,d,e],
          'Link matching symbols into one chain. The middle racer has two ahead and two behind.|把相同的图案接起来。前后各有两人的就是第三名。|把相同的圖案接起來。前後各有兩人的就是第三名。|Une los símbolos iguales. Quedan dos corredores delante y dos detrás del tercero.|Ligue os símbolos iguais. Há dois à frente e dois atrás do terceiro.|同じ記号をつないで順位を作ります。前後に2人ずついるのが3位です。|Verbinde gleiche Symbole zur Kette. Vor und hinter Platz drei liegen je zwei Läufer.|Reliez les symboles identiques. La troisième place a deux personnes devant et deux derrière.|같은 기호를 연결해 보세요. 앞뒤에 두 명씩 있는 선수가 3등이에요.|Sambungkan simbol yang sama. Pelari ketiga punya dua pelari di depan dan dua di belakang.',
          order.join(' → '));
      }
      case 5: {
        const view1 = take([a,b,c],3,cycle);
        const view2 = take([d,a,b],3,cycle*5+1);
        return game('cube',
          'A cube has six distinct symbols. Each trio shows the faces meeting at one corner, in any order. Which symbol is opposite the one below?|同一方块的六面图案不同。前两行各列出在同一个顶点相遇的三面，顺序不限。末行图案的对面是什么？|同一方塊的六面圖案不同。前兩排各列出在同一個頂點相遇的三面，順序不限。末排圖案的對面是什麼？|Un cubo con seis caras diferentes. Cada terna muestra las caras de una esquina, sin orden. ¿Qué hay frente a la cara de la última línea?|Um cubo com seis faces diferentes. Cada trio mostra as faces de um vértice, sem ordem. Qual é a face oposta à da última linha?|立方体の6面はすべて別の印。上の2段はそれぞれ一つの頂点で接する3面で、順不同です。最下段の印の反対側は？|Ein Würfel mit sechs verschiedenen Seiten. Jede Dreiergruppe zeigt ungeordnet die Flächen an einer Ecke. Was liegt der unten gezeigten Fläche gegenüber?|Un cube, six faces différentes. Chaque trio montre dans le désordre les faces d’un sommet. Quelle face est opposée à celle du bas ?|정육면체의 여섯 면은 서로 달라요. 위 두 줄은 각각 한 꼭짓점에서 만나는 세 면을 순서 없이 보여 줘요. 맨 아래 기호의 반대편은?|Satu kubus dengan enam sisi berbeda. Tiap kelompok tiga simbol menunjukkan sisi yang bertemu di satu sudut, tanpa urutan. Apa lawan sisi di baris terakhir?',
          grid([view1,view2])+'\n'+c+' ↔ ?',d,[a,b,e],
          'The two common faces share an edge. The remaining faces cap opposite ends of that edge.|共有的两面夹着同一条棱。两组中各自多出的面在这条棱的两端，正好相对。|共有的兩面夾著同一條稜。兩組中各自多出的面在這條稜的兩端，正好相對。|Las dos caras comunes comparten una arista. Las otras dos están en extremos opuestos de esa arista.|As duas faces em comum compartilham uma aresta. As outras ficam em extremos opostos dessa aresta.|共通の2面が作る辺に注目。その辺の両端にある残りの2面が向かい合います。|Die zwei gemeinsamen Flächen bilden eine Kante. An deren Enden liegen die beiden anderen Flächen einander gegenüber.|Les deux faces communes partagent une arête. Les deux autres se trouvent aux extrémités opposées de cette arête.|공통인 두 면이 만나는 모서리의 양 끝에 나머지 두 면이 서로 마주 봐요.|Dua sisi yang sama berbagi satu rusuk. Dua sisi lainnya berada di ujung rusuk yang berlawanan.',
          a+' '+b+'  →  '+c+' ↔ '+d);
      }
      case 6: {
        const digits = take('123456789',8);
        const first = digits.slice(0,4), second = digits.slice(4);
        const indices = [0,1,2,3];
        // Choose one of the nine derangements so that every dial matters.
        const swaps = ['1032','1230','1302','2031','2301','2310','3012','3201','3210'];
        const pattern = swaps[mod(cycle,swaps.length)];
        const apply = data => Array.from(pattern,i=>data[i]).join('');
        const answer = apply(second);
        const wrong = [1,2,3].map(i=>{
          const alt = Array.from(answer);
          [alt[0],alt[i]] = [alt[i],alt[0]];
          return alt.join('');
        });
        return game('code',
          'The lock always shuffles positions the same way. Use the first code to decode the second.|密码锁每次都按同样的规则调换位置。照着第一组，破解第二组密码。|密碼鎖每次都按同樣的規則調換位置。照著第一組，破解第二組密碼。|La cerradura siempre reordena las posiciones igual. Usa el primer código para descifrar el segundo.|A fechadura sempre troca as posições da mesma forma. Use o primeiro código para decifrar o segundo.|暗証番号は毎回同じ順序で並べ替えられます。最初の例から次の番号を解読しよう。|Das Schloss vertauscht die Stellen immer gleich. Entschlüssle mit dem ersten Code den zweiten.|La serrure permute toujours les positions de la même façon. Utilisez le premier code pour déchiffrer le second.|자물쇠는 항상 같은 방식으로 숫자의 자리를 바꿔요. 첫 암호를 보고 두 번째 암호를 풀어 보세요.|Kunci selalu menukar posisi dengan pola yang sama. Gunakan kode pertama untuk memecahkan kode kedua.',
          first.join('')+'→'+apply(first)+'\n'+second.join('')+'→?',answer,wrong,
          'Label the input positions 1 to 4. Read the second input in the order below.|给输入的四位从左到右编号 1 到 4。按下面的顺序读取第二组。|給輸入的四位從左到右編號 1 到 4。按下面的順序讀取第二組。|Numera las posiciones del 1 al 4. Lee la segunda entrada en este orden.|Numere as posições de 1 a 4. Leia a segunda entrada nesta ordem.|左から順に1〜4の番号を振ります。次の順で2段目を読みます。|Nummeriere die Stellen von 1 bis 4. Lies die zweite Eingabe in dieser Folge.|Numérotez les positions de 1 à 4. Lisez la seconde entrée dans cet ordre.|왼쪽부터 1~4번을 매기고 아래 순서로 두 번째 입력을 읽어요.|Nomori posisi dari 1 sampai 4. Baca masukan kedua dalam urutan ini.',
          apply(indices.map(i=>i+1)).split('').join(' · ')+'  →  '+answer);
      }
      default: {
        const [x,y,z] = take(Array.from({length:15},(_,i)=>i+2),3);
        const total = 2*(x+y+z);
        return game('scales',
          'Three treasures are weighed in pairs. How much does the last symbol weigh on its own?|三件宝物两两称重。最后一行的宝物单独有多重？|三件寶物兩兩秤重。最後一排的寶物單獨有多重？|Se pesan tres tesoros por parejas. ¿Cuánto pesa el símbolo de la última línea por sí solo?|Três tesouros são pesados aos pares. Quanto pesa sozinho o símbolo da última linha?|3つの宝物を2つずつ量ります。一番下の記号だけの重さは？|Drei Schätze werden paarweise gewogen. Wie viel wiegt das Symbol in der letzten Zeile allein?|Trois trésors sont pesés par paires. Combien pèse à lui seul le symbole de la dernière ligne ?|세 보물을 두 개씩 짝지어 무게를 쟀어요. 맨 아래 기호 하나의 무게는 얼마일까요?|Tiga harta ditimbang berpasangan. Berapa berat simbol di baris terakhir jika ditimbang sendiri?',
          a+'+'+b+' = '+(x+y)+'\n'+b+'+'+c+' = '+(y+z)+'\n'+a+'+'+c+' = '+(x+z)+'\n'+b+' = ?',y,[x,z,x+y+z],
          'Each treasure is counted twice. Halve the sum, then remove the other pair.|三次总和里每件宝物都算了两次。先除以二，再减掉另外两件的重量。|三次總和裡每件寶物都算了兩次。先除以二，再減掉另外兩件的重量。|Cada tesoro se cuenta dos veces. Divide el total por dos y resta el otro par.|Cada tesouro aparece duas vezes. Divida o total por dois e subtraia o outro par.|各宝物は2回ずつ登場。合計を半分にして、ほかの2つの重さを引きます。|Jeder Schatz zählt zweimal. Halbiere die Summe und ziehe das andere Paar ab.|Chaque trésor compte deux fois. Divisez la somme par deux et retirez l’autre paire.|보물이 두 번씩 더해졌어요. 합을 반으로 나눈 뒤 다른 두 보물의 무게를 빼요.|Setiap harta terhitung dua kali. Bagi jumlahnya dengan dua, lalu kurangi berat pasangan lainnya.',
          total+' ÷ 2 − '+(x+z)+' = '+y);
      }
    }
  }

  // Each story has 360 distinct situations. The stride visits every one
  // before wrapping, with eleven other kinds of insight between visits.
  function lateralPuzzle(day, lang) {
    const cycle = ((day % 4320) + 4320) % 4320;
    const kind = cycle % 12, seed = (Math.floor(cycle/12)*73 + kind*47) % 360;
    const u = seed % 18, v = Math.floor(seed/18);
    function story(variant, numbers, prompt, value, traps, steps, lines) {
      const [question,tip] = lines[lang].replace(/@(\d)/g, (_,i) => String(numbers[i])).split('~');
      const choices = new Set([value,...traps,value+1,value-1,value+2,value+3]);
      choices.delete(value);
      return {question,prompt,answer:String(value),wrong:[...choices].slice(0,3).map(String),tip,steps,variant};
    }
    if (kind===0) {
      const rank=2+u, behind=3+v;
      return story('sprint',[rank,behind],'🏁  #'+rank+'  ·  '+behind,rank+behind,
        [rank+behind+1,rank+behind-1,rank+behind+2],rank+' + '+behind+' = '+(rank+behind),[
        'You just passed the runner in position @0. Now @1 runners are behind you. How many runners in all?~You took position @0. The runner you passed is already among the @1 behind you.',
        '你刚超过原来排第 @0 的选手，现在身后有 @1 人。赛道上共有几人？~你接替了第 @0 名。刚被超过的人已经算在身后的 @1 人里。',
        '你剛超過原本排第 @0 的選手，現在身後有 @1 人。跑道上共有幾人？~你接替了第 @0 名。剛被超過的人已經算在身後的 @1 人裡。',
        'Adelantas a quien iba en el puesto @0. Ahora tienes a @1 corredores detrás. ¿Cuántos corren en total?~Ocupas el puesto @0. La persona que adelantaste ya cuenta entre las @1 de atrás.',
        'Você ultrapassa quem estava na posição @0. Agora há @1 pessoas atrás de você. Quantas disputam a corrida?~Você assume a posição @0. Quem você ultrapassou já está entre as @1 pessoas atrás.',
        '@0位の選手を追い抜くと、後ろに@1人。走っているのは全部で何人？~今の自分は@0位。抜いた選手は後ろの@1人に入っています。',
        'Du überholst die Person auf Platz @0. Jetzt sind @1 Läufer hinter dir. Wie viele laufen insgesamt?~Du bist jetzt auf Platz @0. Die überholte Person zählt schon zu den @1 hinter dir.',
        'Tu dépasses la personne au rang @0. Il y a maintenant @1 coureurs derrière toi. Combien courent en tout ?~Tu prends le rang @0. La personne dépassée fait déjà partie des @1 derrière toi.',
        '@0등을 막 추월했더니 뒤에 @1명이 있어요. 달리는 사람은 모두 몇 명일까요?~이제 내가 @0등이고 방금 추월한 사람도 뒤의 @1명에 포함돼요.',
        'Kamu menyalip pelari di posisi @0. Sekarang ada @1 pelari di belakangmu. Berapa jumlah pelari?~Kamu menempati posisi @0. Pelari yang disalip sudah termasuk dalam @1 orang di belakang.'
      ]);
    }
    if (kind===1) {
      const n=4+u, gap=2+v%4, span=(n-1)*gap, m=n+3+Math.floor(v/4), s=(m-1)*gap;
      return story('beacon',[n,span,m],'✦ × '+n+'  ·  '+span+' s\n✦ × '+m+'  ·  ?',s,
        [m*gap,s-gap,span],span+' ÷ ('+n+' − 1) = '+gap+' · ('+m+' − 1) × '+gap+' = '+s,[
        'A beacon flashes at fixed intervals. From flash 1 to flash @0 takes @1 seconds. How many seconds from flash 1 to flash @2?~Start the clock at the first flash. There is one fewer gap than flashes.',
        '灯塔等间隔闪光。从第 1 闪到第 @0 闪要 @1 秒。从第 1 闪到第 @2 闪要几秒？~第 1 闪才开始计时，间隔数比闪光次数少一。',
        '燈塔等間隔閃光。從第 1 閃到第 @0 閃要 @1 秒。從第 1 閃到第 @2 閃要幾秒？~第 1 閃才開始計時，間隔數比閃光次數少一。',
        'Un faro destella a intervalos iguales. Del destello 1 al @0 pasan @1 segundos. ¿Cuántos pasan del 1 al @2?~El reloj arranca en el primer destello. Hay un intervalo menos que destellos.',
        'Um farol pisca em intervalos iguais. Do sinal 1 ao @0 passam @1 segundos. Quantos passam do 1 ao @2?~O relógio começa no primeiro sinal. Há um intervalo a menos que o número de sinais.',
        '灯台は等間隔で光ります。1回目から@0回目まで@1秒。1回目から@2回目までは何秒？~最初に光った瞬間がスタート。間隔の数は光る回数より一つ少なくなります。',
        'Ein Leuchtturm blinkt regelmäßig. Von Blitz 1 bis Blitz @0 vergehen @1 Sekunden. Wie viele von 1 bis @2?~Die Uhr startet beim ersten Blitz. Es gibt eine Pause weniger als Blitze.',
        'Un phare émet des éclats réguliers. Du premier au numéro @0, il passe @1 secondes. Combien du premier au numéro @2 ?~Le chrono démarre au premier éclat. Il y a un intervalle de moins que d’éclats.',
        '등대가 일정한 간격으로 깜박여요. 첫 번째부터 @0번째까지 @1초라면 첫 번째부터 @2번째까지는 몇 초일까요?~첫 불빛부터 시간을 재므로 간격은 깜박인 횟수보다 하나 적어요.',
        'Mercusuar berkedip teratur. Dari kedipan pertama ke kedipan ke-@0 perlu @1 detik. Berapa detik dari yang pertama ke yang ke-@2?~Waktu dimulai saat kedipan pertama. Jumlah jeda satu lebih sedikit dari jumlah kedipan.'
      ]);
    }
    if (kind===2) {
      const red=4+u,blue=4+v,x=3+blue;
      return story('blind',[red,blue],'🔴 × '+red+'\n🔵 × '+blue,x,
        [3,blue+2,red+blue],blue+' + 3 = '+x,[
        'A bag holds only @0 red and @1 blue gems. Drawing blind without replacement, how many draws guarantee at least three reds?~Imagine the worst luck. Every blue gem could come out before the first red.',
        '袋里只有 @0 颗红宝石和 @1 颗蓝宝石。闭眼摸，摸出不放回，至少摸几颗才能保证有三颗红的？~想想最倒霉的情况，可能先把蓝宝石全摸完。',
        '袋裡只有 @0 顆紅寶石和 @1 顆藍寶石。閉眼摸，摸出不放回，至少摸幾顆才能保證有三顆紅的？~想想最倒楣的情況，可能先把藍寶石全摸完。',
        'Hay @0 gemas rojas y @1 azules. Sin mirar ni devolverlas, ¿cuántas debes sacar como mínimo para asegurar tres rojas?~En el peor caso salen primero todas las azules.',
        'Há @0 gemas vermelhas e @1 azuis. Sem olhar nem devolver, quantas é preciso tirar no mínimo para garantir três vermelhas?~No pior caso, todas as azuis saem primeiro.',
        '袋に赤い石が@0個、青い石が@1個。見ずに引いて戻しません。赤を必ず3個以上取るには最低何個引く？~最悪の場合、青が先に全部出ます。',
        'Im Beutel sind @0 rote und @1 blaue Steine. Wie oft musst du blind ohne Zurücklegen mindestens ziehen, um sicher drei rote zu haben?~Im ungünstigsten Fall kommen alle blauen zuerst.',
        'Un sac contient @0 pierres rouges et @1 bleues. Combien en tirer au minimum à l’aveugle, sans remise, pour garantir trois rouges ?~Au pire, toutes les bleues sortent en premier.',
        '빨간 보석 @0개와 파란 보석 @1개가 있어요. 보지 않고 뽑아 다시 넣지 않을 때 빨간 보석 3개를 확보하려면 최소 몇 개를 뽑아야 할까요?~최악의 경우 파란 보석이 먼저 다 나와요.',
        'Ada @0 permata merah dan @1 biru. Tanpa melihat atau mengembalikan, minimal berapa yang harus diambil agar pasti mendapat tiga merah?~Dalam kasus terburuk, semua permata biru keluar lebih dulu.'
      ]);
    }
    if (kind===3) {
      const a=81+u,b=101+v,x=100-a,y=b-99,s=2*x+3*y;
      return story('tickets',[a,b],'🎟  '+a+' … '+b,s,[3*(b-a+1),s-2,s-3],
        '(100 − '+a+') × 2 + ('+b+' − 99) × 3\n= '+x+' × 2 + '+y+' × 3 = '+s,[
        'A printer stamps each ticket number from @0 through @1 once, without leading zeros. How many digits does it print?~Split at 100. Count both end tickets, two digits each below 100 and three from 100 on.',
        '票号从 @0 印到 @1，每个整数印一次，前面不补零。共印了几个数字？~两端都算。到 99 为止每张两位，100 起每张三位。',
        '票號從 @0 印到 @1，每個整數印一次，前面不補零。共印了幾個數字？~兩端都算。到 99 為止每張兩位，100 起每張三位。',
        'Las entradas llevan números consecutivos del @0 al @1, sin ceros iniciales. ¿Cuántas cifras se imprimen en total?~Cuenta ambos extremos. Hasta el 99 son dos cifras por entrada, desde el 100 son tres.',
        'Os ingressos vão do número @0 ao @1, sem pular nenhum e sem zeros à esquerda. Quantos algarismos são impressos?~Inclua as duas pontas. Até 99 são dois algarismos por ingresso, a partir de 100 são três.',
        '整理券に@0から@1までの整数を一つずつ印刷。先頭にゼロは付けません。数字は全部で何文字？~両端を含めます。99までは2桁、100からは3桁です。',
        'Ein Drucker nummeriert Lose von @0 bis einschließlich @1 ohne führende Nullen. Wie viele Ziffern druckt er?~Beide Enden zählen. Bis 99 sind es je zwei Ziffern, ab 100 je drei.',
        'Les billets sont numérotés de @0 à @1 inclus, sans zéro devant. Combien de chiffres faut-il imprimer au total ?~Comptez les deux extrémités. Deux chiffres par billet jusqu’à 99, puis trois à partir de 100.',
        '표에 @0부터 @1까지 번호를 한 번씩 찍어요. 앞에 0은 붙이지 않아요. 숫자는 모두 몇 자일까요?~양 끝 번호도 세세요. 99까지는 두 자리, 100부터는 세 자리예요.',
        'Tiket bernomor urut @0 sampai @1 tanpa nol di depan. Berapa digit yang dicetak seluruhnya?~Hitung kedua ujungnya. Hingga 99 ada dua digit per tiket, mulai 100 ada tiga.'
      ]);
    }
    if (kind===4) {
      const layers=2+u,cuts=2+v,total=layers*cuts;
      return story('ribbon',[layers,cuts],'✂  '+layers+' × '+cuts,total+1,
        [total,layers*(cuts+1),cuts+1],layers+' × '+cuts+' + 1 = '+(total+1),[
        'A single ribbon is folded into @0 equal layers. You cut through them all at @1 distinct spots, away from folds and ends. How many pieces?~Unfold it in your head. Each snip cuts @0 places on the long ribbon, which began as one piece.',
        '一根长丝带来回折成 @0 层，完全对齐。避开折痕和两端，在 @1 个不同位置横向剪透所有层。摊开共几段？~想象把丝带摊平，每剪一刀就多出 @0 个切口。别忘了原来就有一段。',
        '一條長緞帶來回折成 @0 層，完全對齊。避開摺痕和兩端，在 @1 個不同位置橫向剪透所有層。攤開共幾段？~想像把緞帶攤平，每剪一刀就多出 @0 個切口。別忘了原來就有一段。',
        'Una cinta se dobla en @0 capas iguales. Cortas todas las capas en @1 puntos distintos, lejos de los pliegues y extremos. ¿Cuántos trozos quedan?~Al desplegarla, cada tijeretazo equivale a @0 cortes. Empezaste con una sola pieza.',
        'Uma fita foi dobrada em @0 camadas iguais. Você corta todas em @1 pontos distintos, longe das dobras e pontas. Quantos pedaços ficam?~Imagine a fita aberta. Cada tesourada equivale a @0 cortes e a fita começou inteira.',
        '1本のリボンを@0枚重ねに折り、折り目と両端を避けて違う@1か所で全層を切ります。全部で何本になる？~広げて考えると、一度に@0か所切れます。最初の1本を加えましょう。',
        'Ein Band liegt in @0 gleich langen Lagen. Du schneidest an @1 verschiedenen Stellen durch alle Lagen, fern von Falten und Enden. Wie viele Stücke entstehen?~Am ausgebreiteten Band entspricht jeder Schnitt @0 Trennstellen. Am Anfang war es ein Stück.',
        'Un ruban est plié en @0 épaisseurs égales. Vous coupez toutes les couches à @1 endroits distincts, hors plis et extrémités. Combien de morceaux ?~Une fois le ruban déplié, chaque coup de ciseaux fait @0 coupures. Au départ, il y avait un morceau.',
        '리본 한 줄을 @0겹으로 맞춰 접고 양 끝과 접힌 곳을 피해 서로 다른 @1곳에서 모든 겹을 잘라요. 몇 조각이 될까요?~펼쳐 보면 가위질 한 번에 @0곳이 잘려요. 원래 한 조각이 있었다는 점을 기억하세요.',
        'Satu pita dilipat menjadi @0 lapis sama panjang. Semua lapisan digunting melintang di @1 titik berbeda, jauh dari lipatan dan ujung. Ada berapa potong?~Bayangkan pita dibentangkan. Sekali gunting memutus @0 titik, dan awalnya sudah ada satu potong.'
      ]);
    }
    if (kind===5) {
      const n=3+u,m=n+3+v%5,t=4+Math.floor(v/5)+u%3;
      return story('origami',[n,m,t],'🤖 × '+n+'  ·  '+t+' min\n🤖 × '+m+'  ·  ?',t,
        [t*2,m,t+1],n+' ÷ '+n+' = '+m+' ÷ '+m+' = 1\n1 × '+t+' = '+t,[
        '@0 identical robots fold @0 swans in @2 minutes, working separately at the same time. How many minutes for @1 such robots to fold @1 swans?~Give each robot one swan. Adding more robots and swans together leaves each robot the same job.',
        '@0 台相同的机器人同时各折一只纸天鹅，@2 分钟折完。换成 @1 台一起折 @1 只，要几分钟？~每台都只负责一只。天鹅和机器人一起增加，单台的工作量没变。',
        '@0 台相同的機器人同時各摺一隻紙天鵝，@2 分鐘摺完。換成 @1 台一起摺 @1 隻，要幾分鐘？~每台都只負責一隻。天鵝和機器人一起增加，單台的工作量沒變。',
        '@0 robots iguales doblan @0 cisnes en @2 minutos trabajando a la vez, uno por robot. ¿Cuántos minutos tardan @1 robots en doblar @1 cisnes?~Cada robot sigue haciendo un solo cisne. Aumentan tanto los cisnes como los robots.',
        '@0 robôs iguais dobram @0 cisnes em @2 minutos, ao mesmo tempo, um por robô. Em quantos minutos @1 robôs dobram @1 cisnes?~Cada robô continua fazendo um único cisne. Aumentam tanto os cisnes quanto os robôs.',
        '同じロボット@0台が一斉に1羽ずつ紙の白鳥を折ると@2分かかります。@1台で同時に@1羽折るには何分？~台数も白鳥の数も増えますが、1台の担当は変わらず1羽です。',
        '@0 gleiche Roboter falten gleichzeitig je einen Schwan in @2 Minuten. Wie viele Minuten brauchen @1 Roboter für @1 Schwäne?~Jeder Roboter faltet weiter nur einen Schwan. Die Zahl der Roboter wächst mit der Zahl der Schwäne.',
        '@0 robots identiques plient chacun un cygne en même temps, en @2 minutes. Combien de minutes faut-il à @1 robots pour @1 cygnes ?~Le nombre de robots et de cygnes augmente, mais chaque robot ne plie toujours qu’un cygne.',
        '똑같은 로봇 @0대가 동시에 종이 백조를 한 마리씩 접는 데 @2분이 걸려요. @1대가 동시에 @1마리를 접으면 몇 분 걸릴까요?~백조와 로봇이 함께 늘어도 한 대가 맡는 일은 한 마리 그대로예요.',
        '@0 robot identik masing-masing melipat satu angsa kertas secara bersamaan dalam @2 menit. Berapa menit untuk @1 robot melipat @1 angsa?~Jumlah robot dan angsa bertambah bersamaan. Tiap robot tetap melipat satu angsa.'
      ]);
    }
    if (kind===6) {
      const younger=5+u,gap=2+v,older=younger+gap,result=older+gap;
      return story('birthdays',[younger,older],'🎂  '+younger+' → '+older+'\n🎂  '+older+' → ?',result,
        [older,older*2,younger+older],older+' − '+younger+' = '+gap+' · '+older+' + '+gap+' = '+result,[
        'Two sisters share a birthday. Today they turn @0 and @1. When the younger turns @1, how old will the older one be?~Their age gap stays put. The older sister also has a birthday every year you skip.',
        '姐妹俩生日是同月同日，今天分别满 @0 岁和 @1 岁。等妹妹满 @1 岁时，姐姐几岁？~两人年龄差不变。妹妹过了几个生日，姐姐也过了几个。',
        '姊妹倆生日是同月同日，今天分別滿 @0 歲和 @1 歲。等妹妹滿 @1 歲時，姊姊幾歲？~兩人年齡差不變。妹妹過了幾個生日，姊姊也過了幾個。',
        'Dos hermanas cumplen años el mismo día. Hoy cumplen @0 y @1. ¿Qué edad tendrá la mayor cuando la menor cumpla @1?~La diferencia de edad se mantiene. Cada cumpleaños de la menor también lo celebra la mayor.',
        'Duas irmãs fazem aniversário no mesmo dia. Hoje completam @0 e @1 anos. Quando a mais nova fizer @1, quantos anos terá a mais velha?~A diferença de idade é constante. Cada aniversário vale para as duas.',
        '誕生日が同じ姉妹が今日@0歳と@1歳になりました。妹が@1歳になる日、姉は何歳？~年齢差は変わりません。妹の誕生日が来るたび、姉も年を取ります。',
        'Zwei Schwestern haben am selben Tag Geburtstag. Heute werden sie @0 und @1. Wie alt ist die ältere, wenn die jüngere @1 wird?~Der Altersabstand bleibt gleich. Mit jedem Geburtstag der jüngeren wird auch die ältere ein Jahr älter.',
        'Deux sœurs fêtent leur anniversaire le même jour. Elles ont aujourd’hui @0 et @1 ans. Quel âge aura l’aînée quand la plus jeune aura @1 ans ?~L’écart d’âge reste fixe. Chaque anniversaire fait aussi grandir l’aînée.',
        '생일이 같은 자매가 오늘 각각 만 @0세와 @1세가 됐어요. 동생이 만 @1세가 되는 날 언니는 만 몇 세일까요?~두 사람의 나이 차이는 그대로예요. 동생이 생일을 맞을 때마다 언니도 한 살 더 먹어요.',
        'Dua kakak beradik berulang tahun pada tanggal yang sama. Hari ini usia mereka @0 dan @1 tahun. Saat adik berusia @1, berapa usia kakak?~Selisih umur mereka tetap. Setiap adik berulang tahun, kakak juga bertambah setahun.'
      ]);
    }
    if (kind===7) {
      const n=12+u,m=11+v,both=2+(u+v)%8,total=n+m-both;
      return story('costumes',[n,m,both],'🎭 '+n+'  ·  🎩 '+m+'\n🎭🎩 '+both,total,
        [n+m,n+m-2*both,n+m+both],n+' + '+m+' − '+both+' = '+total,[
        'At a ball everyone wears a mask or a hat or both. @0 wear masks, @1 wear hats and @2 wear both. How many guests?~The @2 wearing both appear on both lists. Remove just one copy of each.',
        '舞会里每人至少戴着面具或帽子中的一种。@0 人戴面具，@1 人戴帽子，@2 人两样都戴。共有几人？~两样都戴的 @2 人在两份名单里各出现一次，每人只需减掉重复的那一次。',
        '舞會裡每人至少戴著面具或帽子中的一種。@0 人戴面具，@1 人戴帽子，@2 人兩樣都戴。共有幾人？~兩樣都戴的 @2 人在兩份名單裡各出現一次，每人只需減掉重複的那一次。',
        'En un baile todos llevan máscara, sombrero o ambos. @0 llevan máscara, @1 sombrero y @2 ambos. ¿Cuántos invitados hay?~Los @2 con ambos aparecen en las dos listas. Quita una sola copia de cada uno.',
        'No baile, todos usam máscara, chapéu ou ambos. @0 usam máscara, @1 usam chapéu e @2 usam os dois. Quantas pessoas há?~As @2 pessoas com ambos aparecem nas duas listas. Desconte cada uma só uma vez.',
        '舞踏会では全員が仮面か帽子、または両方を着けています。仮面は@0人、帽子は@1人、両方は@2人。全部で何人？~両方を着けた@2人は両方の名簿に載ります。重なった分を一度だけ引きます。',
        'Alle Gäste tragen Maske, Hut oder beides. @0 tragen Maske, @1 tragen Hut, @2 tragen beides. Wie viele Gäste sind da?~Die @2 mit beidem stehen auf beiden Listen. Ziehe sie nur einmal ab.',
        'Au bal, chacun porte un masque, un chapeau ou les deux. @0 portent un masque, @1 un chapeau et @2 les deux. Combien d’invités ?~Les @2 qui portent les deux figurent sur chaque liste. Retirez un seul exemplaire de chaque nom.',
        '무도회에서 모두 가면과 모자 중 적어도 하나를 썼어요. 가면을 쓴 사람은 @0명, 모자는 @1명, 둘 다 쓴 사람은 @2명. 총 몇 명일까요?~둘 다 쓴 @2명은 두 명단에 모두 있으니 한 번만 빼세요.',
        'Di pesta semua memakai topeng, topi, atau keduanya. @0 memakai topeng, @1 memakai topi, @2 memakai keduanya. Berapa jumlah tamu?~Ada @2 tamu yang masuk kedua daftar. Kurangi satu kali saja.'
      ]);
    }
    if (kind===8) {
      const gain=2+v%4, slip=1+Math.floor(v/4), rise=gain+slip, climbs=3+u;
      const height=climbs*gain+rise-(u%gain), result=climbs+1;
      return story('snail',[height,rise,slip],'🐌  '+height+' m\n↑ '+rise+'  ↓ '+slip,result,
        [Math.ceil(height/gain),climbs,Math.ceil(height/rise)],climbs+' × ('+rise+' − '+slip+') = '+climbs*gain+
        '\n'+climbs*gain+' + '+rise+' ≥ '+height+' · '+climbs+' + 1 = '+result,[
        'A snail starts at the foot of a @0 m tower. It climbs @1 m by day and slips @2 m each night. On which day does it first reach the top?~Keep the final climb separate. As soon as it reaches the top, stop counting. That night’s slip never enters the calculation.',
        '蜗牛从 @0 米高的塔底出发，白天爬 @1 米，夜里滑下 @2 米。第几天首次到顶？~把最后一次攀爬单独算。碰到塔顶就结束，当晚的下滑不用扣。',
        '蝸牛從 @0 公尺高的塔底出發，白天爬 @1 公尺，夜裡滑下 @2 公尺。第幾天首次到頂？~把最後一次攀爬單獨算。碰到塔頂就結束，當晚的下滑不用扣。',
        'Un caracol sube una torre de @0 m desde abajo. Sube @1 m cada día y resbala @2 m cada noche. ¿Qué día llega por primera vez a la cima?~Separa la última subida. En cuanto llega arriba, termina la cuenta y ya no descuentas la bajada nocturna.',
        'Um caracol sai da base de uma torre de @0 m. Sobe @1 m de dia e escorrega @2 m à noite. Em qual dia chega ao topo pela primeira vez?~Separe a última subida. Ao atingir o topo, pare de contar. A queda daquela noite já não entra na conta.',
        '@0mの塔の下からカタツムリが昼に@1m登り、夜に@2m滑り落ちます。初めて頂上に着くのは何日目？~最後の昼だけ分けます。頂上に着いたところで終わりなので、その夜の分は引きません。',
        'Eine Schnecke startet unten an einem @0 m hohen Turm. Tagsüber steigt sie @1 m und nachts rutscht sie @2 m ab. An welchem Tag erreicht sie erstmals die Spitze?~Zähle den letzten Aufstieg einzeln. Oben ist Schluss, der nächtliche Rückweg entfällt.',
        'Un escargot part du pied d’une tour de @0 m. Il grimpe de @1 m par jour et glisse de @2 m par nuit. Quel jour atteint-il le sommet pour la première fois ?~Isolez la dernière montée. Dès que le sommet est atteint, la glissade de la nuit ne compte plus.',
        '@0m 탑 아래에서 출발한 달팽이가 낮에 @1m 오르고 밤에 @2m 미끄러져요. 처음 꼭대기에 닿는 날은 며칠째일까요?~마지막 낮은 따로 세세요. 정상에 닿으면 끝이니 그날 밤에 미끄러지는 거리는 빼지 않아요.',
        'Siput mulai dari kaki menara setinggi @0 m. Tiap siang naik @1 m dan tiap malam merosot @2 m. Hari ke berapa ia pertama kali mencapai puncak?~Hitung pendakian terakhir secara terpisah. Begitu tiba di puncak, jangan kurangi lagi dengan jarak merosot malam itu.'
      ]);
    }
    if (kind===9) {
      const n=17+u+2*v,m=2+v,remaining=n-m-1;
      return story('knockout',[n,m],'🏆  '+n+'  ·  '+m+' ✓',remaining,
        [n-m,n-1,Math.floor((n-m)/2)],n+' − '+m+' − 1 = '+remaining,[
        '@0 players enter a knockout tournament. Each match eliminates one player, and @1 matches are over. How many more matches until one champion remains?~Count eliminations. A player who skips a round is still in, and the champion never gets eliminated.',
        '@0 人参加淘汰赛，每场淘汰一人。已经打完 @1 场，还要打几场才只剩冠军？~数出局的人。轮空的选手还在比赛里，最后的冠军不用出局。',
        '@0 人參加淘汰賽，每場淘汰一人。已經打完 @1 場，還要打幾場才只剩冠軍？~數出局的人。輪空的選手還在比賽裡，最後的冠軍不用出局。',
        'Entran @0 jugadores en un torneo. Cada partido elimina a uno y ya se jugaron @1 partidos. ¿Cuántos faltan para que solo quede el campeón?~Cuenta las eliminaciones. Quien pasa sin jugar sigue dentro y el campeón nunca queda eliminado.',
        'Um torneio começa com @0 jogadores. Cada partida elimina um, e @1 partidas já acabaram. Quantas faltam para sobrar só o campeão?~Conte as eliminações. Quem avançou sem jogar ainda está na disputa e o campeão nunca sai.',
        '@0人のトーナメントで1試合につき1人が敗退。すでに@1試合が終了しました。優勝者だけが残るまであと何試合？~敗退者を数えます。不戦勝の選手はまだ残り、優勝者は最後まで敗退しません。',
        'Ein Turnier startet mit @0 Personen. Pro Spiel scheidet eine aus. @1 Spiele sind vorbei. Wie viele Spiele fehlen, bis nur eine Person übrig ist?~Zähle die Ausgeschiedenen. Ein Freilos wirft niemanden raus und wer gewinnt, bleibt übrig.',
        'Le tournoi commence avec @0 joueurs. Chaque match élimine un joueur et @1 matchs sont terminés. Combien en reste-t-il pour désigner le seul vainqueur ?~Comptez les éliminations. Un joueur exempté reste en jeu et le vainqueur ne sera jamais éliminé.',
        '@0명이 참가한 토너먼트에서 경기마다 한 명씩 탈락해요. 지금까지 @1경기를 마쳤다면 우승자만 남기까지 몇 경기를 더 해야 할까요?~탈락자 수를 생각해 보세요. 부전승을 거둔 사람은 남아 있고 우승자는 탈락하지 않아요.',
        'Turnamen dimulai dengan @0 pemain. Setiap laga menggugurkan satu pemain dan @1 laga sudah selesai. Berapa laga lagi sampai tersisa satu juara?~Hitung yang gugur. Pemain yang lolos tanpa bertanding masih ikut, dan juara tidak pernah gugur.'
      ]);
    }
    if (kind===10) {
      const count=6+u,start=1+(u*3+v)%count,beat=count+3+v,shift=(beat-1)%count;
      const seat=1+(start-1+shift)%count;
      return story('lantern',[count,start,beat],'1 … '+count+' ↻\n🏮 '+start+'  ·  × '+beat,seat,
        [seat%count+1,1+(seat+count-2)%count,1+(seat+1)%count],
        beat+' − 1 = '+(beat-1)+' = '+Math.floor((beat-1)/count)+' × '+count+' + '+shift+
        '\n'+start+' → '+seat,[
        'Lanterns 1 to @0 light up one at a time in order, then repeat. Flash 1 lights lantern @1. Which lantern lights on flash @2?~The first flash is already lit. Move one fewer step than the flash number and skip full laps.',
        '编号 1 到 @0 的灯笼依次亮起，亮到末尾又从 1 开始。第 1 次亮的是 @1 号，第 @2 次亮几号？~第一次已在起点。前进的步数要少算一步，再跳过完整的圈。',
        '編號 1 到 @0 的燈籠依次亮起，亮到末尾又從 1 開始。第 1 次亮的是 @1 號，第 @2 次亮幾號？~第一次已在起點。前進的步數要少算一步，再跳過完整的圈。',
        'Los faroles del 1 al @0 se encienden en orden y vuelven al 1. El primer destello es del farol @1. ¿Cuál se enciende en el destello @2?~Ya estás en el primer destello. Avanza un paso menos que el número de destellos y descarta las vueltas completas.',
        'Lanternas de 1 a @0 acendem em ordem e voltam ao 1. O primeiro sinal vem da lanterna @1. Qual acende no sinal @2?~O primeiro sinal já acendeu. Ande um passo a menos que o número de sinais e descarte as voltas completas.',
        '1番から@0番までの提灯が順に光り、最後は1番に戻ります。1回目が@1番なら、@2回目は何番？~1回目は出発点。進む回数は点灯回数より一つ少なく、丸一周の分は省けます。',
        'Lampen von 1 bis @0 blinken der Reihe nach und beginnen wieder bei 1. Beim ersten Mal blinkt Lampe @1. Welche blinkt beim @2. Mal?~Das erste Blinken ist der Start. Gehe einen Schritt weniger als die Zahl der Signale und überspringe volle Runden.',
        'Les lampions de 1 à @0 s’allument dans l’ordre puis reviennent au 1. Le premier éclair vient du lampion @1. Lequel donne le flash numéro @2 ?~Le premier éclair marque le départ. Avancez d’un pas de moins que le nombre d’éclairs et ignorez les tours complets.',
        '1번부터 @0번까지 등이 차례로 켜지고 다시 1번으로 돌아가요. 첫 번째로 @1번이 켜졌다면 @2번째는 몇 번일까요?~첫 불빛은 출발점이에요. 횟수보다 한 칸 덜 움직이고, 완전히 돈 바퀴는 건너뛰세요.',
        'Lampion bernomor 1 hingga @0 menyala bergiliran lalu kembali ke 1. Nyala pertama dari lampion @1. Pada nyala ke-@2, lampion nomor berapa yang menyala?~Nyala pertama sudah di titik awal. Kurangi jumlah nyala dengan satu, lalu lewati putaran penuh.'
      ]);
    }
    const fee=3+u%6,n=14+v+20*Math.floor(u/6),extra=Math.floor((n-1)/(fee-1)),total=n+extra;
    return story('wrappers',[n,fee,fee-1],'🍬 × '+n+'\n'+fee+' → 🍬',total,
      [n+Math.floor(n/fee),total+1,total-1],n+' − '+extra+' × '+(fee-1)+' = '+(n-extra*(fee-1))+'\n'+n+' + '+extra+' = '+total,[
      'You have @0 wrapped sweets. Trade @1 empty wrappers for another wrapped sweet as often as you can. Without borrowing, how many can you eat in all?~Eat each new sweet and you get one wrapper back. Each trade costs @2 wrappers net, but you still need @1 to start a trade.',
      '你有 @0 颗带糖纸的糖，每 @1 张空糖纸可换一颗带糖纸的新糖。不能借，最多吃几颗？~吃完换来的糖又得到一张糖纸。每次净少 @2 张，但开始下一次兑换时必须凑够 @1 张。',
      '你有 @0 顆包著糖紙的糖，每 @1 張空糖紙可換一顆包著糖紙的新糖。不能借，最多吃幾顆？~吃完換來的糖又得到一張糖紙。每次淨少 @2 張，但開始下一次兌換時必須湊夠 @1 張。',
      'Tienes @0 caramelos envueltos. Cada @1 envoltorios vacíos se cambian por otro caramelo envuelto. Sin pedir prestado, ¿cuántos puedes comer en total?~Recuperas un envoltorio al comer el nuevo caramelo. Gastas @2 por canje, pero necesitas @1 para poder hacerlo.',
      'Você tem @0 balas embrulhadas. A cada @1 embalagens vazias ganha outra bala embrulhada. Sem pegar emprestado, quantas pode comer ao todo?~Ao comer a nova bala você recupera uma embalagem. Cada troca custa @2 no fim, mas exige @1 no início.',
      '包み紙付きのあめが@0個。包み紙@1枚で、包み紙付きのあめがもう1個もらえます。借りずに最大何個食べられる？~新しいあめを食べると包み紙が1枚戻ります。交換ごとに@2枚減りますが、交換前には@1枚必要です。',
      'Du hast @0 eingewickelte Bonbons. Für je @1 leere Papiere bekommst du ein neues eingewickeltes Bonbon. Wie viele kannst du essen, ohne etwas zu leihen?~Beim Essen kommt ein Papier zurück. Pro Tausch verlierst du @2 Papiere, brauchst dafür aber erst @1.',
      'Vous avez @0 bonbons emballés. Chaque lot de @1 papiers vides donne droit à un nouveau bonbon emballé. Sans emprunt, combien pouvez-vous en manger en tout ?~Le nouveau bonbon rend un papier. Chaque échange coûte donc @2 papiers, mais il en faut @1 au départ.',
      '포장된 사탕 @0개가 있어요. 빈 포장지 @1장마다 포장된 사탕 한 개로 바꿀 수 있어요. 빌리지 않고 최대 몇 개까지 먹을 수 있을까요?~새 사탕을 먹으면 포장지 한 장이 생겨요. 한 번에 @2장씩 줄지만 교환 직전에는 @1장이 있어야 해요.',
      'Kamu punya @0 permen terbungkus. Setiap @1 bungkus kosong bisa ditukar dengan satu permen terbungkus. Tanpa meminjam, berapa banyak yang bisa kamu makan?~Setelah dimakan, permen baru menyisakan satu bungkus. Tiap penukaran mengurangi @2 bungkus, tetapi perlu @1 untuk memulai.'
    ]);
  }

  // Four wordless twists. These depend on roles and order, not arithmetic.
  function trick(day,lang){
    const bag=Array.from('🐻🐸🦊🐼🐨🐯🐰🐵🐱🐶');
    let rank=day*137+29;
    const cast=Array.from({length:5},()=>{
      const i=rank%bag.length;rank=Math.floor(rank/bag.length);
      return bag.splice(i,1)[0];
    });
    const [a,b,c,d,e]=cast;
    const mode=day%4;
    const ask=[
      'They face you. Who is on the far left from THEIR point of view?|这排小动物正面对着你。从它们的角度看，谁在最左侧？|這排小動物正面對你。從牠們的角度看，誰在最左側？|Te miran de frente. ¿Quién está a la izquierda del todo desde SU punto de vista?|Estão de frente para você. Quem está na ponta esquerda do ponto de vista DELES?|みんなこちらを向いています。動物たちから見て一番左にいるのは？|Sie schauen dich an. Wer steht aus IHRER Sicht ganz links?|Ils te font face. Qui est tout à gauche de LEUR point de vue ?|모두 당신을 보고 있어요. 동물들 입장에서 맨 왼쪽은 누구일까요?|Mereka menghadapmu. Siapa paling kiri dari sudut pandang MEREKA?',
      'First to last, left to right. @ passes the runner in second. Who is now third?|从左到右是当前名次。@ 刚刚超过了第二名，现在第三名是谁？|從左到右是目前名次。@ 剛剛超過第二名，現在第三名是誰？|De izquierda a derecha, del primero al último. @ adelanta al segundo. ¿Quién queda tercero?|Da esquerda para a direita, do primeiro ao último. @ passa quem está em segundo. Quem fica em terceiro?|左から順位順です。@ が2位を抜きました。今の3位は誰？|Von links nach rechts in Rennreihenfolge. @ überholt Platz zwei. Wer ist jetzt Dritter?|De gauche à droite, du premier au dernier. @ dépasse le deuxième. Qui est troisième maintenant ?|왼쪽부터 순위예요. @ 선수가 2등을 추월했어요. 이제 3등은 누구죠?|Urutan dari kiri ke kanan. @ menyalip pelari di posisi kedua. Siapa sekarang di posisi ketiga?',
      'One photo, no timer. The five friends below are here, but only the four in the frame appear. Who took it?|五个朋友拍照，没用定时器。上面是全员，框里是照片。谁按的快门？|五位朋友拍照，沒用定時器。上面是全員，框內是照片。誰按下快門？|Sin temporizador. Arriba están los cinco amigos y abajo la foto. ¿Quién de ellos la tomó?|Sem temporizador. Em cima estão os cinco amigos, embaixo a foto. Qual deles tirou a foto?|上は友だち全員、下はその写真です。タイマーなしで撮ったのは5人のうち誰？|Oben alle fünf Freunde, unten das Foto. Wer von ihnen hat ohne Selbstauslöser fotografiert?|En haut les cinq amis, en bas la photo. Lequel a pris la photo sans retardateur ?|위는 친구 다섯 명, 아래는 사진이에요. 타이머 없이 다섯 중 누가 찍었을까요?|Atas kelima teman, bawah hasil foto. Siapa dari mereka yang memotret tanpa pengatur waktu?',
      'The front is on the left. The last friend moves to the front twice, one at a time. Who is now first?|队首在左。每次把队尾那位移到最前面，做两次。现在谁排第一？|隊首在左。每次把隊尾那位移到最前面，做兩次。現在誰排第一？|La fila empieza a la izquierda. El último pasa al frente, dos veces seguidas. ¿Quién queda primero?|A frente fica à esquerda. Mova o último para a frente duas vezes. Quem fica em primeiro?|左が先頭。最後尾の人を先頭に移す操作を2回すると、先頭は誰？|Die Spitze ist links. Zweimal rückt der jeweils Letzte ganz nach vorne. Wer ist nun vorn?|La tête est à gauche. Deux fois de suite, le dernier passe devant. Qui est en tête ?|왼쪽이 맨 앞이에요. 맨 뒤 친구를 맨 앞으로 두 번 옮기면 누가 맨 앞일까요?|Depan di kiri. Pindahkan yang paling belakang ke depan dua kali. Siapa kini paling depan?'
    ][mode].split('|')[lang].replace('@',c);
    const tips=[
      'Their left is your right.|它们的左边就是你的右边。|牠們的左邊就是你的右邊。|Su izquierda es tu derecha.|A esquerda deles é sua direita.|向かい合うと左右は逆です。|Ihr Links ist dein Rechts.|Leur gauche est ta droite.|동물의 왼쪽은 내 오른쪽이에요.|Kiri mereka adalah kananmu.',
      'The two runners swap places.|原来的第二名被挤到了第三名。|原本的第二名退到第三名。|Los dos intercambian puestos.|Os dois trocam de lugar.|2位と3位が入れ替わります。|Beide tauschen die Plätze.|Les deux échangent leur place.|2등과 3등이 자리를 바꿔요.|Keduanya bertukar posisi.',
      'Find the friend missing from the photo.|按快门的朋友没入镜。|按快門的朋友沒入鏡。|Busca a quien falta en la foto.|Veja quem não aparece na foto.|写真に写っていない人を探します。|Wer fehlt auf dem Bild?|Cherche qui manque sur la photo.|사진에 없는 친구를 찾아요.|Cari teman yang tidak ada di foto.',
      'The second move takes a different friend.|第一次移动后，队尾已经换人了。|第一次移動後，隊尾已經換人了。|La segunda vez cambia el último.|Na segunda vez o último já é outro.|2回目の最後尾は別の人です。|Beim zweiten Mal ist jemand anderes hinten.|Le dernier change après le premier tour.|두 번째는 맨 뒤 친구가 달라요.|Teman paling belakang sudah berganti.'
    ];
    const missing=Math.floor(day/4)%5;
    const shot=cast.filter((_,i)=>i!==missing).reverse();
    const answer=[e,b,cast[missing],d][mode];
    const paths=[[e,d,c,b,a],[a,c,b,d,e],[answer],[d,e,a,b,c]];
    return {question:ask,prompt:cast.join('')+(mode===2?'\n〔'+shot.join('')+'〕':''),answer,
      wrong:cast.filter(x=>x!==answer).slice(0,3),tip:tips[mode].split('|')[lang],steps:paths[mode].join(''),variant:['facing','passing','photo','queue'][mode]};
  }

  // A bijection inside each pool, so different days vary the actual clues.
  // None of these indexes depend on locale, user, reloads or choice order.
  const sets = ['mix','iq','lateral'];
  const classic = ['hunt','balance','mirror','sequence','frame','spin','pairs'];
  function construct(kind, day, lang=0, offset=0) {
    const t = key=>copy[key][lang];
    const value = size => (day*1021+197)%size;
    function card(prompt, answer, wrong, steps, question=t(kind), tip=t(kind+'Tip'), variant=kind) {
      const choices = [answer,...wrong].map(String);
      let rank = ((day*479+offset*127+kind.length*199+prompt.length*17)%997)%24;
      let answerSlot = 0;
      for(let i=3;i>0;i--) {
        const j=rank%(i+1);
        rank=Math.floor(rank/(i+1));
        if(j===answerSlot)answerSlot=i;
        [choices[i],choices[j]]=[choices[j],choices[i]];
      }
      return {kind,prompt,answerSlot,choices,steps,question,tip,variant};
    }
    if (kind==='iq' || kind==='lateral' || kind==='trick') {
      // Rotate the lead puzzle among each day's distinct variants.
      const total=kind==='iq'?4:3;
      const serial=day*total+((offset+Math.floor(day/total))%total);
      const make=kind==='iq'?iqPuzzle:lateralPuzzle;
      const q=kind==='trick'?trick(day,lang):make(serial,lang);
      return card(q.prompt,q.answer,q.wrong,q.steps,q.question,q.tip,q.variant);
    }
    if(kind==='hunt' || kind==='frame'){
      const framed=kind==='frame';
      const height=framed?6:4, width=6;
      const mask=(day*(framed?4937:3001)+113)%8192;
      const cells=Array.from({length:height},()=>Array(width).fill(framed?'□':'◇'));
      let index=0;
      for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
        if(framed && x && y && x<width-1 && y<height-1)continue;
        const bit=(index++*(framed?7:11)+5)%(framed?20:24);
        // Thirteen independent cells, with complementary cells to keep
        // the grid readable even when the index has very few set bits.
        const ink = bit<13? (mask>>bit)&1 : 1-((mask>>(bit-13))&1);
        if(ink)cells[y][x]=framed?'■':'◆';
      }
      const count=row=>row.filter(x=>x==='◆'||x==='■').length;
      const parts=framed?[count(cells[0]),count(cells.at(-1)),...[0,width-1].map(x=>count(cells.slice(1,-1).map(r=>r[x])))]:cells.map(count);
      const n=parts.reduce((a,b)=>a+b,0);
      return card(cells.map(row=>row.join(' ')).join('\n'),n,[n-1,n+1,n+(day%2?2:-2)],parts.join(' + ')+' = '+n);
    }
    if(kind==='spin'){
      let code=value(4*6**4);
      const start=code%4, path=[arrows[start]], moves=[];
      let pointer=start;
      code=Math.floor(code/4);
      for(let i=0;i<4;i++){
        const step=[1,-1,2,-2,3,-3][code%6];
        code=Math.floor(code/6);
        moves.push((step>0?'↻':'↺')+Math.abs(step*90)+'°');
        pointer=(pointer+step+4)%4;
        path.push(arrows[pointer]);
      }
      return card(path[0]+'\n'+moves.slice(0,2).join('  ')+'\n'+moves.slice(2).join('  '),path.at(-1),
        arrows.filter(a=>a!==path.at(-1)),path.join('  ›  '));
    }
    if(kind==='mirror'){
      let code=value(4*6**4);
      const glyphs=['↑','→','↓','←','◆','●'];
      const pattern=[arrows[code%2?1:3]];
      const end=arrows[code%4<2?0:2];
      code=Math.floor(code/4);
      for(let i=0;i<4;i++){
        pattern.push(glyphs[code%6]);
        code=Math.floor(code/6);
      }
      pattern.push(end);
      const rev=[...pattern].reverse();
      const swap=x=>x==='←'?'→':x==='→'?'←':x;
      const answer=rev.map(swap).join('');
      return card(pattern.join('')+' ┃',answer,[pattern.join(''),rev.join(''),pattern.map(swap).join('')],rev.join('')+'  ›  '+answer);
    }
    if(kind==='balance'){
      const code=value(36*32*4), small=3+code%36, gap=1+Math.floor(code/36)%32;
      const circles=1+Math.floor(code/(36*32)), total=small*(circles+1)+gap;
      return card('▲ + '+(circles===1?'':circles+'×')+'● = '+total+'\n▲ − ● = '+gap,small,
        [small+gap,small-1,small+gap+1],'('+total+' − '+gap+') ÷ '+(circles+1)+' = '+small);
    }
    if(kind==='sequence'){
      const code=value(37*10*13);
      const a=1+Math.floor(code/37)%10, b=12+Math.floor(code/370);
      const jumps=day%2?[a,b]:[b,a];
      const nums=[1+code%37];
      for(let i=0;i<4;i++)nums.push(nums.at(-1)+jumps[i%2]);
      const answer=nums.at(-1)+jumps[0];
      return card(nums.join(' · ')+' · ?',answer,[nums.at(-1)+jumps[1],answer+1,answer-1],
        [...jumps,...jumps,jumps[0]].map(n=>'+'+n).join('  ')+' → '+answer);
    }
    if(kind!=='pairs')throw Error('Missing practice puzzle');
    const code=value(210*21);
    let a=5, k=Math.floor(code/21);
    while(k>=25-a){k-=25-a;a++;}
    const b=a+k,played=1+code%21, remaining=a*b-played;
    return card('A × '+a+'    B × '+b+'\n✓ '+played,remaining,[a*b,remaining-1,remaining+2+(played===2?1:0)],
      a+' × '+b+' − '+played+' = '+remaining);
  }
  function round(day, deck=0, lang=0) {
    const ordered = Array.from({length:7},(_,i)=>classic[(day*3+i)%7]);
    const rotate = day%2?1:3;
    const mix = [ordered[0],'iq',ordered[1],'lateral',ordered[2]];
    const kinds = deck===0 ? [...mix.slice(rotate),...mix.slice(0,rotate)] :
      deck===1 ? ['iq',ordered[3],'iq',ordered[4],'iq'] :
      ['lateral',ordered[5],'trick',ordered[6],'lateral'];
    let extra=1;
    return kinds.map(kind=>construct(kind,day,lang,deck && kind===sets[deck]?extra++:0));
  }

  const mounted = new WeakMap();
  const storeKey='vqPracticeWeekV2';
  const html=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  let persistent=true, memory={};
  // Only correctness marks and the last selected set, never the answers,
  // account, language or other identifiers. Keep the latest local week.
  function readWeek(today) {
    let raw=memory, saved;
    if(persistent) {
      try {saved=window.localStorage.getItem(storeKey);} catch {persistent=false;}
      if(persistent)try{raw=JSON.parse(saved||'{}');}catch{raw={};}
    }
    const week={};
    for(let d=today-6;d<=today;d++){
      const row=raw?.[d];
      if(!Array.isArray(row))continue;
      week[d]=sets.map((_,k)=>typeof row[k]==='string'&&/^[01]{0,5}$/.test(row[k])?row[k]:'');
      week[d][3]=row[3]===1||row[3]===2?row[3]:0;
    }
    if(saved && saved!==JSON.stringify(week))writeWeek(week);
    memory=week;
    return week;
  }
  function writeWeek(week){
    memory=week;
    if(persistent)try{window.localStorage.setItem(storeKey,JSON.stringify(week));}
    catch{persistent=false;}
  }
  function mark(week,d,k){return week[d]?.[k]||'';}
  function complete(week,d){return sets.some((_,k)=>mark(week,d,k).length===5);}
  function nextSet(week,d,after=-1){
    for(let i=1;i<=sets.length;i++){
      const k=(after+i)%sets.length;
      if(mark(week,d,k).length<5)return k;
    }
    return -1;
  }
  function view(d,today,k,replay=false){
    const week=readWeek(today);
    const recent=week[d]?.[3]||0;
    if(k===undefined)k=mark(week,d,recent).length<5?recent:Math.max(0,nextSet(week,d,recent));
    const bits=replay?'':mark(week,d,k);
    return {day:d,today,deck:k,replay,bits,at:Math.min(bits.length,4),pick:null,resumed:bits.length>0&&bits.length<5};
  }
  const localeIndex=()=>Math.max(0,languages.indexOf(document.documentElement.lang));
  const packIcons=['✦','◈','⚡'];
  function shareText(s,lang){
    const label=copy[sets[s.deck]][lang];
    const score=s.bits.replaceAll('0','').length;
    const date=new Date(s.day*dayMs).toISOString().slice(0,10);
    return 'ViralQuiz · '+date+' · '+label+' '+score+'/5\n'+
      [...s.bits].map(v=>v==='1'?'🟩':'⬜').join('')+'\n'+copy.card[lang]+
      '\nhttps://playviralquiz.com/?lang='+languages[lang]+'#practice';
  }
  function draw(host,s,focus=false) {
    const lang=localeIndex(), t=k=>copy[k][lang];
    const week=readWeek(s.today), today=s.day===s.today;
    const cards=round(s.day,s.deck,lang), q=cards[s.at];
    const finished=s.bits.length===5, answered=s.pick!==null;
    const fmt=new Intl.DateTimeFormat(languages[lang],{timeZone:'UTC',day:'numeric',month:'short',weekday:'short'});
    const stamp=d=>fmt.format(new Date(d*dayMs));
    const weekDays=Array.from({length:7},(_,i)=>s.today-6+i);
    const earned=weekDays.filter(d=>complete(week,d));
    if(!host.querySelector('[data-gp-round]')){
      host.innerHTML='<div class="gp-top"><span></span><select data-gp-round></select></div><div class="gp-body"></div>';
    }
    host.querySelector('.gp-top span').textContent=t('title');
    const select=host.querySelector('[data-gp-round]');
    select.setAttribute('aria-label',t('archive'));
    if(s.lang!==lang || !select.options.length || Number(select.options[0].value)!==s.today){
      select.replaceChildren();
      for(const d of [...weekDays].reverse())select.add(new Option(d===s.today?t('today'):stamp(d),String(d)));
    }
    select.value=String(s.day);s.lang=lang;
    const tabs=sets.map((key,i)=>{
      const count=mark(week,s.day,i).length;
      return '<button type="button" data-gp-set="'+i+'" aria-pressed="'+(i===s.deck)+'"><b>'+
        packIcons[i]+' '+t(key)+'</b><span>'+(count===5?'✓ '+t('done'):count+' / 5')+'</span></button>';
    }).join('');
    const markers=weekDays.map(d=>'<i class="'+(earned.includes(d)?'gp-earned':'')+'" title="'+stamp(d)+'">'+
        (earned.includes(d)?'✓':new Date(d*dayMs).getUTCDate())+'</i>').join('');
    const weekLine='<div class="gp-week"><strong>'+t('week')+' · '+earned.length+'/7</strong><span aria-hidden="true">'+markers+'</span></div>';
    const track='<div class="gp-track" aria-hidden="true">'+cards.map((_,i)=>
      '<i class="'+(i<s.bits.length?s.bits[i]==='1'?'gp-past':'gp-miss':i===s.at?'gp-current':'')+'"></i>').join('')+'</div>';
    const choices=q.choices.map((v,i)=>{
      const ok=answered&&i===q.answerSlot,miss=answered&&!ok&&i===s.pick;
      return '<button type="button" data-gp-answer="'+i+'"'+(answered?' disabled':'')+
        (ok?' class="gp-right"':miss?' class="gp-wrong"':'')+'>'+
        (ok?'✓ ':miss?'× ':'')+html(v)+'</button>';
    }).join('');
    const art=card=>'<div dir="ltr" class="gp-art gp-'+card.kind+'">'+html(card.prompt)+'</div>';
    const why=card=>html(card.tip)+'<div dir="ltr" class="gp-steps">'+html(card.steps)+'</div>';
    const feedback=answered?'<div class="gp-feedback" role="status" tabindex="-1"><strong>'+
      (s.pick===q.answerSlot?t('yes'):t('no')+' · '+html(q.choices[q.answerSlot]))+'</strong> '+why(q)+'</div>':'';
    const play=finished&&!answered?'':'<h2 tabindex="-1"><small>'+(s.at+1)+' / 5</small> '+html(q.question)+'</h2>'+
      '<div class="gp-question">'+art(q)+'<div class="gp-choices">'+choices+'</div></div>'+feedback+
      (answered&&!finished?'<button type="button" data-gp-next>'+t('next')+' →</button>':'');
    let result='';
    if(finished){
      const score=s.bits.replaceAll('0','').length;
      const next=nextSet(week,s.day,s.deck);
      const corrections=cards.map((item,i)=>s.bits[i]==='1'?'':'<div><b>'+(i+1)+' · '+html(item.question)+'</b>'+
          art(item)+'<strong>'+t('no')+' · '+html(item.choices[item.answerSlot])+'</strong> '+why(item)+'</div>').join('');
      result='<section class="gp-finish" tabindex="-1"><strong>'+t('score')+' <b>'+score+' / 5</b></strong>'+
        (next!==-1?'<button type="button" data-gp-open="'+next+'">'+t('pack')+' · '+t(sets[next])+' →</button>':
          '<strong>✓ '+(today?t('tomorrow'):t('done'))+'</strong>')+'</section>'+
        (corrections?'<details class="gp-corrections"><summary>'+t('mistakes')+' · '+(5-score)+'</summary>'+corrections+'</details>':'')+
        '<div class="gp-end"><button type="button" data-gp-replay>↻ '+t('retry')+'</button>'+
        '<button type="button" data-gp-share>'+t('share')+'</button></div><output class="gp-copy" aria-live="polite"></output>';
    }
    const note=s.replay?t('review'):s.resumed?t('resume'):s.rolled?t('fresh'):'';
    const hasLesson=targets[q.kind]&&answered;
    const body=host.querySelector('.gp-body');
    body.innerHTML='<div class="gp-tabs" role="group" aria-label="'+t('choose')+'">'+tabs+'</div>'+
      (note?'<div class="gp-resume" role="status">'+note+'</div>':'')+track+play+result+weekLine+
      '<div class="gp-habit">'+(complete(week,s.today)?'✓ '+t('goalDone'):t('goal'))+' '+t(persistent?'save':'temporary')+'</div>'+
      '<div class="gp-links"><a href="puzzle-guide.html">'+t('guide')+' ↗</a>'+
      (hasLesson?'<a href="field-guide.html#'+targets[q.kind]+'">'+t('related')+' ↗'+(lang>2?' (EN / 中文)':'')+'</a>':'')+
      (finished?'<a href="member-login.html?next=free-library.html">'+t('login')+' ↗</a>':'')+'</div>';
    if(focus){
      const target=body.querySelector(answered?'.gp-feedback':finished?'.gp-finish':'h2');
      target?.focus();
      if(focus==='tab')body.querySelector('[data-gp-set][aria-pressed="true"]')?.focus({preventScroll:true});
    }
  }
  function loadSet(host,s,focus){
    mounted.set(host,s);
    draw(host,s,focus);
  }
  function sync(host) {
    const s=mounted.get(host), today=calendarDay();
    if(!s||today!==s.today){
      const next=view(today,today);
      next.rolled=!!s;
      loadSet(host,next);
      return true;
    }
    if(!s.replay&&s.bits!==mark(readWeek(today),s.day,s.deck)){
      loadSet(host,view(s.day,today,s.deck));
      return true;
    }
    if(s.lang!==localeIndex() || !host.querySelector('.gp-tabs'))draw(host,s);
    return false;
  }
  async function copyResult(host,s){
    const text=shareText(s,localeIndex()),out=host.querySelector('.gp-copy');
    try{await navigator.clipboard.writeText(text);out.textContent=copy.copied[localeIndex()];}
    catch{out.textContent=text;}
  }
  function handleClick(event){
    const button=event.target.closest('button'),host=event.currentTarget;
    if(!button||button.disabled||!host.contains(button)||sync(host))return;
    const s=mounted.get(host),done=s.bits.length===5;
    if(button.hasAttribute('data-gp-set')||button.hasAttribute('data-gp-open')){
      const k=Number(button.dataset.gpSet??button.dataset.gpOpen);
      if(Number.isInteger(k)&&k>=0&&k<sets.length&&k!==s.deck)loadSet(host,view(s.day,s.today,k),'tab');
      return;
    }
    if(button.hasAttribute('data-gp-share')&&done){void copyResult(host,s);return;}
    if(button.hasAttribute('data-gp-replay')&&done){loadSet(host,view(s.day,s.today,s.deck,true),true);return;}
    if(done)return;
    if(button.hasAttribute('data-gp-answer')&&s.pick===null){
      const pick=Number(button.dataset.gpAnswer);
      if(!Number.isInteger(pick)||pick<0||pick>3)return;
      const q=round(s.day,s.deck,s.lang)[s.at];
      s.pick=pick;
      s.bits+=pick===q.answerSlot?'1':'0';
      if(!s.replay){
        const week=readWeek(s.today);
        const row=week[s.day]??=['','','',0];
        row[s.deck]=s.bits;row[3]=s.deck;
        writeWeek(week);
        if(event.isTrusted&&s.day===s.today&&(s.at===0||s.at===4)){
          document.dispatchEvent(new CustomEvent('vq:practice',{detail:{
            stage:s.at===4?'complete':'start',round:s.day*3+s.deck
          }}));
        }
      }
    }else if(button.hasAttribute('data-gp-next')&&s.pick!==null){
      s.at++;s.pick=null;
    }else return;
    s.resumed=s.rolled=false;
    draw(host,s,true);
  }
  function handleChange(event){
    const host=event.currentTarget;
    if(!event.target.matches('[data-gp-round]')||sync(host))return;
    const s=mounted.get(host),d=Number(event.target.value);
    if(Number.isInteger(d)&&s.today-d>=0&&s.today-d<7&&d!==s.day)loadSet(host,view(d,s.today,s.deck));
  }
  function mount(){
    for(const host of document.querySelectorAll('[data-guest-practice]')){
      if(!mounted.has(host)){
        host.addEventListener('click',handleClick);
        host.addEventListener('change',handleChange);
      }
      sync(host);
    }
  }
  function rollover(){
    mount();
    const next=new Date();
    next.setHours(24,0,0,50);
    window.setTimeout(rollover,Math.max(1000,next.getTime()-Date.now()));
  }
  window.VQGuestPractice=Object.freeze({mount});
  window.addEventListener('vq:home',mount);
  window.addEventListener('pageshow',mount);
  window.addEventListener('storage',e=>{if(!e.key||e.key===storeKey)mount();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)mount();});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  if(typeof MutationObserver!=='undefined')new MutationObserver(mount).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  rollover();
})();
