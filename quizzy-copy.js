/* Standalone catalogue so every board, symbol key and explanation switches together. */
(function(root){
 'use strict';
 const locales=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
 const messages={
 title:'Quizzy’s puzzle picks|奇奇的烧脑挑战|奇奇的燒腦挑戰|Los retos de Quizzy|Desafios do Quizzy|Quizzyのひらめき道場|Quizzys Rätselrunde|Les défis de Quizzy|Tantangan Quizzy|Quizzy의 두뇌 도전',
 free:'Free · 10 levels|免费 · 10 关|免費 · 10 關|Gratis · 10 niveles|Grátis · 10 fases|無料・全10問|Gratis · 10 Level|Gratuit · 10 niveaux|Gratis · 10 level|무료 · 10단계',
 foxtrail:'Quizzy’s arrow trail|奇奇箭头路径|奇奇箭頭路徑|La ruta de Quizzy|Trilha de setas do Quizzy|Quizzyの矢印迷路|Quizzys Pfeilpfad|Le parcours de Quizzy|Jalur panah Quizzy|Quizzy의 화살표 길',
 parcels:'Gift box shuffle|礼盒排序|禮盒排序|Ordena los regalos|Ordene os presentes|ギフトの並べ替え|Geschenke ordnen|Les cadeaux en ordre|Urutkan kado|선물 상자 정렬',
 oddcoin:'The odd coin|天平寻异币|天平找異幣|La moneda distinta|A moeda diferente|重さが違うコイン|Die falsche Münze|La pièce intruse|Koin yang berbeda|무게가 다른 동전',
 odds:'Probability traps|概率陷阱|機率陷阱|Trampas de probabilidad|Armadilhas de probabilidade|確率の落とし穴|Wahrscheinlichkeitsfallen|Pièges de probabilité|Jebakan peluang|확률의 함정',
 foxtrailQ:'Which exit will Quizzy reach?|奇奇会到达哪个出口？|奇奇會到達哪個出口？|¿A qué salida llegará Quizzy?|A qual saída Quizzy chegará?|Quizzyがたどり着く出口は？|Welchen Ausgang erreicht Quizzy?|Quelle sortie Quizzy va-t-il atteindre ?|Quizzy sampai di pintu keluar mana?|Quizzy가 도착할 출구는?',
 trail:'Start on the fox. Follow each arrow one square. Double arrows jump two squares, skipping the middle one.|从小狐狸所在格出发。单箭头走一格，双箭头跳两格，忽略中间格。|從小狐狸所在格出發。單箭頭走一格，雙箭頭跳兩格，略過中間格。|Empieza en el zorro. Avanza una casilla por flecha. Las dobles saltan dos e ignoran la intermedia.|Comece na raposa. Ande uma casa por seta. Setas duplas avançam duas, pulando a primeira.|キツネのマスから矢印の方向へ1マス。二重矢印は途中を飛ばして2マス進みます。|Starte beim Fuchs. Gehe pro Pfeil ein Feld. Doppelpfeile springen zwei Felder weit und überspringen die Mitte.|Pars du renard. Avance d’une case par flèche. Une double flèche avance de deux cases en sautant celle du milieu.|Mulai dari rubah. Ikuti panah satu petak. Panah ganda melompat dua petak, lewati petak tengah.|여우가 있는 칸에서 화살표 방향으로 한 칸씩 가세요. 겹화살표는 중간 칸을 건너뛰고 두 칸 갑니다.',
 parcelsQ:'Tap the gifts in order from left to right.|从左到右依次点选礼盒。|從左到右依序點選禮盒。|Toca los regalos en orden de izquierda a derecha.|Toque nos presentes em ordem da esquerda para a direita.|左から順にギフトをタップ。|Tippe die Geschenke von links nach rechts an.|Touche les cadeaux dans l’ordre de gauche à droite.|Ketuk kado berurutan dari kiri ke kanan.|왼쪽부터 순서대로 선물을 누르세요.',
 '<':'{a} is left of {b}|{a} 在 {b} 左边|{a} 在 {b} 左邊|{a} está a la izquierda de {b}|{a} fica à esquerda de {b}|{a}は{b}より左|{a} steht links von {b}|{a} est à gauche de {b}|{a} di kiri {b}|{a}는 {b}보다 왼쪽',
 '+':'{a} is immediately left of {b}|{a} 紧挨着 {b}，在它左边|{a} 緊鄰 {b} 的左側|{a} está justo a la izquierda de {b}|{a} fica logo à esquerda de {b}|{a}は{b}のすぐ左|{a} steht direkt links von {b}|{a} est juste à gauche de {b}|{a} tepat di kiri {b}|{a}는 {b} 바로 왼쪽',
 '!':'{a} and {b} are not neighbours|{a} 和 {b} 不相邻|{a} 和 {b} 不相鄰|{a} y {b} no están juntos|{a} e {b} não são vizinhos|{a}と{b}は隣り合わない|{a} und {b} sind nicht benachbart|{a} et {b} ne sont pas côte à côte|{a} dan {b} tidak bersebelahan|{a}와 {b}는 이웃하지 않음',
 '2':'Exactly one box between {a} and {b}|{a} 和 {b} 中间正好隔一个礼盒|{a} 和 {b} 中間正好隔一個禮盒|Hay una sola caja entre {a} y {b}|Há uma única caixa entre {a} e {b}|{a}と{b}の間はちょうど1個|Genau ein Paket zwischen {a} und {b}|Une seule boîte entre {a} et {b}|Tepat satu kotak di antara {a} dan {b}|{a}와 {b} 사이에 상자가 정확히 하나',
 undo:'Undo|撤销|復原|Deshacer|Desfazer|戻す|Zurück|Annuler|Urungkan|실행 취소',
 check:'Check order|确认顺序|確認順序|Comprobar orden|Conferir ordem|順番を確認|Prüfen|Vérifier|Periksa|순서 확인',
 possible:'Orders left after each clue|逐条应用线索后剩余的排列数|逐條套用線索後剩餘的排列數|Órdenes posibles tras cada pista|Ordens possíveis após cada pista|ヒントごとに残る並び方の数|Mögliche Reihenfolgen nach jedem Hinweis|Ordres possibles après chaque indice|Sisa susunan setelah tiap petunjuk|단서마다 남은 배열 수',
 oddcoinQ:'Which coin differs in weight? All the others weigh the same.|只有一枚硬币重量异常，其余等重。哪一枚异常？|只有一枚硬幣重量異常，其餘等重。是哪一枚？|¿Qué moneda pesa distinto? Las demás pesan lo mismo.|Qual moeda tem peso diferente? As outras pesam o mesmo.|ほかと重さが違うコインが1枚。どれ？|Welche Münze weicht ab? Alle anderen sind gleich schwer.|Quelle pièce a un poids différent ? Les autres ont le même poids.|Koin mana yang beratnya berbeda? Yang lain sama berat.|어느 동전의 무게가 다를까요? 나머지는 무게가 같아요.',
 heavy:'Heavier (+)|偏重（+）|偏重（+）|Más pesada (+)|Mais pesada (+)|重い（+）|Schwerer (+)|Plus lourde (+)|Lebih berat (+)|더 무거움 (+)',
 light:'Lighter (−)|偏轻（−）|偏輕（−）|Más ligera (−)|Mais leve (−)|軽い（−）|Leichter (−)|Plus légère (−)|Lebih ringan (−)|더 가벼움 (−)',
 remain:'Possibilities left after each weighing|每次称量后仍符合条件的硬币|每次秤量後仍符合條件的硬幣|Posibilidades tras cada pesada|Possibilidades após cada pesagem|各計量後に残る候補|Kandidaten nach jeder Wägung|Candidats après chaque pesée|Kandidat setelah tiap penimbangan|각 측정 후 남은 후보',
 oddsQ:'What is the probability?|概率是多少？|機率是多少？|¿Cuál es la probabilidad?|Qual é a probabilidade?|確率は？|Wie hoch ist die Wahrscheinlichkeit?|Quelle est la probabilité ?|Berapa peluangnya?|확률은 얼마일까요?',
 draw:'Draw {n} tokens at random, one at a time. Each available token is equally likely.|随机逐个抽取 {n} 枚筹码，每次每枚可抽筹码等可能。|隨機逐一抽取 {n} 枚籌碼，每次每枚可抽籌碼等可能。|Saca {n} fichas al azar, una a una. Cada ficha disponible tiene la misma probabilidad.|Sorteie {n} fichas, uma por vez. Cada ficha disponível tem a mesma chance.|チップを1枚ずつ計{n}枚引く。毎回、袋の各チップは同じ確率で出る。|Ziehe nacheinander {n} Marken. Bei jedem Zug ist jede verfügbare Marke gleich wahrscheinlich.|Tire {n} jetons un à un. À chaque tirage, chaque jeton disponible a la même chance de sortir.|Ambil {n} keping satu per satu. Setiap keping yang tersedia sama mungkin terambil.|토큰을 한 번에 하나씩 총 {n}개 뽑아요. 매번 주머니 안의 각 토큰이 뽑힐 확률은 같아요.',
 replace:'Put it back each time|每次放回|每次放回|Con reemplazo|Com reposição|毎回戻す|Mit Zurücklegen|Avec remise|Dikembalikan setiap kali|매번 다시 넣음',
 keep:'Do not put it back|抽后不放回|抽後不放回|Sin reemplazo|Sem reposição|戻さない|Ohne Zurücklegen|Sans remise|Tanpa pengembalian|다시 넣지 않음',
 given:'Known fact: at least one ★ was drawn.|已知抽到至少一枚 ★。|已知抽到至少一枚 ★。|Se sabe que salió al menos una ★.|Sabe-se que saiu pelo menos uma ★.|少なくとも1枚は★と分かっている。|Bekannt ist, dass mindestens ein ★ dabei ist.|On sait qu’il y a au moins une ★.|Diketahui minimal satu ★ terambil.|★이 하나 이상 나왔다는 조건입니다.',
 both:'Two stars|两枚都是星星|兩枚都是星星|Dos estrellas|Duas estrelas|2枚とも星|Zwei Sterne|Deux étoiles|Dua bintang|별 두 개',
 one:'Exactly one star|恰好一枚星星|恰好一枚星星|Exactamente una estrella|Exatamente uma estrela|星がちょうど1枚|Genau ein Stern|Exactement une étoile|Tepat satu bintang|별이 정확히 한 개',
 any:'At least one star|至少一枚星星|至少一枚星星|Al menos una estrella|Pelo menos uma estrela|星が1枚以上|Mindestens ein Stern|Au moins une étoile|Minimal satu bintang|별이 한 개 이상',
 same:'All symbols match|图案全部相同|圖案全部相同|Todos los símbolos iguales|Todos os símbolos iguais|すべて同じ記号|Alle Symbole gleich|Tous les symboles identiques|Semua simbol sama|기호가 모두 같음',
 count:'Multiply the choices at each draw. Divide the sum of ✓ rows by the total of all eligible rows.|每一行把各次可选数量相乘。将打勾行的合计除以所有符合已知条件的行的合计。|每一列將各次可選數量相乘。將打勾列的合計除以所有符合已知條件的列的合計。|Multiplica las opciones de cada extracción. Divide la suma de filas ✓ por el total de filas posibles.|Multiplique as opções de cada sorteio. Divida a soma das linhas ✓ pelo total das linhas possíveis.|各回の選択肢の数を掛け、✓の行の合計を条件に合う全行の合計で割ります。|Multipliziere die Auswahlmöglichkeiten je Zug. Teile die Summe der ✓-Zeilen durch die Summe aller zulässigen Zeilen.|Multiplie les choix à chaque tirage. Divise la somme des lignes ✓ par celle de toutes les lignes possibles.|Kalikan banyak pilihan tiap pengambilan. Bagi jumlah baris ✓ dengan total semua baris yang memenuhi syarat.|각 단계의 경우의 수를 곱하세요. ✓ 행의 합을 조건에 맞는 모든 행의 합으로 나눠요.',
 share:'Challenge a friend|考考朋友|考考朋友|Reta a un amigo|Desafie um amigo|友達に挑戦状|Freunde herausfordern|Défier un ami|Tantang teman|친구에게 도전장 보내기',
 copied:'Link copied|链接已复制|連結已複製|Enlace copiado|Link copiado|リンクをコピーしました|Link kopiert|Lien copié|Tautan disalin|링크 복사됨'
 };
 const catalog=Object.fromEntries(locales.map((lang,i)=>[lang,Object.fromEntries(
  Object.entries(messages).map(([key,row])=>[key,row.split('|')[i]]))]));
 if(typeof module!=='undefined'&&module.exports)module.exports=catalog;
 root.VQLocale?.register('quizzy',catalog);
})(typeof window==='undefined'?globalThis:window);
