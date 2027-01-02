/* Two original, offline, five-puzzle events. Calendar boundaries follow device time.
   No custom analytics, reward entitlement, or separate player storage. */
(function(root){
 'use strict';
 const languages=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
 const copy={
  another:['Next five','再来五题','再來五題','Otros cinco retos','Mais cinco desafios','次の5問','Nächste fünf','Cinq autres défis','Lima soal berikutnya','다음 다섯 문제'],
  replay:['Replay today’s puzzles','重玩今天的题','重玩今天的題目','Repetir los retos de hoy','Repetir os desafios de hoje','今日の問題をもう一度','Heutige Rätsel wiederholen','Rejouer les défis du jour','Ulangi soal hari ini','오늘 문제 다시 풀기'],
  christmasWelcome:[
   'Take a Christmas break with Quizzy and today’s five puzzles.',
   '奇奇陪你过圣诞，先来挑战今天的五道题！',
   '和奇奇一起過聖誕，來挑戰今天的五道題！',
   'Haz una pausa navideña con Quizzy y los cinco retos de hoy.',
   'Entre no clima de Natal com o Quizzy e os cinco desafios de hoje.',
   'クリスマスのひと休みに、Quizzyと今日の5問に挑戦！',
   'Weihnachtspause mit Quizzy und den fünf Rätseln des Tages.',
   'Une pause de Noël avec Quizzy et les cinq énigmes du jour !',
   'Rayakan Natal bersama Quizzy dengan lima soal hari ini!',
   '크리스마스엔 Quizzy와 함께 오늘의 다섯 문제를 풀어 보세요!'
  ],
  newyearWelcome:[
   'Ring in the new year with Quizzy and five quick puzzles.',
   '陪奇奇迎新年，看看五题能答对几道！',
   '和奇奇一起迎新年，五題你能答對幾題？',
   '¡Celebra el Año Nuevo con Quizzy y cinco retos!',
   'Comemore o Ano-Novo com o Quizzy e cinco desafios!',
   'Quizzyと新年をお祝い！ 全5問に挑戦しよう。',
   'Feiere mit Quizzy und fünf Rätseln das neue Jahr!',
   'Fête la nouvelle année avec Quizzy en cinq énigmes !',
   'Sambut tahun baru bersama Quizzy dengan lima teka-teki!',
   'Quizzy와 함께 새해를 맞아 퀴즈 다섯 개를 풀어 보세요!'
  ],
  christmas:['Christmas workshop','圣诞礼物工坊','聖誕禮物工坊','Taller de Navidad','Oficina de Natal','クリスマス工房','Weihnachtswerkstatt','L’atelier de Noël','Bengkel Natal','크리스마스 공방'],
  newyear:['New Year countdown','跨年倒计时','跨年倒數','Cuenta atrás de Año Nuevo','Contagem regressiva de Ano-Novo','新年のカウントダウン','Neujahrs-Countdown','Compte à rebours du Nouvel An','Hitung mundur Tahun Baru','새해 카운트다운'],
  christmasDates:['Dec 15–26','12月15日–26日','12月15日–26日','15–26 dic','15–26 dez','12月15日〜26日','15.–26. Dez.','15–26 déc.','15–26 Des','12월 15일~26일'],
  newyearDates:['Dec 27 – Jan 7','12月27日–1月7日','12月27日–1月7日','27 dic – 7 ene','27 dez – 7 jan','12月27日〜1月7日','27. Dez. – 7. Jan.','27 déc. – 7 janv.','27 Des – 7 Jan','12월 27일~1월 7일'],
  limited:['Limited challenge','节日限定挑战','節日限定挑戰','Reto por tiempo limitado','Desafio por tempo limitado','期間限定チャレンジ','Saisonale Herausforderung','Défi à durée limitée','Tantangan terbatas','기간 한정 도전'],
  lights:[
    "The four symbols repeat from left to right. If the first is in position 1, which symbol is in position {n}?",
    "这四个图案按从左到右的顺序循环排列。把最左边的图案算作第 1 个，第 {n} 个是什么图案？",
    "這四個圖案按從左到右的順序重複排列。把最左邊的圖案算作第 1 個，第 {n} 個是什麼圖案？",
    "Estos cuatro símbolos se repiten de izquierda a derecha. Si el primero ocupa la posición 1, ¿cuál ocupa la posición {n}?",
    "Os quatro símbolos se repetem da esquerda para a direita. Se o primeiro está na posição 1, qual está na posição {n}?",
    "この4つの絵柄が左から順に繰り返されます。左端を1番目とすると、{n}番目の絵柄はどれですか？",
    "Die vier Symbole wiederholen sich von links nach rechts. Ganz links ist Platz 1. Welches Symbol steht auf Platz {n}?",
    "Les quatre symboles se répètent de gauche à droite. Si celui de gauche occupe la place 1, lequel occupe la place {n} ?",
    "Keempat simbol ini berulang dari kiri ke kanan. Jika simbol paling kiri dihitung sebagai yang pertama, apa simbol ke-{n}?",
    "네 가지 그림이 왼쪽부터 순서대로 반복돼요. 맨 왼쪽을 1번째로 세면 {n}번째 그림은 무엇일까요?"
  ],
  label:[
    "The four digits on the gift tag unlock the box when entered from right to left. Which code should you enter?",
    "礼盒标签上有四个数字。从最右边开始，逐位向左输入。开锁密码是多少？",
    "禮盒標籤上有四個數字。從最右邊開始，逐位向左輸入。開鎖密碼是多少？",
    "Para abrir la caja, introduce las cuatro cifras de la etiqueta de derecha a izquierda. ¿Qué código debes marcar?",
    "Para abrir a caixa, digite os quatro algarismos da etiqueta da direita para a esquerda. Qual é a senha?",
    "プレゼントの箱を開けるには、タグの数字を右端から左へ1桁ずつ入力します。4桁の暗証番号はどれですか？",
    "Gib die vier Ziffern auf dem Geschenkanhänger von rechts nach links ein. Welcher Code öffnet die Schachtel?",
    "Pour ouvrir la boîte, saisis les quatre chiffres de l’étiquette de droite à gauche. Quel est le code ?",
    "Masukkan empat angka pada label kado dari kanan ke kiri untuk membuka kotak. Apa kodenya?",
    "선물 상자의 라벨에 적힌 숫자를 오른쪽 끝부터 왼쪽으로 하나씩 입력해요. 네 자리 비밀번호는 무엇일까요?"
  ],
  bell:[
    "Each symbol always has the same point value. How many points is one bell worth?",
    "相同的图案代表相同的分值。一个铃铛值多少分？",
    "相同的圖案代表相同的分數。一個鈴鐺值幾分？",
    "Cada símbolo tiene un valor fijo. ¿Cuántos puntos vale una campana?",
    "Cada símbolo tem um valor fixo. Quantos pontos vale um sino?",
    "同じ絵柄はいつも同じ点数です。ベル1個は何点ですか？",
    "Jedes Symbol hat einen festen Punktwert. Wie viele Punkte ist eine Glocke wert?",
    "Chaque symbole a une valeur fixe. Combien de points vaut une cloche ?",
    "Nilai setiap simbol selalu tetap. Berapa poin untuk satu lonceng?",
    "같은 그림은 항상 같은 점수를 나타내요. 종 한 개는 몇 점일까요?"
  ],
  sleigh:[
    "The sleigh delivers {n} gifts to each of three houses. How many gifts are left on the sleigh after all three deliveries?",
    "雪橇要给 3 户人家送礼物，每户送 {n} 件。送完这 3 户后，雪橇上还剩几件礼物？",
    "雪橇要送禮物給 3 戶人家，每戶送 {n} 件。送完這 3 戶後，雪橇上還剩幾件禮物？",
    "El trineo reparte {n} regalos en cada una de tres casas. ¿Cuántos regalos quedan en el trineo después de las tres entregas?",
    "O trenó entrega {n} presentes em cada uma de três casas. Quantos presentes sobram no trenó após as três entregas?",
    "そりで3軒の家にプレゼントを{n}個ずつ届けます。3軒すべてに届けた後、そりには何個残りますか？",
    "Der Schlitten liefert an drei Häuser jeweils {n} Geschenke. Wie viele Geschenke bleiben danach auf dem Schlitten?",
    "Le traîneau livre {n} cadeaux à chacune des trois maisons. Combien de cadeaux reste-t-il sur le traîneau après ces trois livraisons ?",
    "Kereta salju mengantar kado ke tiga rumah. Setiap rumah mendapat {n} kado. Berapa kado yang tersisa di kereta setelah ketiga pengantaran itu?",
    "썰매로 세 집에 선물을 한 집당 {n}개씩 배달해요. 세 집에 모두 배달한 뒤 썰매에 선물이 몇 개 남을까요?"
  ],
  sleighBoard:[
    "🎁 Starting load: {load} gifts",
    "🎁 出发时装有 {load} 件礼物",
    "🎁 出發時載有 {load} 件禮物",
    "🎁 Al salir: {load} regalos",
    "🎁 Na saída: {load} presentes",
    "🎁 出発時のプレゼントは{load}個",
    "🎁 Bei der Abfahrt: {load} Geschenke",
    "🎁 Au départ : {load} cadeaux",
    "🎁 Saat berangkat: {load} kado",
    "🎁 출발할 때 실은 선물 {load}개"
  ],
  together:[
    "Two bells have just rung together. How many seconds will pass before they next ring together?",
    "两只铃铛刚刚同时响过。离下一次同时响铃还有多少秒？",
    "兩個鈴鐺剛剛同時響了一聲。下次同時響起是在幾秒後？",
    "Dos campanas acaban de sonar a la vez. ¿Cuántos segundos pasarán hasta la próxima vez que suenen juntas?",
    "Dois sinos acabaram de tocar juntos. Quantos segundos faltam para a próxima vez que tocarão juntos?",
    "今、2つのベルが同時に鳴りました。次に同時に鳴るのは何秒後ですか？",
    "Zwei Glocken haben gerade gleichzeitig geläutet. Nach wie vielen Sekunden läuten sie das nächste Mal gleichzeitig?",
    "Deux cloches viennent de sonner ensemble. Dans combien de secondes sonneront-elles ensemble la prochaine fois ?",
    "Dua lonceng baru saja berbunyi bersamaan. Berapa detik lagi sampai bunyi serentak berikutnya?",
    "두 종이 방금 동시에 울렸어요. 다음에 두 종이 동시에 울리는 건 몇 초 뒤일까요?"
  ],
  togetherBoard:[
    "Bell A rings every {a} seconds\nBell B rings every {b} seconds",
    "铃铛 A 每 {a} 秒响一次\n铃铛 B 每 {b} 秒响一次",
    "鈴鐺 A 每 {a} 秒響一次\n鈴鐺 B 每 {b} 秒響一次",
    "Campana A: cada {a} segundos\nCampana B: cada {b} segundos",
    "Sino A: a cada {a} segundos\nSino B: a cada {b} segundos",
    "ベルAは{a}秒ごとに鳴ります\nベルBは{b}秒ごとに鳴ります",
    "Glocke A läutet alle {a} Sekunden\nGlocke B läutet alle {b} Sekunden",
    "Cloche A : toutes les {a} secondes\nCloche B : toutes les {b} secondes",
    "Lonceng A berbunyi tiap {a} detik\nLonceng B berbunyi tiap {b} detik",
    "종 A는 {a}초마다 울려요\n종 B는 {b}초마다 울려요"
  ],
  togetherReason:[
    "Both bells first ring together again after {meet} seconds.",
    "两行中第一个相同的数字是 {meet}，这就是下次同时响铃要等的秒数。",
    "兩行中第一個相同的數字是 {meet}，這就是下次同時響鈴要等的秒數。",
    "La primera coincidencia es a los {meet} segundos.",
    "Os dois sinos voltam a tocar juntos após {meet} segundos.",
    "両方の列に共通する最小の数から、次に同時に鳴るのは{meet}秒後です。",
    "Nach {meet} Sekunden läuten beide Glocken zum ersten Mal wieder zusammen.",
    "Les deux cloches sonnent à nouveau ensemble au bout de {meet} secondes.",
    "Waktu pertama yang sama pada kedua baris adalah {meet} detik setelah mulai.",
    "두 줄에 처음으로 함께 나오는 수를 보면 두 종은 {meet}초 뒤에 다시 함께 울려요."
  ],
  midnight:[
    "The clock below shows the time on December 31. How many seconds are left until January 1 begins?",
    "现在是 12 月 31 日。距离 1 月 1 日零点还有多少秒？",
    "現在是 12 月 31 日。距離 1 月 1 日凌晨零點還有幾秒？",
    "Es 31 de diciembre. ¿Cuántos segundos faltan para las 00:00 del 1 de enero?",
    "É 31 de dezembro. Quantos segundos faltam para a meia-noite que marca o início de 1º de janeiro?",
    "今日は12月31日です。1月1日午前0時まであと何秒ですか？",
    "Es ist der 31. Dezember. Wie viele Sekunden fehlen noch bis 0 Uhr am 1. Januar?",
    "Nous sommes le 31 décembre. Combien de secondes reste-t-il avant le début du 1er janvier à 00 h 00 ?",
    "Sekarang tanggal 31 Desember. Berapa detik lagi hingga pukul 00.00 tanggal 1 Januari?",
    "지금은 12월 31일이에요. 1월 1일 0시까지 몇 초 남았을까요?"
  ],
  fireworks:[
    "The numbers show the stars in the first three bursts. Each burst has {n} more stars than the one before. How many stars are in the fourth burst?",
    "下方依次列出前三束烟花的星星数量。每束比前一束多 {n} 颗，第四束有多少颗星星？",
    "下方依序列出前三束煙火的星星數量。每束比前一束多 {n} 顆，第四束有幾顆星星？",
    "Los números indican las estrellas de los tres primeros estallidos. Cada uno tiene {n} estrellas más que el anterior. ¿Cuántas hay en el cuarto?",
    "Os números mostram quantas estrelas há em cada uma das três primeiras explosões. Cada explosão tem {n} estrelas a mais que a anterior. Quantas há na quarta?",
    "下の数字は最初の3発の花火に見える星の数です。1発ごとに星が{n}個ずつ増えると、4発目には何個見えますか？",
    "Die Zahlen zeigen die Sterne der ersten drei Raketen. Jede Rakete zeigt {n} Sterne mehr als die vorige. Wie viele zeigt die vierte?",
    "Voici le nombre d’étoiles des trois premières fusées. Chaque fusée produit {n} étoiles de plus que la précédente. Combien en produit la quatrième ?",
    "Angka berikut menunjukkan jumlah bintang pada tiga letusan kembang api pertama. Tiap letusan menghasilkan {n} bintang lebih banyak dari sebelumnya. Berapa bintang pada letusan keempat?",
    "아래 숫자는 처음 세 번의 불꽃놀이에서 보인 별의 개수예요. 매번 별이 {n}개씩 늘어난다면 네 번째에는 몇 개가 보일까요?"
  ],
  chimes:[
    "The clock strikes every {a} seconds. How many seconds pass from the start of the first strike to the start of the last?",
    "钟每隔 {a} 秒响一声。从第一声响起到最后一声响起，经过了多少秒？",
    "鐘每隔 {a} 秒響一聲。從第一聲響起到最後一聲響起，經過了幾秒？",
    "El reloj da una campanada cada {a} segundos. ¿Cuántos segundos pasan desde el inicio de la primera hasta el inicio de la última?",
    "O relógio dá uma badalada a cada {a} segundos. Quantos segundos se passam do início da primeira ao início da última?",
    "時計の鐘が{a}秒おきに鳴ります。最初の音が鳴り始めてから最後の音が鳴り始めるまで何秒ですか？",
    "Die Uhr schlägt alle {a} Sekunden. Wie viele Sekunden vergehen vom Beginn des ersten bis zum Beginn des letzten Schlags?",
    "L’horloge sonne toutes les {a} secondes. Combien de secondes s’écoulent entre le début du premier coup et le début du dernier ?",
    "Jam berdentang setiap {a} detik. Berapa detik dari awal dentang pertama hingga awal dentang terakhir?",
    "시계의 종이 {a}초마다 울려요. 첫 소리가 시작될 때부터 마지막 소리가 시작될 때까지 몇 초가 걸릴까요?"
  ],
  chimesBoard:[
    "🔔 Total: {n} strikes",
    "🔔 一共响 {n} 声",
    "🔔 總共響 {n} 聲",
    "🔔 En total: {n} campanadas",
    "🔔 Total: {n} badaladas",
    "🔔 鐘は全部で{n}回鳴ります",
    "🔔 Insgesamt {n} Schläge",
    "🔔 Au total : {n} coups",
    "🔔 Jumlah dentang: {n} kali",
    "🔔 종이 총 {n}번 울려요"
  ],
  party:[
    "Everyone high-fives every other person exactly once. Count each pair’s high-five once. How many high-fives are there?",
    "派对上，任意两人之间都恰好击掌一次。大家一共击掌多少次？",
    "派對上，任兩人之間都剛好擊掌一次。大家總共擊掌幾次？",
    "Cada persona choca la mano una vez con cada una de las demás. Si cada pareja cuenta una sola vez, ¿cuántos choques de manos hay en total?",
    "Cada pessoa bate na mão de cada uma das outras uma vez. Contando cada dupla uma única vez, quantos toques de mão há ao todo?",
    "全員が自分以外の全員と1回ずつハイタッチします。2人のハイタッチを1回と数えると、全部で何回ですか？",
    "Jede Person klatscht mit jeder anderen genau einmal ab. Jedes Paar zählt nur einmal. Wie viele High Fives gibt es insgesamt?",
    "Chaque personne tape une fois dans la main de chacune des autres. En comptant chaque paire une seule fois, combien y a-t-il de tapes en tout ?",
    "Setiap orang melakukan tos satu kali dengan setiap orang lainnya. Satu pasangan dihitung satu kali. Berapa jumlah tos seluruhnya?",
    "각자 다른 모든 사람과 한 번씩 하이파이브를 해요. 두 사람이 서로 손을 마주치는 것을 한 번으로 세면 모두 몇 번일까요?"
  ],
  partyBoard:[
    "🎉 {n} people at the party",
    "🎉 派对上共有 {n} 人",
    "🎉 派對上共有 {n} 人",
    "🎉 {n} personas en la fiesta",
    "🎉 {n} pessoas na festa",
    "🎉 参加者は全部で{n}人",
    "🎉 {n} Personen auf der Party",
    "🎉 {n} personnes à la fête",
    "🎉 Ada {n} orang di pesta",
    "🎉 파티에 온 사람은 총 {n}명"
  ],
  clock:[
    "The fireworks start at the time shown below and last {n} minutes. What time do they end on the 24-hour clock?",
    "烟花表演在下方所示时刻开始，持续 {n} 分钟。按 24 小时制，结束时是几点几分？",
    "煙火表演在下方所示時刻開始，持續 {n} 分鐘。以 24 小時制表示，結束時是幾點幾分？",
    "Los fuegos artificiales empiezan a la hora que se muestra abajo y duran {n} minutos. ¿A qué hora terminan en formato de 24 horas?",
    "Os fogos começam no horário indicado abaixo e duram {n} minutos. A que horas terminam no formato de 24 horas?",
    "花火は下の時刻に始まり、{n}分間続きます。終了時刻を24時間制で表すと何時何分ですか？",
    "Das Feuerwerk beginnt zur unten angegebenen Uhrzeit und dauert {n} Minuten. Wann endet es im 24-Stunden-Format?",
    "Le feu d’artifice commence à l’heure indiquée ci-dessous et dure {n} minutes. À quelle heure se termine-t-il au format 24 heures ?",
    "Pertunjukan kembang api dimulai pada waktu yang tertera di bawah ini dan berlangsung selama {n} menit. Pukul berapa pertunjukan berakhir dalam format 24 jam?",
    "불꽃놀이는 아래 시각에 시작해 {n}분 동안 이어져요. 끝나는 시각을 24시간제로 나타내면 몇 시 몇 분일까요?"
  ],
  clockReason:[
    "There are {before} minutes until midnight.\n{n} − {before} = {after} minutes after midnight → {end}",
    "离零点还有 {before} 分钟。\n{n} − {before} = {after} 分钟，所以结束时是 {end}。",
    "距離午夜還有 {before} 分鐘。\n{n} − {before} = {after} 分鐘，所以結束時是 {end}。",
    "Faltan {before} minutos para medianoche.\n{n} − {before} = {after} minutos después de medianoche → {end}",
    "Faltam {before} minutos para a meia-noite.\n{n} − {before} = {after} minutos depois da meia-noite → {end}",
    "午前0時まであと{before}分です。\n{n} − {before} = {after}分なので、終了時刻は{end}です。",
    "Bis Mitternacht sind es {before} Minuten.\n{n} − {before} = {after} Minuten nach Mitternacht → {end}",
    "Il reste {before} minutes avant minuit.\n{n} − {before} = {after} minutes après minuit → {end}",
    "Masih ada {before} menit hingga tengah malam.\n{n} − {before} = {after} menit setelah tengah malam → {end}",
    "자정까지 {before}분 남았어요.\n{n} − {before} = {after}분이므로 {end}에 끝나요."
  ],
 };
 function translated(key,vars,lang){
  const template=copy[key][languages.indexOf(lang)]||copy[key][0];
  return template.replace(/\{(\w+)\}/g,(_,name)=>String(vars[name]));
 }
 // Keep quantities and intervals in the locale of the current screen, even on relabel.
 function present(q,lang){
  const {key,vars}=q;
  const display=copy[key+'Board']?translated(key+'Board',vars,lang):q.display;
  let explain=q.explain;
  if(key==='together')explain+='\n'+translated('togetherReason',{meet:q.answer},lang);
  if(key==='clock')explain=translated('clockReason',{...vars,end:q.answer},lang);
  return {prompt:translated(key,vars,lang),display,explain};
 }
 const eventFor=root.VQSeasonFor||(typeof module!=='undefined'&&module.exports?require('./season-calendar.js'):()=>null);
 // Each event spans 12 local dates, two different five-puzzle sets per day.
 // A single calendar slot determines all clues, independently of option order.
 function datedSets(kind,date){
  if(eventFor(date)!==kind)return [];
  const jan=date.getMonth()===0,year=date.getFullYear()-Number(jan);
  const day=jan?5+date.getDate()-1:date.getDate()-(kind==='christmas'?15:27);
  return [0,1].map(index=>({
   id:'holiday:'+kind+':'+year+':'+day+':'+index,
   slot:((day*2+index)*7+year)%24
  }));
 }
 const bells=[[3,4],[3,5],[4,5],[4,6],[5,6],[3,7],[4,7],[5,7],[6,7],[3,8],[5,8],[6,8],
              [7,8],[4,9],[5,9],[6,9],[4,10],[6,10],[8,10],[8,12],[9,12],[10,12],[4,14],[6,14]];
 function makeRound(kind,random=Math.random,slot=Math.floor(random()*24)){
  if(!Number.isInteger(slot)||slot<0||slot>=24)throw new RangeError('Invalid calendar slot');
  const pick=(n,min=0)=>min+Math.floor(random()*n);
  function shuffled(values){
   const result=[...values];
   for(let i=result.length-1;i>0;i--){const j=pick(i+1);[result[i],result[j]]=[result[j],result[i]];}
   return result;
  }
  function puzzle(key,vars,display,solution,explain,options){
   const answer=String(solution);
   if(!options){
    const offset=pick(4);
    options=Array.from({length:4},(_,i)=>solution+((i+offset)%4)-offset);
   }
   return {key,vars,display,answer,explain,options:shuffled(options.map(String))};
  }
  if(kind==='christmas'){
   const symbols=['🌟','🔔','🎁','🎄'],turn=Math.floor(slot/6);
   const sequence=symbols.slice(turn).concat(symbols.slice(0,turn)),position=7+slot,index=(position-1)%4;
   const digits=Array.from({length:4},(_,i)=>String(1+(slot+i*(1+Math.floor(slot/9)*3))%9)),[a,b,c,d]=digits;
   const gift=2+slot%6,bell=4+Math.floor(slot/6),drop=2+slot%4,left=4+Math.floor(slot/4),load=left+drop*3;
   const [first,second]=bells[slot];
   let meet=second;
   while(meet%first)meet+=second;
   const times=step=>Array.from({length:meet/step},(_,i)=>step*(i+1)).join(', ');
   return [
    puzzle('lights',{n:position},sequence.join(' ')+' …',sequence[index],sequence.map((symbol,i)=>(position-index+i)+'\u00a0'+symbol).join('  ')+'\n'+position+' → '+sequence[index],sequence),
    puzzle('label',{},digits.join(' '),d+c+b+a,digits.join(' ')+' → '+[d,c,b,a].join(' '),[d+c+b+a,a+b+c+d,c+d+a+b,b+a+d+c]),
    puzzle('bell',{},'🎁 + 🎁 = '+(gift*2)+'\n🎁 + 🔔 = '+(gift+bell),bell,'🎁 = '+(gift*2)+' ÷ 2 = '+gift+'\n🔔 = '+(gift+bell)+' − '+gift+' = '+bell),
    puzzle('sleigh',{n:drop,load},null,left,'3 × '+drop+' = '+(3*drop)+'\n'+load+' − '+(3*drop)+' = '+left),
    puzzle('together',{a:first,b:second},null,meet,'A: '+times(first)+'\nB: '+times(second),[meet,first+second,meet*2,second])
   ];
  }
  if(kind==='newyear'){
   const seconds=11+(slot*17)%43,stars=3+slot%6,extra=2+Math.floor(slot/6);
   const strikes=5+slot%8,interval=2+Math.floor(slot/8);
   const people=5+(slot*5)%24,pairs=people*(people-1)/2;
   const before=5+slot%12,after=6+(slot*7)%20,start='23:'+(60-before),end=n=>'00:'+String(n).padStart(2,'0');
   return [
    puzzle('midnight',{},'23:59:'+seconds,60-seconds,'60 − '+seconds+' = '+(60-seconds)),
    puzzle('fireworks',{n:extra},[stars,stars+extra,stars+2*extra,'?'].join(' → '),stars+extra*3,stars+2*extra+' + '+extra+' = '+(stars+3*extra)),
    puzzle('chimes',{n:strikes,a:interval},null,(strikes-1)*interval,'('+strikes+' − 1) × '+interval+' = '+(strikes-1)*interval,[strikes*interval,(strikes-1)*interval,strikes*interval+1,(strikes+1)*interval]),
    puzzle('party',{n:people},null,pairs,people+' × '+(people-1)+' ÷ 2 = '+pairs,[pairs,people*2-1,people*(people-1),pairs+1]),
    puzzle('clock',{n:before+after,before,after},start,end(after),null,[after,after+1,after-1,after+10].map(end))
   ];
  }
  throw new RangeError('Unknown seasonal challenge');
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={eventFor,makeRound,languages,copy,present,datedSets};
 if(!root.document)return;
 const doc=root.document,container=()=>doc.getElementById('app'),locale=()=>root.VQLocale?.get()||'en';
 let view=null,round=null,active=true,midnight,request=null;
 const screen=()=>typeof mode==='undefined'?'home':mode;
 const nativeId=()=>root.VQNativeSession?.identityScope;
 const playerId=()=>root.VQPlayer?.identityScope;
 // Reuse the local Free history. No account data is sent or collected here.
 const started=new Set();
 function nextSet(kind){
  const sets=datedSets(kind,new Date()),account=playerId(),history=root.VQFreeQuestionHistory;
  const remaining=history?history.unseen(sets,account):sets.filter(s=>!started.has(account+'|'+s.id));
  const first=remaining[0];
  const item=first||sets[round?.items&&round.setId===sets[0]?.id?1:0];
  return {item,action:!first?'replay':first===sets[0]?'play':'another',account};
 }
 const onPage=node=>node?.isConnected&&container()?.contains(node);
 const visible=()=>active&&doc.visibilityState!=='hidden';
 function text(key,vars={}){
  return copy[key]?translated(key,vars,locale()):root.VQLocale.message('puzzleLab.'+key,vars);
 }
 function el(tag,className,value){
  const node=doc.createElement(tag);node.className=className;
  if(value!==undefined)node.textContent=value;
  return node;
 }
 function button(action,title,run){
  const node=el('button','vh-'+action,title);node.type='button';node.dataset.holidayAction=action;
  node.onclick=()=>{if(onPage(node)&&!node.disabled)run();};
  return node;
 }
 function artwork(kind){
  const node=el('div','vh-art vq-art-'+kind);node.setAttribute('aria-hidden','true');return node;
 }
 function measure(method,...args){
  try{root.VQPlayer?.[method]?.(...args);}catch{/* Score display is independent of reporting. */}
 }
 function stop(){
  request=null;
  if(round&&round.index<5)measure('end',false);
  round=null;view=null;
 }
 function goHome(){stop();if(typeof home==='function')home();}
 function connected(){return onPage(view)&&['holiday','holidayResult'].includes(screen());}
 // One local calendar for the lobby, the event and shared scorecards.
 function setSeason(kind){
  const data=doc.documentElement?.dataset;
  if(!data)return;
  if(kind)data.vqSeason=kind;
  else delete data.vqSeason;
 }
 function portrait(kind=eventFor()){
  return kind==='christmas'?'art-fox-gift.webp':kind==='newyear'?'art-fox-party.webp':'art-fox-star.webp';
 }
 function dressHero(hero,kind=eventFor()){
  const image=hero.querySelector('.quizzy-profile > img');
  if(image&&image.getAttribute('src')!==portrait(kind))image.setAttribute('src',portrait(kind));
  const note=hero.querySelector('.hero-description');
  if(!note)return;
  if(kind){
   if(note.dataset.regularNote===undefined)note.dataset.regularNote=note.textContent;
   note.textContent=text(kind+'Welcome');
  }else if(note.dataset.regularNote!==undefined){
   note.textContent=note.dataset.regularNote;
   delete note.dataset.regularNote;
  }
 }
 function refreshCalendar(){
  root.clearTimeout(midnight);
  if(!visible())return;
  setSeason(eventFor());
  const tomorrow=new Date();tomorrow.setHours(24,0,0,50);
  midnight=root.setTimeout(refreshCalendar,Math.max(100,tomorrow.getTime()-Date.now()));
  if(screen()==='home')mount();
  else if(connected()&&screen()==='holidayResult')render();
 }
 function mount(){
  if(screen()!=='home')return;
  const hero=container()?.querySelector('.lobby-hero');if(!hero)return;
  const previous=container().querySelector('.vq-holiday-banner'),kind=eventFor();
  setSeason(kind);
  dressHero(hero,kind);
  const action=kind&&nextSet(kind).action;
  if(previous&&previous.dataset.holiday===kind&&previous.lang===locale()&&previous.dataset.action===action)return;
  previous?.remove();
  if(!kind)return;
  const section=el('section','vq-holiday-banner');
  section.dataset.holiday=kind;section.dataset.action=action;section.lang=locale();section.setAttribute('aria-labelledby','vh-event-title');
  const intro=el('div','vh-intro'),heading=el('h2','',text(kind));heading.id='vh-event-title';
  intro.append(el('div','vh-date',text('limited')+' · '+text(kind+'Dates')),heading,el('div','vh-info',text('freeUntimed')));
  section.append(artwork(kind),intro,button('play',text(action)+'  →',start));hero.after(section);
 }
 function ageAllowed(){
  try{return !root.VQNativeAge?.enabled||root.VQNativeAge.allowed()===true;}catch{return false;}
 }
 // Keep pending gate callbacks tied to the exact screen, account and button action.
 function authorize(origin,run,event){
  // An explicit retry may choose a different answer before the gate completes.
  if(request?.origin===origin&&request.event===event){request.run=run;request.verify();return;}
  const intent={origin,screen:screen(),native:nativeId(),player:playerId(),event,run};
  request=intent;
  function verify(){
   if(request!==intent||!visible()||!onPage(origin)||screen()!==intent.screen)return;
   if(event&&event!==eventFor()){request=null;refreshCalendar();return;}
   if((intent.native!=null&&intent.native!==nativeId())||(intent.player!=null&&intent.player!==playerId())){
    request=null;if(connected())goHome();return;
   }
   const player=root.VQPlayer;
   try{
    if(!player||typeof player.require!=='function'||typeof player.route!=='function')throw Error();
    if(player.require(verify,player.route('holiday'))!==true||request!==intent)return;
    intent.native=nativeId();intent.player=playerId();
    if(!ageAllowed()){
     if(root.VQNativeAge.require(verify)!==true||request!==intent||!ageAllowed())return;
    }
   }catch{
    request=null;origin.querySelector('.vh-error')?.remove();
    const error=el('p','vh-error',text('accountUnavailable'));error.setAttribute('role','status');origin.append(error);return;
   }
   if(!visible()||!onPage(origin)||screen()!==intent.screen||intent.native!==nativeId()||intent.player!==playerId())return;
   request=null;intent.run();
  }
  // VQPlayer permits one outstanding account lookup. Reuse it on explicit retry.
  intent.verify=verify;verify();
 }
 function start(){
  const kind=eventFor();
  if(!visible()||!kind||!['home','holidayResult'].includes(screen()))return;
  if(screen()==='home')mount();
  const origin=screen()==='home'?container()?.querySelector('.vq-holiday-banner'):view;
  if(!onPage(origin)||(screen()==='holidayResult'&&round?.kind!==kind))return;
  authorize(origin,()=>{
   if(typeof dailyFreshRequest!=='undefined')dailyFreshRequest++;
   if(typeof quizClockStop==='function')quizClockStop();
   const {item,account}=nextSet(kind);
   if(!item)return;
   const items=makeRound(kind,Math.random,item.slot);
   if(root.VQFreeQuestionHistory)root.VQFreeQuestionHistory.reserve([item],account);
   else started.add(account+'|'+item.id);
   round={kind,setId:item.id,items,index:0,choice:null,score:0,native:nativeId(),player:playerId()};
   mode='holiday';measure('begin','logic','home',5);render();
  },kind);
 }
 function belongs(){return round&&round.native===nativeId()&&round.player===playerId();}
 function action(run){
  if(!connected()||screen()!=='holiday'||!visible())return;
  if(!belongs()){goHome();return;}
  authorize(view,()=>{if(belongs())run();else goHome();});
 }
 function answer(option){
  if(round.choice!==null)return;
  action(()=>{
   round.choice=option;
   const right=round.items[round.index].answer===option;
   if(right)round.score++;
   measure('answer',right);render();
  });
 }
 function next(){
  if(round.choice===null)return;
  action(()=>{
   round.index++;round.choice=null;
   if(round.index===5){mode='holidayResult';measure('end',true);}
   render();
  });
 }
 function render(){
  if(!round)return;
  const {kind,items,index,choice,score}=round,done=index===5;
  const panel=el('section','panel vq-holiday-round');
  panel.dataset.holiday=kind;panel.lang=locale();
  const content=done?null:present(items[index],locale());
  const heading=el('h2','vh-heading',done?text('resultTitle'):content.prompt);
  heading.tabIndex=-1;heading.id='vh-prompt';panel.setAttribute('aria-labelledby',heading.id);
  let focus=heading;
  const meta=el('div','vh-meta'),name=el('strong','vh-date',text(kind));
  meta.append(name,button('home','← '+text('home'),goHome));panel.append(meta);
  if(done){
   panel.classList.add('vh-result');
   panel.append(artwork(kind),heading,el('p','vh-final',text('score',{score,total:5})));
   if(kind===eventFor())panel.append(button('again',text(nextSet(kind).action)+'  →',start));
  }else{
   const question=items[index],answered=choice!==null;
   const progress=el('div','vh-progress');
   progress.append(el('span','',text('progress',{current:index+1,total:5})),el('span','',text('score',{score,total:5})));
   const bar=el('progress','vh-meter');bar.max=5;bar.value=index+(answered?1:0);bar.setAttribute('aria-hidden','true');
   panel.append(progress,bar,heading,el('div',copy[question.key+'Board']?'vh-board vh-facts':'vh-board',content.display));
   const buttons=el('div','vh-choices');
   for(const option of question.options){
    const node=button('answer',option,()=>answer(option));
    if(answered){
     node.disabled=true;
     if(option===question.answer){node.classList.add('vh-good');node.append(el('small','','✓ '+text('correctChoice')));}
     else if(option===choice){node.classList.add('vh-miss');node.append(el('small','',text('yourChoice')));}
    }
    buttons.append(node);
   }
   panel.append(buttons);
   if(answered){
    const reason=el('div','vh-reason');
    reason.tabIndex=-1;reason.setAttribute('role','status');
    reason.append(el('strong','',text(choice===question.answer?'correct':'incorrect')),el('div','vh-math',content.explain));
    panel.append(reason,button('next',text(index===4?'seeResult':'next')+'  →',next));
    focus=reason;
   }
  }
  view=panel;container().replaceChildren(panel);
  if(done){
   root.VQPlayPicks?.complete?.('logic',panel,!round.recorded);round.recorded=true;
  }else root.VQQuestionFeedback?.attach(panel,{surface:'minigame',mode:'holiday-'+kind,topic:'general-game',timed:false});
  focus.focus({preventScroll:true});
  (choice!==null?panel.querySelector('.vh-next'):panel).scrollIntoView?.({block:choice!==null?'nearest':'start'});
 }
 function relabel(){
  if(screen()==='home')mount();
  else if(connected()&&belongs())render();
 }
 function checkIdentity(){
  if(connected()&&!belongs())goHome();
  if(request?.native!=null&&request.native!==nativeId())request=null;
 }
 root.addEventListener('vq:home',refreshCalendar);
 root.addEventListener('vq:native-session-changed',checkIdentity);
 root.addEventListener('pagehide',()=>{active=false;root.clearTimeout(midnight);request=null;if(connected())goHome();});
 root.addEventListener('pageshow',()=>{active=true;refreshCalendar();});
 doc.addEventListener('visibilitychange',()=>{if(visible()){checkIdentity();refreshCalendar();}else request=null;});
 setSeason(eventFor());
 root.VQHoliday=Object.freeze({mount,start,stop,relabel,portrait});
})(typeof window==='undefined'?globalThis:window);
