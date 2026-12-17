/* Two original, offline, five-puzzle events. Calendar boundaries follow device time.
   No custom analytics, reward entitlement, or separate player storage. */
(function(root){
 'use strict';
 const languages=['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko'];
 const copy={
  christmas:['Christmas workshop','圣诞礼物工坊','聖誕禮物工坊','Taller de Navidad','Oficina de Natal','クリスマス工房','Weihnachtswerkstatt','L’atelier de Noël','Bengkel Natal','크리스마스 공방'],
  newyear:['New Year countdown','跨年倒计时','跨年倒數','Cuenta atrás de Año Nuevo','Contagem regressiva de Ano-Novo','新年のカウントダウン','Neujahrs-Countdown','Compte à rebours du Nouvel An','Hitung mundur Tahun Baru','새해 카운트다운'],
  christmasDates:['Dec 15–26','12月15日–26日','12月15日–26日','15–26 dic','15–26 dez','12月15日〜26日','15.–26. Dez.','15–26 déc.','15–26 Des','12월 15일~26일'],
  newyearDates:['Dec 27 – Jan 7','12月27日–1月7日','12月27日–1月7日','27 dic – 7 ene','27 dez – 7 jan','12月27日〜1月7日','27. Dez. – 7. Jan.','27 déc. – 7 janv.','27 Des – 7 Jan','12월 27일~1월 7일'],
  limited:['Limited challenge','节日限定挑战','節日限定挑戰','Reto por tiempo limitado','Desafio por tempo limitado','期間限定チャレンジ','Saisonale Herausforderung','Défi à durée limitée','Tantangan terbatas','기간 한정 도전'],
  lights:['The lights repeat in groups of four. Which light is number {n}?','彩灯每四盏一组循环，第 {n} 盏是什么？','彩燈每四盞一組循環，第 {n} 盞是什麼？','Las luces se repiten cada cuatro. ¿Cuál es la número {n}?','As luzes se repetem em grupos de quatro. Qual é a de número {n}?','ライトは4個ずつ繰り返します。{n}番目はどれ？','Die Lichter wiederholen sich in Vierergruppen. Welches ist Nummer {n}?','Les lumières se répètent par groupes de quatre. Quelle est la lumière nº {n} ?','Lampu berulang setiap empat buah. Apa lampu ke-{n}?','조명이 네 개씩 반복돼요. {n}번째는 무엇일까요?'],
  label:['Read the gift code from right to left. Which code opens the box?','从右往左读礼盒密码，哪一组能开锁？','從右往左讀禮盒密碼，哪一組能開鎖？','Lee la clave del regalo de derecha a izquierda. ¿Qué clave abre la caja?','Leia a senha do presente da direita para a esquerda. Qual abre a caixa?','プレゼントの暗証番号を右から左に読むと？','Lies den Geschenkcode von rechts nach links. Welcher Code öffnet die Schachtel?','Lis le code du cadeau de droite à gauche. Quel code ouvre la boîte ?','Baca kode kado dari kanan ke kiri. Kode mana yang membuka kotak?','선물 상자의 암호를 오른쪽부터 왼쪽으로 읽으면 어떻게 될까요?'],
  bell:['How many points is one bell worth?','一个铃铛值几分？','一個鈴鐺值幾分？','¿Cuántos puntos vale una campana?','Quantos pontos vale um sino?','ベル1個は何点？','Wie viele Punkte zählt eine Glocke?','Combien de points vaut une cloche ?','Berapa nilai satu lonceng?','종 하나는 몇 점일까요?'],
  sleigh:['The sleigh drops off {n} gifts at each house. How many are left after the third stop?','雪橇每到一家送出 {n} 件礼物，送完第三家还剩几件？','雪橇每到一家送出 {n} 件禮物，送完第三家還剩幾件？','El trineo deja {n} regalos en cada casa. ¿Cuántos quedan tras la tercera parada?','O trenó deixa {n} presentes em cada casa. Quantos restam após a terceira parada?','そりは1軒につき{n}個のプレゼントを届けます。3軒目を終えると残りは何個？','Der Schlitten liefert pro Haus {n} Geschenke. Wie viele bleiben nach dem dritten Halt?','Le traîneau laisse {n} cadeaux par maison. Combien en reste-t-il après le troisième arrêt ?','Kereta salju mengantar {n} kado per rumah. Berapa sisa kado setelah rumah ketiga?','썰매가 집마다 선물을 {n}개씩 배달해요. 세 번째 집까지 배달하면 몇 개가 남을까요?'],
  together:['Two bells ring together now, then every {a} and {b} seconds. In how many seconds will they next ring together?','两只铃铛刚一起响过，之后分别每 {a} 秒和 {b} 秒响一次。再过几秒首次同时响？','兩個鈴鐺剛一起響過，之後分別每 {a} 秒和 {b} 秒響一次。再過幾秒首次同時響？','Dos campanas suenan a la vez y luego cada {a} y {b} segundos. ¿En cuántos segundos volverán a coincidir por primera vez?','Dois sinos tocam juntos e depois a cada {a} e {b} segundos. Daqui a quantos segundos voltarão a tocar juntos pela primeira vez?','同時に鳴ったベルがそれぞれ{a}秒、{b}秒おきに鳴ります。次に同時に鳴るのは何秒後？','Zwei Glocken läuten jetzt zusammen, dann alle {a} bzw. {b} Sekunden. Nach wie vielen Sekunden läuten sie erstmals wieder zusammen?','Deux cloches sonnent ensemble, puis toutes les {a} et {b} secondes. Dans combien de secondes sonneront-elles de nouveau ensemble pour la première fois ?','Dua lonceng berbunyi bersama, lalu tiap {a} dan {b} detik. Berapa detik lagi keduanya pertama kali berbunyi bersama?','두 종이 동시에 울린 뒤 각각 {a}초, {b}초마다 울려요. 몇 초 뒤에 처음으로 다시 함께 울릴까요?'],
  midnight:['How many seconds until the new year?','离新年零点还有几秒？','離新年零點還有幾秒？','¿Cuántos segundos faltan para el Año Nuevo?','Quantos segundos faltam para o Ano-Novo?','新年まであと何秒？','Wie viele Sekunden sind es noch bis Neujahr?','Combien de secondes avant le Nouvel An ?','Berapa detik lagi menuju tahun baru?','새해까지 몇 초 남았을까요?'],
  fireworks:['Each burst has {n} more stars than the last. How many in the fourth burst?','每束烟花比前一束多 {n} 颗星，第四束有几颗？','每束煙火比前一束多 {n} 顆星，第四束有幾顆？','Cada estallido tiene {n} estrellas más que el anterior. ¿Cuántas hay en el cuarto?','Cada explosão tem {n} estrelas a mais que a anterior. Quantas há na quarta?','花火の星が毎回{n}個ずつ増えます。4回目は何個？','Jede Rakete zeigt {n} Sterne mehr als die vorige. Wie viele zeigt die vierte?','Chaque feu produit {n} étoiles de plus que le précédent. Combien pour le quatrième ?','Setiap letusan menambah {n} bintang dari sebelumnya. Ada berapa di letusan keempat?','폭죽이 터질 때마다 별이 {n}개씩 늘어나요. 네 번째에는 몇 개일까요?'],
  chimes:['The clock strikes {n} times, {a} seconds apart. How many seconds pass from the first strike to the last?','钟声响 {n} 次，间隔 {a} 秒。从第一声到最后一声共几秒？','鐘聲響 {n} 次，間隔 {a} 秒。從第一聲到最後一聲共幾秒？','El reloj da {n} campanadas separadas por {a} segundos. ¿Cuántos segundos pasan entre la primera y la última?','O relógio dá {n} badaladas com intervalos de {a} segundos. Quantos segundos se passam da primeira à última?','時計の鐘が{a}秒おきに{n}回鳴ります。最初から最後まで何秒？','Die Uhr schlägt {n} Mal im Abstand von {a} Sekunden. Wie viele Sekunden vergehen vom ersten bis zum letzten Schlag?','L’horloge sonne {n} fois à {a} secondes d’intervalle. Combien de secondes séparent le premier coup du dernier ?','Jam berdentang {n} kali dengan jeda {a} detik. Berapa detik dari dentang pertama hingga terakhir?','시계가 {a}초 간격으로 {n}번 울려요. 첫 소리부터 마지막 소리까지 몇 초일까요?'],
  party:['At the party, {n} friends high-five each other once per pair. How many high-fives in all?','跨年派对上，{n} 位朋友每两人击掌一次，共击掌几次？','跨年派對上，{n} 位朋友每兩人擊掌一次，共擊掌幾次？','En la fiesta, {n} amigos chocan las manos una vez por pareja. ¿Cuántos choques hay en total?','Na festa, {n} amigos batem as mãos uma vez por dupla. Quantos toques ao todo?','パーティーで{n}人の友達が全員と1回ずつハイタッチ。全部で何回？','Auf der Party klatschen sich {n} Freunde paarweise einmal ab. Wie viele High Fives sind das?','À la fête, {n} amis se tapent dans la main une fois par paire. Combien de fois en tout ?','Di pesta, {n} teman saling tos satu kali per pasangan. Berapa kali tos semuanya?','파티에서 친구 {n}명이 두 사람씩 짝을 지어 서로 한 번씩 하이파이브해요. 모두 몇 번일까요?'],
  clock:['The fireworks end {n} minutes after this time. What time is it then?','从这个时刻起再过 {n} 分钟烟花结束，那时是几点？','從這個時刻起再過 {n} 分鐘煙火結束，那時是幾點？','Los fuegos artificiales terminan {n} minutos después de esta hora. ¿Qué hora será?','Os fogos terminam {n} minutos após este horário. Que horas serão?','表示時刻の{n}分後に花火が終わります。何時何分？','Das Feuerwerk endet {n} Minuten später. Wie spät ist es dann?','Le feu d’artifice finit {n} minutes après cette heure. Quelle heure sera-t-il ?','Kembang api berakhir {n} menit setelah waktu ini. Pukul berapa saat itu?','표시된 시각에서 {n}분 뒤에 불꽃놀이가 끝나요. 그때는 몇 시 몇 분일까요?']
 };
 function eventFor(date=new Date()){
  const month=date.getMonth()+1,day=date.getDate();
  if(month===12&&day>=15&&day<=26)return 'christmas';
  if((month===12&&day>=27)||(month===1&&day<=7))return 'newyear';
  return null;
 }
 function makeRound(kind,random=Math.random){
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
   const sequence=shuffled(['🌟','🔔','🎁','🎄']),position=pick(14,7),index=(position-1)%4;
   const digits=shuffled('123456789').slice(0,4),[a,b,c,d]=digits;
   const gift=pick(6,2),bell=pick(5,4),drop=pick(4,2),left=pick(10,4),load=left+drop*3;
   const [first,second,meet]=[[4,6,12],[6,9,18],[3,5,15],[4,5,20],[6,8,24]][pick(5)];
   const times=step=>Array.from({length:meet/step},(_,i)=>step*(i+1)).join(' · ');
   return [
    puzzle('lights',{n:position},sequence.join(' ')+' …',sequence[index],position+' = 4 × '+Math.floor((position-1)/4)+' + '+(index+1)+' → '+sequence[index],sequence),
    puzzle('label',{},'🎁  '+digits.join(' '),d+c+b+a,digits.join(' ')+' → '+[d,c,b,a].join(' '),[d+c+b+a,a+b+c+d,c+d+a+b,b+a+d+c]),
    puzzle('bell',{},'🎁 + 🎁 = '+(gift*2)+'\n🎁 + 🔔 = '+(gift+bell),bell,'🎁 = '+(gift*2)+' ÷ 2 = '+gift+'\n🔔 = '+(gift+bell)+' − '+gift+' = '+bell),
    puzzle('sleigh',{n:drop},'🎁 × '+load+' → 🏠 🏠 🏠',left,load+' − 3 × '+drop+' = '+left),
    puzzle('together',{a:first,b:second},'🔔 × '+first+'    🔔 × '+second,meet,times(first)+'\n'+times(second),[meet,first+second,meet*2,second])
   ];
  }
  if(kind==='newyear'){
   const seconds=pick(43,11),stars=pick(6,3),extra=pick(5,2),strikes=pick(7,6),interval=pick(3,2);
   const people=pick(5,5),pairs=people*(people-1)/2;
   const before=pick(18,5),after=pick(20,6),start='23:'+(60-before),end=n=>'00:'+String(n).padStart(2,'0');
   return [
    puzzle('midnight',{},'23:59:'+seconds,60-seconds,'60 − '+seconds+' = '+(60-seconds)),
    puzzle('fireworks',{n:extra},'🎆  '+[stars,stars+extra,stars+2*extra,'?'].join(' · '),stars+extra*3,stars+2*extra+' + '+extra+' = '+(stars+3*extra)),
    puzzle('chimes',{n:strikes,a:interval},'🔔 × '+strikes,(strikes-1)*interval,'('+strikes+' − 1) × '+interval+' = '+(strikes-1)*interval,[strikes*interval,(strikes-1)*interval,strikes*interval+1,(strikes+1)*interval]),
    puzzle('party',{n:people},'🖐️ × '+people,pairs,Array.from({length:people-1},(_,i)=>i+1).join(' + ')+' = '+pairs,[pairs,people*2-1,people*(people-1),pairs+1]),
    puzzle('clock',{n:before+after},'🎇  '+start,end(after),start+' + '+before+' → 00:00\n'+(before+after)+' − '+before+' = '+after+' → '+end(after),[after,after+1,after-1,after+10].map(end))
   ];
  }
  throw new RangeError('Unknown seasonal challenge');
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={eventFor,makeRound,languages,copy};
 if(!root.document)return;
 const doc=root.document,container=()=>doc.getElementById('app'),locale=()=>root.VQLocale?.get()||'en';
 let view=null,round=null,active=true,midnight,request=null;
 const screen=()=>typeof mode==='undefined'?'home':mode;
 const nativeId=()=>root.VQNativeSession?.identityScope;
 const playerId=()=>root.VQPlayer?.identityScope;
 const onPage=node=>node?.isConnected&&container()?.contains(node);
 const visible=()=>active&&doc.visibilityState!=='hidden';
 function text(key,vars={}){
  const message=copy[key]?.[languages.indexOf(locale())]||copy[key]?.[0];
  if(!message)return root.VQLocale.message('puzzleLab.'+key,vars);
  return message.replace(/\{(\w+)\}/g,(_,name)=>String(vars[name]));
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
 function refreshCalendar(){
  root.clearTimeout(midnight);
  if(!visible())return;
  const tomorrow=new Date();tomorrow.setHours(24,0,0,50);
  midnight=root.setTimeout(refreshCalendar,Math.max(100,tomorrow.getTime()-Date.now()));
  if(screen()==='home')mount();
  else if(connected()&&screen()==='holidayResult'&&round?.kind!==eventFor())render();
 }
 function mount(){
  if(screen()!=='home')return;
  const hero=container()?.querySelector('.lobby-hero');if(!hero)return;
  const previous=container().querySelector('.vq-holiday-banner'),kind=eventFor();
  if(previous&&previous.dataset.holiday===kind&&previous.lang===locale())return;
  previous?.remove();
  if(!kind)return;
  const section=el('section','vq-holiday-banner');
  section.dataset.holiday=kind;section.lang=locale();section.setAttribute('aria-labelledby','vh-event-title');
  const intro=el('div','vh-intro'),heading=el('h2','',text(kind));heading.id='vh-event-title';
  intro.append(el('div','vh-date',text('limited')+' · '+text(kind+'Dates')),heading,el('div','vh-info',text('freeUntimed')));
  section.append(artwork(kind),intro,button('play',text('play')+'  →',start));hero.after(section);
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
   round={kind,items:makeRound(kind),index:0,choice:null,score:0,native:nativeId(),player:playerId()};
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
  const heading=el('h2','vh-heading',done?text('resultTitle'):text(items[index].key,items[index].vars));
  heading.tabIndex=-1;heading.id='vh-prompt';panel.setAttribute('aria-labelledby',heading.id);
  let focus=heading;
  const meta=el('div','vh-meta'),name=el('strong','vh-date',text(kind));
  meta.append(name,button('home','← '+text('home'),goHome));panel.append(meta);
  if(done){
   panel.classList.add('vh-result');
   panel.append(artwork(kind),heading,el('p','vh-final',text('score',{score,total:5})));
   if(kind===eventFor())panel.append(button('again',text('again')+'  →',start));
  }else{
   const question=items[index],answered=choice!==null;
   const progress=el('div','vh-progress');
   progress.append(el('span','',text('progress',{current:index+1,total:5})),el('span','',text('score',{score,total:5})));
   const bar=el('progress','vh-meter');bar.max=5;bar.value=index+(answered?1:0);bar.setAttribute('aria-hidden','true');
   panel.append(progress,bar,heading,el('div','vh-board',question.display));
   const buttons=el('div','vh-choices');
   for(const option of question.options){
    const node=button('answer',option,()=>answer(option));
    if(answered){
     node.disabled=true;
     if(option===question.answer){node.classList.add('vh-good');node.append(el('small','','✓ '+text('correctChoice')));}
     else if(option===choice){node.classList.add('vh-miss');node.append(el('small','','× '+text('yourChoice')));}
    }
    buttons.append(node);
   }
   panel.append(buttons);
   if(answered){
    const reason=el('div','vh-reason');
    reason.tabIndex=-1;reason.setAttribute('role','status');
    reason.append(el('strong','',text(choice===question.answer?'correct':'incorrect')),el('div','vh-math',question.explain));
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
 root.VQHoliday=Object.freeze({mount,start,stop,relabel});
})(typeof window==='undefined'?globalThis:window);
