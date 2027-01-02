/* Five public, local-only puzzles. The guest round never touches the player session. */
(() => {
  'use strict';
  if (window.Capacitor || window.VQNative || window.VQNativeSession) return;
  const languages = ['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','ko','id'];
  // Each row follows languages above. All substitutions are derived from the puzzle.
  const copy = {
    title: 'Free play · No sign-in|免登录试玩|免登入試玩|Juega sin registrarte|Jogue sem cadastro|ログインなしで無料プレイ|Ohne Anmeldung spielen|Jouer sans inscription|로그인 없이 무료로 풀기|Main gratis tanpa masuk',
    archive: 'Choose a daily set|选择挑战日期|選擇挑戰日期|Elige el día del reto|Escolha o dia do desafio|日付を選択|Tag auswählen|Choisir le jour du défi|문제 날짜 선택|Pilih tanggal soal',
    today: 'Today’s picks|今日精选|今日精選|Retos de hoy|Desafios de hoje|今日の問題|Heutige Rätsel|Défis du jour|오늘의 문제|Soal hari ini',
    score: 'Score|得分|得分|Puntos|Pontos|スコア|Punkte|Score|점수|Skor',
    yes: 'Correct!|答对了！|答對了！|¡Correcto!|Acertou!|正解！|Richtig!|Bravo !|정답이에요!|Benar!',
    no: 'Answer|正确答案|正確答案|Respuesta|Resposta|正解|Lösung|Réponse|정답|Jawaban benar',
    next: 'Next puzzle|下一题|下一題|Siguiente reto|Próximo desafio|次の問題|Weiter|Énigme suivante|다음 문제|Soal berikutnya',
    retry:'Replay this set|再玩这一组|再玩這一組|Repetir esta serie|Jogar de novo|このセットをもう一度|Erneut spielen|Rejouer cette série|이 세트 다시 풀기|Ulangi set ini',
    related: 'Related technique|相关技巧|相關技巧|Técnica relacionada|Técnica relacionada|この問題の解き方|Passende Technik|Astuce pour cette énigme|이 문제의 풀이법|Cara mengerjakan soal ini',
    guide: 'Explore solving techniques|看看解题技巧|看看解題技巧|Ver estrategias|Conheça as estratégias|解き方のコツを見る|Lösungswege entdecken|Découvrir d’autres astuces|풀이 요령 알아보기|Panduan bermain',
    save:'Guest progress stays in this browser for 7 days.|近 7 天的试玩进度只保存在这个浏览器里。|最近 7 天的試玩進度只會儲存在這個瀏覽器裡。|Tu progreso se guarda en este navegador durante 7 días.|Seu progresso fica salvo neste navegador por 7 dias.|ゲストの進み具合は、このブラウザに直近7日分だけ保存されます。|Dein Fortschritt wird 7 Tage lang in diesem Browser gespeichert.|Ta progression est enregistrée dans ce navigateur pendant 7 jours.|최근 7일간의 풀이 기록은 이 브라우저에만 저장돼요.|Riwayat bermain selama 7 hari terakhir hanya tersimpan di peramban ini.',
    login: 'Sign in|登录|登入|Iniciar sesión|Entrar|ログイン|Anmelden|Se connecter|로그인|Masuk',
    hunt: 'How many solid diamonds (◆) are there?|图中有几个实心菱形（◆）？|圖中有幾個實心菱形（◆）？|¿Cuántos rombos rellenos (◆) ves?|Quantos losangos preenchidos (◆) você vê?|塗りつぶされたひし形（◆）は何個ありますか？|Wie viele ausgefüllte Rauten (◆) siehst du?|Combien y a-t-il de losanges pleins (◆) ?|속이 꽉 찬 마름모(◆)는 모두 몇 개인가요?|Ada berapa belah ketupat yang diarsir penuh (◆)?',
    huntTip: 'Count each row separately. Skip the outlines.|一排一排数，只算实心的 ◆，跳过空心的 ◇。|逐排數一遍，只算實心的 ◆，空心的 ◇ 不算。|Cuenta los ◆ de cada fila. No cuentes los ◇.|Conte os ◆ de cada linha. Ignore os ◇.|横に1行ずつ、◆だけを数えましょう。◇は数えません。|Zähle die ◆ in jeder Zeile. Lass die leeren Rauten (◇) aus.|Compte les ◆ ligne par ligne. Laisse de côté les ◇.|한 줄씩 ◆만 세어 보세요. 속이 빈 ◇는 빼고요.|Hitung ◆ di setiap baris. Abaikan belah ketupat kosong (◇).',
    spin:'Start with the arrow shown. Make both turns in the first row, then both in the next. Read each row from left to right. Which way does the arrow point?|按图中的指令把箭头连转四次。先看上排，再看下排，每排从左往右读。最后箭头指向哪里？|照圖中的指令把箭頭連轉四次。先看上排，再看下排，每排由左往右讀。最後箭頭指向哪裡？|Aplica los cuatro giros a la flecha. Lee cada fila de izquierda a derecha, empezando por la de arriba. ¿Hacia dónde apunta al final?|Aplique os quatro giros à seta. Comece pela linha de cima e siga da esquerda para a direita em cada linha. Para onde a seta aponta no fim?|矢印の向きを4回変えます。上の段から順に、各段を左から右に読んで回すと、最後にどちらを向きますか？|Drehe den Pfeil viermal. Lies die Drehungen zeilenweise von links nach rechts und beginne oben. Wohin zeigt der Pfeil am Ende?|Fais tourner la flèche quatre fois. Commence par la ligne du haut et lis chaque ligne de gauche à droite. Où pointe la flèche à la fin ?|화살표를 표시된 대로 네 번 돌려요. 윗줄부터 한 줄씩 왼쪽에서 오른쪽으로 읽고 돌리면 마지막에 어느 쪽을 가리킬까요?|Putar panah empat kali sesuai petunjuk. Baca tiap baris dari kiri ke kanan, mulai dari baris atas. Ke mana panah mengarah setelah putaran terakhir?',
    spinTip:'↻ means clockwise and ↺ means counterclockwise. Trace the arrow after each turn.|↻ 是顺时针，↺ 是逆时针。每一步都从上一步停下的方向继续转。|↻ 是順時針，↺ 是逆時針。每一步都從上一步停下的方向繼續轉。|↻ indica un giro en el sentido de las agujas del reloj y ↺, en sentido contrario. Cada giro parte del anterior.|↻ indica o sentido horário e ↺, o anti-horário. Cada giro começa onde o anterior terminou.|↻は時計回り、↺は反時計回りです。回すたびに向きを確かめましょう。|↻ bedeutet im Uhrzeigersinn, ↺ gegen den Uhrzeigersinn. Drehe den Pfeil jedes Mal aus seiner neuen Position weiter.|↻ indique le sens des aiguilles d’une montre et ↺ le sens inverse. À chaque fois, repars de la position où tu viens d’arriver.|↻는 시계 방향, ↺는 반시계 방향이에요. 한 번 돌릴 때마다 방향을 확인해 보세요.|↻ berarti searah jarum jam dan ↺ berarti berlawanan arah jarum jam. Cek arah panah setiap kali selesai memutarnya.',
    sequence: 'The numbers go up by two different amounts in turn. What comes next?|从第一个数开始，轮流加上两个不同的固定数。问号处是几？|從第一個數開始，輪流加上兩個不同的固定數。問號處要填多少？|Para pasar de un número al siguiente, se suman dos cantidades distintas de forma alternada. ¿Qué número sigue?|Você soma dois valores diferentes, um de cada vez, alternando entre eles. Qual é o próximo número?|2つの数を交互に足していく数列です。「？」に入る数は何ですか？|Du addierst abwechselnd zwei verschiedene Zahlen. Welche Zahl kommt als Nächstes in der Reihe?|Pour passer d’un nombre au suivant, on ajoute tour à tour deux valeurs différentes. Quel nombre vient ensuite ?|서로 다른 두 수를 번갈아 더하고 있어요. 물음표에 들어갈 수는 무엇일까요?|Dua bilangan berbeda ditambahkan secara bergantian. Berapa nilai yang menggantikan tanda tanya?',
    sequenceTip: 'Find the first two gaps. The same pair of gaps repeats.|先算出每一步加了多少。两种加法轮流出现，下一步和第一步加的数相同。|先算出每一步加了多少。兩種加法輪流出現，下一步和第一步加的數相同。|Calcula cuánto aumenta la serie en cada paso. Al quinto paso le toca el mismo aumento que al primero.|Veja quanto o número aumenta a cada passo. No quinto passo, some o mesmo valor que no primeiro.|隣り合う数の差を見てみましょう。同じ差が1つおきに出てきます。|Berechne die Abstände zwischen den Zahlen. Beim fünften Schritt kommt wieder genauso viel dazu wie beim ersten.|Calcule l’écart entre chaque nombre et le suivant. Au cinquième pas, ajoute la même valeur qu’au premier.|이웃한 두 수의 차를 차례로 구해 보세요. 두 가지 값이 번갈아 나와요.|Cari selisih setiap dua bilangan yang bersebelahan. Dua nilai selisih itu muncul bergantian.',
    frame:'Count only the solid squares (■) on the outside border. How many are there?|画框上掉了几块装饰片。最外圈还剩多少个实心方块（■）？|畫框上有幾片裝飾掉了。最外圈還剩幾個實心方塊（■）？|¿Cuántos cuadrados rellenos (■) hay en el borde del tablero?|Quantos quadrados preenchidos (■) há na borda do tabuleiro?|外枠に残っている塗りつぶしのタイル（■）は何枚ですか？|Wie viele ausgefüllte Quadrate (■) siehst du am Rand des Feldes?|Combien de carrés pleins (■) vois-tu sur le bord de la grille ?|바깥 테두리에 속이 꽉 찬 정사각형(■)이 몇 개 있나요?|Ada berapa persegi yang diarsir penuh (■) di tepi luar gambar?',
    frameTip:'Count ■ on top and bottom, then both sides without corners.|先数最上排和最下排的 ■，再数左右两边的 ■。四个角只算一次。|先數最上排和最下排的 ■，再數左右兩側的 ■。四個角只算一次。|Cuenta los ■ de las filas superior e inferior. Suma los de los dos lados sin volver a contar las esquinas.|Conte os ■ das linhas de cima e de baixo. Depois conte os das laterais sem repetir os cantos.|上と下の段の■を数えます。次に、四隅を除いて左右の列の■を数えましょう。|Zähle die ■ in der obersten und untersten Zeile. Nimm dann die beiden Seiten dazu, ohne die Ecken doppelt zu zählen.|Compte les ■ de la première et de la dernière ligne. Ajoute ceux des deux côtés sans recompter les coins.|맨 윗줄과 맨 아랫줄의 ■를 먼저 세세요. 양옆은 이미 센 네 귀퉁이를 빼고 세면 돼요.|Hitung ■ di baris paling atas dan paling bawah. Lalu hitung ■ di kedua sisi tanpa menghitung lagi keempat sudutnya.',
    balance: 'What is the value of the circle?|同一种图形代表同一个数。● 代表多少？|相同的圖形代表相同的數。● 代表多少？|¿Qué número representa el círculo (●)?|Qual é o valor do círculo (●)?|同じ記号は同じ数を表します。●に当てはまる数は何ですか？|Für welche Zahl steht der Kreis (●)?|Quel nombre représente le cercle (●) ?|같은 도형은 같은 수를 나타내요. ●에 해당하는 수는 얼마일까요?|Simbol yang sama mewakili bilangan yang sama. Berapa nilai ●?',
    balanceTip:'Subtract the bottom equation from the top one. The triangles cancel. Subtracting a negative circle adds one circle.|第一式减去第二式，▲ 就抵消了。减去「− ●」相当于多加一个 ●，再用两式的差除以 ● 的总个数。|把第一式減去第二式，▲ 就抵銷了。減去「− ●」等於多加一個 ●，再用兩式的差除以 ● 的總個數。|Resta la segunda ecuación de la primera. Los triángulos se anulan. Restar −● equivale a sumar un círculo.|Subtraia a segunda equação da primeira. Os triângulos se anulam. Ao subtrair −●, você soma mais um círculo.|上の式から下の式を引くと、▲が消え、●が1つ増えます。残った●の個数で割りましょう。|Ziehe die untere Gleichung von der oberen ab. Die Dreiecke heben sich auf und aus −(−●) wird +●.|Soustrais la deuxième équation de la première. Les triangles s’annulent. Soustraire −● revient à ajouter un cercle.|위 식에서 아래 식을 빼면 ▲가 사라지고 ●가 하나 늘어요. 오른쪽 두 수의 차를 남은 ●의 개수로 나누면 돼요.|Kurangi persamaan atas dengan persamaan bawah. Simbol ▲ hilang dan jumlah ● bertambah satu. Bagi selisih di ruas kanan dengan jumlah ● yang tersisa.',
    mirror: 'The vertical line on the right is a mirror. Which option shows the reflection, read from left to right?|把右边的竖线当作镜面。从左往右看，镜子里的图案是哪一组？|把右邊的直線當作鏡面。由左往右看，鏡子裡的圖案是哪一組？|La línea vertical de la derecha es un espejo. ¿Cómo se ven los símbolos en el reflejo?|A linha vertical à direita é um espelho. Como fica a sequência de símbolos no reflexo?|右端の縦線が鏡です。鏡に映った記号を左から順に並べると、どれになりますか？|Der senkrechte Strich rechts ist ein Spiegel. Wie sieht das Spiegelbild der Zeichenfolge aus?|Le trait vertical à droite représente un miroir. Dans quel ordre et dans quel sens vois-tu les symboles dans le miroir ?|오른쪽 세로선이 거울이에요. 거울에 비친 기호를 왼쪽부터 읽으면 어떤 순서일까요?|Garis tegak di sebelah kanan adalah cermin. Bagaimana urutan simbol dalam bayangan jika dibaca dari kiri ke kanan?',
    mirrorTip: 'Reverse the order, then swap left and right. Up and down stay the same.|先把整排图案的顺序倒过来，再把每个 ← 和 → 对调。其他图案不变。|先把整排圖案的順序顛倒，再把每個 ← 和 → 對調。其他圖案不變。|Lee los símbolos de derecha a izquierda. Cambia ← por → y → por ←. Los demás no cambian.|Leia os símbolos da direita para a esquerda. Troque ← por → e → por ←. Os outros símbolos não mudam.|記号を逆の順に並べ、←と→を入れ替えます。↑と↓の向きは変わりません。|Lies die Zeichen von rechts nach links. Tausche ← und →. Alle anderen Zeichen bleiben gleich.|Lis les symboles de droite à gauche. Remplace ← par → et → par ←. Les autres symboles restent tels quels.|순서를 거꾸로 배열한 다음 ←와 →를 서로 바꾸세요. ↑와 ↓는 방향이 그대로예요.|Balik urutan simbol, lalu tukar ← dengan →. Arah ↑ dan ↓ tetap sama.',
    pairs:'A and B show the team sizes. Each player on A plays everyone on B once. The ✓ shows how many games are over. How many are left?|A 队每人都要和 B 队每人比一场。图中 × 后是各队人数，✓ 后是已赛场数。还剩几场？|A 隊每人都要和 B 隊每人比一場。圖中 × 後是各隊人數，✓ 後是已比完的場數。還剩幾場？|Cada jugador de A juega una vez contra cada jugador de B. Junto a A y B ves cuántos jugadores hay en cada equipo y junto a ✓, los partidos ya jugados. ¿Cuántos partidos faltan?|Cada jogador de A enfrenta cada jogador de B uma vez. Ao lado de A e B está o número de jogadores de cada time. Ao lado de ✓ está o total de partidas já disputadas. Quantas faltam?|AとBの横の数字は各チームの人数です。Aの各選手がBの全選手と1回ずつ対戦します。✓は終了した試合数です。あと何試合ありますか？|Jeder aus Team A spielt einmal gegen jeden aus Team B. Bei A und B steht die jeweilige Spielerzahl, bei ✓ die Zahl der gespielten Partien. Wie viele Spiele stehen noch aus?|Chaque joueur de A affronte chaque joueur de B une fois. Les nombres après A et B indiquent les effectifs et celui après ✓ les matchs déjà joués. Combien de matchs reste-t-il à jouer ?|A와 B 옆의 수는 각 팀의 선수 수예요. A팀 선수 한 명 한 명이 B팀의 모든 선수와 한 번씩 경기해요. ✓는 끝난 경기 수예요. 몇 경기가 남았을까요?|Angka di samping A dan B adalah jumlah pemain tiap tim. Setiap pemain A melawan setiap pemain B satu kali. ✓ menandai jumlah laga yang sudah selesai. Berapa laga yang tersisa?',
    pairsTip:'Multiply the two team sizes to count all the games. Subtract the number already played.|两队人数相乘就得到总场数。每场只算了一次，再减去已比完的场数即可。|兩隊人數相乘就是總場數。每場只算了一次，再扣掉已比完的場數就好。|Multiplica el número de jugadores de A por el de B. Resta los partidos ya jugados.|Multiplique o número de jogadores de A pelo de B. Desconte as partidas já disputadas.|チームAの人数とチームBの人数を掛け、そこから終了した試合数を引きます。|Multipliziere die Anzahl der Spieler in Team A mit der in Team B. Ziehe die bereits gespielten Partien ab.|Multiplie le nombre de joueurs de A par celui de B. Retire ensuite les matchs déjà joués.|A팀 선수 수와 B팀 선수 수를 곱한 뒤 이미 끝난 경기 수를 빼세요.|Kalikan jumlah pemain tim A dengan jumlah pemain tim B. Kurangi hasilnya dengan jumlah laga yang sudah selesai.',
    mix:'Daily five|每日五题|每日五題|Reto mixto|Série mista|ミックス5問|5 Rätsel|Défi mixte|종합 5문제|5 soal campuran',
    iq:'IQ lab|IQ 推理|IQ 推理|Lógica IQ|Lógica|IQ 推理|IQ-Labor|Logique|IQ 추리|Logika IQ',
    lateral:'Brain teasers|脑筋急转弯|腦筋急轉彎|Acertijos|Charadas|ひらめき問題|Knobeln|Casse-têtes|두뇌 퀴즈|Asah otak',
    choose:'Choose a set|选择挑战|選擇挑戰|Elige una serie|Escolha uma série|セットを選択|Runde wählen|Choisir une série|문제 선택|Pilih set',
    pack:'Next set|下一组|下一組|Siguiente serie|Próxima série|次のセット|Nächste Runde|Série suivante|다음 세트|Set berikutnya',
    done:'Complete|已完成|已完成|Completada|Concluída|クリア|Geschafft|Terminé !|완료|Selesai',
    resume:'Continue where you left off|已恢复上次的进度|已接續上次的進度|Sigue donde lo dejaste|Continue de onde parou|前回の続きから再開しました|Hier geht’s weiter|Reprendre la partie|지난번에 멈춘 곳부터 이어서 풀어요.|Kamu melanjutkan dari soal terakhir.',
    review:'Replay · First score stays|正在重玩，首次成绩不会改变|正在重玩，第一次的成績會保留|Repetición · Se conserva tu primera puntuación|Repetição · Vale a primeira pontuação|再挑戦中・最初のスコアは変わりません|Wiederholung · Der erste Versuch zählt|Nouvelle partie · Ton premier score est conservé|다시 푸는 중 · 첫 점수는 그대로예요.|Main ulang · Skor pertama tetap tersimpan',
    week:'Last 7 days|近 7 天|近 7 天|Últimos 7 días|Últimos 7 dias|直近7日間|Letzte 7 Tage|7 derniers jours|최근 7일|7 hari terakhir',
    goal:'Finish one set to mark today.|完成今天的任意一组挑战即可打卡。|完成今天的任一組挑戰即可打卡。|Completa una serie para marcar el día de hoy.|Complete uma série para marcar o dia de hoje.|今日の問題を1セット解き終えると、今日の日付に印がつきます。|Schließe eine Runde ab, um den heutigen Tag abzuhaken.|Termine une série pour valider ta journée.|오늘의 문제 중 한 세트를 마치면 오늘 날짜에 체크 표시가 생겨요.|Selesaikan satu set soal hari ini agar tanggalnya ditandai.',
    goalDone:'Today complete|今日已打卡|今天已打卡|¡Objetivo de hoy cumplido!|Meta de hoje cumprida!|今日の目標を達成！|Tagesziel geschafft!|Objectif du jour atteint !|오늘의 목표를 달성했어요!|Target hari ini tercapai!',
    tomorrow:'New puzzles tomorrow|明天换新题|明天換新題|Nuevos retos mañana|Novos desafios amanhã|明日も新しい問題に挑戦！|Morgen neue Rätsel|Nouveaux défis demain|내일 또 새 문제로 만나요!|Besok ada soal baru!',
    temporary:'Storage off · Progress lasts until you leave.|暂时无法保存进度，离开本页后会重置。|目前無法儲存進度，離開頁面後會重設。|No se puede guardar tu progreso. Se perderá al salir de esta página.|Não foi possível salvar. Seu progresso será perdido ao sair desta página.|進み具合を保存できません。このページを離れるとリセットされます。|Speichern nicht möglich. Wenn du diese Seite verlässt, geht dein Fortschritt verloren.|Enregistrement impossible. Tu perdras ta progression en quittant cette page.|풀이 기록을 저장할 수 없어요. 이 페이지를 떠나면 기록이 사라져요.|Riwayat bermain tidak bisa disimpan dan akan hilang saat kamu meninggalkan halaman ini.',
    share:'Copy challenge|复制挑战成绩|複製挑戰成績|Copiar resultado|Copiar resultado|結果をコピー|Ergebnis kopieren|Copier mon score|도전 결과 복사|Salin hasil',
    copied:'Copied!|已复制，不含答案|已複製，不含答案|¡Resultado copiado sin las soluciones!|Copiado!|答えを含めずに結果をコピーしました。|Ergebnis ohne Lösungen kopiert!|Score copié sans les réponses !|정답을 뺀 도전 결과를 복사했어요.|Hasil disalin tanpa jawaban.',
    mistakes:'Review missed puzzles|看看错题解析|查看錯題解析|Repasar errores|Rever erros|間違えた問題を復習|Fehler durchgehen|Revoir les erreurs|틀린 문제 다시 보기|Tinjau jawaban yang salah',
    fresh:'New day · Fresh puzzles|今天的新题来啦！|今天的新題目來了！|Nuevo día y nuevos retos|Novo dia, novos desafios|今日の問題が更新されました|Neuer Tag, neue Rätsel|Nouveau jour, nouveaux défis|오늘의 새 문제가 도착했어요.|Soal hari ini sudah tersedia!',
    card:'Can you beat my score?|换你来试试，五道题能答对几道？|換你來試試，五題能答對幾題？|¿Puedes superar mi puntuación?|Consegue superar minha pontuação?|このスコアを超えられる？|Schaffst du mehr Punkte als ich?|Peux-tu battre mon score ?|내 기록을 깰 수 있나요?|Bisa mengalahkan skorku?',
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
          'Each of the four symbols must appear once in every row and column. The small dots (·) mark empty spaces. What goes at the question mark?|每行、每列都要有四种不同的图案。小点「·」是空格，别把它当成实心圆「●」。问号处填什么？|每一橫排、每一直行都要有四種不同的圖案。小點「·」是空格，別看成實心圓「●」。問號處要填什麼？|En cada fila y columna deben aparecer las cuatro figuras, sin repetir ninguna. Los puntos pequeños (·) son huecos. ¿Qué figura sustituye al signo de interrogación?|As quatro figuras devem aparecer uma única vez em cada linha e em cada coluna. Os pontinhos (·) marcam espaços vazios. Que figura entra no lugar do ponto de interrogação?|どの行にも、どの列にも4種類の記号が1つずつ入ります。小さな点「·」は空きマスです。「？」に入る記号はどれですか？|In jeder Zeile und jeder Spalte kommt jede der vier Formen genau einmal vor. Die kleinen Punkte (·) markieren Lücken. Welche Form ersetzt das Fragezeichen?|Les quatre formes doivent apparaître une fois chacune dans chaque ligne et chaque colonne. Les petits points (·) marquent les cases vides. Quelle forme remplace le point d’interrogation ?|가로줄과 세로줄마다 네 가지 기호가 하나씩 들어가요. 작은 점(·)은 빈칸이에요. 물음표에 들어갈 기호는 무엇일까요?|Keempat simbol harus muncul tepat satu kali di setiap baris dan kolom. Titik kecil (·) menandai petak kosong. Simbol apa yang menggantikan tanda tanya?',
          grid(rows.slice(shift).concat(rows.slice(0,shift))),a,[b,c,d],
          'Fill the dots first. Each completes a line with three known shapes.|先看两个小点。一个所在的行只缺一种图案，另一个所在的列也只缺一种。填完再看问号。|先看兩個小點。一個所在的橫排只缺一種圖案，另一個所在的直行也只缺一種。填完再看問號。|Empieza por los huecos marcados con ·. Busca en qué fila o columna ya conoces las otras tres figuras.|Comece pelos espaços marcados com ·. Para cada um deles, procure a linha ou coluna em que já aparecem três figuras.|小さな点「·」のマスから埋めましょう。縦か横に3種類そろっていれば、残る記号は1つです。|Fülle die Lücken mit dem kleinen Punkt (·) zuerst. Suche jeweils die Zeile oder Spalte, in der drei Formen schon feststehen.|Commence par les cases marquées d’un petit point (·). Pour chacune, cherche la ligne ou la colonne où tu connais déjà les trois autres formes.|작은 점(·)이 있는 칸부터 채워 보세요. 가로나 세로에 세 가지 기호가 있으면 나머지 하나가 그 칸에 들어가요.|Isi petak bertanda titik kecil (·) lebih dulu. Jika baris atau kolomnya sudah berisi tiga simbol berbeda, isikan simbol yang belum ada.',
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
          'Rotate the keypad clockwise by the angle shown. Digits stay upright. Read the new top row from left to right.|把数字键盘按图中的角度顺时针旋转，数字本身保持正立。转完后，最上排从左到右是哪三个数字？|將數字鍵盤依圖中的角度順時針旋轉，數字本身保持正立。轉完後，最上排由左到右是哪三個數字？|Gira el teclado en el sentido de las agujas del reloj tantos grados como se indica. Los dígitos siguen derechos. ¿Cuáles quedan en la fila de arriba, de izquierda a derecha?|Gire o teclado no sentido horário pelo ângulo indicado. Os algarismos continuam na posição de leitura. Quais ficam na linha de cima, da esquerda para a direita?|数字の向きは変えず、キーの配置を表示の角度だけ時計回りに回します。回した後、一番上の段を左から読むとどの並びになりますか？|Drehe das Tastenfeld im Uhrzeigersinn um den angegebenen Winkel. Die Ziffern bleiben aufrecht. Welche drei Ziffern stehen danach oben, von links nach rechts gelesen?|Fais pivoter le clavier de l’angle indiqué, dans le sens des aiguilles d’une montre. Les chiffres restent à l’endroit. Quels sont les trois chiffres du haut, de gauche à droite ?|숫자 자체는 똑바로 둔 채 자판을 표시된 각도만큼 시계 방향으로 돌려요. 돌린 뒤 맨 윗줄을 왼쪽부터 읽으면 어떤 순서일까요?|Putar susunan tombol searah jarum jam sesuai sudut yang tertera. Angka tetap tegak. Bagaimana urutan angka di baris paling atas setelah diputar, dari kiri ke kanan?',
          grid(rows)+'\n'+(turn*90)+'°',code,sides,
          'Each quarter turn moves the left column to the top, bottom first.|每顺时针转 90°，最左边那一列就变成最上排，原来最下面的数字排在最左边。|每順時針轉 90°，最左邊那一直行就變成最上排，原來最下面的數字會排在最左邊。|Con cada giro de 90°, la columna izquierda se convierte en la fila superior. La cifra de abajo queda a la izquierda.|A cada giro de 90°, a coluna da esquerda passa para cima. O algarismo de baixo fica na ponta esquerda.|時計回りに90°回すたびに、左端の列を下から上に読んだ並びが一番上の段になります。|Nach jeder Vierteldrehung wird die linke Spalte zur obersten Zeile. Die unterste Ziffer steht dann ganz links.|À chaque quart de tour, la colonne de gauche devient la ligne du haut. Le chiffre du bas se retrouve tout à gauche.|시계 방향으로 90도 돌릴 때마다 맨 왼쪽 세로줄을 아래에서 위로 읽은 순서가 새 맨 윗줄이 돼요.|Setiap kali diputar 90° searah jarum jam, kolom paling kiri menjadi baris paling atas. Baca kolom itu dari bawah ke atas.',
          trace.join(' → '));
      }
      case 2: {
        const [u,v,w] = take(Array.from({length:14},(_,i)=>i+1),3);
        const lights = n => [8,4,2,1].map(bit=>n&bit?'●':'○').join('');
        const lines = [u,v,w].map(lights);
        const answer = lights(u^v^w);
        return game('lights',
          'Four lamps start off. Read one row at a time. A ● switches that lamp on or off. A ○ leaves it as it is. Which option shows the final state (● on, ○ off)?|四盏灯起初都不亮。每排操作一次，● 表示切换对应灯的开关，○ 表示不动。最后四盏灯各是什么状态？选项中 ● 亮，○ 灭。|四盞燈一開始都沒亮。每排操作一次，● 表示切換對應的燈，○ 表示不動。最後四盞燈各是什麼狀態？選項中 ● 亮，○ 滅。|Las cuatro luces empiezan apagadas. Lee las filas de arriba abajo. En cada columna, ● cambia el estado de la luz y ○ la deja como está. ¿Cómo quedan al final (● encendida, ○ apagada)?|As quatro luzes começam apagadas. Leia as linhas de cima para baixo. Em cada coluna, ● muda o estado da luz e ○ deixa a luz como está. Como ficam as luzes no fim (● acesa, ○ apagada)?|4つのランプは最初すべて消えています。縦1列がランプ1つに対応します。上から順に、●が出たら点灯と消灯を切り替え、○ならそのままにします。最後の状態はどれですか？ 選択肢では●が点灯、○が消灯です。|Alle vier Lampen sind aus. Gehe die Zeilen von oben nach unten durch. ● schaltet die Lampe in dieser Spalte um, ○ lässt sie unverändert. Wie sieht es am Ende aus (● an, ○ aus)?|Au départ, les quatre lampes sont éteintes. Lis les lignes de haut en bas. Dans chaque colonne, ● change l’état de la lampe et ○ ne fait rien. Quel est l’état final (● allumée, ○ éteinte) ?|전등 네 개가 모두 꺼져 있어요. 세로줄 하나가 전등 하나예요. 위에서부터 ●가 나올 때마다 켜진 전등은 끄고 꺼진 전등은 켜요. ○는 건너뛰세요. 마지막 모습은 어느 것일까요? 보기에서 ●는 켜짐, ○는 꺼짐이에요.|Empat lampu awalnya mati, satu per kolom. Baca dari atas ke bawah. Setiap ● menyalakan lampu yang mati atau mematikan lampu yang menyala. Abaikan ○. Bagaimana keadaan terakhirnya? Dalam jawaban, ● berarti menyala dan ○ berarti mati.',
          lines.join('\n'),answer,[u^v,v^w,w^u].map(lights),
          'Two flips cancel. Count the solid dots in each column. Odd means on.|同一盏灯按两次就回到原来的状态。竖着数每列的 ●，按了奇数次的灯才会亮。|同一盞燈按兩次就會回到原來的狀態。直著數每盞燈對應的 ●，按了奇數次的燈才會亮。|Dos cambios seguidos se anulan. La luz queda encendida si su columna tiene un número impar de ●.|Dois toques na mesma luz se anulam. Conte os ● em cada coluna. Se o total for ímpar, a luz termina acesa.|同じランプを2回切り替えると元に戻ります。●が奇数個ある列だけが最後に点灯します。|Zweimal umschalten bringt eine Lampe in den Ausgangszustand zurück. Sie leuchtet am Ende, wenn ihre Spalte eine ungerade Anzahl von ● enthält.|Deux changements s’annulent. Compte les ● dans chaque colonne. Si leur nombre est impair, la lampe reste allumée à la fin.|같은 전등의 상태를 두 번 바꾸면 원래대로 돌아와요. ●가 홀수 개인 세로줄의 전등만 켜져요.|Dua kali perubahan mengembalikan lampu ke keadaan semula. Lampu hanya menyala jika jumlah ● di kolomnya ganjil.',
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
          'Start at the star. Follow the arrows left to right, one square each. Where do you land?|从 ★ 出发，从左往右读最下排的箭头。每个箭头走一格，最后停在哪个数字上？|從 ★ 出發，由左往右讀最下排的箭頭。每個箭頭走一格，最後停在哪個數字上？|Empieza en la estrella. Sigue las flechas de izquierda a derecha y avanza una casilla por flecha. ¿En qué número terminas?|Comece na estrela. Siga as setas da esquerda para a direita, avançando uma casa por seta. Em que número você termina?|★から出発して、下の矢印を左から順にたどります。矢印1つにつき1マス進むと、最後に着く数字は何ですか？|Starte beim Stern. Folge den Pfeilen von links nach rechts und gehe pro Pfeil ein Feld weiter. Auf welcher Zahl landest du?|Pars de l’étoile. Suis les flèches de gauche à droite et avance d’une case par flèche. Sur quel numéro arrives-tu ?|★에서 출발해 맨 아래 줄의 화살표를 왼쪽부터 하나씩 따라가세요. 화살표 하나에 한 칸씩 움직이면 마지막에 어떤 숫자에 도착할까요?|Mulai dari ★. Ikuti deretan panah di bawah dari kiri ke kanan, satu petak per panah. Di angka berapa kamu berhenti?',
          grid([board.slice(0,3),board.slice(3,6),board.slice(6),moves]),board[pos],trace.slice(1,4),
          'Keep the map still. Check the number after every move.|方格图保持不动，每走一步就记下落脚处的数字。|方格圖保持不動，每走一步就記下踩到的數字。|Mantén el tablero fijo y anota el número al que llegas en cada paso.|Mantenha o tabuleiro na mesma posição. Anote o número em que você chega a cada passo.|盤面の向きは変えずに、1マス進むたびに数字を確認しましょう。|Lass das Spielfeld so liegen und notiere nach jedem Schritt die Zahl auf deinem Feld.|Garde la grille dans le même sens et note le numéro de ta case après chaque déplacement.|판은 돌리지 말고 한 칸 움직일 때마다 도착한 칸의 숫자를 확인해 보세요.|Jangan putar papan. Perhatikan angka di petak tempatmu berhenti setelah setiap langkah.',
          '★ → '+trace.join(' → '));
      }
      case 4: {
        const order = [a,b,c,d,e];
        const pairs = order.slice(1).map((x,i)=>order[i]+' → '+x);
        const clues = take(pairs,4,cycle*5+1);
        // Avoid showing the whole finishing order from top to bottom.
        if(clues.every((line,i)=>line===pairs[i])) clues.reverse();
        return game('race',
          'Five racers, no ties. The symbol before each arrow finished earlier than the one after it. Who took third place?|五名选手先后冲过终点。每行中，箭头左边的选手比右边的先到。谁是第三名？|五位選手先後抵達終點。每一排中，箭頭左邊的選手比右邊的先到。誰是第三名？|Cinco corredores llegan a la meta sin empates. En cada fila, el de la izquierda llegó antes que el de la derecha. ¿Quién llegó en tercer lugar?|Cinco corredores terminam a corrida sem empates. Em cada linha, o corredor da esquerda chegou antes do da direita. Quem ficou em terceiro lugar?|5人で競走し、同着はありませんでした。各行で、矢印の左の選手が右の選手より先にゴールしました。3位は誰ですか？|Fünf Läufer kommen nacheinander ins Ziel. In jeder Zeile war der Läufer links vor dem Läufer rechts im Ziel. Wer hat Platz drei belegt?|Cinq coureurs ont fini la course sans ex æquo. Sur chaque ligne, le coureur à gauche de la flèche est arrivé avant celui de droite. Qui est arrivé troisième ?|선수 다섯 명이 달리기 시합에서 서로 다른 순위로 들어왔어요. 각 줄에서 화살표 왼쪽 선수가 오른쪽 선수보다 먼저 들어왔어요. 3등은 누구일까요?|Lima pelari mencapai garis finis pada waktu yang berbeda. Di setiap baris, pelari di kiri tanda panah finis lebih dulu daripada pelari di kanan. Siapa yang finis ketiga?',
          clues.join('\n'),c,mod(cycle,2)?[a,b,d]:[b,d,e],
          'Link matching symbols into one chain. The middle racer has two ahead and two behind.|把相同的图案接起来，排出五人的先后顺序。正中间的就是第三名。|把相同的圖案接起來，排出五人的先後順序。正中間的就是第三名。|Enlaza las pistas por los símbolos que se repiten. El tercer corredor tiene dos delante y dos detrás.|Junte as pistas ligando os símbolos iguais. O terceiro colocado tem dois corredores à frente e dois atrás.|同じ記号をつないで、ゴールした順に並べましょう。前にも後ろにも2人ずついるのが3位です。|Verbinde die Hinweise über die gleichen Symbole zu einer Reihe. Auf Platz drei hast du zwei Läufer vor dir und zwei hinter dir.|Reconstitue l’ordre d’arrivée en reliant les symboles identiques. Le troisième a deux coureurs devant lui et deux derrière.|같은 기호끼리 이어서 도착한 순서대로 늘어놓으세요. 앞뒤에 두 명씩 있는 선수가 3등이에요.|Hubungkan simbol yang sama untuk menyusun urutan finis. Pelari ketiga didahului dua orang dan diikuti dua orang.',
          order.join(' → '));
      }
      case 5: {
        const view1 = take([a,b,c],3,cycle);
        const view2 = take([d,a,b],3,cycle*5+1);
        return game('cube',
          'Each face of a cube has a different symbol. The first two rows show the faces meeting at two different corners, in no particular order. Which face is opposite the symbol on the last line?|正方体的六个面各有不同的图案。前两排分别对应两个不同的顶点，每排列出在该顶点相交的三个面。最后一排的图案和哪个图案正好相对？|正方體的六個面各有不同的圖案。前兩排分別對應兩個不同的頂點，每排列出在該頂點相交的三個面。最後一排的圖案和哪個圖案正好相對？|Cada cara del cubo tiene un símbolo distinto. Cada trío muestra, sin orden fijo, las caras que se juntan en un vértice. ¿Qué símbolo está en la cara opuesta a la indicada en la última línea?|Cada face do cubo tem um símbolo diferente. Cada trio mostra, em qualquer ordem, as faces que se encontram num vértice. Qual símbolo fica na face oposta à indicada na última linha?|立方体の6つの面には別々の記号があります。上の2行は、それぞれ1つの頂点に集まる3面を順不同で示しています。最下段の記号の向かい側にあるのはどれですか？|Jede Würfelfläche trägt ein anderes Symbol. Jede Gruppe zeigt in beliebiger Reihenfolge die drei Flächen an einer Ecke. Welches Symbol liegt dem in der letzten Zeile gegenüber?|Chaque face du cube porte un symbole différent. Chaque trio montre, sans ordre précis, les trois faces d’un même sommet. Quel symbole est à l’opposé de celui de la dernière ligne ?|정육면체의 여섯 면에 서로 다른 기호가 하나씩 있어요. 위 두 줄은 각각 한 꼭짓점에서 만나는 세 면을 순서 없이 보여 줘요. 맨 아래 기호가 있는 면과 마주 보는 면의 기호는 무엇일까요?|Setiap sisi kubus memiliki simbol berbeda. Dua baris teratas masing-masing menunjukkan tiga sisi yang bertemu di satu titik sudut, tanpa urutan tertentu. Simbol apa yang berhadapan dengan simbol di baris terakhir?',
          grid([view1,view2])+'\n'+c+' ↔ ?',d,[a,b,e],
          'The two common faces share an edge. The remaining faces cap opposite ends of that edge.|两排共有的两个面相交成一条棱。剩下的两个面分别在这条棱的两端，正好相对。|兩排共有的兩個面相交成一條邊。剩下的兩個面分別在這條邊的兩端，正好相對。|Las dos caras que se repiten comparten una arista. Las otras dos quedan en extremos opuestos de esa arista, así que están una frente a la otra.|As duas faces que se repetem têm uma aresta em comum. Cada uma das outras duas fica numa ponta dessa aresta, em lados opostos do cubo.|2行に共通する2面は、同じ辺で接しています。その辺の両端にある残りの2面が向かい合います。|Die beiden Flächen, die in beiden Gruppen vorkommen, teilen sich eine Kante. Die anderen beiden liegen an den entgegengesetzten Enden dieser Kante und damit einander gegenüber.|Les deux faces communes aux deux trios partagent une arête. Les deux autres sont aux extrémités de cette arête, donc à l’opposé l’une de l’autre.|두 줄에 공통으로 나오는 두 면은 한 모서리에서 만나요. 그 모서리의 양 끝에 있는 나머지 두 면이 서로 마주 봐요.|Dua sisi yang muncul di kedua baris bertemu pada satu rusuk. Dua sisi lainnya berada di kedua ujung rusuk itu dan saling berhadapan.',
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
          'The lock rearranges the digits. Use the same order of positions shown on the first line to rearrange the digits on the second line. What code do you get?|密码锁每次都按固定顺序重排四个数字。看第一行的例子，第二行重排后是什么？|密碼鎖每次都依固定順序重排四個數字。看第一排的例子，第二排重排後會變成什麼？|El candado siempre cambia el orden de las cifras de la misma manera. Fíjate en la primera fila. ¿Qué código debe aparecer en lugar del signo de interrogación?|Um cadeado sempre muda a ordem dos algarismos da mesma forma. Siga o exemplo da primeira linha. Que código substitui o ponto de interrogação?|この鍵は、4桁の数字をいつも同じルールで並べ替えます。上の例と同じように下の数字を並べ替えると、どうなりますか？|Das Zahlenschloss ordnet die Ziffern immer nach derselben Regel neu. Die erste Zeile zeigt, wie es geht. Welcher Code ersetzt das Fragezeichen?|Le cadenas change toujours l’ordre des chiffres de la même façon. Observe la première ligne. Quel code remplace le point d’interrogation ?|이 자물쇠는 네 자리 숫자의 순서를 항상 같은 규칙으로 바꿔요. 첫째 줄의 예처럼 둘째 줄의 숫자를 바꾸면 어떻게 될까요?|Kunci ini selalu mengubah urutan empat angka dengan pola yang sama. Jika kamu mengikuti contoh di baris pertama, apa hasilnya untuk baris kedua?',
          first.join('')+'→'+apply(first)+'\n'+second.join('')+'→?',answer,wrong,
          'Label the input positions 1 to 4. Read the second input in the order below.|把箭头左边的四个位置从左到右编号为 1 到 4。先找出第一行取数的顺序，再用在第二行。|把箭頭左邊的四個位置由左到右編為 1 到 4 號。先找出第一排讀取數字的順序，第二排也照這個順序讀。|Numera las posiciones del 1 al 4 de izquierda a derecha. Fíjate en el nuevo orden de la primera fila y aplícalo a la segunda.|Numere as posições de 1 a 4, da esquerda para a direita. Descubra a nova ordem na primeira linha e aplique essa ordem à segunda.|上の行で、左から何番目の数字がどこに移ったかを調べます。下の行も同じ順で読みましょう。|Nummeriere die Stellen von links nach rechts mit 1 bis 4. Ermittle die neue Reihenfolge in der ersten Zeile und wende sie auf die zweite an.|Numérote les positions de 1 à 4, de gauche à droite. Repère le nouvel ordre sur la première ligne et applique-le à la deuxième.|첫째 줄에서 왼쪽부터 몇 번째 숫자가 어디로 옮겨 갔는지 확인하세요. 둘째 줄도 같은 순서로 읽으면 돼요.|Nomori posisi dari 1 sampai 4, mulai dari kiri. Lihat urutan baru posisi itu di baris pertama. Baca angka di baris kedua sesuai urutan tersebut.',
          apply(indices.map(i=>i+1)).split('').join(' · ')+'  →  '+answer);
      }
      default: {
        const [x,y,z] = take(Array.from({length:15},(_,i)=>i+2),3);
        const total = 2*(x+y+z);
        return game('scales',
          'The first three lines give the weights of pairs of treasures. How much does the treasure next to the question mark weigh on its own?|三件宝物每次拿两件一起称。最后一行的宝物单独称，重量是多少？|三件寶物每次拿兩件一起秤。最後一排的寶物單獨秤，重量是多少？|Pesas tres tesoros de dos en dos. ¿Cuánto pesa solo el tesoro de la última fila?|Três tesouros são pesados de dois em dois. Quanto pesa o tesouro da última linha sozinho?|3つの宝物を2つずつ組み合わせて重さを量りました。一番下の記号が表す宝物1つの重さはいくつですか？|Drei Schätze werden paarweise gewogen. Wie viel wiegt der Schatz aus der letzten Zeile allein?|On pèse trois trésors deux par deux. Combien pèse le trésor de la dernière ligne à lui seul ?|보물 세 개를 두 개씩 짝지어 무게를 쟀어요. 맨 아래 기호가 가리키는 보물 하나의 무게는 얼마일까요?|Tiga benda ditimbang secara berpasangan. Berapa berat benda yang ditunjukkan oleh simbol di baris terakhir jika ditimbang sendiri?',
          a+'+'+b+' = '+(x+y)+'\n'+b+'+'+c+' = '+(y+z)+'\n'+a+'+'+c+' = '+(x+z)+'\n'+b+' = ?',y,[x,z,x+y+z],
          'Each treasure is counted twice. Halve the sum, then remove the other pair.|把三次称出的重量相加，每件都算了两次。先除以 2，再减去另外两件的总重量。|把三次秤出的重量相加，每件都算了兩次。先除以 2，再扣掉另外兩件的總重量。|Al sumar las tres pesadas, cada tesoro cuenta dos veces. Divide la suma entre dos y resta el peso de los otros dos tesoros juntos.|Ao somar as três pesagens, você conta cada tesouro duas vezes. Divida a soma por dois e subtraia o peso dos outros dois juntos.|3回分を足すと、どの宝物も2回ずつ数えたことになります。合計を半分にして、残り2つの重さを引きましょう。|In der Summe aller drei Gewichte steckt jeder Schatz zweimal. Halbiere die Summe und ziehe das gemeinsame Gewicht der beiden anderen Schätze ab.|En additionnant les trois pesées, tu comptes chaque trésor deux fois. Divise la somme par deux, puis retire le poids des deux autres trésors réunis.|세 값을 더하면 각 보물의 무게가 두 번씩 더해져요. 합계를 2로 나눈 다음 나머지 두 보물을 함께 잰 값을 빼세요.|Jumlahkan ketiga hasil penimbangan. Tiap benda terhitung dua kali. Bagi totalnya dengan dua, lalu kurangi dengan berat gabungan dua benda lainnya.',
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
        'You just overtook the runner in position @0. There are now @1 runners behind you. How many people are in the race, including you?~You took position @0. The runner you passed is already among the @1 behind you.',
        '一场没有并列名次的赛跑中，你刚超过第 @0 名。现在你身后有 @1 人。这场比赛一共有多少名选手？~你现在是第 @0 名。刚被你超过的那位已经算在身后的 @1 人里了。',
        '一場沒有並列名次的賽跑中，你剛超過第 @0 名。現在有 @1 人在你後面。這場比賽一共有幾位選手？~你現在是第 @0 名。剛被你超過的那一位已經算在後面的 @1 人裡了。',
        'Adelantas a quien ocupaba el puesto @0. Ahora hay @1 corredores detrás de ti. ¿Cuántas personas compiten en total, incluyéndote?~Ahora ocupas el puesto @0. La persona a la que adelantaste ya está entre los @1 corredores que van detrás de ti.',
        'Você ultrapassa a pessoa que ocupava a posição @0. Agora há @1 corredores atrás de você. Quantas pessoas estão na corrida, contando com você?~A posição @0 passa a ser sua. A pessoa que você ultrapassou já está entre os @1 corredores atrás de você.',
        'レースで@0位の選手を追い抜いたところ、あなたの後ろには@1人います。あなたを含め、走っているのは全部で何人ですか？~今のあなたは@0位です。追い抜いた選手も後ろの@1人に含まれます。',
        'Du überholst die Person auf Platz @0. Jetzt laufen @1 Personen hinter dir. Wie viele nehmen an dem Lauf teil, dich mitgezählt?~Du bist jetzt auf Platz @0. Die überholte Person gehört bereits zu den @1 Personen hinter dir.',
        'Tu dépasses la personne en @0e position. Il y a maintenant @1 coureurs derrière toi. Combien y a-t-il de coureurs en tout, toi compris ?~Tu es maintenant en @0e position. La personne que tu viens de dépasser fait déjà partie des @1 coureurs derrière toi.',
        '경주에서 @0등으로 달리던 선수를 막 추월했어요. 지금 내 뒤에 @1명이 있다면 나를 포함해 달리는 선수는 모두 몇 명일까요?~이제 내가 @0등이에요. 방금 추월한 선수도 내 뒤에 있는 @1명에 포함돼요.',
        'Kamu baru saja menyalip pelari di posisi ke-@0. Sekarang ada @1 pelari di belakangmu. Berapa jumlah seluruh pelari, termasuk kamu?~Sekarang kamu di posisi ke-@0. Pelari yang kamu salip sudah termasuk dalam @1 orang di belakangmu.'
      ]);
    }
    if (kind===1) {
      const n=4+u, gap=2+v%4, span=(n-1)*gap, m=n+3+Math.floor(v/4), s=(m-1)*gap;
      return story('beacon',[n,span,m],'1 → '+n+'   '+span+' s\n1 → '+m+'   ? s',s,
        [m*gap,s-gap,span],span+' ÷ ('+n+' − 1) = '+gap+'\n('+m+' − 1) × '+gap+' = '+s,[
        'A beacon flashes at fixed intervals. From flash 1 to flash @0 takes @1 seconds. How many seconds from flash 1 to flash @2?~Start the clock at the first flash. There is one fewer gap than flashes.',
        '灯塔每隔一段固定的时间闪一次光。从第 1 次闪光到第 @0 次，过了 @1 秒。从第 1 次到第 @2 次，一共要几秒？~第一次闪光时才开始计时。闪光之间的间隔数比闪光次数少一。',
        '燈塔每隔一段固定的時間閃一次光。從第 1 次閃光到第 @0 次，過了 @1 秒。從第 1 次到第 @2 次，一共要幾秒？~第一次閃光時才開始計時。兩次閃光之間才算一段，所以間隔數比閃光次數少一。',
        'Un faro destella a intervalos regulares. Desde el primer destello hasta el número @0 pasan @1 segundos. ¿Cuántos segundos pasan desde el primero hasta el número @2?~El reloj empieza a contar con el primer destello. Siempre hay un intervalo menos que destellos.',
        'Um farol pisca em intervalos iguais. Da primeira piscada até a de número @0 passam @1 segundos. Quantos segundos se passam da primeira até a de número @2?~O relógio começa a contar na primeira piscada. O número de intervalos é sempre um a menos que o de piscadas.',
        '灯台の光が一定の間隔で点滅します。1回目に光ってから@0回目に光るまでに@1秒かかりました。1回目から@2回目までは何秒ですか？~1回目に光った瞬間がスタートです。光と光の間隔の数は、光った回数より1つ少なくなります。',
        'Ein Leuchtturm blinkt in gleichmäßigen Abständen. Vom ersten Lichtsignal bis zum Signal Nummer @0 vergehen @1 Sekunden. Wie viele Sekunden vergehen vom ersten bis zum Signal Nummer @2?~Die Zeitmessung beginnt mit dem ersten Signal. Es gibt einen Zeitabstand weniger als Signale.',
        'Un phare émet des éclats à intervalles réguliers. Il s’écoule @1 secondes entre le premier éclat et le @0e. Combien de secondes s’écoulent entre le premier et le @2e ?~Le chronomètre démarre au premier éclat. Il y a toujours un intervalle de moins que d’éclats.',
        '등대 불빛이 일정한 간격으로 깜빡여요. 첫 번째부터 @0번째까지 @1초가 걸렸어요. 첫 번째부터 @2번째까지는 몇 초가 걸릴까요?~처음 불이 들어온 순간부터 시간을 재요. 불빛 사이의 간격은 불이 들어온 횟수보다 하나 적어요.',
        'Lampu mercusuar berkedip secara teratur. Dari kedipan pertama hingga kedipan ke-@0 berlalu @1 detik. Berapa detik dari kedipan pertama hingga kedipan ke-@2?~Waktu dihitung sejak kedipan pertama. Jumlah jeda antarkedipan sama dengan jumlah kedipan dikurangi satu.'
      ]);
    }
    if (kind===2) {
      const red=4+u,blue=4+v,x=3+blue;
      return story('blind',[red,blue],'🔴  '+red+'\n🔵  '+blue,x,
        [3,blue+2,red+blue],blue+' + 3 = '+x,[
        'A bag contains @0 red gems and @1 blue gems. You draw one at a time without looking or putting any back. What is the minimum number of draws needed to guarantee at least three red gems?~Imagine the worst luck. Every blue gem could come out before the first red.',
        '袋里只有 @0 颗红宝石和 @1 颗蓝宝石。闭眼一次摸一颗，摸完不放回。至少摸几颗，才能保证摸到三颗红宝石？~就算先把蓝宝石全摸完，再摸三颗也一定都是红的。',
        '袋裡只有 @0 顆紅寶石和 @1 顆藍寶石。閉著眼睛一次拿一顆，拿出來就不放回去。至少拿幾顆，才能保證拿到三顆紅寶石？~就算先把藍寶石全拿完，再拿三顆也一定都是紅的。',
        'Una bolsa contiene solo @0 gemas rojas y @1 azules. Las sacas de una en una, sin mirar ni devolverlas. ¿Cuántas debes sacar como mínimo para asegurarte de tener al menos tres rojas?~En el peor caso, sacas todas las azules antes de la primera roja.',
        'Um saco contém apenas @0 pedras vermelhas e @1 azuis. Você tira uma por vez, sem olhar nem devolver. Quantas precisa tirar, no mínimo, para garantir pelo menos três vermelhas?~No pior caso, todas as pedras azuis saem antes da primeira vermelha.',
        '袋の中には赤い石が@0個、青い石が@1個だけ入っています。中を見ずに1個ずつ取り出し、戻しません。赤い石を必ず3個以上取るには、最低何個取り出せばよいですか？~青い石がすべて先に出る場合を考えます。その後に赤い石を3個取れば確実です。',
        'Im Beutel liegen nur @0 rote und @1 blaue Steine. Du ziehst blind einen Stein nach dem anderen und legst keinen zurück. Wie viele musst du mindestens ziehen, um sicher drei rote zu haben?~Im ungünstigsten Fall ziehst du zuerst alle blauen Steine.',
        'Un sac ne contient que @0 pierres rouges et @1 bleues. Tu les tires une à une, sans regarder et sans les remettre dans le sac. Combien dois-tu en tirer au minimum pour être sûr d’avoir au moins trois rouges ?~Dans le pire des cas, tu tires toutes les pierres bleues avant la première rouge.',
        '주머니에 빨간 보석 @0개와 파란 보석 @1개만 있어요. 안을 보지 않고 하나씩 뽑고, 뽑은 보석은 다시 넣지 않아요. 빨간 보석을 적어도 3개 얻으려면 최소 몇 개를 뽑아야 확실할까요?~파란 보석이 먼저 다 나올 수도 있어요. 그다음에 3개를 더 뽑으면 빨간 보석 3개가 꼭 나와요.',
        'Kantong hanya berisi @0 permata merah dan @1 permata biru. Kamu mengambilnya satu per satu tanpa melihat dan tanpa mengembalikannya. Paling sedikit berapa permata yang harus kamu ambil agar pasti mendapat tiga permata merah?~Bisa saja semua permata biru terambil lebih dulu. Setelah itu, tiga permata berikutnya pasti merah.'
      ]);
    }
    if (kind===3) {
      const a=81+u,b=101+v,x=100-a,y=b-99,s=2*x+3*y;
      return story('tickets',[a,b],'🎟  '+a+' … '+b,s,[3*(b-a+1),s-2,s-3],
        '(100 − '+a+') × 2 + ('+b+' − 99) × 3\n= '+x+' × 2 + '+y+' × 3 = '+s,[
        'Tickets are numbered from @0 through @1, including both ends. Each number is printed once, with no leading zeros. How many digits are printed in total?~Split at 100. Count both end tickets, two digits each below 100 and three from 100 on.',
        '票号从 @0 连续印到 @1，每个号码印一次，前面不补零。把每一位数字都算上，一共印了多少位？~两个端点都算在内。到 99 为止每张票印两位，从 100 起每张印三位。',
        '票號從 @0 連續印到 @1，每個號碼印一次，前面不補零。把每一位數字都算進去，一共印了幾位？~頭尾兩張都要算。到 99 為止每張票印兩位，從 100 起每張印三位。',
        'Imprimes una entrada por cada número del @0 al @1, ambos incluidos, sin ceros a la izquierda. ¿Cuántas cifras imprimes en total?~Cuenta también la primera y la última entrada. Hasta el 99 hay dos cifras por entrada y a partir del 100 hay tres.',
        'Os ingressos são numerados de @0 a @1. Cada número aparece uma vez, sem zeros à esquerda. Quantos algarismos são impressos ao todo?~Inclua o primeiro e o último ingresso. Até 99 são dois algarismos por ingresso. A partir de 100 são três.',
        '整理券に@0番から@1番までの番号を、抜けなく1回ずつ印刷します。先頭に0はつけません。印刷する数字は合わせて何文字ですか？~最初と最後の番号も含めます。99番までは1枚に2文字、100番からは3文字です。',
        'Die Lose werden lückenlos von @0 bis einschließlich @1 nummeriert. Jede Nummer erscheint einmal, ohne führende Nullen. Wie viele Ziffern werden insgesamt gedruckt?~Zähle das erste und das letzte Los mit. Bis 99 sind es je zwei Ziffern, ab 100 je drei.',
        'Les billets sont numérotés de @0 à @1 inclus. Chaque numéro est imprimé une fois, sans zéro devant. Combien de chiffres faut-il imprimer en tout ?~Compte aussi le premier et le dernier billet. Il y a deux chiffres par billet jusqu’à 99 et trois à partir de 100.',
        '표에 @0번부터 @1번까지 번호를 빠짐없이 한 번씩 찍어요. 번호 앞에 0은 붙이지 않아요. 숫자는 모두 몇 자를 찍어야 할까요?~처음과 끝 번호도 포함해요. 99번까지는 한 장에 두 자, 100번부터는 한 장에 세 자예요.',
        'Tiap nomor dari @0 sampai @1 dicetak satu kali pada tiket, tanpa nol di depan. Berapa jumlah seluruh digit yang dicetak?~Sertakan nomor pertama dan terakhir. Setiap tiket hingga nomor 99 memuat dua digit. Mulai nomor 100, tiap tiket memuat tiga digit.'
      ]);
    }
    if (kind===4) {
      const layers=2+u,cuts=2+v,total=layers*cuts;
      return story('ribbon',[layers,cuts],'≡  '+layers+'     ✂  '+cuts,total+1,
        [total,layers*(cuts+1),cuts+1],layers+' × '+cuts+' + 1 = '+(total+1),[
        'A single ribbon is folded into @0 equal layers. You cut through them all at @1 distinct spots, away from folds and ends. How many pieces?~Unfold it in your head. Each snip cuts @0 places on the long ribbon, which began as one piece.',
        '把一条丝带来回折成 @0 层，对齐后在 @1 个不同位置横着剪断。每刀都剪透所有层，避开两端和折痕。展开后共有几段？~每剪一刀，展开后就有 @0 个切口。一条丝带剪开后，段数比切口数多一。',
        '將一條緞帶來回摺成 @0 層，對齊後在 @1 個不同的位置橫著剪斷。每一刀都剪透所有層，避開兩端和摺痕。攤開後共有幾段？~每剪一刀，攤開後就有 @0 個切口。原本只有一條緞帶，所以段數比切口數多一。',
        'Doblas una cinta en @0 capas bien alineadas. Haces @1 cortes en puntos distintos, de lado a lado y a través de todas las capas, sin tocar pliegues ni extremos. ¿Cuántos trozos obtienes?~Cada tijeretazo hace @0 cortes en la cinta extendida. Al empezar ya tenías un trozo.',
        'Você dobra uma fita em @0 camadas alinhadas. Faz @1 cortes de lado a lado em pontos diferentes, atravessando todas as camadas sem atingir as dobras nem as pontas. Em quantos pedaços a fita se divide?~Imagine a fita esticada. Cada tesourada equivale a @0 cortes. Antes de cortar, você já tinha um pedaço.',
        '1本のリボンを折って、同じ長さの部分を@0枚重ねます。端と折り目を避け、異なる@1か所で重なった部分をまとめて横切るように切ります。広げると何本に分かれていますか？~1回切るたびに、広げたリボンの@0か所が切れます。切れ目の数に1を足すと本数になります。',
        'Du faltest ein Band so, dass @0 Lagen genau übereinanderliegen. An @1 verschiedenen Stellen schneidest du quer durch alle Lagen, ohne die Enden oder Faltkanten zu treffen. Wie viele Stücke entstehen?~Am aufgefalteten Band entspricht jeder Schnitt @0 Schnittstellen. Angefangen hast du mit einem Stück.',
        'Tu plies un ruban en @0 épaisseurs alignées. À @1 endroits distincts, tu coupes en travers toutes les épaisseurs sans toucher aux plis ni aux extrémités. Combien de morceaux obtiens-tu ?~Imagine le ruban déplié. Chaque coup de ciseaux laisse @0 coupures. Au départ, tu avais déjà un morceau.',
        '리본 한 줄을 @0겹으로 접어 각 겹의 길이를 같게 했어요. 양 끝과 접힌 곳을 피해 서로 다른 @1곳에서 모든 겹을 한꺼번에 가로로 잘랐어요. 펼치면 몇 조각일까요?~가위질 한 번에 원래 리본의 @0곳이 잘려요. 잘린 곳의 수에 1을 더하면 조각 수가 돼요.',
        'Sehelai pita dilipat menjadi @0 lapis yang sama panjang. Semua lapisan digunting melintang sekaligus di @1 tempat berbeda, tanpa mengenai ujung atau lipatan. Berapa potong pita yang dihasilkan?~Bayangkan pita terbentang. Setiap guntingan memotong pita di @0 tempat. Tambahkan satu pada jumlah titik potong untuk mendapat jumlah potongan pita.'
      ]);
    }
    if (kind===5) {
      const n=3+u,m=n+3+v%5,t=4+Math.floor(v/5)+u%3;
      return story('origami',[n,m,t],'🤖  '+n+'  →  '+t+' min\n🤖  '+m+'  →  ? min',t,
        [t*2,m,t+1],n+' ÷ '+n+' = '+m+' ÷ '+m+' = 1\n1 × '+t+' = '+t,[
        '@0 identical robots fold @0 paper swans in @2 minutes. Each robot folds one swan and they all start together. How many minutes would @1 robots need for @1 swans under the same conditions?~Give each robot one swan. Adding more robots and swans together leaves each robot the same job.',
        '@0 台相同的机器人同时开工，各折一只纸天鹅，花了 @2 分钟。换成 @1 台同时开工，共折 @1 只，要几分钟？~每台还是只折一只。机器人多了，纸天鹅的数量也跟着增加，每台的工作量没变。',
        '@0 台相同的機器人同時動手，各摺一隻紙天鵝，花了 @2 分鐘。換成 @1 台同時動手，共摺 @1 隻，要幾分鐘？~每台還是只摺一隻。機器人多了，紙天鵝的數量也跟著增加，每台的工作量沒變。',
        '@0 robots idénticos trabajan a la vez y hacen @0 cisnes de papel en @2 minutos, uno por robot. En las mismas condiciones, ¿cuántos minutos tardan @1 robots en hacer @1 cisnes?~Cada robot sigue haciendo un solo cisne. Ninguno tiene que esperar a otro.',
        '@0 robôs idênticos trabalham ao mesmo tempo e fazem @0 cisnes de papel em @2 minutos, um por robô. Nas mesmas condições, quantos minutos @1 robôs levam para fazer @1 cisnes?~Cada robô continua fazendo um único cisne. Nenhum deles precisa esperar pelo outro.',
        '同じ速さで動くロボット@0台が、同時に折り始めて@2分で紙の白鳥を1羽ずつ作ります。@1台で同時に1羽ずつ、合計@1羽作るには何分かかりますか？~台数が増えても、1台が折る白鳥は1羽のままです。',
        '@0 baugleiche Roboter falten gleichzeitig je einen Papierschwan in @2 Minuten. Wie viele Minuten brauchen @1 Roboter für @1 Schwäne, wenn alle parallel und gleich schnell arbeiten?~Jeder Roboter faltet weiterhin nur einen Schwan. Keiner muss auf die anderen warten.',
        '@0 robots identiques travaillent en même temps. Chacun plie un cygne en papier en @2 minutes. Combien de minutes faut-il à @1 robots pour plier @1 cygnes dans les mêmes conditions ?~Chaque robot ne plie toujours qu’un seul cygne. Aucun n’a besoin d’attendre les autres.',
        '같은 속도로 일하는 로봇 @0대가 동시에 시작해 종이 백조를 한 마리씩 접는 데 @2분이 걸려요. @1대가 동시에 한 마리씩 총 @1마리를 접으려면 몇 분이 걸릴까요?~로봇 수가 늘어도 한 대가 접을 백조는 한 마리예요.',
        'Ada @0 robot dengan kecepatan yang sama. Dalam @2 menit, setiap robot melipat satu angsa kertas. Jika @1 robot mulai bersamaan dan masing-masing membuat satu angsa, berapa menit yang diperlukan untuk menyelesaikan @1 angsa?~Meski jumlah robot bertambah, tiap robot tetap hanya melipat satu angsa.'
      ]);
    }
    if (kind===6) {
      const younger=5+u,gap=2+v,older=younger+gap,result=older+gap;
      return story('birthdays',[younger,older],'🎂  '+younger+' → '+older+'\n🎂  '+older+' → ?',result,
        [older,older*2,younger+older],older+' − '+younger+' = '+gap+'\n'+older+' + '+gap+' = '+result,[
        'Two sisters have birthdays on the same day each year. Today they turn @0 and @1. How old will the older sister be when the younger one turns @1?~Both sisters age by the same number of years. Add the age gap to the older sister’s age today.',
        '姐妹俩的生日都在今天。妹妹刚满 @0 岁，姐姐刚满 @1 岁。妹妹满 @1 岁那天，姐姐几岁？~姐妹俩相差的岁数不会变。先算出年龄差，再加到妹妹将来的年龄上。',
        '姊妹倆的生日都在今天。妹妹剛滿 @0 歲，姊姊剛滿 @1 歲。妹妹滿 @1 歲那天，姊姊幾歲？~姊妹倆的年齡差不會變。先算出相差幾歲，再加到妹妹將來的年齡上。',
        'Dos hermanas cumplen años hoy. La menor cumple @0 años y la mayor, @1. ¿Cuántos años tendrá la mayor cuando la menor cumpla @1?~La diferencia de edad no cambia. Suma esa diferencia a la edad futura de la menor.',
        'Duas irmãs fazem aniversário hoje. A mais nova faz @0 anos e a mais velha, @1. Quando a mais nova completar @1 anos, quantos anos terá a mais velha?~A diferença de idade não muda. Some essa diferença à idade que a mais nova terá naquele dia.',
        '誕生日が同じ姉妹が、今日それぞれ@0歳と@1歳になりました。妹が@1歳になる日に、姉は何歳になりますか？~姉妹の年の差は変わりません。妹の誕生日が来るたびに、姉も1歳年を取ります。',
        'Zwei Schwestern haben heute Geburtstag. Die jüngere wird @0 Jahre alt, die ältere @1. Wie alt ist die ältere Schwester, wenn die jüngere @1 wird?~Der Altersunterschied bleibt gleich. Addiere ihn zum künftigen Alter der jüngeren Schwester.',
        'Deux sœurs fêtent leur anniversaire aujourd’hui. La plus jeune a @0 ans et l’aînée en a @1. Quel âge aura l’aînée quand la plus jeune aura @1 ans ?~Leur écart d’âge ne change pas. Ajoute cet écart à l’âge qu’aura la plus jeune ce jour-là.',
        '생일이 같은 자매가 있어요. 오늘 동생은 만 @0세, 언니는 만 @1세가 됐어요. 동생이 만 @1세가 되는 날 언니는 만 몇 세가 될까요?~두 사람의 나이 차이는 변하지 않아요. 동생이 생일을 맞을 때마다 언니도 한 살 더 먹어요.',
        'Kakak dan adik berulang tahun pada tanggal yang sama. Hari ini adik genap berusia @0 tahun dan kakak @1 tahun. Saat adik genap berusia @1 tahun, berapa usia kakak?~Selisih usia mereka tetap. Setiap kali adik berulang tahun, usia kakak juga bertambah satu tahun.'
      ]);
    }
    if (kind===7) {
      const n=12+u,m=11+v,both=2+(u+v)%8,total=n+m-both;
      return story('costumes',[n,m,both],'🎭 '+n+'  ·  🎩 '+m+'\n🎭🎩 '+both,total,
        [n+m,n+m-2*both,n+m+both],n+' + '+m+' − '+both+' = '+total,[
        'Every guest at a party wears a mask, a hat or both. @0 guests wear masks and @1 wear hats. Of these, @2 wear both. How many guests are there?~Adding the two counts includes @2 guests twice. Subtract that overlap once.',
        '舞会上，每个人都戴了面具或帽子，也有人两样都戴。@0 人戴面具，@1 人戴帽子，@2 人两样都戴。共有多少人？~两样都戴的 @2 人被算了两次，所以要减去重复的那一次。',
        '舞會上，每個人都戴了面具或帽子，也有人兩樣都戴。@0 人戴面具，@1 人戴帽子，@2 人兩樣都戴。共有幾人？~兩樣都戴的 @2 人都被算了兩次，所以要扣掉重複的那一次。',
        'En una fiesta, cada invitado lleva máscara, sombrero o las dos cosas. Hay @0 con máscara y @1 con sombrero. De ellos, @2 llevan ambas cosas. ¿Cuántos invitados hay?~Al sumar los dos grupos, cuentas dos veces a los @2 que llevan ambas cosas. Réstalos una vez.',
        'Num baile, todos usam máscara, chapéu ou os dois. Há @0 pessoas de máscara e @1 de chapéu. Dessas, @2 usam os dois. Quantas pessoas há no baile?~Ao somar os dois grupos, você conta duas vezes as @2 pessoas que usam os dois acessórios. Desconte esse grupo uma vez.',
        '舞踏会の参加者は全員、仮面か帽子、またはその両方を身につけています。仮面の人は@0人、帽子の人は@1人で、両方に数えた人が@2人います。参加者は全部で何人ですか？~両方を身につけた@2人を二重に数えているので、その人数を1回だけ引きます。',
        'Auf einem Ball trägt jeder Gast eine Maske, einen Hut oder beides. @0 Gäste tragen eine Maske, @1 einen Hut. Davon tragen @2 beides. Wie viele Gäste sind auf dem Ball?~Beim Addieren zählst du die @2 Gäste mit Hut und Maske doppelt. Ziehe sie einmal ab.',
        'Au bal, chaque invité porte un masque, un chapeau ou les deux. On compte @0 invités masqués et @1 portant un chapeau. Parmi eux, @2 portent les deux. Combien y a-t-il d’invités ?~Si tu additionnes les deux groupes, tu comptes deux fois les @2 invités qui portent les deux accessoires. Retire-les une fois.',
        '무도회 손님은 모두 가면이나 모자를 쓰고 왔어요. 가면을 쓴 손님은 @0명, 모자를 쓴 손님은 @1명이에요. 두 명단에 모두 들어 있는 손님이 @2명이라면 손님은 총 몇 명일까요?~가면과 모자를 둘 다 쓴 @2명은 두 번씩 셌으니 합계에서 한 번 빼세요.',
        'Semua tamu pesta memakai topeng, topi, atau keduanya. Ada @0 tamu bertopeng dan @1 tamu bertopi. Sebanyak @2 tamu masuk dalam kedua hitungan itu. Berapa jumlah seluruh tamu?~Ada @2 tamu yang terhitung dua kali. Jumlahkan kedua kelompok lalu kurangi hasilnya dengan jumlah tamu yang memakai keduanya.'
      ]);
    }
    if (kind===8) {
      const gain=2+v%4, slip=1+Math.floor(v/4), rise=gain+slip, climbs=3+u;
      const height=climbs*gain+rise-(u%gain), result=climbs+1;
      return story('snail',[height,rise,slip],'🐌  '+height+' m\n↑ '+rise+'  ↓ '+slip,result,
        [Math.ceil(height/gain),climbs,Math.ceil(height/rise)],climbs+' × ('+rise+' − '+slip+') = '+climbs*gain+
        '\n'+climbs*gain+' + '+rise+' ≥ '+height+'\n'+climbs+' + 1 = '+result,[
        'A snail starts at the foot of a @0 m tower. It climbs @1 m by day and slips @2 m each night. On which day does it first reach the top?~Keep the final climb separate. As soon as it reaches the top, stop counting. That night’s slip never enters the calculation.',
        '塔高 @0 米。蜗牛从塔底出发，每个白天向上爬 @1 米，每晚滑下 @2 米。它第几天第一次爬到塔顶？~最后一天爬到塔顶就结束了，不要再减掉那天夜里会滑下的距离。',
        '塔高 @0 公尺。蝸牛從塔底出發，每個白天往上爬 @1 公尺，每晚滑下 @2 公尺。牠在第幾天第一次爬到塔頂？~最後一天爬到塔頂就結束了，不用再扣掉當晚會滑下的距離。',
        'Un caracol parte de la base de una torre de @0 m. Cada día sube @1 m y cada noche resbala @2 m. ¿En qué día alcanza la cima por primera vez?~Cuenta los días y noches completos antes de la última subida. El día que llega arriba ya no tienes que restar el descenso nocturno.',
        'Um caracol começa a subir uma torre de @0 m pela base. De dia ele sobe @1 m e à noite escorrega @2 m. Em que dia chega ao topo pela primeira vez?~Conte os dias e as noites completos antes da última subida. No dia em que ele chega ao topo, a descida noturna já não entra na conta.',
        'カタツムリが高さ@0mの塔の下から登り始めます。毎日、昼に@1m登り、夜に@2m滑り落ちます。初めて頂上に着くのは何日目ですか？~頂上に着いた日の夜は考えません。最後の昼に登る分を別にして考えましょう。',
        'Eine Schnecke startet am Fuß eines @0 m hohen Turms. Jeden Tag klettert sie @1 m hoch und jede Nacht rutscht sie @2 m zurück. An welchem Tag erreicht sie zum ersten Mal die Spitze?~Zähle zuerst die vollständigen Tage und Nächte. Am letzten Tag erreicht die Schnecke die Spitze, bevor sie wieder abrutscht.',
        'Un escargot part du pied d’une tour de @0 m. Chaque jour, il monte de @1 m. Chaque nuit, il redescend de @2 m. Quel jour atteint-il le sommet pour la première fois ?~Compte les cycles complets de jour et de nuit avant la dernière montée. Dès que l’escargot atteint le sommet, la descente de la nuit suivante ne compte plus.',
        '달팽이가 높이 @0m인 탑의 맨 아래에서 출발해요. 매일 낮에 @1m 오르고 밤에 @2m 미끄러져 내려와요. 처음 꼭대기에 닿는 건 며칠째일까요?~마지막 날은 따로 세세요. 낮에 꼭대기에 닿으면 그날 밤에 미끄러질 거리는 빼지 않아요.',
        'Seekor siput mulai memanjat dari kaki menara setinggi @0 m. Setiap siang ia naik @1 m dan setiap malam ia merosot @2 m. Pada hari keberapa ia pertama kali mencapai puncak?~Hitung hari terakhir secara terpisah. Siput sudah sampai di puncak sebelum sempat merosot lagi malam itu.'
      ]);
    }
    if (kind===9) {
      const n=17+u+2*v,m=2+v,remaining=n-m-1;
      return story('knockout',[n,m],'🏆  '+n+'  ·  '+m+' ✓',remaining,
        [n-m,n-1,Math.floor((n-m)/2)],n+' − '+m+' − 1 = '+remaining,[
        '@0 players enter a knockout tournament. Each match eliminates one player, and @1 matches are over. How many more matches until one champion remains?~Count eliminations. A player who skips a round is still in, and the champion never gets eliminated.',
        '@0 人参加单败淘汰赛，每场淘汰一人。已经比完 @1 场，还要比几场才只剩冠军？~每场比赛都会少一名选手。从还没出局的人数里减去最后的冠军，就是剩余场数。',
        '@0 人參加單淘汰賽，每場淘汰一人。已經比完 @1 場，還要比幾場才只剩冠軍？~每場比賽都會少一位選手。從還沒出局的人數裡扣掉最後的冠軍，就是剩下的場數。',
        'En un torneo participan @0 jugadores. Cada partido elimina a uno. Ya se jugaron @1 partidos. ¿Cuántos faltan para que solo quede el campeón?~Todos menos el campeón deben quedar eliminados. Cada partido ya jugado cuenta como una eliminación.',
        'Um torneio começa com @0 jogadores. Cada partida elimina um jogador. Já foram disputadas @1 partidas. Quantas faltam para sobrar apenas o campeão?~Todos menos o campeão precisam ser eliminados. Cada partida disputada já eliminou um jogador.',
        '@0人のトーナメントで、1試合ごとに1人が敗退します。すでに@1試合が終わりました。優勝者が決まるまで、あと何試合必要ですか？~優勝者以外は全員、1回ずつ負けて敗退します。残っている人数から1を引きます。',
        'Ein Turnier beginnt mit @0 Spielern. Pro Spiel scheidet einer aus. @1 Spiele sind schon vorbei. Wie viele Spiele braucht es noch, bis der Sieger feststeht?~Alle außer dem Sieger müssen ausscheiden. Jedes bereits gespielte Spiel hat die Zahl der Teilnehmer um eins verringert.',
        'Un tournoi commence avec @0 joueurs. Chaque match élimine un joueur. On a déjà joué @1 matchs. Combien de matchs reste-t-il à jouer pour qu’il n’y ait plus qu’un seul vainqueur ?~Tous les joueurs sauf le vainqueur doivent être éliminés. Chaque match déjà joué a éliminé un joueur.',
        '@0명이 참가한 대회에서 경기마다 한 명씩 탈락해요. 지금까지 @1경기가 끝났어요. 우승자 한 명만 남으려면 몇 경기를 더 해야 할까요?~우승자를 뺀 나머지 선수는 모두 한 번씩 탈락해요. 아직 남은 선수 수에서 1을 빼세요.',
        'Turnamen diikuti @0 pemain. Setiap pertandingan menggugurkan satu pemain. Jika @1 pertandingan sudah selesai, berapa pertandingan lagi yang diperlukan hingga tersisa satu juara?~Semua pemain kecuali juara harus gugur. Hitung jumlah pemain yang masih bertahan lalu kurangi satu.'
      ]);
    }
    if (kind===10) {
      const count=6+u,start=1+(u*3+v)%count,beat=count+3+v,shift=(beat-1)%count;
      const seat=1+(start-1+shift)%count;
      return story('lantern',[count,start,beat],'1 … '+count+' ↻\n✦ 1 → 🏮 '+start+'\n✦ '+beat+' → 🏮 ?',seat,
        [seat%count+1,1+(seat+count-2)%count,1+(seat+1)%count],
        beat+' − 1 = '+(beat-1)+' = '+Math.floor((beat-1)/count)+' × '+count+' + '+shift+
        '\n'+start+' → '+seat,[
        'Lanterns numbered 1 to @0 flash in increasing order, wrapping back to the lowest number. On flash 1, lantern @1 lights up. Which lantern lights up on flash @2?~The first flash is your starting point. Subtract one from the flash number, skip full laps and move ahead by the remainder.',
        '灯笼编号从 1 到 @0。每次亮下一号，亮到最后一号再回到 1 号。第 1 次亮的是 @1 号，第 @2 次亮的是几号？~第一次亮的就是起点，往前走的步数比亮灯次数少一。绕完一整圈会回到原位。',
        '燈籠編號從 1 到 @0。每次亮下一號，亮到最後一號再回到 1 號。第 1 次亮的是 @1 號，第 @2 次亮的是幾號？~第一次亮的就是起點，往前走的步數比亮燈次數少一。繞完一整圈會回到原位。',
        'Los faroles del 1 al @0 destellan de uno en uno en orden ascendente. Después del último vuelve el 1. El farol @1 da el primer destello. ¿Cuál da el destello número @2?~El farol inicial ya cuenta como primer destello. Avanza un paso menos que el número de destellos y omite las vueltas completas.',
        'As lanternas de 1 a @0 piscam uma por vez em ordem crescente. Depois da última, volta a piscar a de número 1. A lanterna @1 dá o primeiro sinal. Qual dá o sinal de número @2?~A lanterna inicial já conta como o primeiro sinal. Avance uma posição a menos que o número de sinais e ignore as voltas completas.',
        '1番から@0番までの提灯が番号順に1つずつ光ります。最後の番号の次は1番に戻ります。最初に光ったのが@1番なら、@2回目に光るのは何番ですか？~最初の点灯は出発点です。進む回数は点灯回数より1回少なく、ちょうど1周する分は飛ばせます。',
        'Die Lampen sind von 1 bis @0 nummeriert. Sie blinken der Reihe nach. Nach der letzten ist wieder Nummer 1 dran. Lampe @1 blinkt zuerst. Welche Lampe gibt das Lichtsignal Nummer @2?~Die erste Lampe zählt schon mit. Gehe einen Schritt weniger, als es Signale gibt. Ganze Runden kannst du weglassen.',
        'Les lampions sont numérotés de 1 à @0. Ils clignotent à tour de rôle dans l’ordre des numéros. Après le dernier, on revient au 1. Le lampion @1 donne le premier éclat. Lequel donne le @2e ?~Le premier éclat compte déjà. Avance d’un pas de moins que le nombre d’éclats. Tu peux ignorer les tours complets.',
        '1번부터 @0번까지 번호가 매겨진 등불이 번호순으로 하나씩 켜져요. 마지막 번호 다음은 다시 1번이에요. 처음 켜진 등불이 @1번이라면 @2번째로 켜질 등불은 몇 번일까요?~첫 번째 등불에서 출발하니 켜진 횟수보다 한 칸 덜 이동해요. 한 바퀴를 돌 때마다 같은 번호로 돌아와요.',
        'Lampion bernomor 1 sampai @0 menyala bergiliran sesuai urutan nomor. Setelah nomor terakhir, giliran kembali ke nomor 1. Lampion nomor @1 menyala pertama. Lampion nomor berapa yang menyala pada giliran ke-@2?~Giliran pertama adalah titik awal. Jumlah langkah sama dengan jumlah giliran dikurangi satu. Abaikan putaran penuh.'
      ]);
    }
    const fee=3+u%6,n=14+v+20*Math.floor(u/6),extra=Math.floor((n-1)/(fee-1)),total=n+extra;
    return story('wrappers',[n,fee,fee-1],'🍬  '+n+'\n'+fee+' → 🍬',total,
      [n+Math.floor(n/fee),total+1,total-1],n+' − 1 = '+extra+' × '+(fee-1)+' + '+((n-1)%(fee-1))+'\n'+n+' − '+extra+' × '+(fee-1)+' = '+(n-extra*(fee-1))+'\n'+n+' + '+extra+' = '+total,[
      'You have @0 wrapped sweets. Trade @1 empty wrappers for another wrapped sweet as often as you can. Without borrowing wrappers, how many sweets can you eat at most?~Eat each new sweet and you get one wrapper back. Each trade costs @2 wrappers net, but you still need @1 to start a trade.',
      '你有 @0 颗糖，每颗都用一张糖纸包着。每 @1 张糖纸能换一颗同样带包装的糖，可以反复兑换。不能借糖纸，最多能吃几颗糖？~吃掉换来的糖又会得到一张糖纸，所以每换一次只少 @2 张。每次兑换前都得凑够 @1 张。',
      '你有 @0 顆糖，每顆都用一張糖紙包著。每 @1 張糖紙可以換一顆同樣包著糖紙的糖，可以重複兌換。不能借糖紙，最多能吃幾顆糖？~吃掉換來的糖又會拿到一張糖紙，所以每換一次只少 @2 張。每次換糖前都得湊齊 @1 張。',
      'Tienes @0 caramelos envueltos. Puedes canjear @1 envoltorios vacíos por otro caramelo envuelto y repetir el canje. Sin pedir envoltorios prestados, ¿cuántos caramelos puedes comer como máximo?~Necesitas @1 envoltorios para cada canje, pero recuperas uno al comer el caramelo nuevo. En cada canje te quedas con @2 envoltorios menos.',
      'Você tem @0 balas embrulhadas. Pode trocar @1 embalagens vazias por outra bala embrulhada e repetir a troca. Sem pegar embalagens emprestadas, quantas balas consegue comer no máximo?~Cada troca exige @1 embalagens, mas ao comer a nova bala você recupera uma. No fim de cada troca, ficam @2 embalagens a menos.',
      '個包装のあめが@0個あります。空の包み紙@1枚を、包み紙つきのあめ1個と何度でも交換できます。包み紙を借りずに食べられるあめは、全部で最大何個ですか？~交換したあめを食べると包み紙が1枚手に入ります。交換のたびに@2枚ずつ減りますが、交換前には@1枚必要です。',
      'Du hast @0 eingewickelte Bonbons. Für je @1 leere Bonbonpapiere bekommst du ein neues eingewickeltes Bonbon. Du darfst beliebig oft tauschen, aber nichts leihen. Wie viele Bonbons kannst du höchstens essen?~Für jeden Tausch brauchst du @1 Papiere. Beim Auswickeln bekommst du eines zurück. Pro Tausch hast du am Ende @2 Papiere weniger.',
      'Tu as @0 bonbons emballés. Tu peux échanger @1 papiers vides contre un bonbon emballé et recommencer. Sans emprunter de papiers, combien de bonbons peux-tu manger au maximum ?~Il faut @1 papiers pour chaque échange, mais tu en récupères un en déballant le nouveau bonbon. Tu as donc @2 papiers de moins après chaque échange.',
      '포장된 사탕이 @0개 있어요. 빈 포장지 @1장을 내면 포장된 사탕 한 개를 받을 수 있어요. 몇 번이든 교환할 수 있지만 포장지를 빌릴 수는 없어요. 모두 몇 개까지 먹을 수 있을까요?~새 사탕을 먹으면 포장지 한 장이 생겨요. 한 번 교환할 때마다 @2장씩 줄지만 교환 직전에는 @1장이 있어야 해요.',
      'Kamu punya @0 permen yang dibungkus satu per satu. Setiap @1 bungkus kosong bisa ditukar dengan satu permen baru yang juga dibungkus. Kamu boleh menukar berkali-kali, tetapi dilarang meminjam bungkus. Paling banyak berapa permen yang bisa kamu makan?~Setelah permen baru dimakan, kamu mendapat satu bungkus kosong lagi. Jumlah bungkus berkurang @2 tiap kali, tetapi untuk menukar lagi kamu harus punya minimal @1 bungkus.'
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
      'The five friends are facing you. Who is at the far left of the line from their point of view?|这排小动物都面朝你。站在它们的角度看，最左边是谁？|這排小動物都面向你。從牠們的角度看，最左邊是誰？|Estos animales te miran de frente. ¿Quién está en el extremo izquierdo de la fila desde el punto de vista de los animales?|Os animais estão de frente para você. Do ponto de vista deles, quem está na ponta esquerda da fila?|動物たちが横一列に並んで、こちらを向いています。動物たちから見て、一番左にいるのは誰ですか？|Die Tiere schauen dich an. Wer steht aus Sicht der Tiere ganz links?|Les animaux te font face. De leur point de vue, qui se trouve tout à gauche de la rangée ?|동물들이 우리를 마주 보고 한 줄로 서 있어요. 동물들이 볼 때 맨 왼쪽에 있는 동물은 누구일까요?|Hewan-hewan ini berbaris menghadapmu. Dari sudut pandang mereka, hewan mana yang paling kiri?',
      'The row shows the order before the pass, with the leader on the left. @ overtakes only the runner in second place. Who is now third?|图中从左到右是原来的第一到第五名。随后，@ 只超过了第二名。现在谁排第三？|圖中由左到右是原本的第一到第五名。接著，@ 只超過了第二名。現在誰排第三？|Así iban los corredores antes del adelantamiento, del primero al último de izquierda a derecha. @ adelanta a quien iba en segundo lugar. ¿Quién queda ahora en tercer lugar?|A imagem mostra a ordem dos corredores antes da ultrapassagem, do primeiro ao último, da esquerda para a direita. @ ultrapassa quem estava em segundo. Quem fica em terceiro lugar?|図は追い抜く前の順位で、左から1位、2位と並んでいます。@ が2位の選手だけを追い抜きました。今の3位は誰ですか？|Vor dem Überholen laufen die Tiere in der gezeigten Reihenfolge. Ganz links ist der Erste. @ überholt den Zweiten. Wer liegt jetzt auf Platz drei?|Voici le classement avant le dépassement, du premier à gauche au dernier à droite. @ dépasse le deuxième. Qui est maintenant troisième ?|그림은 추월하기 전 순위예요. 왼쪽부터 1등, 2등 순이에요. @ 선수가 2등 선수만 추월했어요. 지금 3등은 누구일까요?|Gambar menunjukkan urutan sebelum ada yang menyalip. Posisi pertama ada di kiri. Setelah @ menyalip pelari kedua saja, siapa yang berada di posisi ketiga?',
      'The top row shows five friends. One of them took the photo of the other four shown below. Who was behind the camera?|上排是五个朋友，其中一人站在相机后，给另外四人拍照。下排括号里是照片。谁按了快门？|上排是五個朋友，其中一位站在相機後，幫另外四位拍照。下排括號裡是照片。誰按下了快門？|Arriba ves a cinco amigos. Uno tomó la foto de abajo mientras los otros cuatro posaban. ¿Quién estaba detrás de la cámara?|Veja os cinco amigos na primeira linha e a foto na segunda. Um deles tirou a foto enquanto os outros quatro posavam. Quem estava atrás da câmera?|上の段は仲良し5人組です。このうち1人が、残りの4人を撮った写真が下の段です。撮ったのは誰ですか？|Oben siehst du fünf Freunde, unten das Foto. Einer der fünf hat die anderen vier fotografiert. Wer stand hinter der Kamera?|En haut, tu vois cinq amis. L’un d’eux a pris la photo du bas pendant que les quatre autres posaient. Qui était derrière l’appareil ?|윗줄의 친구 다섯 명 중 한 명이 나머지 네 명을 찍은 사진이 아랫줄에 있어요. 누가 찍었을까요?|Baris atas menunjukkan lima sahabat. Salah satunya memotret empat teman lainnya. Hasil fotonya ada di baris bawah. Siapa yang memotret?',
      'The front of the line is on the left. Move the last friend to the front. Now move whoever is last to the front. Who is first now?|队首在左边。把最后一位移到最前面，再把新的最后一位移到最前面。现在谁排第一？|隊伍最左邊是第一位。把最後一位移到最前面，再把新的最後一位移到最前面。現在誰排第一？|La fila empieza a la izquierda. Pasa al último al primer lugar. Ahora haz lo mismo con quien haya quedado al final. ¿Quién encabeza la fila?|A fila começa à esquerda. Passe o último da fila para o primeiro lugar. Repita o movimento com quem ficou por último. Quem está agora na frente?|左端が列の先頭です。最後尾の1人が先頭に移動し、次に新しい最後尾の1人が先頭に移動します。今、先頭にいるのは誰ですか？|Die Schlange beginnt links. Der Letzte geht ganz nach vorn. Danach geht derjenige nach vorn, der jetzt ganz hinten steht. Wer steht nun an erster Stelle?|La file commence à gauche. Le dernier passe en tête. Puis celui qui se retrouve tout au bout de la file passe à son tour en tête. Qui est maintenant le premier ?|왼쪽이 줄의 맨 앞이에요. 맨 뒤 친구가 맨 앞으로 간 뒤, 새로 맨 뒤가 된 친구도 맨 앞으로 갔어요. 지금 맨 앞은 누구일까요?|Bagian depan antrean ada di kiri. Yang paling belakang pindah ke depan. Lalu, yang kini paling belakang juga pindah ke depan. Siapa yang sekarang paling depan?'
    ][mode].split('|')[lang].replace('@',c);
    const tips=[
      'Their left is your right.|面对面站着时，它们的左边正好是你的右边。|面對面站著時，牠們的左邊正好是你的右邊。|Su izquierda es tu derecha.|Como estão de frente para você, a esquerda deles fica à sua direita.|向かい合っているので、動物たちの左は、あなたから見て右です。|Die Tiere stehen dir gegenüber. Was für sie links ist, ist für dich rechts.|Leur gauche est ta droite.|서로 마주 보고 있으니 동물들의 왼쪽은 우리 쪽에서 보면 오른쪽이에요.|Karena mereka menghadapmu, sisi kiri mereka ada di sebelah kananmu.',
      'The two runners swap places.|原来的第三名升到第二名，原来的第二名就退到了第三名。|原本的第三名升到第二名，原本的第二名就退到了第三名。|Solo cambian de puesto el segundo y el tercero. Quien iba en segundo lugar pasa al tercero.|O segundo e o terceiro trocam de lugar. Quem estava em segundo passa para terceiro.|もとの2位と3位が入れ替わります。|Nur die Läufer auf Platz zwei und drei tauschen die Plätze. Wer vorher Zweiter war, ist jetzt Dritter.|Seuls le deuxième et le troisième échangent leurs places. Celui qui était deuxième est donc troisième.|원래 2등이던 선수와 3등이던 선수가 자리를 바꿔요.|Pelari yang semula di posisi kedua dan ketiga bertukar tempat.',
      'Find the friend missing from the photo.|看看上排谁没有出现在照片里。那位朋友就是摄影师。|看看上排哪一位沒有出現在照片裡。那位朋友就是攝影師。|Busca a quien falta en la foto.|Veja quem não aparece na foto.|上の段にいて、写真に写っていない友だちを探しましょう。|Wer fehlt auf dem Bild?|Cherche qui manque sur la photo.|윗줄에는 있지만 아랫줄 사진에는 없는 친구를 찾아보세요.|Cari teman di baris atas yang tidak tampak dalam foto.',
      'After the first move, the friend who started second from the back is now last.|第一次移动后，原来倒数第二位到了队尾。第二次就轮到它移到最前面了。|第一次移動後，原本倒數第二位到了隊尾。第二次就輪到牠移到最前面了。|Después del primer cambio, el penúltimo queda al final. Es quien pasa al primer lugar en el segundo cambio.|Depois do primeiro movimento, o penúltimo passa a ser o último. É ele que vai para a frente no segundo movimento.|1人目が先頭に移ると、それまで後ろから2番目だった人が最後尾になります。|Nach dem ersten Wechsel ist der Vorletzte ganz hinten. Beim zweiten Wechsel rückt er nach vorn.|Après le premier déplacement, l’avant-dernier se retrouve tout au bout de la file. C’est lui qui passe ensuite en tête.|맨 뒤 친구가 앞으로 가면 뒤에서 두 번째였던 친구가 맨 뒤가 돼요.|Setelah perpindahan pertama, yang tadinya nomor dua dari belakang menjadi paling belakang.'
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
    return card('A = '+a+'    B = '+b+'\n✓ '+played,remaining,[a*b,remaining-1,remaining+2+(played===2?1:0)],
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
        '<i aria-hidden="true">'+packIcons[i]+' </i>'+t(key)+'</b><span>'+(count===5?'✓ '+t('done'):count+' / 5')+'</span></button>';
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
    // Give each visible cell its own track. A star and a digit can have
    // different advance widths on the same handset, even in monospace.
    const art=card=>{
      const rows=card.prompt.split('\n');
      const heights={tiles:4,lights:3,maze:3,dial:3,hunt:4,frame:6};
      const height=heights[card.variant];
      let body=html(card.prompt);
      if(card.variant==='beacon'){
        body=rows.map(line=>{
          const [range,time]=line.split('   ');
          return '<span class="gp-timing"><span>'+html(range)+'</span><strong>'+html(time)+'</strong></span>';
        }).join('');
      }
      if(height){
        const board=rows.slice(0,height).map(row=>{
          const cells=Array.from(row.replaceAll(' ',''));
          return '<span class="gp-row">'+cells.map(value=>
            '<span class="gp-cell'+(value==='?'?' gp-hole':'')+'">'+html(value)+'</span>').join('')+'</span>';
        });
        body='<div class="gp-board">'+board.join('')+'</div>';
        if(rows.length>height)body+='<div class="gp-move">'+html(rows[height])+'</div>';
      }
      return '<div dir="ltr" class="gp-art gp-'+card.kind+'" data-gp-variant="'+card.variant+'">'+body+'</div>';
    };
    const why=card=>html(card.tip)+'<div dir="ltr" class="gp-steps">'+
      card.steps.split('\n').map(step=>'<div>'+html(step)+'</div>').join('')+'</div>';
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
