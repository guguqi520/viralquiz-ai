/* Twist Arcade. Player-selected interactions stay within the tab.
 * Premium editions request a new challenge from the membership service.
 * Only aggregate play events go to the existing gameplay counter. */
(()=>{
'use strict';
const w=window,doc=document;
const languages=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
const locale=()=>w.VQLocale?.get()||'en';
const tr=(...words)=>words[languages.indexOf(locale())]||words[0];
const link=url=>w.VQLocale?.withLocale(url)||url;
const el=(tag,cls='',text='')=>{const node=doc.createElement(tag);node.className=cls;if(text!=='')node.textContent=text;return node;};
const button=(label,click,cls='tw-button')=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',click);return b;};
const games=['rotate','spot','route','mirror','dots','coffee','fish','cards','bell','film'];
const names=()=>[
 tr('Spinning arrows','旋转箭头','旋轉箭頭','Flechas giratorias','Setas giratórias','回転する矢印','Drehende Pfeile','Flèches en rotation','Panah berputar','회전 화살표'),
 tr('Four rounds of differences','四轮找不同','四輪找不同','Cuatro rondas de diferencias','Quatro rodadas de diferenças','間違い探し・全4回','Vier Runden Fehlersuche','Quatre manches de différences','Empat ronde cari beda','틀린 그림 네 판'),
 tr('Reverse the route','反向箭头','反向箭頭','Invierte la ruta','Inverta o caminho','逆向きの矢印','Pfeil umdrehen','Inverse la flèche','Balikkan arah','화살표 뒤집기'),
 tr('Mirror signs','镜像路牌','鏡像路牌','Señales en el espejo','Placas no espelho','鏡の中の標識','Spiegelschilder','Panneaux en miroir','Rambu cermin','거울 속 표지판'),
 tr('Overlapping pairs','重叠数点','重疊數點','Pares solapados','Pares sobrepostos','重なるペア','Überlappende Paare','Paires superposées','Pasangan bertumpuk','겹치는 쌍'),
 tr('Coffee & milk','牛奶咖啡交换','牛奶咖啡交換','Café y leche','Café e leite','ミルクとコーヒー','Kaffee und Milch','Café et lait','Kopi dan susu','커피와 우유'),
 tr('The case of two fish','双鱼奇案','雙魚奇案','El caso de los dos peces','O caso dos dois peixes','二匹の魚の謎','Der Fall der zwei Fische','Le mystère des deux poissons','Misteri dua ikan','두 물고기의 비밀'),
 tr('Move the cards','移牌解谜','移牌解謎','Mueve las cartas','Mova as cartas','カードを動かそう','Karten verschieben','Déplace les cartes','Pindahkan kartu','카드 옮기기'),
 tr('The vault bell','金库铃声','金庫鈴聲','La alarma de la bóveda','O alarme do cofre','金庫のベル','Tresoralarm','La cloche du coffre','Bel brankas','금고의 종소리'),
 tr('Missing film','失踪胶片','失蹤膠片','La película perdida','O filme perdido','消えたフィルム','Verschollener Film','La pellicule perdue','Film yang hilang','사라진 필름')
];
// Short, actionable catalog copy. All ten UI languages share the same game IDs.
const descriptions=()=>[
 tr('Remember each stop and enter the opposite direction.','记住每个停点，填入相反方向。','記住每個停點，填入相反方向。','Recuerda cada parada e indica la dirección opuesta.','Memorize cada parada e indique a direção oposta.','止まった向きを覚えて、反対の向きを入力しよう。','Merke dir jeden Halt und gib die Gegenrichtung ein.','Retiens chaque arrêt et indique la direction opposée.','Ingat setiap titik henti dan masukkan arah sebaliknya.','멈출 때마다 방향을 기억하고 반대 방향을 입력하세요.'),
 tr('Compare two grids and spot the change.','对比两组图案，找出变化。','對比兩組圖案，找出變化。','Compara dos cuadrículas y detecta el cambio.','Compare duas grades e encontre a diferença.','二つのグリッドを比べ、違いを見つけよう。','Vergleiche zwei Felder und finde den Unterschied.','Compare les deux grilles et repère le changement.','Bandingkan dua kisi dan temukan perbedaannya.','두 격자를 비교해 달라진 부분을 찾으세요.'),
 tr('Flip the wrong arrows to return home on the last step.','反转错误的箭头，正好在最后一步回到家。','反轉錯誤的箭頭，正好在最後一步回到家。','Invierte las flechas incorrectas para volver a casa en el último paso.','Inverta as setas erradas para voltar para casa no último passo.','間違った矢印を反転して、最後の一歩で家に戻ろう。','Kehre die falschen Pfeile um und komm mit dem letzten Schritt nach Hause.','Inverse les mauvaises flèches pour rentrer à la maison au dernier pas.','Balik panah yang salah agar tepat sampai di rumah pada langkah terakhir.','잘못된 화살표를 뒤집어 마지막 걸음에 집으로 돌아오세요.'),
 tr('Build the mirror image of a sign, one arrow at a time.','把路牌左右镜像翻转，逐个选出箭头。','把路牌左右鏡像翻轉，逐一選出箭頭。','Recrea el reflejo de la señal flecha por flecha.','Recrie o reflexo da placa, uma seta por vez.','矢印を一つずつ選んで、鏡に映った標識を再現しよう。','Baue das Spiegelbild des Schildes Pfeil für Pfeil nach.','Reproduis le reflet du panneau, flèche par flèche.','Susun bayangan cermin rambu, satu panah setiap kali.','화살표를 하나씩 골라 표지판의 거울상을 완성하세요.'),
 tr('Count matching pairs of neighboring beads in each row.','逐行数出左右相邻的相同珠子有几对。','逐排數出左右相鄰的相同珠子有幾對。','Cuenta los pares de cuentas iguales contiguas en cada fila.','Em cada linha, conte os pares de contas iguais lado a lado.','各行で横に隣り合う同じビーズのペアを数えよう。','Zähle gleiche benachbarte Perlenpaare in jeder Reihe.','Compte les paires de perles identiques côte à côte par ligne.','Hitung pasangan manik yang sama dan bersebelahan di tiap baris.','각 줄에서 가로로 붙은 같은 구슬이 몇 쌍인지 세세요.'),
 tr('Follow the exchange and reason about the mixtures.','追踪交换过程，分析两杯混合液。','追蹤交換過程，分析兩杯混合液。','Sigue el intercambio y razona sobre las mezclas.','Acompanhe a troca e calcule as misturas.','交換の過程を追って混合を考えよう。','Verfolge den Austausch und berechne die Mischung.','Suis les échanges et raisonne sur les mélanges.','Ikuti pertukaran dan hitung campurannya.','교환 과정을 따라 혼합물을 추론하세요.'),
 tr('Open the evidence and draw a deduction.','展开线索，推理案件真相。','展開線索，推理案件真相。','Abre las pistas y saca una conclusión.','Abra as pistas e tire uma conclusão.','証拠を開いて真相を推理しよう。','Öffne die Hinweise und ziehe einen Schluss.','Ouvre les indices et déduis la vérité.','Buka petunjuk dan tarik kesimpulan.','단서를 열어 사건의 진실을 추리하세요.'),
 tr('Rearrange the cards to meet the target.','移动数字卡片，达成目标。','移動數字卡片，達成目標。','Reordena las cartas para alcanzar el objetivo.','Reorganize as cartas para alcançar a meta.','カードを並べ替えて目標を達成しよう。','Ordne die Karten neu, bis das Ziel stimmt.','Réorganise les cartes pour atteindre la cible.','Susun ulang kartu untuk memenuhi target.','카드를 재배열해 목표를 맞추세요.'),
 tr('Use the records to find when the vault opened.','对照记录，推算金库实际开门时间。','對照記錄，推算金庫實際開門時間。','Usa los registros para saber cuándo se abrió la caja fuerte.','Use os registros para descobrir quando o cofre abriu.','記録を照らし合わせ、金庫が開いた時刻を求めよう。','Ermittle anhand der Protokolle, wann der Tresor aufging.','Retrouve l’heure d’ouverture du coffre grâce aux relevés.','Gunakan catatan untuk menentukan kapan brankas terbuka.','기록을 대조해 금고가 실제로 열린 시각을 추리하세요.'),
 tr('Use the fragments to rebuild the film sequence.','利用胶片碎片，复原正确顺序。','利用膠片碎片，復原正確順序。','Usa los fragmentos para reconstruir la secuencia.','Use os fragmentos para reconstruir a sequência.','断片を使ってフィルムの順序を復元しよう。','Setze die Filmfragmente in die richtige Reihenfolge.','Reconstitue la séquence grâce aux fragments.','Gunakan potongan untuk menyusun urutan film.','조각을 이용해 필름 순서를 복원하세요.')
];
const groups=()=>[
 tr('Visual reasoning','视觉推理','視覺推理','Razonamiento visual','Raciocínio visual','視覚推理','Visuelles Denken','Raisonnement visuel','Penalaran visual','시각 추론'),
 tr('Logic & deduction','逻辑推理','邏輯推理','Lógica y deducción','Lógica e dedução','論理と推理','Logik & Deduktion','Logique et déduction','Logika & deduksi','논리와 추리')
];
const title=()=>tr('Twist Arcade','反转游乐场','反轉遊樂場','Giros de ingenio','Virada de jogo','ひらめき広場','Knobelhalle','Arcade des énigmes','Arena teka-teki','반전 놀이터');
const free=()=>tr('Free','免费','免費','Gratis','Grátis','無料','Kostenlos','Gratuit','Gratis','무료');
const member=()=>tr('Premium','会员进阶','會員進階','Premium','Premium','プレミアム','Premium','Premium','Premium','프리미엄');
const hook=()=>tr('Flip a sign, fix a route or solve a mystery.','翻转路牌，修复路线，追查一桩双鱼奇案。','翻轉路牌，修復路線，追查一樁雙魚奇案。','Refleja señales, repara rutas o resuelve un misterio.','Espelhe placas, corrija rotas ou desvende um mistério.','標識を反転させ、道を直して、魚の謎に挑もう。','Spiegle Schilder, ändere Wege und löse einen Fall.','Inverse les panneaux, corrige la route et mène l’enquête.','Balik rambu, perbaiki rute, atau pecahkan misteri.','표지판을 뒤집고 길을 고쳐 미스터리를 풀어 보세요.');
const more=()=>tr("50 puzzles per game. Every 10 puzzles, the challenge gets harder. Each solution includes a technique to try next time.","每种玩法 50 题，每 10 题升一档。答完看推导，学会下次怎么解。","每種玩法 50 題，每 10 題升一級。答完看推導，學會下次怎麼解。","50 retos por juego. La dificultad sube cada 10 retos. Cada solución incluye una técnica para la próxima vez.","50 desafios por jogo. A dificuldade sobe a cada 10. Cada solução ensina uma técnica para a próxima vez.","各ゲーム50問。10問ごとに難しくなります。解説で次に使えるコツも学べます。","50 Aufgaben pro Spiel. Alle 10 Aufgaben steigt die Schwierigkeit. Jede Lösung zeigt dir eine Methode fürs nächste Mal.","50 défis par jeu. La difficulté augmente tous les 10 défis. Chaque solution présente une méthode à réutiliser.","50 soal per permainan. Kesulitan naik setiap 10 soal. Setiap pembahasan mengajarkan teknik untuk soal berikutnya.","게임마다 50문제예요. 10문제마다 난도가 높아져요. 해설을 보며 다음에 활용할 풀이 요령을 배워 보세요.");
const select=()=>tr('Pick a game','选择玩法','選擇玩法','Elige un juego','Escolha um jogo','ゲームを選ぶ','Spiel wählen','Choisis un jeu','Pilih permainan','게임 선택');
const back=()=>tr('All games','全部游戏','所有遊戲','Todos los juegos','Todos os jogos','ゲーム一覧','Alle Spiele','Tous les jeux','Semua permainan','모든 게임');
const next=()=>tr('Next game','下个玩法','下個玩法','Siguiente juego','Próximo jogo','次のゲーム','Nächstes Spiel','Jeu suivant','Permainan berikut','다음 게임');
const again=()=>tr('Play again','再玩一局','再玩一局','Volver a jugar','Jogar novamente','もう一度','Erneut spielen','Rejouer','Main lagi','다시 하기');
const access=()=>tr('Unlock this edition with Premium.','开通会员即可进入进阶版。','開通會員即可進入進階版。','Accede con Premium.','Jogue esta versão com Premium.','このモードはプレミアム限定です。','Mit Premium freischalten.','Débloque cette version avec Premium.','Buka edisi ini dengan Premium.','프리미엄으로 이용하세요.');
const error=()=>tr('Couldn’t open this round. Please try again.','本局暂时无法打开，请重试。','本局暫時無法開啟，請重試。','No se pudo iniciar. Inténtalo de nuevo.','Não foi possível abrir. Tente de novo.','開始できません。もう一度お試しください。','Start fehlgeschlagen. Bitte erneut versuchen.','Impossible d’ouvrir la partie. Réessaie.','Gagal memulai. Coba lagi.','시작할 수 없습니다. 다시 시도하세요.');
const art=['M8 21a13 13 0 1 1 6 10 M3 15l5 6 6-5 M14 21l11-9-2 11-3-4z','M5 5h11v11H5zM24 5h11v11H24zM5 24h11v11H5zM35 29.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0','M5 32h23q6 0 6-6V14q0-5-5-5H9m6-5-6 5 6 6M5 28v8','M20 3v34M4 11h7l5 6-5 6H4zM36 11h-7l-5 6 5 6h7z','M17 20a6 6 0 1 1-12 0 6 6 0 1 1 12 0 M26 20a6 6 0 1 1-12 0 6 6 0 1 1 12 0 M35 20a6 6 0 1 1-12 0 6 6 0 1 1 12 0','M5 14h23v9a10 10 0 0 1-10 10h-3A10 10 0 0 1 5 23zM28 16h3a5 5 0 0 1 0 10h-3M12 9q4-2 1-6M20 9q4-2 1-6M4 36h29','M4 13q11-13 23 0Q15 26 4 13M27 13l8-6v12zM36 28q-11-13-23 0 11 13 23 0M13 28l-8-6v12z','M14 6h19v25H14zM10 11H6v25h20v-2M23 12l5 6-5 6-5-6z','M6 29h28l-4-6v-7a10 10 0 0 0-20 0v7zM20 3v3M16 33q4 6 8 0M4 14q0-5 4-8M36 14q0-5-4-8','M4 6h32v28H4zM4 12h32M4 28h32M12 6v6m8-6v6m8-6v6M12 28v6m8-6v6m8-6v6M17 16l7 4-7 4z'];
function icon(i){
 const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg'),path=doc.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 40 40');svg.setAttribute('aria-hidden','true');path.setAttribute('d',art[i]);svg.append(path);return svg;
}
function mount(){
 const entry=doc.getElementById('twist-entry');if(!entry)return;
 const linkEl=el('a','tw-banner'),caption=el('span','tw-caption');
 linkEl.href=link('index.html?quiz=twists&tier='+(doc.documentElement.dataset.screen==='premium-library'?'premium':'free'));
 caption.append(el('small','',free()+'  /  '+member()),el('strong','',title()),el('span','',hook()));
 const hero=el('span','tw-hero');hero.setAttribute('aria-hidden','true');
 linkEl.append(caption,hero,el('span','tw-fly','→'));entry.replaceChildren(linkEl);
}
let current,view,pro=false;
const allowed=()=>!w.VQNativeAge?.enabled||w.VQNativeAge.allowed();
const visible=()=>typeof mode!=='undefined'&&mode==='twists'&&view?.isConnected;
function stop(){
 const old=current;current=null;
 if(old){old.abort.abort();if(old.playing)w.VQPlayer?.end(false);}
 view=null;
}
function frame(lobbyMode){
 const shell=el('section',pro?'tw-shell tw-premium':'tw-shell'),bar=el('div','tw-bar');
 shell.classList.toggle('tw-lobby',lobbyMode);
 bar.append(button('← '+(lobbyMode?back():select()),lobbyMode?()=>home():()=>lobby(),'tw-minor'),el('span','tw-tag',lobbyMode?tr('10 games','10 种玩法','10 種玩法','10 juegos','10 jogos','全10種','10 Spiele','10 jeux','10 permainan','게임 10종'):(pro?member():free())));
 shell.append(bar);app.replaceChildren(shell);view=shell;
 shell.tabIndex=-1;shell.focus({preventScroll:true});shell.scrollIntoView({block:'start',behavior:'instant'});
 return shell;
}
const FREE_LIMIT=10,PRO_LIMIT=50;
const freeDeck=[328420148,608911262,882968082,403232835,1662484898,1256758694,1926250519,1649358938,769335825,1696174164];
const savedCounts=new Map();
const progressKey=(owner,id)=>(pro?'vqTwistMemberV1:':'vqTwistCountV1:')+owner+':'+id;
function countFor(owner,id){
 if(!owner)return 0;
 const key=progressKey(owner,id);
 let n=savedCounts.get(key)||0;
 try{const stored=Number(localStorage.getItem(key));if(Number.isInteger(stored)&&stored>=0&&stored<=(pro?PRO_LIMIT:FREE_LIMIT))n=Math.max(n,stored);}catch{}
 return n;
}
function complete(owner,id,index){
 const n=pro?(index+1)%PRO_LIMIT:Math.min(FREE_LIMIT,Math.max(countFor(owner,id),index+1)),key=progressKey(owner,id);
 savedCounts.set(key,n);try{localStorage.setItem(key,String(n));}catch{}
}
const priceLink=()=>link('plans.html')+(w.VQNative||w.Capacitor||w.VQNativeSession?'#native-plan-comparison':'#membership-plans');
const checking=()=>tr('Checking membership…','正在核实会员资格…','正在核實會員資格…','Verificando acceso…','Verificando acesso…','会員情報を確認中…','Zugang wird geprüft…','Vérification en cours…','Memeriksa akses…','멤버십 확인 중…');
const advance=()=>tr('Next puzzle','下一题','下一題','Siguiente reto','Próximo desafio','次の問題','Nächstes Rätsel','Énigme suivante','Soal berikutnya','다음 문제');
const full=()=>tr('10 complete. Opening Premium…','已完成 10 题，即将进入会员进阶…','已完成 10 題，即將進入會員進階…','10 retos completados. Abriendo Premium…','10 desafios concluídos. Abrindo Premium…','全10問終了。プレミアムへ…','10 geschafft. Premium wird geöffnet…','10 défis terminés. Ouverture de Premium…','10 selesai. Membuka Premium…','10문제 완료. 프리미엄으로 이동 중…');
const freeNote=()=>tr('10 free challenges per game. Finish all ten to continue with Premium.','每种玩法免费 10 题，完成后进入会员进阶。','每種玩法免費 10 題，完成後進入會員進階。','10 retos gratis por juego. Continúa con Premium.','10 desafios grátis por jogo. Continue com Premium.','各ゲーム10問無料。その後はプレミアムへ。','10 kostenlose Aufgaben je Spiel. Danach geht es mit Premium weiter.','10 défis gratuits par jeu. Continue avec Premium.','10 tantangan gratis per permainan. Lanjutkan dengan Premium.','게임별 10문제 무료. 이후 프리미엄으로 계속하세요.');
function difficulty(stage){
 const line=el('div','tw-difficulty');
 const name=tr('Difficulty','难度','難度','Dificultad','Dificuldade','難易度','Schwierigkeit','Difficulté','Tingkat kesulitan','난이도');
 line.append(el('span','',name+'  '+(stage+1)+' / 5'));
 const meter=el('div','tw-meter');meter.setAttribute('aria-hidden','true');
 for(let i=0;i<5;i++)meter.append(el('i',i<=stage?'tw-filled':''));
 line.append(meter);return line;
}
const coaching=()=>tr('How to tackle it','解题技巧','解題技巧','Estrategia','Estratégia','解き方のコツ','Lösungsstrategie','Méthode','Teknik penyelesaian','풀이 요령');
function markCounts(){
 if(!visible())return;
 for(const b of view.querySelectorAll('[data-twist]')){
  const n=countFor(w.VQPlayer?.identityScope,b.dataset.twist);
  b.querySelector('.tw-level').textContent=pro?member()+' · '+n+' / 50':n===FREE_LIMIT?'✓ 10 / 10':n+' / 10';
  b.classList.toggle('tw-complete',!pro&&n===FREE_LIMIT);
  b.style.setProperty('--tw-progress',Math.min(100,Math.max(0,n/(pro?PRO_LIMIT:FREE_LIMIT)*100))+'%');
 }
}
function syncTier(){
 try{
  const u=new URL(location.href);u.searchParams.set('quiz','twists');u.searchParams.set('tier',pro?'premium':'free');u.searchParams.delete('level');
  history.replaceState(history.state,'',u);
 }catch{}
}
// A tap always gives immediate feedback. A failed network check never starts a purchase.
async function premiumPage(id=null){
 if(!visible())return;
 const before=view,scope=w.VQNativeSession?.identityScope;
 const status=el('div','tw-access',checking());status.setAttribute('role','status');
 if(before.querySelector('.tw-access[aria-busy]'))return;
 before.querySelector('.tw-access')?.remove();status.setAttribute('aria-busy','true');
 const anchor=before.querySelector('.tw-result')||before.querySelector('.tw-head')||before.querySelector('.tw-bar');
 anchor.after(status);status.scrollIntoView({block:'nearest',behavior:'instant'});
 const valid=()=>before===view&&visible()&&status.isConnected&&scope===w.VQNativeSession?.identityScope;
 const plans=()=>{if(valid())location.assign(priceLink());};
 try{
  const ok=await w.VQPlayer.ensure();if(!valid())return;
  if(!ok){plans();return;}
  const owner=w.VQPlayer.identityScope;
  if(!owner)throw Error('no session');
  if(!allowed()){
   status.remove();w.VQNativeAge.require(()=>{if(view===before)premiumPage(id);});return;
  }
  const data=await w.VQPlayer.twistRound('access',owner,0);
  if(!valid())return;
  if(owner!==w.VQPlayer.identityScope)throw Error('session changed');
  if(data?.reason==='membership'){plans();return;}
  if(data?.ok!==true)throw Error('no access status');
  pro=true;syncTier();lobby();
  if(id)play(id);
  else {const first=view.querySelector('.tw-card');first?.focus({preventScroll:true});}
 }catch{
  if(!valid())return;
  status.removeAttribute('aria-busy');
  const a=el('a','tw-go',member()+' →');a.href=priceLink();
  status.replaceChildren(el('p','',error()),button(again(),()=>premiumPage(id),'tw-minor'),a);
 }
}
// Original illustrations are atmosphere only; none encode a puzzle answer.
const foxName=()=>tr('Quizzy','折纸狐奇奇','摺紙狐奇奇','Quizzy','Quizzy','Quizzy','Quizzy','Quizzy','Quizzy','Quizzy');
const sceneNote=()=>tr('Scene illustration · not a clue','场景插画 · 不作为解题线索','場景插畫 · 不作為解題線索','Ilustración · no es una pista','Ilustração · não é uma pista','場面イラスト・ヒントではありません','Szenenbild · kein Hinweis','Illustration · pas un indice','Ilustrasi · bukan petunjuk','장면 그림 · 단서 아님');
function sceneArt(id,cls=''){const img=el('img',cls);img.src='art-tw-'+id+'.webp';img.alt='';img.decoding='async';return img}
function foxArt(id,cls){const img=el('img',cls);img.src='art-fox-'+(['fish','bell','film'].includes(id)?'detective':['rotate','route'].includes(id)?'sprint':['spot','mirror','dots'].includes(id)?'lantern':'book')+'.webp';img.alt='';return img}
function gameScene(id){
 const scene=el('figure','tw-scene'),picture=el('div','tw-scene-picture'),art=sceneArt(id),fox=foxArt(id,'tw-scene-fox');
 picture.append(art,fox);
 const caption=el('figcaption','tw-scene-caption'),note=el('span','',sceneNote());
 const name=el('strong','',foxName());caption.append(name,note);scene.append(picture,caption);return scene
}
// One reusable player in the lobby. Switching a film never starts a round.
let selectedFilm='cards';
function screeningRoom(){
 const room=el('section','tw-cinema'),controls=el('div','tw-cinema-controls'),slot=el('div','tw-film-slot');
 const title=tr('Short films','短片','短片','Cortos','Curtas','ショート映像','Kurzfilme','Courts métrages','Film pendek','단편 영상');
 const list=['cards',...games.filter(id=>id!=='cards')],labels=names();
 const choice=el('select','tw-film-picker');
 choice.setAttribute('aria-label',tr('Choose a film','选择短片','選擇短片','Elige un corto','Escolha um curta','映像を選ぶ','Kurzfilm wählen','Choisir un film','Pilih film','영상 선택'));
 for(const id of list){
  const option=el('option','',labels[games.indexOf(id)]);option.value=id;choice.append(option)
 }
 const count=el('span','tw-film-count'),nav=el('div','tw-film-nav');
 const prev=button('‹',()=>step(-1),'tw-film-skip'),next=button('›',()=>step(1),'tw-film-skip');
 prev.setAttribute('aria-label',tr('Previous film','上一部','上一部','Corto anterior','Curta anterior','前の映像','Vorheriger Film','Film précédent','Film sebelumnya','이전 영상'));
 next.setAttribute('aria-label',tr('Next film','下一部','下一部','Siguiente corto','Próximo curta','次の映像','Nächster Film','Film suivant','Film berikutnya','다음 영상'));
 const go=button('',()=>play(selectedFilm),'tw-film-game');
 const action=tr('Play','去玩','去玩','Jugar','Jogar','プレイ','Spielen','Jouer','Main','게임 시작');
 function show(id,update=true){
  if(!list.includes(id))return;
  slot.querySelector('video')?.pause();
  selectedFilm=id;choice.value=id;
  count.textContent=title+'  '+String(list.indexOf(id)+1).padStart(2,'0')+' / 10';
  const label=labels[games.indexOf(id)];
  go.textContent=action+' · '+label+' →';
  slot.replaceChildren(w.VQGameFilm(id==='cards'?'sleight':id,locale(),id==='cards'?undefined:label));
  if(update)try{
   const url=new URL(location.href);url.searchParams.set('quiz','twists');url.searchParams.set('clip',id);url.searchParams.delete('level');
   history.replaceState(history.state,'',url);
  }catch{}
 }
 function step(delta){show(list[(list.indexOf(selectedFilm)+delta+list.length)%list.length])}
 choice.addEventListener('change',()=>show(choice.value));
 room.setAttribute('aria-label',title);count.setAttribute('aria-live','polite');
 nav.append(prev,choice,next);controls.append(count,nav);room.append(controls,slot,go);show(selectedFilm,false);
 return room
}

function lobby(){
 stop();mode='twists';w.VQGameAudio?.setScene('twist');const shell=frame(true);
 const tabs=el('div','tw-tabs');
 for(const [value,label] of [[false,free()],[true,member()]]){
  const b=button(label,()=>{if(value){premiumPage();return;}pro=false;syncTier();lobby();},'tw-tab');
  b.setAttribute('aria-pressed',String(value===pro));tabs.append(b);
 }
 shell.classList.toggle('tw-premium',pro);
 const head=el('div','tw-head tw-lobby-hero'),copy=el('div','tw-heading-copy'),artwork=el('div','tw-lobby-art');
 artwork.setAttribute('role','img');artwork.setAttribute('aria-label',foxName());
 copy.append(el('h1','',title()),el('p','tw-summary',pro?more():freeNote()));
 head.append(copy,artwork);shell.append(head);if(w.VQGameFilm)shell.append(screeningRoom());shell.append(tabs);
 const labels=names(),details=descriptions(),sections=groups();
 for(let g=0;g<2;g++){
  const section=el('section','tw-group'),heading=el('h2','tw-group-title',sections[g]),list=el('div','tw-list');
  section.append(heading,list);
  for(let i=g*5;i<g*5+5;i++){
   const id=games[i],b=button('',()=>play(id),'tw-card');b.dataset.twist=id;
   const figure=el('span','tw-card-art'),body=el('span','tw-card-copy'),status=el('span','tw-card-status'),progress=el('span','tw-card-progress');
   figure.setAttribute('aria-hidden','true');const image=sceneArt(id,'tw-card-image');image.loading='lazy';image.addEventListener('error',()=>image.remove());figure.append(image,icon(i));
   progress.setAttribute('aria-hidden','true');progress.append(el('span','tw-progress-fill'));
   status.append(el('span','tw-level',pro?member()+'  →':'0 / 10'),progress);
   body.append(el('strong','',labels[i]),el('span','tw-card-description',details[i]),status);
   b.append(figure,body);list.append(b);
  }
  shell.append(section);
 }
 markCounts();
 if(!w.VQPlayer?.identityScope)w.VQPlayer?.ensure?.().then(()=>{if(view===shell)markCounts();}).catch(()=>{});
}
function play(id){
 if(!visible()||!games.includes(id)||doc.hidden)return;
 const before=view,prior=pro;
 const dest='index.html?quiz=twists&tier='+(pro?'premium':'free')+'&level='+id;
 if(!w.VQPlayer?.require(()=>{if(before===view&&pro===prior)play(id);},dest))return;
 const owner=w.VQPlayer.identityScope;if(!owner||!allowed())return;
 const index=pro?countFor(owner,id)%PRO_LIMIT:countFor(owner,id);
 if(!pro&&index>=FREE_LIMIT){premiumPage(id);return;}
 const stage=Math.min(4,Math.floor(index/(pro?10:2)));
 let method='';
 const teach=value=>{if(pro&&typeof value==='string')method=value.trim();};
 stop();const shell=frame(false),i=games.indexOf(id);
 shell.querySelector('.tw-tag').textContent=(pro?member():free())+'  ·  '+(index+1)+' / '+(pro?PRO_LIMIT:FREE_LIMIT);
 const r={id,owner,scope:w.VQNativeSession?.identityScope,abort:new AbortController(),playing:false,done:false};
 current=r;
 const valid=()=>r===current&&visible()&&allowed()&&w.VQPlayer.identityScope===owner&&w.VQNativeSession?.identityScope===r.scope;
 const active=()=>valid()&&!r.done&&!r.abort.signal.aborted;
 const top=el('div','tw-title');top.append(icon(i),el('h1','',names()[i]));shell.append(top,gameScene(id));w.VQGameAudio?.setScene('twist');
 const root=el('section','tw-stage');root.dataset.game=id;shell.append(root);
 function unavailable(locked){
  if(!valid()){if(r===current)lobby();return;}
  // Remove the expired round's input guard before placing navigation
  // and retry controls in the same stage.
  for(const type of guardedEvents)root.removeEventListener(type,guard,true);
  r.abort.abort();if(r.playing)w.VQPlayer.end(false);r.playing=false;
  shell.querySelector('.tw-difficulty')?.remove();
  root.replaceChildren(el('p','tw-prompt',locked?access():error()));
  if(locked){
   const a=el('a','tw-go',member()+' →');a.href=priceLink();
   const topLink=el('a','tw-tag tw-minor',member()+' →');topLink.href=a.href;
   shell.querySelector('.tw-tag').replaceWith(topLink);
   root.append(a,button(free(),()=>{pro=false;syncTier();play(id);},'tw-minor'));
  }else root.append(button(again(),()=>play(id),'tw-go'));
 }
 function finish(correct,explanation){
  if(!active()){if(r===current&&!valid())lobby();return;}
  r.done=true;r.playing=false;
  root.inert=true;w.VQPlayer.answer(!!correct,false);w.VQPlayer.end(true);
  const result=el('section','tw-result');result.dataset.outcome=correct?'solved':'review';result.tabIndex=-1;result.setAttribute('role','status');
  result.append(el('h2','',correct?tr('Solved!','推理正确！','推理正確！','¡Resuelto!','Acertou!','正解！','Gelöst!','Bravo !','Benar!','정답!'):tr('See how it works','一起来复盘','一起來復盤','Cómo se resuelve','Como resolver','解き方','So geht’s','La solution','Cara memecahkan','풀이 보기')),el('p','',explanation));
  if(pro&&method){
   const lesson=el('aside','tw-technique');
   lesson.append(el('h3','',coaching()),el('p','',method));
   result.append(lesson);
  }
  const actions=el('div','tw-actions');
  if(pro){
   complete(owner,id,index);
   actions.append(button(next(),()=>play(games[(i+1)%games.length]),'tw-minor'),button(index+1===PRO_LIMIT?again():advance()+'  '+(index+2)+' / 50 →',()=>play(id),'tw-go'));
  }
  else{
   complete(owner,id,index);
   if(index+1>=FREE_LIMIT){
    const note=el('p','tw-note',full());note.setAttribute('role','status');result.append(note);
    const go=()=>{if(valid()&&!r.abort.signal.aborted)premiumPage(id);};
    const delay=setTimeout(go,3800);
    r.abort.signal.addEventListener('abort',()=>clearTimeout(delay),{once:true});
    actions.append(button(select(),()=>lobby(),'tw-minor'),button(member()+' →',()=>{clearTimeout(delay);go();},'tw-go'));
   }else actions.append(button(select(),()=>lobby(),'tw-minor'),button(advance()+'  '+(index+2)+' / '+FREE_LIMIT+' →',()=>play(id),'tw-go'));
  }
  result.append(actions);shell.append(result);
  result.focus({preventScroll:true});result.scrollIntoView({block:'nearest',behavior:'instant'});
 }
 async function begin(){
  root.setAttribute('aria-busy','true');root.append(el('p','tw-loader','●  ●  ●'));
  try{
   const data=pro?await w.VQPlayer.twistRound(id,owner,index):{ok:true,seed:freeDeck[index]};
   if(!valid()){if(current===r)lobby();return;}
   if(!data?.ok){unavailable(data?.reason==='membership');return;}
   if(!Number.isSafeInteger(data.seed)||data.seed<=0||data.seed>2147483647||typeof w.VQTwists?.[id]!=='function')throw Error('invalid round');
   let state=data.seed;
   const rand=n=>{if(!Number.isSafeInteger(n)||n<=0)throw Error('invalid range');state^=state<<13;state^=state>>>17;state^=state<<5;return Math.floor((state>>>0)/4294967296*n);};
   if(pro&&id==='fish'){
    if(!/^(?:shade|pane|[abcde](?:0[1-9]|10))$/.test(data.extra?.id)||data.extra.lines?.length!==8||data.extra.lines.some(row=>!Array.isArray(row)||row.length!==10||row.some(text=>typeof text!=='string'||!text.length)))throw Error('invalid story');
    if(Array.isArray(data.extra.method)&&data.extra.method.length===languages.length)teach(tr(...data.extra.method));

   }
   root.replaceChildren();root.before(difficulty(stage));r.playing=true;
   w.VQPlayer.begin(pro?'premium':i<5?'visual':'logic','home',1);
   w.VQTwists[id]({root,pro,index,stage,teach,seed:data.seed,extra:data.extra||null,lang:locale(),tr,el,button,rand,finish,active,signal:r.abort.signal});
  }catch{unavailable(false);}finally{root.removeAttribute('aria-busy');}
 }
 const guard=e=>{if(!active()){e.stopImmediatePropagation();e.preventDefault();if(current===r&&!valid())lobby();}};
 const guardedEvents=['click','pointerdown','keydown','input'];
 for(const type of guardedEvents)root.addEventListener(type,guard,true);
 begin();
}
function open(params=new URLSearchParams()){
 selectedFilm=games.includes(params.get('clip'))?params.get('clip'):'cards';
 pro=params.get('tier')==='premium';lobby();
 const id=params.get('level');if(games.includes(id))play(id);
}
function leave(){if(current&&visible())lobby();}
w.addEventListener('pagehide',leave);
w.addEventListener('vq:native-session-changed',()=>{if(current&&current.scope!==w.VQNativeSession?.identityScope)leave();else if(visible())markCounts();});
w.addEventListener('vq:native-age-state',()=>{if(!allowed())leave();});
doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&current&&current.owner!==w.VQPlayer?.identityScope)leave();});
if(doc.documentElement.dataset.screen!=='index')mount();
w.VQTwistArcade=Object.freeze({mount,open,stop});
})();
