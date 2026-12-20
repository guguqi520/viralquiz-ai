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
 const fish='<path fill="currentColor" d="M-20 0Q0-21 23 0Q0 21-20 0L-34 11Q-30 0-34-11Z"/><path d="M-9-6L-1 0L-9 6M-2-8L6 0L-2 8" fill="none" stroke="#102d47" stroke-width="2" opacity=".55"/><circle cx="13" cy="-1" r="2.1" fill="#102d47"/><path d="M-13-6L-2-16L5-8Z" fill="currentColor"/>';
 const scene=id==="frost"?'<path d="M84 14H276L270 118Q270 126 260 126H100Q90 126 90 118Z" fill="#62e0d733" stroke="#a8f5f6" stroke-width="2"/><path d="M85 38Q116 34 145 38T205 38T275 38L270 116Q267 125 258 125H102Q93 125 90 116Z" fill="#1b839575"/><path d="M79 15H281M94 21L99 98" stroke="#e7fcff" opacity=".54" stroke-width="5" stroke-linecap="round"/><path d="M91 124Q60 65 101 110Q110 64 115 123M244 124Q239 83 255 111Q263 76 269 124" fill="#4bdfc0" opacity=".52"/>':id==="shade"?'<path d="M18 5L170 113L347 5Z" fill="#ffde991a"/><path d="M50 15H310V119H50Z" stroke="#e7c9a2" fill="#75604b" stroke-width="2"/><path d="M0 0H75L25 140H0M360 0H285L335 140H360" fill="#793e56"/>':'<rect x="57" y="8" width="246" height="122" fill="#335878" stroke="#8bd6e8" stroke-width="4"/><path d="M72 114L155 16H178L94 114M237 114L275 70V89L254 114" fill="#ffffff20"/><path d="M180 8V130" stroke="#8bd6e8" stroke-width="4"/><path d="M140 17L143 24L151 24L145 29L147 37L140 32L133 37L135 29L129 24L137 24Z" fill="#fff492"/><path d="M251 45V23H266M251 33H262" fill="none" stroke="#fefaf4" stroke-width="4"/>';
 return makeArt("0 0 360 140",'<path d="M0 112H360V140H0Z" fill="#0003"/><ellipse cx="180" cy="127" rx="121" ry="7" fill="#02091966"/>'+scene+
 '<g transform="translate(140 63)" color="'+(id==="shade"?"#232539":id==="pane"?"#ff6c67":"#ffb18b")+'"><g class="tc-swim">'+fish+'</g></g><g transform="translate(221 85) scale(' + (id==="shade"?"0.70 0.70":"-1 1") + ')" color="'+(id==="shade"?"#232539":id==="pane"?"#c8f76a":"#fa719f")+'"><g class="tc-swim'+(id==="shade"?"":" tc-late")+'">'+fish+'</g></g>'+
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
games.fish=function(ctx){
 const {root,pro,extra,tr,el,button,finish}=ctx;
 const story=pro?extra:frost;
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
   if(++openCount===3){answers.hidden=false;note.hidden=true;}
  },"tc-envelope");
  seal.setAttribute("aria-expanded","false");
  seal.append(el("span","tc-number",String(i+1)),el("span","",label+" "+(i+1)));
  seal.firstChild.setAttribute("aria-hidden","true");
  evidence.append(seal);
 });
 root.append(board,el("p","tw-prompt",prompt),note,evidence,answers);
};
const palette=["#ffb18c","#85dac7","#c8b3ff","#f99bac","#ffdf89","#85c3ff","#c7ed88"];
function frame(letter,el){
 const i=letter.charCodeAt(0)-65;
 const sky=palette[i],x=14+(i*13)%42,y=14+i%3*5;
 const cel=el("span","tc-frame");
 cel.append(makeArt("0 0 72 58",'<rect width="72" height="58" fill="'+sky+'"/><circle cx="'+x+'" cy="'+y+'" r="9" fill="#fff7cf"/><path d="M0 42L'+(21+i*4)+' 13L61 42L72 32V58H0Z" fill="#273652" opacity=".54"/><path d="M0 52L'+(55-i*5)+' 29L72 51V58H0Z" fill="#1c2846"/><path d="M0 54L72 47V58H0Z" fill="#131830"/><path d="M'+(50-i*6)+' 11l4 2l4-3" stroke="#293d53" fill="none" stroke-width="1.8"/>'),el("b","",letter));
 return cel;
}
games.film=function(ctx){
 const {root,pro,tr,el,button,finish,rand}=ctx;
 const tiles=Array.from(pro?"ABCDEFG":"ABCDE");
 function shuffle(a){for(let i=a.length-1;i;i--){let j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
 const solved=shuffle(tiles.slice());
 const matches=a=>a.join("")===solved.join("")||a.join("")===solved.slice().reverse().join("");
 shuffle(tiles);
 if(matches(tiles)) [tiles[0],tiles[2]]=[tiles[2],tiles[0]];
 const clues=shuffle((pro?[0,2,4]:[0,2]).map((i,j)=>{
  const row=solved.slice(i,i+3);
  return pro&&j===1||j!==1&&rand(2)?row.reverse():row;
 }));
 root.append(el("p","tw-prompt",tr("Rebuild the strip. Each fragment shows three consecutive frames, in either direction.","复原胶片。每段都是相连的三帧，可能正放，也可能倒放。","復原底片。每段都是連續三格，可能正放或倒放。","Reconstruye la tira. Cada fragmento muestra tres fotogramas seguidos, en cualquier sentido.","Monte a tira. Cada trecho mostra três quadros seguidos, em qualquer sentido.","フィルムを復元しよう。各断片は連続する3コマで、逆向きの場合もある。","Rekonstruiere den Film. Jeder Streifen zeigt drei aufeinanderfolgende Bilder, vorwärts oder rückwärts.","Reconstitue le film. Chaque fragment montre trois images consécutives, dans un sens ou dans l’autre.","Susun kembali filmnya. Tiap potongan berisi tiga gambar berurutan, bisa maju atau mundur.","필름을 복원하세요. 각 조각은 연속 세 컷이고 순서가 반대일 수도 있어요.")));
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
  const answer=matches(tiles)?tiles:solved;
  finish(matches(tiles),tr("Join the matching ends, flipping fragments as needed.","把相同的端点接起来，必要时将片段倒过来。","把相同的端點接起來，必要時將片段倒過來。","Une los extremos iguales e invierte los fragmentos que haga falta.","Junte as pontas iguais e inverta os trechos se necessário.","同じ端をつなぎ、必要に応じて断片を逆にする。","Verbinde gleiche Enden und drehe die Abschnitte bei Bedarf um.","Relie les extrémités identiques en retournant les fragments si nécessaire.","Sambungkan ujung yang sama dan balik potongan bila perlu.","같은 끝끼리 잇고 필요하면 조각을 뒤집으세요.")+" "+answer.join(" → "));
 },"tw-button tw-go");
 root.append(scraps,help,track,go);
};
})();
