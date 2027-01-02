(function(){
"use strict";
const games=window.VQTwists=window.VQTwists||{};
const NS="http://www.w3.org/2000/svg";
const makeArt=(view,body)=>{
 const art=document.createElementNS(NS,"svg");
 art.setAttribute("viewBox",view);
 art.setAttribute("aria-hidden","true");
 art.setAttribute("focusable","false");
 art.innerHTML=body;
 return art;
};
function fishArt(id){
 const tail=id==="shade"?"L-26 0L-34-11":"Q-30 0-34-11";
 const fish='<path fill="currentColor" d="M-20 0Q0-21 23 0Q0 21-20 0L-34 11'+tail+'Z"/><path d="M-9-6L-1 0L-9 6M-2-8L6 0L-2 8" fill="none" stroke="#102d47" stroke-width="2" opacity=".55"/><circle cx="13" cy="-1" r="2.1" fill="#102d47"/><path d="M-13-6L-2-16L5-8Z" fill="currentColor"/>';
 if(!["frost","shade","pane"].includes(id)){
  const shape=(x,y,c,scale="1",motion="")=>'<g transform="translate('+x+' '+y+') scale('+scale+')" color="'+c+'"><g class="'+motion+'">'+fish+'</g></g>';
  const pair=(c,d=c,m="")=>shape(128,62,c,"1.15",m)+shape(234,79,d,"-1.15 1.15",m);
  const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
  const scenes={
   mag:'<path d="M44 32H312L354 113H5Z" fill="#a96449"/><path d="M5 113H354V124H5Z" fill="#613d39"/><path d="M38 46H319M28 68H332M17 90H342" stroke="#874b38" stroke-width="2"/>'+pair("#dddff4","#97d6ea","tc-swim"),
   post:[0,1].map(i=>'<g transform="translate('+(i?244:116)+' 70) rotate('+(i?6:-7)+')"><rect x="-50" y="-52" width="100" height="104" fill="#fff0d5" stroke="#fff0d5" stroke-dasharray="5 4" stroke-width="7"/><rect x="-43" y="-45" width="86" height="90" fill="'+(i?"#2866a1":"#b63252")+'"/>'+shape(4,-6,"#ffdfab","1.24")+'<text class="tc-id" x="0" y="35" font-family="monospace" font-size="21" font-weight="700" text-anchor="middle" fill="#fff">'+(i?471:462)+'</text></g>').join(""),
   dial:dot(180,70,65,"#977657")+dot(180,70,61,"#19253d")+Array.from({length:12},(_,j)=>'<path transform="rotate('+j*30+' 180 70)" d="M180 13v7" stroke="#ffdc9c" stroke-width="3"/>').join("")+'<g class="tc-fast">'+shape(180,30,"#ffc36a",".72")+'</g><g class="tc-slow">'+shape(180,110,"#d8d2bc","-.72 .72")+'</g>',
   pool:'<path d="M0 0H360V70H0Z" fill="#734448"/><path d="M0 70H360V140H0Z" fill="#20789b"/>'+shape(180,38,"#ffbd4e","1.52")+'<g opacity=".72">'+shape(180,102,"#ffbd4e","1.52 -1.52")+'</g><path d="M60 97h85m60-12h90M80 115h112m-172-40h310" stroke="#8adedf" stroke-width="2"/>',
   cookie:'<ellipse cx="180" cy="70" rx="150" ry="60" fill="#fff7df"/><ellipse cx="180" cy="70" rx="132" ry="48" stroke="#7d95a7" fill="#ffead0" stroke-width="2"/><g stroke="#aa5b30" stroke-width="1.6">'+shape(137,62,"#efac54","1.50")+shape(243,75,"#efac54","1.50")+'</g>'+dot(87,48,5,"#ffead0")+dot(193,61,5,"#ffead0"),
reel:'<path d="M0 9h360m-360 122h360" stroke="#b0cbce" stroke-dasharray="13 7" stroke-width="7"/><path d="M37 37h286v78H37Z" fill="#245b82"/><path d="M37 37h286" stroke="#92dfef" stroke-width="2"/>'+pair("#ffcd58","#8deac4","tc-tail")+
    '<text class="tc-label" x="48" y="58" fill="#fff" font-size="17" font-weight="700">A7</text>'+
    '<g class="tc-pump"><rect x="163" y="105" width="34" height="10" rx="3" fill="#172848"/><path d="M180 106v-6" stroke="#ccd3dc" stroke-width="7"/>'+
    [0,1,2].map(i=>'<circle class="tc-bubble tc-bubble-'+i+'" cx="180" cy="52" r="'+(6-i)+'" fill="none" stroke="#d4edff" stroke-width="2"/>').join("")+'</g>'+
    '<g class="tc-dropper"><path d="M276 4h11l-2 10-2 4h-3l-2-4Z" fill="#fff1b4"/><path class="tc-drop" d="M281 27q-6 7 0 8q6-1 0-8" fill="#a5f6ff"/></g>',
   ink:'<g transform="rotate(-5 180 70)"><rect x="54" y="18" width="252" height="104" fill="#ffedd5" rx="3"/><path d="M57 112Q160 78 293 101M74 35h65" stroke="#d6ad94" stroke-width="2" fill="none"/>'+pair("#337ac9","#325cbb")+'</g>',
   kite:'<rect width="360" height="140" fill="#427da3"/>'+dot(265,35,20,"#fff6c5")+'<path d="M26 110Q26 97 51 98Q58 70 87 94Q104 83 119 110M164 29Q172 14 185 21Q206 4 218 29" fill="#e0f4ffbf"/>'+pair("#fc995e","#d5f479"),
   night:'<rect width="360" height="140" fill="#0d1234"/>'+Array.from({length:23},(_,i)=>dot(i*89%337+10,i*51%121+10,1+i%2,"#c5d2ed88")).join("")+'<g style="filter:drop-shadow(0 0 8px #65e0d377)">'+pair("#71ffdd","#a5ff8b")+'</g>'
  };
  if(Object.hasOwn(scenes,id))return makeArt("0 0 360 140",scenes[id]);
  // No scene for this case. A case file can't suggest a count, a direction or a scale.
  return makeArt("0 0 360 86",
   '<ellipse cx="180" cy="76" rx="88" ry="5" fill="#091531" opacity=".32"/>'+
   '<g transform="rotate(-6 173 42)"><path d="M125 66V21Q125 16 130 16H151L159 22H210V66Z" fill="#e99969"/>'+
   '<rect x="134" y="13" width="64" height="44" rx="4" fill="#fff1db"/>'+
   '<path d="M142 21H168M142 27H186" stroke="#a0837b" stroke-width="3" stroke-linecap="round"/>'+
   '<path d="M124 34H211L205 67Q204 71 199 71H129Q124 71 124 66Z" fill="#ffcb84"/></g>'+
   '<g stroke-linecap="round"><path d="M207 52L224 70" stroke="#7b62af" stroke-width="11"/>'+
   '<circle cx="192" cy="38" r="22" fill="#225274" stroke="#90f3df" stroke-width="5"/>'+
   '<path d="M179 36Q181 27 190 25" fill="none" stroke="#e3ffff" stroke-width="3"/></g>');

 }
 const scene=id==="frost"?'<path d="M84 14H276L270 118Q270 126 260 126H100Q90 126 90 118Z" fill="#62e0d733" stroke="#a8f5f6" stroke-width="2"/><path d="M85 38Q116 34 145 38T205 38T275 38L270 116Q267 125 258 125H102Q93 125 90 116Z" fill="#1b839575"/><path d="M79 15H281M94 21L99 98" stroke="#e7fcff" opacity=".54" stroke-width="5" stroke-linecap="round"/>':id==="shade"?'<path d="M18 5L170 113L347 5Z" fill="#ffde991a"/><path d="M50 15H310V119H50Z" stroke="#e7c9a2" fill="#75604b" stroke-width="2"/><path d="M0 0H75L25 140H0M360 0H285L335 140H360" fill="#793e56"/>':'<rect x="57" y="8" width="246" height="122" fill="#335878" stroke="#8bd6e8" stroke-width="4"/><path d="M72 114L155 16H178L94 114M237 114L275 70V89L254 114" fill="#ffffff20"/><path d="M180 8V130" stroke="#8bd6e8" stroke-width="4"/><path d="M140 17L143 24L151 24L145 29L147 37L140 32L133 37L135 29L129 24L137 24Z" fill="#fff492"/><path d="M251 45V23H266M251 33H262" fill="none" stroke="#fefaf4" stroke-width="4"/>';
 // The frozen fish float at the waterline. Nothing else is inside the tank.
 if(id==="frost")return makeArt("0 0 360 140",scene+
   '<g transform="translate(143 46)" color="#fe9eae">'+fish+'</g>'+
   '<g transform="translate(217 46) scale(-1 1)" color="#ff709d">'+fish+'</g>'+
   '<path d="M85 38Q116 34 145 38T205 38T275 38L270 116Q267 125 258 125H102Q93 125 90 116Z" fill="#288cd62b" stroke="#bdf9ff" stroke-width="1.5"/>');
 const shadow=id==="shade";
 const figure=(placement,colour)=>'<g transform="'+placement+'" color="'+colour+'">'+fish+'</g>';
 return makeArt("0 0 360 140",'<path d="M0 112H360V140H0Z" fill="#0003"/><ellipse cx="180" cy="127" rx="121" ry="7" fill="#02091966"/>'+scene+
 (shadow?figure('translate(140 63)','#232539')+figure('translate(221 85) scale(.7)','#232539')
  :figure('translate(140 70)','#ff6c67')+figure('translate(220 70) scale(-1 1)','#c8f76a'))+
 '<path d="M32 30v-6H20v12M328 30v-6H340v12M20 102v12H32M340 102v12H328" fill="none" stroke="#b8f8f6" opacity=".55" stroke-width="2"/>');
}
const frost={id:"frost",lines:[
["Two bright fish float in a sealed display tank. By noon the fish are gone, but the water is pink. What were they?","密封展缸里漂着两条鲜艳的鱼。到了中午，鱼没了，水却变粉了。它们究竟是什么？","密封展示缸裡漂著兩條鮮豔的魚。到了中午，魚沒了，水卻變粉紅色了。牠們究竟是什麼？","Dos peces de colores flotan en una pecera sellada. Al mediodía ya no están y el agua es rosa. ¿Qué eran?","Dois peixes coloridos flutuam num aquário lacrado. Ao meio-dia, os peixes sumiram e a água ficou rosa. O que eram?","密閉した展示水槽に色鮮やかな魚が2匹浮いていた。昼には姿が消え、水がピンク色に。魚の正体は？","Zwei bunte Fische treiben in einem versiegelten Becken. Mittags sind sie weg und das Wasser ist rosa. Was waren sie?","Deux poissons colorés flottent dans un aquarium scellé. À midi, ils ont disparu et l’eau est rose. Qu’était-ce ?","Dua ikan berwarna cerah mengapung di akuarium tersegel. Siang harinya ikan itu lenyap dan airnya menjadi merah muda. Apa sebenarnya kedua ikan itu?","밀봉된 전시 수조에 알록달록한 물고기 두 마리가 떠 있었다. 정오가 되자 물고기는 사라지고 물은 분홍색이 됐다. 물고기의 정체는?"],
["The seal is intact. Nothing went in or out.","封条完好，没有东西进出。","封條完好，沒有東西進出。","El precinto está intacto. Nada entró ni salió.","O lacre está intacto. Nada entrou nem saiu.","封は無傷で、何も出入りしていない。","Das Siegel ist intakt. Nichts kam hinein oder heraus.","Le sceau est intact. Rien n’est entré ni sorti.","Segel utuh. Tidak ada yang masuk atau keluar.","봉인이 멀쩡하다. 들어가거나 나온 것이 없다."],
["The fish were solid. They slowly shrank in warm water.","两条鱼都是固体，在温水里逐渐变小。","兩條魚都是固體，在溫水裡逐漸變小。","Eran sólidos y se encogieron poco a poco en agua tibia.","Eram sólidos e encolheram aos poucos na água morna.","魚は固体で、ぬるま湯の中で少しずつ小さくなった。","Sie waren fest und schrumpften langsam im warmen Wasser.","Ils étaient solides et rétrécissaient dans l’eau tiède.","Keduanya padat dan perlahan mengecil di air hangat.","둘 다 고체였고 미지근한 물에서 서서히 작아졌다."],
["The tank now contains only water and food colouring.","检测结果显示，缸里现在只有水和食用色素。","檢測顯示，缸裡現在只有水和食用色素。","Solo quedan agua y colorante alimentario.","Só restam água e corante alimentício.","水槽に残ったのは水と食用色素だけ。","Im Becken sind nur Wasser und Lebensmittelfarbe.","Il ne reste que de l’eau et du colorant alimentaire.","Yang tersisa hanya air dan pewarna makanan.","수조 안에는 물과 식용 색소만 남았다."],
["Coloured ice","彩色冰块","彩色冰塊","Hielo de colores","Gelo colorido","色付きの氷","Gefärbtes Eis","Des glaçons colorés","Es berwarna","색을 입힌 얼음"],
["Sugar candy","糖果","糖果","Caramelos de azúcar","Balas de açúcar","砂糖菓子","Zuckerbonbons","Des bonbons au sucre","Permen gula","설탕 사탕"],
["Wax figures","蜡制模型","蠟製模型","Figuras de cera","Figuras de cera","ろう細工","Wachsfiguren","Des figurines en cire","Patung lilin","밀랍 모형"],
["The artist froze dyed water in fish moulds. The ice melted, leaving only coloured water. Candy or wax would have left other material.","创作者把染了色的水冻成鱼。冰一化，就只剩有颜色的水。糖果或蜡都会留下别的物质。","創作者把染色的水凍成魚。冰融化後，只留下有顏色的水。糖果或蠟都會留下其他物質。","Congelaron agua teñida en moldes de pez. Al derretirse el hielo solo quedó agua de color. El azúcar o la cera habrían dejado otras sustancias.","Congelaram água com corante em formas de peixe. O gelo derreteu e só ficou água colorida. Açúcar ou cera deixariam outras substâncias.","色水を魚の型で凍らせたもの。氷が溶けると色水だけになる。砂糖やろうならほかの物質が残る。","Gefärbtes Wasser wurde in Fischformen eingefroren. Das Eis schmolz zu buntem Wasser. Zucker oder Wachs wären noch nachweisbar.","De l’eau teintée avait été congelée dans des moules à poisson. La glace a fondu. Le sucre ou la cire auraient laissé d’autres traces.","Air berwarna dibekukan dalam cetakan ikan. Es mencair dan hanya menyisakan air berwarna. Gula atau lilin akan tetap terdeteksi.","색소를 탄 물을 물고기 모양으로 얼렸다. 얼음이 녹으면 색소와 물만 남지만 설탕이나 밀랍은 그대로 검출된다."]
]};
const freeCaseById=new Map([frost,...vqTwoFishA(),...vqTwoFishB(),...vqTwoFishC()].map(c=>[c.id,c]));
const freeCases=["pool","kite","cookie","mag","night","reel","ink","dial","frost","post"].map(id=>freeCaseById.get(id));
games.fish=function(ctx){
 const {root,pro,extra,tr,el,button,finish}=ctx;
 const story=pro?extra:freeCases[ctx.index||0];
 const [prompt,...rest]=story.lines.map(line=>tr(...line));
 const board=el("div","tc-stage");
 board.append(fishArt(story.id));
 const evidence=el("div","tc-evidence"),answers=el("div","tc-answers");
 const note=el("p","tw-note",tr("Open all three clues to make your deduction.","点开三条线索，再推断真相。","點開三條線索，再推理真相。","Abre las tres pistas para resolver el caso.","Abra as três pistas para resolver o caso.","3つの手掛かりを開いて真相を推理しよう。","Öffne alle drei Hinweise, um den Fall zu lösen.","Ouvre les trois indices pour résoudre l’affaire.","Buka ketiga petunjuk untuk memecahkan kasus.","단서 세 개를 모두 열고 진실을 추리하세요."));
 let openCount=0;
 const label=tr("Clue","线索","線索","Pista","Pista","手掛かり","Hinweis","Indice","Petunjuk","단서");
 const indices=[0,1,2];
 for(let i=2;i;i--){const j=ctx.rand(i+1);[indices[i],indices[j]]=[indices[j],indices[i]];}
 for(const i of indices){
  answers.append(button(rest[3+i],()=>{if(ctx.active()&&openCount===3)finish(i===0,rest[6]);}));
 }
 answers.hidden=true;
 rest.slice(0,3).forEach((clue,i)=>{
  const seal=button("",()=>{
   if(!ctx.active()||seal.getAttribute("aria-expanded")==="true")return;
   seal.classList.add("tc-open");
   seal.setAttribute("aria-expanded","true");
   seal.setAttribute("aria-disabled","true");
   seal.lastChild.textContent=clue;
   if(!pro)board.classList.add("tc-clue-"+(i+1));
   if(++openCount===3){answers.hidden=false;note.hidden=true;}
  },"tc-envelope");
  seal.setAttribute("aria-expanded","false");
  seal.append(el("span","tc-number",String(i+1)),el("span","",label+" "+(i+1)));
  seal.firstChild.setAttribute("aria-hidden","true");
  evidence.append(seal);
 });
 root.append(board,el("p","tw-prompt",prompt),note,evidence,answers);
};
const palette=["#ffb18c","#85dac7","#c8b3ff","#f99bac","#ffdf89","#85c3ff","#c7ed88","#f2a7dc","#87d0ff"];
function frame(letter,el){
 if(letter==="?"){
  const gap=el("span","tc-frame tc-gap");
  gap.append(makeArt("0 0 72 58",'<rect width="72" height="58" fill="#48335a"/><path d="M6 6H66V52H6Z" fill="none" stroke="#ffe3bd" stroke-width="3" stroke-dasharray="6 5"/>'),el("b","","?"));
  return gap;
 }
 const i=letter.charCodeAt(0)-65;
 const sky=palette[i],x=14+(i*13)%42,y=14+i%3*5;
 const cel=el("span","tc-frame");
 cel.append(makeArt("0 0 72 58",'<rect width="72" height="58" fill="'+sky+'"/><circle cx="'+x+'" cy="'+y+'" r="9" fill="#fff7cf"/><path d="M0 42L'+(21+i*4)+' 13L61 42L72 32V58H0Z" fill="#273652" opacity=".54"/><path d="M0 52L'+(55-i*5)+' 29L72 51V58H0Z" fill="#1c2846"/><path d="M0 54L72 47V58H0Z" fill="#131830"/><path d="M'+(50-i*6)+' 11l4 2l4-3" stroke="#293d53" fill="none" stroke-width="1.8"/>'),el("b","",letter));
 return cel;
}
games.film=function(ctx){
 const {root,pro,tr,el,button,finish,rand}=ctx;
 const stage=ctx.stage??Math.floor((ctx.index||0)/(pro?10:2));
 const n=(pro?[7,7,8,8,9]:[5,5,6,7,8])[stage];
 const tiles=Array.from("ABCDEFGHI".slice(0,n));
 function shuffle(a){for(let i=a.length-1;i;i--){let j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
 const solved=shuffle(tiles.slice());
 const matches=a=>a.join("")===solved.join("")||a.join("")===solved.slice().reverse().join("");
 shuffle(tiles);
 if(matches(tiles)) [tiles[0],tiles[2]]=[tiles[2],tiles[0]];
 const parts=[];
 const gap=(i)=>[solved[i],"?",solved[i+2]];
 let blank=-1;
 if(stage<2){
  for(let i=0;i<n-1;i+=2)parts.push(solved.slice(i,i+3));
 }else if(stage<4){
  if(stage===3)blank=3+rand(n-6);
  for(let i=0;i<n-1;i++){
   if(i===blank)continue;
   parts.push(i===blank-1?gap(i):solved.slice(i,i+2));
  }
 }else{
  // Two adjacent pairs fix the central frame of the opening triple.
  // Distances of two force alternating lanes. One unused letter fills the free edition's last gap.
  parts.push(solved.slice(0,2),solved.slice(1,3));
  for(const i of pro?[1,2,3,4,5,6]:[1,2,3,5])parts.push(gap(i));
 }
 const clues=shuffle(parts.map((row,i)=>stage&&i!==0&&(i===1||rand(2))?row.slice().reverse():row.slice()));
 root.append(el("p","tw-prompt",tr("Rebuild the strip. Each fragment shows consecutive frames.","复原胶片。每段里的帧都连续。","復原底片。每段裡的畫格都連續。","Reconstruye la tira. Cada fragmento muestra fotogramas consecutivos.","Monte a tira. Os quadros de cada trecho são consecutivos.","フィルムを復元しよう。各断片のコマは連続している。","Rekonstruiere den Film. Jeder Streifen zeigt aufeinanderfolgende Bilder.","Reconstitue le film. Chaque fragment montre des images consécutives.","Susun filmnya. Tiap potongan berisi gambar yang berurutan.","필름을 복원하세요. 각 조각의 컷은 연속되어 있어요.")+" "+(stage===0?
  tr("All fragments run the same way.","片段方向一致。","片段方向一致。","Todos van en el mismo sentido.","Todos seguem o mesmo sentido.","断片はすべて同じ向き。","Alle laufen in dieselbe Richtung.","Tous sont dans le même sens.","Semua potongan searah.","모든 조각의 방향이 같아요."):
  tr("Some are reversed.","部分片段已倒放。","部分片段已倒放。","Algunos están invertidos.","Alguns estão invertidos.","逆向きの断片もある。","Manche laufen rückwärts.","Certains sont inversés.","Beberapa potongan terbalik.","일부 조각은 거꾸로예요."))+(stage>=3?" "+tr("Each ? hides one frame.","每个 ? 遮住一帧。","每個 ? 遮住一格。","Cada ? oculta un fotograma.","Cada ? esconde um quadro.","? はそれぞれ1コマ分。","Jedes ? verdeckt ein Bild.","Chaque ? cache une image.","Tiap ? menutupi satu gambar.","? 하나에 한 컷이 가려져 있어요."):"")));
 const scraps=el("div","tc-scraps");
 clues.forEach(row=>{
  const strip=el("div","tc-strip");
  row.forEach(c=>strip.append(frame(c,el)));
  scraps.append(strip);
 });
 const track=el("div","tc-strip tc-track");
 const help=el("p","tw-note",tr("Tap two frames to swap them. Both reading directions count.","依次点两帧交换位置，整条正序或倒序均可。","依序點兩格交換位置，整條正序或倒序都算對。","Toca dos fotogramas para intercambiarlos. Se aceptan ambos sentidos.","Toque em dois quadros para trocá-los. Os dois sentidos valem.","2コマを選ぶと入れ替わる。全体は逆順でも正解。","Tippe zum Tauschen auf zwei Bilder. Beide Leserichtungen gelten.","Touche deux images pour les permuter. Les deux sens de lecture sont acceptés.","Ketuk dua gambar untuk menukarnya. Kedua arah diterima.","두 컷을 눌러 자리를 바꾸세요. 전체 순서는 어느 방향이든 괜찮아요."));
 let selected=-1;
 const update=()=>Array.from(track.children).forEach((b,i)=>{
  b.replaceChildren(frame(tiles[i],el));
  b.setAttribute("aria-pressed",String(i===selected));
 });
 tiles.forEach((_,i)=>track.append(button("",()=>{
  if(!ctx.active())return;
  if(selected<0)selected=i;
  else{[tiles[selected],tiles[i]]=[tiles[i],tiles[selected]];selected=-1;}
  update();
 },"tc-cell")));
 update();
 const go=button(tr("Check the strip","核对胶片","核對底片","Comprobar","Conferir","確認する","Prüfen","Vérifier","Periksa","확인하기"),()=>{
  if(!ctx.active())return;
  selected=-1;update();
  const correct=matches(tiles),answer=correct?tiles:solved;
  const chain=solved.slice(0,3).join(" · "),middle=solved[1],first=parts[0].join(" · ");
  const hint=stage<2?
   tr("Start with @. Match one end at a time. A shared frame occupies one slot.","从 @ 入手，每次只接一端。重合帧只占一格。","從 @ 入手，每次只接一端。重疊畫格只佔一格。","Empieza con @. Une un extremo cada vez. El fotograma compartido ocupa un solo lugar.","Comece por @. Una uma ponta por vez. O quadro em comum ocupa um só espaço.","@ から片端ずつつなごう。重なるコマは1つだけ置く。","Beginne mit @. Schließe ein Ende nach dem anderen an. Ein gemeinsames Bild zählt nur einmal.","Pars de @ et raccorde un bout à la fois. L’image commune ne compte qu’une fois.","Mulai dari @. Sambung satu ujung tiap kali. Gambar yang sama hanya menempati satu tempat.","먼저 @ 조각을 놓고 한쪽 끝씩 이어 보세요. 겹치는 컷은 한 칸만 차지해요.").replace("@",first):
   stage===2?
   tr("@ occurs in two pairs. Place its two neighbors on opposite sides. Letters seen once belong at the ends.","@ 在两对里出现。把两个邻居放在它两侧，只出现一次的字母留在端点。","@ 在兩對裡出現。把兩個鄰居放在它兩側，只出現一次的字母留在端點。","@ aparece en dos pares. Coloca un vecino a cada lado. Las letras que solo aparecen una vez van en los extremos.","@ aparece em dois pares. Coloque um vizinho de cada lado. Letras que só aparecem uma vez vão nas pontas.","@ を含む2組の相手を左右に置こう。1回しか出ない文字は両端に来る。","@ kommt in zwei Paaren vor. Setze die Nachbarn links und rechts davon. Buchstaben, die nur einmal vorkommen, gehören an die Enden.","@ apparaît dans deux paires. Place un voisin de chaque côté. Les lettres vues une seule fois vont aux extrémités.","@ muncul dalam dua pasangan. Taruh satu tetangga di tiap sisi. Huruf yang muncul sekali ada di ujung.","두 쌍에 모두 나오는 글자는 @입니다. 나머지 두 글자를 그 양옆에 놓으세요. 한 번만 나온 글자는 양 끝에 와요.").replace("@",middle):
   stage===3?
   tr("Set @ aside. Make two chains, with the letters on either side of the ? facing each other. One letter should be left over.","先放下 @，用其他片段拼出两段胶片。让问号两边的字母相对，中间填入剩下的那个字母。","先放下 @，用其他片段拼出兩段底片。讓問號兩邊的字母相對，中間填入剩下的那個字母。","Aparta @ y forma dos cadenas. Enfrenta los extremos indicados y comprueba que solo quede una letra.","Deixe @ de lado e monte duas sequências. Vire as pontas indicadas para dentro e confira se sobra uma letra.","@ を除いて2本につなごう。指定の端を向かい合わせ、余る文字が1つか確認。","Bilde ohne @ zwei Ketten. Drehe die passenden Enden nach innen. Bleibt genau ein Buchstabe übrig?","Forme deux chaînes sans @. Tourne les bouts indiqués vers l’intérieur. Il doit rester une seule lettre.","Sisihkan @ dan susun dua rantai. Hadapkan kedua ujung yang ditunjuk. Pastikan tersisa satu huruf.","먼저 @ 조각을 빼고 두 줄로 이으세요. 물음표 양쪽의 글자가 서로 마주 보도록 놓고 그 사이에 남은 글자를 넣으세요.").replace("@",clues.find(row=>row.includes("?")).join(" ")):
   tr("Anchor @. Each ? links positions two apart. Try both sides and rule out slots already taken.","先固定 @。每个 ? 两端相距两格，分别向左右试跳，排除已占的格子。","先固定 @。每個 ? 兩端相距兩格，分別向左右試跳，排除已佔的格子。","Fija @. Los extremos de cada ? distan dos posiciones. Prueba ambos lados y descarta los lugares ocupados.","Fixe @. As pontas de cada ? ficam a duas casas de distância. Teste os dois lados e descarte casas ocupadas.","@ を固定。? の両端は2マス離れる。左右に2マス進み、埋まった位置を除こう。","Fixiere @. Die Enden um ein ? liegen zwei Plätze auseinander. Prüfe beide Seiten und streiche belegte Plätze.","Fixe @. Les lettres de part et d’autre de chaque ? sont à deux cases de distance. Teste les deux côtés et élimine les cases prises.","Tetapkan @. Ujung tiap ? berjarak dua kotak. Coba kedua arah dan coret kotak yang sudah terisi.","먼저 @ 순서로 세 컷을 놓으세요. ? 양쪽 글자는 두 칸 떨어져 있어요. 양쪽으로 두 칸씩 가 보고 이미 찬 자리를 제외하세요.").replace("@",chain);
  ctx.teach?.(hint);
  const why=stage<3?
   tr("Join matching ends, flipping fragments as needed.","把相同的端点接起来，必要时将片段倒过来。","把相同的端點接起來，必要時將片段倒過來。","Une los extremos iguales e invierte los fragmentos que haga falta.","Junte as pontas iguais e inverta os trechos se necessário.","同じ端をつなぎ、必要に応じて断片を逆にする。","Verbinde gleiche Enden und drehe die Abschnitte bei Bedarf um.","Relie les extrémités identiques en retournant les fragments si nécessaire.","Sambungkan ujung yang sama dan balik potongan bila perlu.","같은 끝끼리 잇고 필요하면 조각을 뒤집으세요."):
   tr("The pairs fix adjacent frames. Fill each gap so exactly one frame separates its ends.","先按相邻帧定位，再让每个缺口两端恰好隔一帧。","先按相鄰畫格定位，再讓每個缺口兩端恰好隔一格。","Coloca los pares juntos. Deja un solo fotograma entre los extremos de cada hueco.","Junte os pares. Deixe um único quadro entre as pontas de cada lacuna.","ペアを隣同士に置き、欠けた部分の両端に必ず1コマ挟む。","Setze die Paare nebeneinander. Zwischen die Enden jeder Lücke passt genau ein Bild.","Place les paires côte à côte. Chaque trou doit contenir exactement une image.","Rapatkan tiap pasangan. Sisipkan tepat satu gambar di tiap celah.","각 쌍을 나란히 놓고 빈칸마다 딱 한 컷씩 넣으세요.");
  // A reversed solution is valid. Read each missing frame in the displayed direction.
  const filled=parts.filter(row=>row.includes("?")).map(row=>{
   const i=Math.min(answer.indexOf(row[0]),answer.indexOf(row[2]));
   return answer.slice(i,i+3).join("·");
  }).join(" / ");
  finish(correct,why+(filled?" "+filled:"")+"\n"+answer.join(" → "));
 },"tw-button tw-go");
 root.append(scraps,help,track,go);
};

function vqTwoFishC(){return [
{id:"pool",lines:[
["One gold fish is painted above the pool. A second rises as the pool fills. What is the second fish?","水池上方画着一条金鱼。池水越涨，第二条鱼也升得越高。它是什么？","水池上方畫著一條金魚。池水越漲，第二條魚也升得越高。牠是什麼？","Hay un pez dorado pintado sobre el estanque. Al llenarlo, otro pez sube. ¿Qué es el segundo?","Há um peixe dourado pintado acima do lago. Quando a água sobe, outro peixe sobe também. O que é o segundo?","池の上の壁に金色の魚が1匹描かれている。水位が上がると、もう1匹も上がってくる。正体は？","Über dem Becken ist ein goldener Fisch aufgemalt. Mit dem Wasser steigt ein zweiter Fisch auf. Was ist er?","Un poisson doré est peint au-dessus du bassin. Quand l’eau monte, un second poisson remonte aussi. Qu’est-ce que c’est ?","Ada satu lukisan ikan emas di atas kolam. Saat air naik, ikan kedua ikut naik. Apa sebenarnya ikan kedua itu?","연못 위 벽에 금빛 물고기 한 마리가 그려져 있다. 수위가 오르면 두 번째 물고기도 따라 올라온다. 그 정체는?"],
["The second fish is upside down, right below the first.","第二条鱼在第一条正下方，肚皮朝上。","第二條魚就在第一條正下方，肚子朝上。","El segundo está justo debajo del primero, boca arriba.","O segundo está logo abaixo do primeiro, de barriga para cima.","2匹目は1匹目の真下で上下が逆だ。","Der zweite ist direkt darunter und steht auf dem Kopf.","Le second est juste en dessous, à l’envers.","Ikan kedua persis di bawah yang pertama, perutnya menghadap ke atas.","두 번째 물고기는 첫 번째 바로 아래에 위아래가 뒤집혀 있다."],
["Ripples break it into golden streaks.","水面泛起涟漪时，它就碎成一道道金光。","水面泛起漣漪時，牠就碎成一道道金光。","Las ondas lo dividen en franjas doradas.","As ondulações o dividem em faixas douradas.","波が立つと金色の筋に分かれる。","Wellen zerlegen ihn in goldene Streifen.","Les vaguelettes le divisent en traits dorés.","Riak air memecahnya menjadi garis-garis keemasan.","물결이 일면 금빛 줄무늬로 흩어진다."],
["Cover just the painting and the second fish vanishes.","只遮住墙上的画，第二条鱼就消失了。","只遮住牆上的畫，第二條魚就消失了。","Al tapar solo la pintura, el segundo desaparece.","Basta cobrir a pintura para o segundo sumir.","壁の絵だけを覆うと2匹目は消える。","Verdeckt man nur das Bild, verschwindet der zweite Fisch.","Il suffit de cacher la peinture pour que le second disparaisse.","Begitu lukisannya saja ditutup, ikan kedua lenyap.","벽의 그림만 가려도 두 번째 물고기가 사라진다."],
["A reflection on the water","水面上的倒影","水面上的倒影","Un reflejo en el agua","Um reflexo na água","水面に映った像","Ein Spiegelbild im Wasser","Un reflet sur l’eau","Pantulan di permukaan air","수면에 비친 모습"],
["A floating toy","漂浮的玩具","漂浮的玩具","Un juguete flotante","Um brinquedo flutuante","水に浮くおもちゃ","Ein schwimmendes Spielzeug","Un jouet flottant","Mainan yang mengapung","물에 뜬 장난감"],
["A pattern on the bottom","池底的图案","池底的圖案","Un dibujo en el fondo","Um desenho no fundo","池の底の模様","Ein Muster am Boden","Un motif au fond","Pola di dasar kolam","바닥에 그린 무늬"],
["The surface mirrors the painting upside down. Hiding the painting removes its image, but would leave a toy or a pattern visible.","水面像镜子，把画中的鱼上下翻转。遮住画就没有倒影，玩具或池底图案却不会消失。","水面像鏡子，把畫中的魚上下翻轉。遮住畫就沒有倒影，玩具或池底圖案卻不會消失。","El agua refleja el pez al revés. Tapar la pintura elimina el reflejo, pero no ocultaría un juguete ni un dibujo en el fondo.","A água reflete o peixe de cabeça para baixo. Cobrir a pintura elimina o reflexo, mas não esconderia um brinquedo ou desenho no fundo.","水面は鏡のように絵を上下逆に映す。絵を隠すと像は消えるが、おもちゃや底の模様なら残る。","Die Wasseroberfläche spiegelt das Bild verkehrt herum. Deckt man es ab, verschwindet das Spiegelbild. Ein Spielzeug oder Muster bliebe sichtbar.","L’eau renvoie une image inversée du poisson. Cacher la peinture supprime le reflet, mais ne cacherait ni jouet ni motif au fond.","Air memantulkan gambar ikan secara terbalik. Menutupi lukisan menghilangkan pantulannya, tetapi tidak menyembunyikan mainan atau pola di dasar kolam.","물에 비친 그림은 위아래가 뒤집힌다. 그림을 가리면 반사된 모습은 사라지지만 장난감이나 바닥 무늬는 그대로 보인다."]
]},
{id:"cookie",lines:[
["Two fish cookies each have the same tiny notch in the tail. What caused it?","两块鱼形饼干的尾巴上有一模一样的小缺口。怎么来的？","兩塊魚形餅乾的尾巴上有一模一樣的小缺口。怎麼來的？","Dos galletas con forma de pez tienen la misma muesca en la cola. ¿Qué la causó?","Dois biscoitos em forma de peixe têm o mesmo entalhe na cauda. Qual foi a causa?","魚の形のクッキー2枚の尾に、同じ小さな切れ込みがある。なぜ？","Zwei Fischkekse haben dieselbe kleine Kerbe am Schwanz. Woher kommt sie?","Deux biscuits en forme de poisson ont la même encoche à la queue. Pourquoi ?","Dua kukis berbentuk ikan punya lekukan kecil yang sama di ekornya. Apa penyebabnya?","물고기 모양 쿠키 두 개의 꼬리에 똑같이 작은 홈이 있다. 원인은?"],
["They were baked on different days.","两块饼干不是同一天烤的。","兩塊餅乾不是同一天烤的。","Se hornearon en días distintos.","Foram assados em dias diferentes.","焼いた日は別々だ。","Sie wurden an verschiedenen Tagen gebacken.","Ils ont été cuits à des jours différents.","Keduanya dipanggang pada hari berbeda.","두 쿠키는 서로 다른 날 구웠다."],
["Even the edges inside the notches are golden brown.","连缺口内侧的边缘也烤成了金棕色。","連缺口內側的邊緣也烤成了金棕色。","Hasta el borde interior de las muescas está dorado.","Até a borda de dentro dos entalhes está dourada.","切れ込みの内側にも焼き色が付いている。","Selbst die Ränder in den Kerben sind goldbraun.","Même le bord intérieur des encoches est doré.","Bahkan tepi bagian dalam lekukannya berwarna cokelat keemasan.","홈 안쪽 가장자리까지 노릇하게 구워졌다."],
["A fresh piece of dough gets the notch the instant it is cut out.","刚用工具压出新的鱼形面团，缺口立刻就出现了。","剛用工具壓出新的魚形麵糰，缺口立刻就出現了。","Al cortar otro pez en masa cruda, la muesca aparece al instante.","Ao cortar outro peixe na massa crua, o entalhe já aparece.","新しい生地を魚の形に抜くと、すぐに同じ切れ込みができる。","Beim Ausstechen eines neuen Fisches hat schon der rohe Teig die Kerbe.","Dès qu’on découpe un autre poisson dans la pâte crue, l’encoche apparaît.","Begitu adonan baru dicetak, lekukan itu langsung terlihat.","새 반죽을 물고기 모양으로 찍어 내자마자 똑같은 홈이 생긴다."],
["A dent in the cutter","切模边缘凹了一块","切模邊緣凹了一塊","Un borde doblado del cortador","Uma borda amassada no cortador","抜き型のへこみ","Eine Delle in der Ausstechform","Un creux dans l’emporte-pièce","Penyok pada cetakan","틀 가장자리의 찌그러짐"],
["Cracking in the oven","烘烤时开裂","烘烤時裂開","Grietas en el horno","Rachaduras no forno","焼いている間のひび割れ","Risse beim Backen","Une fissure à la cuisson","Retak saat dipanggang","굽는 중에 생긴 균열"],
["Damage during packing","包装时碰碎了","包裝時碰碎了","Un golpe al envasar","Uma quebra ao embalar","袋詰めのときの破損","Ein Bruch beim Verpacken","Un choc à l’emballage","Patah saat dikemas","포장 중에 부서진 부분"],
["The notch is there before baking or packing. A bent edge cuts the same shape into every tail.","烘烤和包装之前就有缺口。切模边缘向内弯，每次都在鱼尾压出同样的缺口。","烘烤和包裝之前就有缺口。切模邊緣向內彎，每次都在魚尾壓出同樣的缺口。","La muesca ya está antes de hornear o envasar. El borde doblado del cortador marca todas las colas igual.","O entalhe surge antes de assar ou embalar. A borda amassada do cortador deixa a mesma marca em cada cauda.","焼く前、袋に入れる前から切れ込みがある。型の縁が内側に曲がり、毎回同じ形に抜ける。","Die Kerbe entsteht vor dem Backen und Verpacken. Die eingedrückte Kante der Form hinterlässt jedes Mal dieselbe Spur.","L’encoche précède la cuisson et l’emballage. Le bord déformé de l’emporte-pièce marque chaque queue de la même façon.","Lekukan sudah ada sebelum dipanggang atau dikemas. Tepi cetakan yang penyok membentuk lekukan yang sama setiap kali.","굽거나 포장하기 전에 이미 홈이 있다. 틀의 가장자리가 안으로 휘어 매번 꼬리에 같은 홈이 생긴다."]
]},
{id:"reel",lines:[
["In a film, two fish suddenly swim tail first. What happened to the footage?","电影里，两条鱼突然都开始倒着游。影片被动了什么手脚？","電影裡，兩條魚突然都開始倒著游。影片被做了什麼處理？","En una película, dos peces de pronto nadan con la cola por delante. ¿Qué le hicieron a la grabación?","Num filme, dois peixes começam a nadar de cauda para a frente. O que fizeram com a gravação?","映画で突然、魚が2匹ともしっぽから泳ぎ始めた。映像にどんな加工をした？","In einem Film schwimmen plötzlich zwei Fische mit dem Schwanz voran. Wie wurde die Aufnahme verändert?","Dans un film, deux poissons se mettent à nager la queue en avant. Comment la séquence a-t-elle été modifiée ?","Di sebuah film, dua ikan tiba-tiba berenang mundur. Apa yang dilakukan pada rekamannya?","영화에서 물고기 두 마리가 갑자기 꼬리부터 뒤로 헤엄친다. 영상을 어떻게 바꾼 걸까?"],
["The camera stays still. The tank label reads normally.","镜头固定，鱼缸上的文字方向正常。","鏡頭固定，魚缸上的文字方向正常。","La cámara está fija. La etiqueta se lee normalmente.","A câmera está parada. O rótulo está na posição normal.","カメラは固定。水槽の文字は普通に読める。","Die Kamera steht still. Die Beschriftung ist normal lesbar.","La caméra reste fixe. L’étiquette se lit normalement.","Kamera diam. Tulisan di akuarium terbaca normal.","카메라는 고정돼 있고 수조에 적힌 글자는 똑바로 보인다."],
["Bubbles sink into the air pump.","气泡往下沉，钻回了气泵。","氣泡往下沉，鑽回了打氣機。","Las burbujas bajan y entran en la bomba de aire.","As bolhas descem e entram na bomba de ar.","泡が沈んでエアポンプに吸い込まれる。","Luftblasen sinken in die Luftpumpe zurück.","Les bulles descendent et rentrent dans la pompe à air.","Gelembung turun dan masuk ke pompa udara.","거품이 아래로 내려가 공기 펌프 속으로 들어간다."],
["A drop of water leaps up from the surface and back into a dropper.","滴落的水珠从水面跳回了滴管。","滴落的水珠從水面跳回了滴管。","Una gota salta del agua y vuelve al cuentagotas.","Uma gota salta da superfície de volta ao conta-gotas.","落ちたしずくが水面からスポイトへ戻る。","Ein Tropfen springt vom Wasser zurück in die Pipette.","Une goutte bondit de la surface et retourne dans la pipette.","Setetes air melompat dari permukaan kembali ke pipet.","떨어진 물방울이 수면에서 튀어 스포이트 안으로 돌아간다."],
["Played backwards","倒放画面","倒帶播放","Se reprodujo al revés","Reprodução de trás para a frente","逆再生した","Rückwärts abgespielt","Lecture à rebours","Diputar mundur","역재생했다"],
["Flipped left to right","左右镜像翻转","左右鏡射翻轉","Se invirtió de izquierda a derecha","Inversão da esquerda para a direita","左右を反転した","Horizontal gespiegelt","Image inversée de gauche à droite","Dicerminkan kiri ke kanan","좌우를 뒤집었다"],
["Played at half speed","半速播放","半速播放","Se reprodujo a media velocidad","Reprodução à metade da velocidade","半分の速さで再生した","Mit halber Geschwindigkeit abgespielt","Lecture à demi-vitesse","Diputar dengan separuh kecepatan","절반 속도로 재생했다"],
["All three motions run backwards in time. A mirror would reverse the writing, and slow motion would not send drops back up.","鱼、气泡和水珠的动作都在时间上倒退。镜像会让字反过来，慢放也不会让水珠倒流。","魚、氣泡和水珠的動作都在時間上倒退。鏡射會讓字反過來，慢放也不會讓水珠倒流。","Los tres movimientos retroceden en el tiempo. Un espejo invertiría las letras y la cámara lenta no haría subir la gota.","Os três movimentos voltam no tempo. Um espelho inverteria as letras e a câmera lenta não faria a gota subir.","魚も泡もしずくも時間を逆にたどっている。左右反転なら文字も反転し、スロー再生ではしずくは戻らない。","Alle drei Bewegungen laufen zeitlich rückwärts. Eine Spiegelung würde die Schrift umkehren, Zeitlupe ließe den Tropfen nicht zurückspringen.","Les trois mouvements remontent le temps. Un miroir inverserait les lettres et le ralenti ne ferait pas remonter la goutte.","Ketiga gerakan mundur dalam waktu. Cermin akan membalik tulisan dan gerak lambat tidak akan membuat tetesan kembali ke atas.","세 가지 움직임 모두 시간을 거꾸로 따른다. 좌우를 뒤집으면 글자도 뒤집히고, 느리게 재생해도 물방울은 돌아가지 않는다."]
]}
];}
function vqTwoFishA(){return [
{id:"mag",lines:[
["Two iron fish dance on a wooden table. How does the puppeteer steer them?","两条铁鱼在木桌上跳舞。表演者怎么操控它们？","兩條鐵魚在木桌上跳舞。表演者怎麼操控牠們？","Dos peces de hierro bailan sobre una mesa de madera. ¿Cómo los dirige el artista?","Dois peixes de ferro dançam numa mesa de madeira. Como o artista os controla?","木の机の上で鉄の魚が2匹踊る。どう操っている？","Zwei Eisenfische tanzen auf einem Holztisch. Wie steuert der Künstler sie?","Deux poissons en fer dansent sur une table en bois. Comment l’artiste les dirige-t-il ?","Dua ikan besi menari di meja kayu. Bagaimana pemain menggerakkannya?","나무 탁자 위에서 철로 된 물고기 두 마리가 춤춘다. 어떻게 조종할까?"],
["No strings, no motors.","没有牵线，也没有马达。","沒有牽線，也沒有馬達。","No hay hilos ni motores.","Sem fios ou motores.","糸もモーターもない。","Keine Fäden, keine Motoren.","Ni fil ni moteur.","Tanpa benang atau motor.","실과 모터는 없다."],
["The solid tabletop stays level.","实心桌板始终水平。","實心桌板始終水平。","El tablero macizo sigue horizontal.","O tampo sólido fica nivelado.","一枚板の天板は水平のまま。","Die massive Tischplatte bleibt waagerecht.","Le plateau plein reste horizontal.","Papan meja utuh dan tetap datar.","통판은 계속 수평이다."],
["Each fish follows a hand under the table.","每条鱼都跟着桌下的一只手移动。","每條魚都跟著桌下的一隻手移動。","Cada pez sigue una mano bajo la mesa.","Cada peixe segue uma mão sob a mesa.","各魚は机の下の片手の動きを追う。","Jeder Fisch folgt einer Hand unter dem Tisch.","Chaque poisson suit une main sous la table.","Setiap ikan mengikuti satu tangan di bawah meja.","물고기마다 탁자 밑의 손 하나를 따라간다."],
["Hidden magnets","暗藏磁铁","暗藏磁鐵","Imanes ocultos","Ímãs escondidos","隠した磁石","Versteckte Magnete","Des aimants cachés","Magnet tersembunyi","숨긴 자석"],
["Fine threads","细线牵引","細線牽引","Hilos finos","Fios finos","細い糸","Dünne Fäden","Des fils fins","Benang halus","가는 실"],
["Tilting the table","倾斜桌面","傾斜桌面","Inclinar la mesa","Inclinar a mesa","机を傾ける","Den Tisch kippen","Une table inclinée","Memiringkan meja","탁자 기울이기"],
["A magnet in each hand pulls the iron through the wood. No tilt or string is needed.","两手各握一块磁铁，隔着木板吸引铁鱼，不用拉线，也不用斜放桌板。","兩手各握一塊磁鐵，隔著木板吸引鐵魚，不必拉線或傾斜桌面。","Cada mano sostiene un imán que atrae el hierro a través de la madera, sin hilos ni inclinación.","Um ímã em cada mão atrai o ferro através da madeira. Não é preciso usar fios nem inclinar a mesa.","両手に持った磁石が板越しに鉄を引く。糸も傾きもいらない。","Jede Hand hält einen Magneten. Er zieht das Eisen durch das Holz an, ohne Fäden oder Gefälle.","Chaque main tient un aimant qui attire le fer à travers le bois, sans fil ni pente.","Setiap tangan memegang magnet. Gaya magnet menembus papan kayu dan menarik ikan besi di atasnya.","양손의 자석이 나무판 너머로 철을 끌어당긴다. 실이나 경사는 필요 없다."]
]},
{id:"post",lines:[
["Two stamps showing fish passed inspection. A second check found one fake. Which one?","两张鱼邮票初检都合格，复检却发现一张假票。是哪张？","兩張魚郵票初檢都合格，複檢卻發現一張假票。是哪張？","Dos sellos de peces pasaron el primer control. Uno es falso. ¿Cuál?","Dois selos de peixes passaram na primeira inspeção. Um é falso. Qual?","魚の切手2枚が一次検査に合格したが、1枚は偽物だ。どちら？","Zwei Fischbriefmarken bestanden die erste Prüfung. Eine ist falsch. Welche?","Deux timbres illustrés de poissons ont passé le premier contrôle. Lequel est faux ?","Dua prangko bergambar ikan lolos pemeriksaan awal. Setelah diperiksa lagi, satu ternyata palsu. Yang mana?","물고기 우표 두 장이 첫 검사를 통과했다. 그중 가짜 한 장은?"],
["Red bears 462. Blue bears 471.","红票编号 462，蓝票编号 471。","紅票編號 462，藍票編號 471。","Rojo 462, azul 471.","Vermelho 462, azul 471.","赤は462、青は471。","Rot trägt 462, Blau 471.","Rouge 462, bleu 471.","Merah 462, biru 471.","빨간색은 462, 파란색은 471."],
["The first check only tested the digit sum of 12.","初检只核对各位数字之和是否为 12。","初檢只核對各位數字之和是否為 12。","Solo se comprobó que las cifras sumaran 12.","Só conferiram se os dígitos somavam 12.","一次検査は各桁の合計が12かだけを確認。","Zuerst wurde nur die Quersumme 12 geprüft.","On a seulement vérifié que la somme des chiffres valait 12.","Pada pemeriksaan pertama, petugas hanya memastikan bahwa jumlah ketiga angka pada setiap prangko adalah 12.","첫 검사는 자릿수의 합이 12인지 확인했다."],
["Genuine stamps have an even sum of the first two digits.","真票编号的前两位数字相加一定是偶数。","真票編號的前兩位數字相加一定是偶數。","En los auténticos, las dos primeras cifras suman un número par.","Nos originais, a soma dos dois primeiros dígitos é par.","本物は先頭2桁の和が偶数になる。","Bei echten Marken ist die Summe der ersten beiden Ziffern gerade.","Sur les vrais, la somme des deux premiers chiffres est paire.","Pada prangko asli jumlah dua digit pertama genap.","진품은 앞 두 자리 숫자의 합이 짝수다."],
["Blue","蓝票","藍票","Azul","Azul","青","Blau","Bleu","Biru","파란색"],
["Red","红票","紅票","Rojo","Vermelho","赤","Rot","Rouge","Merah","빨간색"],
["Cannot tell","无法判断","無法判斷","No se sabe","Não dá para saber","判断できない","Unklar","Impossible à dire","Tidak bisa ditentukan","알 수 없음"],
["Both sums are 12, but blue starts with 4 + 7 = 11, an odd number. Red starts with 4 + 6 = 10.","两张票的各位数字之和都是 12。红票前两位 4 + 6 = 10，是偶数。蓝票前两位 4 + 7 = 11，是奇数，蓝票是假票。","兩張票的各位數字之和都是 12。紅票前兩位 4 + 6 = 10，是偶數。藍票前兩位 4 + 7 = 11，是奇數，藍票是假票。","Ambos suman 12, pero el azul empieza con 4 + 7 = 11, impar.","Ambos somam 12, mas o azul começa com 4 + 7 = 11, ímpar.","両方とも合計は12だが、青は4＋7＝11で奇数。","Beide haben Quersumme 12, doch bei Blau ist 4 + 7 = 11 ungerade.","Les deux donnent 12, mais pour le bleu, 4 + 7 = 11 est impair.","Jumlahnya sama-sama 12, tetapi pada biru 4 + 7 = 11, ganjil.","둘 다 합은 12지만 파란 우표는 4 + 7 = 11로 홀수다."]
]},
{id:"dial",lines:[
["Two metal fish share a round track. The faster one laps the other again and again. What are they attached to?","两条金属鱼沿同一个圆盘游动，快鱼一次次套圈。它们装在什么上面？","兩條金屬魚沿同一個圓盤游動，快魚一次次超越慢魚一圈。牠們裝在哪裡？","Dos peces metálicos giran sobre un disco. El rápido adelanta al otro una y otra vez. ¿A qué están sujetos?","Dois peixes metálicos giram num disco. O mais rápido ultrapassa o outro várias vezes. Onde estão presos?","金属の魚2匹が円盤の上を回る。速い魚が何度も追い越す。何に付いている？","Zwei Metallfische kreisen auf einer Scheibe. Der schnellere überholt den anderen immer wieder. Woran sitzen sie?","Deux poissons métalliques tournent sur un disque. Le plus rapide dépasse sans cesse l’autre. À quoi sont-ils fixés ?","Dua ikan logam berputar pada cakram. Ikan yang lebih cepat berkali-kali menyusul yang lain. Keduanya terpasang pada apa?","금속 물고기 두 마리가 원판 위를 돈다. 빠른 물고기가 다른 물고기를 계속 추월한다. 어디에 달려 있을까?"],
["Both turn clockwise at steady speeds.","两条鱼都匀速顺时针旋转。","兩條魚都各自以固定的速度順時針旋轉。","Ambos giran a velocidad constante en sentido horario.","Ambos giram no sentido horário a velocidades constantes.","どちらも一定の速さで時計回りに動く。","Beide drehen sich gleichmäßig im Uhrzeigersinn.","Tous deux tournent à vitesse constante dans le sens horaire.","Keduanya berputar searah jarum jam dengan kecepatan tetap.","둘 다 시계 방향으로 각각 일정한 속도로 돈다."],
["The fast one takes one hour per lap.","快鱼每小时转一圈。","快魚每小時轉一圈。","El rápido tarda una hora por vuelta.","O rápido dá uma volta por hora.","速い魚は1時間に1周。","Der schnelle Fisch schafft eine Runde pro Stunde.","Le plus rapide fait un tour par heure.","Yang cepat satu putaran per jam.","빠른 물고기는 한 시간에 한 바퀴 돈다."],
["The slow one takes half a day per lap.","慢鱼每十二小时转一圈。","慢魚每十二小時轉一圈。","El lento tarda doce horas por vuelta.","O lento leva doze horas por volta.","遅い魚は12時間に1周。","Der langsame braucht zwölf Stunden pro Runde.","Le plus lent met douze heures par tour.","Yang lambat satu putaran tiap dua belas jam.","느린 물고기는 열두 시간에 한 바퀴 돈다."],
["Minute and hour hands","分针和时针","分針和時針","Minutero y horario","Ponteiros de minutos e horas","分針と時針","Minuten- und Stundenzeiger","Aiguilles des minutes et des heures","Jarum menit dan jam","분침과 시침"],
["Second and minute hands","秒针和分针","秒針和分針","Segundero y minutero","Ponteiros de segundos e minutos","秒針と分針","Sekunden- und Minutenzeiger","Aiguilles des secondes et des minutes","Jarum detik dan menit","초침과 분침"],
["The same rigid wheel","同一个刚性轮子","同一個剛性輪子","La misma rueda rígida","A mesma roda rígida","同じ硬い車輪","Dasselbe starre Rad","La même roue rigide","Roda kaku yang sama","같은 단단한 바퀴"],
["A minute hand turns once an hour, an hour hand once in twelve hours. A second hand would lap in one minute.","分针一小时一圈，时针十二小时一圈。秒针只需一分钟，同一轮上的两点则不会相互超越。","分針一小時一圈，時針十二小時一圈。秒針只要一分鐘，同一輪上的兩點則不會互相超越。","El minutero tarda una hora y la aguja horaria doce. El segundero tardaría un minuto.","O ponteiro dos minutos leva uma hora e o das horas leva doze. O dos segundos levaria um minuto.","分針は1時間、時針は12時間で1周する。秒針なら1分しかかからない。","Der Minutenzeiger braucht eine Stunde, der Stundenzeiger zwölf. Der Sekundenzeiger bräuchte nur eine Minute.","La grande aiguille fait un tour en une heure, la petite en douze. La trotteuse ne mettrait qu’une minute.","Jarum menit butuh satu jam dan jarum jam butuh dua belas jam untuk berputar sekali. Jarum detik hanya butuh satu menit.","분침은 한 시간에, 시침은 열두 시간에 한 바퀴 돈다. 초침은 1분이면 한 바퀴 돈다."]
]}
];}

function vqTwoFishB(){return [
{id:"ink",lines:[
["Two blue paper fish turn yellow in your palm. Back on the table they turn blue again. What is on the paper?","两条蓝色纸鱼在掌心变黄，放回桌上又变蓝。纸上涂了什么？","兩條藍色紙魚在掌心變黃，放回桌上又變藍。紙上塗了什麼？","Dos peces azules de papel se vuelven amarillos en tu mano y azules otra vez en la mesa. ¿Qué llevan en el papel?","Dois peixes azuis de papel ficam amarelos na sua mão e voltam a ser azuis na mesa. O que há no papel?","青い紙の魚が2匹、手のひらで黄色くなり、机に戻すとまた青くなる。何が塗ってある？","Zwei blaue Papierfische werden auf deiner Hand gelb und auf dem Tisch wieder blau. Was ist auf dem Papier?","Deux poissons en papier bleu virent au jaune dans ta main et redeviennent bleus sur la table. Quel produit les recouvre ?","Dua ikan kertas biru menjadi kuning di telapak tangan, lalu biru lagi di meja. Apa pelapisnya?","파란 종이 물고기 두 마리가 손바닥에서 노랗게 변했다가 책상 위에서 다시 파래집니다. 무엇을 발랐을까요?"],
["A cold hand leaves both fish blue.","手凉时，两条鱼都不变色。","手冷時，兩條魚都不變色。","En una mano fría siguen azules.","Na mão fria, continuam azuis.","冷たい手では2匹とも青いまま。","Auf einer kalten Hand bleiben beide blau.","Dans une main froide, les deux restent bleus.","Di tangan yang dingin, keduanya tetap biru.","차가운 손에서는 둘 다 그대로 파랗습니다."],
["Warm, dry air turns them yellow without any touch.","不用碰，吹干燥的暖风也会变黄。","不用碰，吹乾燥的暖風也會變黃。","El aire cálido y seco los vuelve amarillos sin tocarlos.","O ar quente e seco deixa os dois amarelos sem contato.","触れずに乾いた温風を当てても黄色くなる。","Warme, trockene Luft färbt sie auch ohne Berührung gelb.","Un souffle d’air chaud et sec suffit, sans les toucher.","Udara hangat dan kering membuatnya kuning tanpa disentuh.","손을 대지 않아도 따뜻하고 건조한 바람에 노랗게 변합니다."],
["The light stays constant. Only the printed scales change.","光照没变，只有印上去的鱼鳞变色。","光線沒變，只有印上去的魚鱗變色。","La luz no cambia. Solo cambian las escamas impresas.","A luz é constante. Só as escamas impressas mudam de cor.","光は一定で、印刷されたうろこだけが変色する。","Bei gleichbleibendem Licht ändern nur die gedruckten Schuppen ihre Farbe.","À lumière constante, seules les écailles imprimées changent de couleur.","Cahaya tetap sama. Hanya sisik cetak yang berubah warna.","조명은 그대로이고 인쇄된 비늘만 색이 변합니다."],
["Heat-sensitive ink","感温油墨","感溫油墨","Tinta termosensible","Tinta termossensível","感温インク","Wärmeempfindliche Tinte","Encre thermosensible","Tinta peka suhu","온도 감응 잉크"],
["Pressure-sensitive ink","压敏油墨","感壓油墨","Tinta sensible a la presión","Tinta sensível à pressão","感圧インク","Druckempfindliche Tinte","Encre sensible à la pression","Tinta peka tekanan","압력 감응 잉크"],
["UV-sensitive ink","紫外线感光油墨","紫外線感光油墨","Tinta sensible a los rayos UV","Tinta sensível a raios UV","紫外線で変わるインク","UV-empfindliche Tinte","Encre sensible aux UV","Tinta peka sinar UV","자외선 감응 잉크"],
["Only warmth is needed. The ink turns yellow when warm and blue as it cools.","不必按压或改变光照。油墨受热变黄，冷却后恢复蓝色。","不用按壓或改變光線。油墨受熱變黃，冷卻後恢復藍色。","Basta el calor. La tinta se vuelve amarilla al calentarse y azul al enfriarse.","Basta o calor. A tinta fica amarela ao aquecer e azul ao esfriar.","必要なのは熱だけ。インクは温まると黄色に、冷めると青に戻る。","Wärme genügt. Die Tinte wird beim Erwärmen gelb und beim Abkühlen wieder blau.","La chaleur suffit. L’encre jaunit quand elle chauffe et redevient bleue en refroidissant.","Cukup hangatkan tintanya agar kuning. Saat dingin, warnanya kembali biru.","온기만 있으면 됩니다. 잉크가 따뜻해지면 노랗게, 식으면 다시 파랗게 변합니다."]
]},
{id:"kite",lines:[
["Two fish-shaped kites hover above a windy pier. What stops them drifting out to sea?","码头风很大，两只鱼形风筝却悬在原处。什么拦住了它们，没让它们飘向大海？","碼頭風很大，兩隻魚形風箏卻停在空中。是什麼讓牠們沒飄向大海？","Dos cometas con forma de pez se mantienen sobre un muelle ventoso. ¿Qué impide que se alejen mar adentro?","Duas pipas em forma de peixe pairam sobre um píer com vento forte. O que as impede de seguir para o mar?","風の強い桟橋の上に魚のたこが2つ浮かぶ。海の方へ流されないのは何のおかげ？","Zwei Fischdrachen schweben über einem windigen Steg. Was hält sie davon ab, aufs Meer hinauszutreiben?","Deux cerfs-volants en forme de poisson planent au-dessus d’une jetée venteuse. Qu’est-ce qui les empêche de dériver vers le large ?","Dua layang-layang ikan melayang di atas dermaga yang berangin. Apa yang menahannya agar tidak terbawa ke laut?","바람 부는 부두 위에 물고기 모양 연 두 개가 떠 있습니다. 무엇이 연을 바다로 떠밀려 가지 않게 할까요?"],
["The wind blows steadily out to sea.","风一直朝海面吹。","風一直朝海面吹。","El viento sopla sin parar hacia el mar.","O vento sopra sem parar em direção ao mar.","風はずっと沖へ吹いている。","Der Wind weht gleichmäßig aufs Meer hinaus.","Le vent souffle constamment vers le large.","Angin terus bertiup ke arah laut.","바람은 계속 바다 쪽으로 붑니다."],
["Each kite is just cloth and light wooden rods.","两只风筝本身都只有布和轻木条。","兩隻風箏本身都只有布和輕木條。","Cada cometa es solo tela y varillas de madera ligera.","Cada pipa é feita só de pano e varetas de madeira leve.","たこ本体は布と軽い木の棒だけ。","Die Drachen bestehen nur aus Stoff und leichten Holzstäben.","Chaque cerf-volant se compose uniquement de tissu et de fines baguettes de bois.","Keduanya hanya terbuat dari kain dan bilah kayu ringan.","연 자체는 천과 가벼운 나무 막대뿐입니다."],
["Turn one reel on the pier and only one fish comes closer.","转动码头上的一个绕线轮，只有一条鱼靠近。","轉動碼頭上的一個捲線器，只有一條魚靠近。","Al girar un carrete del muelle solo se acerca un pez.","Ao girar um carretel no píer, só um peixe se aproxima.","桟橋のリールを1つ巻くと、片方だけが近づく。","Dreht man eine Spule am Steg, kommt nur ein Fisch näher.","Quand on tourne un moulinet sur la jetée, un seul poisson se rapproche.","Saat satu gulungan di dermaga diputar, hanya satu ikan yang mendekat.","부두에서 얼레 하나를 감으면 한 마리만 가까워집니다."],
["Separate kite lines","各自的风筝线","各自的風箏線","Hilos independientes","Linhas separadas","別々のたこ糸","Zwei getrennte Drachenschnüre","Deux fils indépendants","Tali terpisah","각각 연결된 연줄"],
["Tiny propellers","微型螺旋桨","微型螺旋槳","Hélices diminutas","Hélices minúsculas","小型プロペラ","Kleine Propeller","De petites hélices","Baling-baling kecil","작은 프로펠러"],
["An opposing wind","反向的风","反向的風","Viento en sentido contrario","Vento contrário","逆向きの風","Gegenwind","Un vent contraire","Angin berlawanan","반대 방향의 바람"],
["The wind lifts the kites. Each taut line holds one back, so winding one reel pulls in just one kite.","风提供升力，绷紧的线牵住风筝。两只风筝各有一根线，收一根就只拉回一只。","風提供升力，拉緊的線牽住風箏。兩隻風箏各有一條線，收一條就只拉回一隻。","El viento las eleva y cada hilo tenso sujeta una cometa. Al recoger uno, solo se acerca una.","O vento mantém as pipas no alto. Cada linha esticada segura uma pipa, por isso só uma se aproxima ao enrolar a linha.","風でたこが浮き、それぞれを張った糸が引き留める。糸を1本巻くと、そのたこだけが近づく。","Der Wind trägt die Drachen. Jede gespannte Schnur hält einen fest. Beim Aufwickeln kommt nur der zugehörige Drache näher.","Le vent les soulève. Chaque fil tendu retient un seul cerf-volant, ce qui explique l’effet du moulinet.","Angin mengangkat keduanya. Setiap tali yang tegang menahan satu layang-layang. Menggulung satu tali hanya menarik satu layang-layang.","바람이 연을 띄우고 팽팽한 연줄이 각각의 연을 붙잡습니다. 줄 하나를 감으면 연 하나만 다가옵니다."]
]},
{id:"night",lines:[
["A wall looks blank until the lights go out. Then two green fish glow on it. What makes them shine?","白墙上看不出任何图案，熄灯后却亮起两条绿鱼。是什么在发光？","白牆上看不出任何圖案，熄燈後卻亮起兩條綠魚。是什麼在發光？","Una pared parece vacía hasta que se apaga la luz. Entonces brillan dos peces verdes. ¿Qué los hace brillar?","A parede parece vazia até a luz se apagar. Então dois peixes verdes brilham. O que os faz brilhar?","何もないように見える壁に、消灯すると緑色に光る魚が2匹現れる。何が光っている？","Die Wand wirkt leer. Erst wenn das Licht ausgeht, leuchten zwei grüne Fische. Was lässt sie leuchten?","Le mur paraît nu. Quand on éteint la lumière, deux poissons verts brillent. Qu’est-ce qui les fait briller ?","Dinding tampak kosong. Saat lampu mati, dua ikan hijau bercahaya. Apa yang membuatnya bersinar?","빈 벽에 불을 끄면 초록빛 물고기 두 마리가 나타납니다. 무엇이 빛을 낼까요?"],
["They fade away after a few minutes in the dark.","黑暗中几分钟后，它们渐渐消失。","在黑暗中過了幾分鐘，牠們漸漸消失。","Se desvanecen tras unos minutos a oscuras.","Eles desaparecem aos poucos após alguns minutos no escuro.","暗いまま数分たつと、だんだん消える。","Im Dunkeln verblassen sie nach wenigen Minuten.","Ils s’estompent après quelques minutes dans le noir.","Setelah beberapa menit dalam gelap, cahayanya memudar.","어둠 속에서 몇 분이 지나면 서서히 사라집니다."],
["There are no wires, batteries or projectors.","没有电线、电池或投影仪。","沒有電線、電池或投影機。","No hay cables, pilas ni proyectores.","Não há fios, pilhas nem projetores.","電線も電池も投影機もない。","Es gibt weder Kabel noch Batterien oder Projektoren.","Il n’y a ni fils, ni piles, ni projecteur.","Tidak ada kabel, baterai, atau proyektor.","전선도 배터리도 영사기도 없습니다."],
["Cover one fish while the lights are on. Switch them off and remove the cover. Only the other fish glows.","开灯时遮住一条鱼，熄灯再移开遮挡，只有另一条发光。","開燈時遮住一條魚，熄燈再移開遮擋，只有另一條發光。","Tapa un pez mientras hay luz. Destápalo a oscuras y solo brilla el otro.","Cubra um peixe enquanto a luz está acesa. Ao descobri-lo no escuro, só o outro brilha.","点灯中に片方を覆い、消灯後に覆いを外すと、もう片方だけが光る。","Deckt man einen Fisch im Licht ab und legt ihn im Dunkeln frei, leuchtet nur der andere.","Couvre un poisson pendant l’éclairage. Découvre-le dans le noir, seul l’autre brille.","Tutupi satu ikan saat lampu menyala. Buka penutupnya dalam gelap, hanya ikan satunya yang bersinar.","불을 켠 동안 한 마리를 가렸다가 불을 끄고 덮개를 치우면 다른 한 마리만 빛납니다."],
["Glow-in-the-dark paint","蓄光夜光漆","蓄光夜光漆","Pintura fosforescente","Tinta fosforescente","蓄光塗料","Nachleuchtende Farbe","Peinture phosphorescente","Cat pendar penyimpan cahaya","축광 페인트"],
["Reflective foil","反光膜","反光膜","Lámina reflectante","Película refletiva","反射シート","Reflexfolie","Film réfléchissant","Lapisan pemantul","반사 필름"],
["Hidden LED lights","隐藏的 LED 灯","隱藏的 LED 燈","Luces LED ocultas","Luzes LED ocultas","隠れたLEDライト","Versteckte LEDs","LED cachées","Lampu LED tersembunyi","숨겨진 LED 조명"],
["The paint stores energy from light and releases it slowly in the dark. The covered fish had no chance to recharge.","夜光漆吸收光能，在黑暗里逐渐释放。被遮住的鱼没能重新蓄光。","夜光漆吸收光能，在黑暗中逐漸釋放。被遮住的魚沒能重新蓄光。","La pintura almacena energía de la luz y la libera poco a poco en la oscuridad. El pez tapado no pudo recargarse.","A tinta armazena energia da luz e a libera aos poucos no escuro. O peixe coberto não pôde se recarregar.","塗料が光のエネルギーを蓄え、暗闇で少しずつ放つ。覆われた魚は光を蓄えられなかった。","Die Farbe speichert Lichtenergie und gibt sie im Dunkeln langsam ab. Der abgedeckte Fisch konnte sich nicht wieder aufladen.","La peinture emmagasine l’énergie lumineuse et la restitue peu à peu dans le noir. Le poisson couvert n’a pas pu se recharger.","Cat menyimpan energi cahaya lalu melepaskannya perlahan dalam gelap. Ikan yang tertutup tidak sempat mengisi ulang energi.","페인트가 빛 에너지를 저장했다가 어둠 속에서 서서히 방출합니다. 가려진 물고기는 빛 에너지를 다시 저장하지 못했습니다."]
]}
];}
})();
