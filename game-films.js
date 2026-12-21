/* Public live-action prologues only. Keep premium case media off the public origin.
 * No MP4 request until a user explicitly plays a film. Each caption row and hook
 * follows the same order as languages, independent of the active story locale.
 */
(()=>{
"use strict";
const w=window,d=document;
const languages=["en","zh-CN","zh-TW","es","pt-BR","ja","de","fr","id","ko"];
function el(tag,cls,text){const x=d.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
const sounds={
 "alarm":["Alarm sounds","警报响起","警報響起","Suena la alarma","O alarme dispara","警報が鳴る","Alarm ertönt","L’alarme retentit","Alarm berbunyi","경보음"],
 "beads":["Beads click together","珠子相碰声","珠子相碰聲","Chocan las cuentas","Barulho de miçangas","ビーズが触れ合う音","Perlen klackern","Cliquetis de perles","Gemerincing manik-manik","구슬이 부딪히는 소리"],
 "bell":["Bell rings","铃声响起","鈴聲響起","Suena una campana","O sino toca","ベルが鳴る","Eine Glocke läutet","Une cloche sonne","Lonceng berbunyi","종소리"],
 "breath":["Breathing","呼吸声","呼吸聲","Respiración","Respiração","息づかい","Atemzüge","Respiration","Suara napas","숨소리"],
 "brush":["Brush strokes","画笔沙沙声","畫筆沙沙聲","Roce del pincel","Pinceladas","筆の擦れる音","Ein Pinsel streift Papier","Frottement du pinceau","Sapuan kuas","붓이 스치는 소리"],
 "bubbles":["Bubbling","气泡咕噜声","氣泡咕嚕聲","Burbujeo","Borbulhas","泡の音","Blubbern","Bouillonnement","Bunyi gelembung","보글거리는 소리"],
 "chime":["Soft chime","清脆的叮声","清脆的叮聲","Tintineo suave","Toque suave","澄んだ鈴の音","Leises Klingeln","Léger tintement","Denting lembut","맑은 울림"],
 "claps":["Applause","掌声","掌聲","Aplausos","Aplausos","拍手","Applaus","Applaudissements","Tepuk tangan","박수 소리"],
 "click":["Click","咔哒声","喀噠聲","Clic","Clique","カチッ","Klicken","Déclic","Bunyi klik","딸깍 소리"],
 "clock":["Clock ticking","钟表滴答声","時鐘滴答聲","Tictac del reloj","Tique-taque do relógio","時計の秒針の音","Eine Uhr tickt","Tic-tac de l’horloge","Detak jam","시계 초침 소리"],
 "cloth":["Fabric rustles","衣料摩擦声","衣料摩擦聲","Roce de tela","Roçar de tecido","衣擦れ","Stoff raschelt","Froissement de tissu","Gesekan kain","옷감이 스치는 소리"],
 "coffee":["Coffee pouring","倒咖啡声","倒咖啡聲","Cae el café","Café sendo servido","コーヒーを注ぐ音","Kaffee fließt","Café qui coule","Kopi dituang","커피 따르는 소리"],
 "creak":["Creaking","吱呀声","吱呀聲","Chirrido","Rangido","きしむ音","Knarren","Grincement","Derit","삐걱거리는 소리"],
 "door":["Door creaks","门吱呀作响","門吱呀作響","Cruje una puerta","A porta range","ドアがきしむ","Eine Tür knarrt","Une porte grince","Pintu berderit","문이 삐걱거리는 소리"],
 "engine":["Engine rumbling","引擎轰鸣声","引擎轟鳴聲","Rugido del motor","Ronco do motor","エンジン音","Motor brummt","Grondement du moteur","Deru mesin","엔진 소리"],
 "glass":["Glass clinks","玻璃轻响","玻璃輕響","Tintineo de cristal","Tilintar de vidro","ガラスが鳴る","Glas klirrt","Tintement de verre","Denting kaca","유리가 부딪히는 소리"],
 "heartbeat":["Heartbeat","心跳声","心跳聲","Latidos","Batidas do coração","心臓の鼓動","Herzschlag","Battements de cœur","Detak jantung","심장 박동 소리"],
 "hum":["Low hum","低沉的嗡嗡声","低沉的嗡嗡聲","Zumbido grave","Zumbido baixo","低いうなり音","Tiefes Brummen","Bourdonnement sourd","Dengung rendah","낮게 웅웅거리는 소리"],
 "impact":["Heavy thud","一声闷响","一聲悶響","Golpe seco","Baque surdo","ドスンという音","Dumpfer Schlag","Choc sourd","Bunyi gedebuk","쿵 하는 소리"],
 "keys":["Keys jingle","钥匙叮当响","鑰匙叮噹響","Tintineo de llaves","Tilintar de chaves","鍵が鳴る","Schlüssel klirren","Tintement de clés","Gemerincing kunci","열쇠가 짤랑거리는 소리"],
 "lock":["Lock clicks","锁咔哒一响","鎖喀噠一響","Clic de la cerradura","Estalo da fechadura","錠がカチッと鳴る","Ein Schloss klickt","Déclic de serrure","Bunyi klik kunci","자물쇠가 딸깍하는 소리"],
 "mechanism":["Gears turning","齿轮转动声","齒輪轉動聲","Giro de engranajes","Engrenagens girando","歯車が回る音","Zahnräder rattern","Bruit d’engrenages","Roda gigi berputar","톱니바퀴 도는 소리"],
 "metal":["Metallic clink","金属轻碰声","金屬輕碰聲","Tintineo metálico","Som metálico","金属の触れ合う音","Metall klirrt","Tintement métallique","Denting logam","금속이 부딪히는 소리"],
 "music":["Music","音乐声","音樂聲","Música","Música","音楽","Musik","Musique","Alunan musik","음악"],
 "paper":["Paper rustles","纸张沙沙响","紙張沙沙響","Crujido de papel","Farfalhar de papel","紙の擦れる音","Papier raschelt","Froissement de papier","Gemerisik kertas","종이가 바스락거리는 소리"],
 "piano":["Piano notes","钢琴声","鋼琴聲","Notas de piano","Notas de piano","ピアノの音","Klavierklänge","Notes de piano","Denting piano","피아노 소리"],
 "projector":["Projector rattles","放映机嗒嗒作响","放映機答答作響","Traqueteo del proyector","Ruído do projetor","映写機の回る音","Projektor rattert","Cliquetis du projecteur","Derak proyektor","영사기 돌아가는 소리"],
 "rustle":["Soft rustling","沙沙声","沙沙聲","Suave roce","Leve farfalhar","かすかな擦れ音","Leises Rascheln","Léger bruissement","Gemerisik pelan","사각거리는 소리"],
 "signal":["Electronic beeps","电子提示音","電子提示音","Pitidos electrónicos","Bipes eletrônicos","電子音","Elektronische Pieptöne","Bips électroniques","Bunyi bip elektronik","전자 신호음"],
 "silence":["Silence","寂静","寂靜","Silencio","Silêncio","静寂","Stille","Silence","Hening","정적"],
 "snap":["Sharp snap","啪的一声","啪的一聲","Chasquido","Estalo seco","パチンという音","Lautes Knacken","Claquement sec","Bunyi patahan","탁 하는 소리"],
 "steps":["Footsteps","脚步声","腳步聲","Pasos","Passos","足音","Schritte","Bruits de pas","Langkah kaki","발소리"],
 "switch":["Switch clicks","开关咔哒一响","開關喀噠一響","Clic del interruptor","Clique do interruptor","スイッチの音","Schalter klickt","Clic de l’interrupteur","Klik sakelar","스위치가 딸깍하는 소리"],
 "traffic":["Passing traffic","车辆驶过声","車輛駛過聲","Pasan vehículos","Carros passando","車が通り過ぎる音","Autos fahren vorbei","Passage de voitures","Kendaraan melintas","차가 지나가는 소리"],
 "train":["Train wheels clatter","列车哐当声","列車哐噹聲","Traqueteo del tren","Rodas do trem nos trilhos","列車の走行音","Ein Zug rattert","Roulement du train","Derak roda kereta","기차가 덜컹거리는 소리"],
 "water":["Water flowing","水流声","水流聲","Agua corriendo","Água correndo","水の流れる音","Wasser fließt","Eau qui coule","Aliran air","물 흐르는 소리"],
 "wave":["Sound of waves","海浪声","海浪聲","Oleaje","Som das ondas","波の音","Wellenrauschen","Bruit des vagues","Debur ombak","파도 소리"],
 "wheel":["Helm creaks","船舵吱呀作响","船舵吱呀作響","Cruje el timón","O leme range","舵輪がきしむ","Steuerrad knarrt","La barre grince","Kemudi berderit","배의 키가 삐걱거리는 소리"],
 "wind":["Wind blowing","风声","風聲","Sopla el viento","Vento soprando","風の音","Wind rauscht","Souffle du vent","Embusan angin","바람 소리"],
 "wood":["Wooden knock","木头磕碰声","木頭碰撞聲","Golpe en la madera","Batida na madeira","木がぶつかる音","Klopfen auf Holz","Coup sur du bois","Ketukan pada kayu","나무가 부딪히는 소리"]
};
const shorts={
 "rotate":{"hook":["The compass needle swings back. Which way will the sailor steer?","罗盘指针又摆了回来，舵手会往哪边转？","羅盤指針又擺了回來，舵手會往哪邊轉？","La aguja de la brújula regresa. ¿Hacia dónde virará el barco?","A agulha da bússola volta. Para que lado o marinheiro vai virar?","羅針盤の針が戻った。次はどちらに舵を切る？","Die Kompassnadel schwingt zurück. Welchen Kurs nimmt das Schiff?","L’aiguille de la boussole revient en arrière. Quel cap prendre ?","Jarum kompas berayun kembali. Ke mana kapal akan berbelok?","나침반 바늘이 돌아왔어요. 배는 어느 쪽으로 향할까요?"],"cues":[[0.32,1.64,"wave"],[1.79,2.88,"click"],[3.18,5.56,"wind"],[6.84,7.96,"metal"],[8.56,11.32,"wheel"]]},
 "spot":{"hook":["The stamps look alike. What changed as the pages turned?","邮票看着都一样。翻页时，什么悄悄变了？","郵票看起來都一樣。翻頁時，什麼悄悄變了？","Los sellos parecen iguales. ¿Qué cambió al pasar la página?","Os selos parecem iguais. O que mudou ao virar a página?","同じに見える切手。ページをめくる間に何が変わった？","Die Briefmarken sehen gleich aus. Was hat sich beim Umblättern verändert?","Les timbres se ressemblent. Qu’est-ce qui a changé d’une page à l’autre ?","Perangkonya tampak sama. Apa yang berubah saat halaman dibalik?","우표는 다 똑같아 보여요. 책장을 넘기는 사이 뭐가 달라졌을까요?"],"cues":[[0.49,2.19,"paper"],[2.26,2.95,"cloth"],[4.15,4.98,"glass"],[7.41,8.46,"rustle"],[8.49,10.2,"paper"],[10.55,11.63,"cloth"]]},
 "route":{"hook":["One map, two directions. Which turn would you change?","同一张地图，两人却指向不同的路。该改哪一步？","同一張地圖，兩人卻指向不同的路。該改哪一步？","Un mapa, dos direcciones. ¿Qué giro cambiarías?","Um mapa, duas direções. Em que ponto você mudaria o caminho?","同じ地図なのに指す先は別々。どこで進路を変える？","Eine Karte, zwei Richtungen. Wo würdest du anders abbiegen?","Une carte, deux directions. Où faudrait-il tourner autrement ?","Satu peta, dua arah. Belokan mana yang akan kamu ubah?","같은 지도를 보는데 서로 다른 길을 짚었어요. 어디서 방향을 바꿀까요?"],"cues":[[0.08,2.2,"music"],[2.42,3.05,"cloth"],[4.2,6.93,"paper"],[8.45,8.9,"cloth"],[8.92,11.68,"chime"]]},
 "mirror":{"hook":["The countdown hits zero. Which side is the traffic light really on?","倒计时归零。后视镜里的信号灯原本在哪边？","倒數歸零。後照鏡裡的號誌燈原本在哪一邊？","La cuenta llega a cero. ¿De qué lado está en realidad el semáforo?","A contagem chegou a zero. De que lado fica o sinal que aparece no retrovisor?","カウントがゼロに。ミラーに映る信号は実際にはどちら側？","Der Countdown endet. Auf welcher Seite steht die Ampel wirklich?","Le compte à rebours s’achève. De quel côté est le feu en réalité ?","Hitung mundur usai. Lampu di spion itu sebenarnya ada di sisi mana?","카운트다운이 끝났어요. 사이드미러에 비친 신호등은 원래 어느 쪽일까요?"],"cues":[[0.17,1.87,"signal"],[1.96,4.2,"traffic"],[5.76,6.13,"signal"],[6.18,7.15,"chime"],[7.22,8.45,"click"],[8.56,11.52,"engine"]]},
 "dots":{"hook":["Thread one more bead. How many new pairs can you count?","再串一颗珠子，能多出几对紧挨着的同色珠？","再串一顆珠子，能多出幾對緊挨著的同色珠？","Una cuenta más en el hilo. ¿Cuántos pares nuevos se forman?","Mais uma conta no fio. Quantos pares novos se formam?","ビーズをもう一つ通すと、同じ色のペアはいくつ増える？","Eine Perle mehr auf der Schnur. Wie viele neue Paare entstehen?","Une perle de plus sur le fil. Combien de nouvelles paires se forment ?","Tambahkan satu manik lagi. Berapa pasangan baru yang terbentuk?","구슬을 하나 더 끼우면 같은 색 구슬이 몇 쌍 더 생길까요?"],"cues":[[0.36,1.64,"beads"],[1.86,2.9,"cloth"],[4.1,5.73,"beads"],[6.75,7.71,"rustle"],[9.85,10.34,"beads"],[10.7,11.8,"chime"]]},
 "coffee":{"hook":["Coffee and milk trade cups. How much of each crosses over?","牛奶和咖啡来回倒，各有多少进了另一杯？","牛奶和咖啡來回倒，各有多少進了另一杯？","El café y la leche van y vienen. ¿Cuánto de cada uno cambia de taza?","Café e leite vão de uma xícara à outra. Quanto de cada um mudou de lado?","ミルクとコーヒーを交互に注ぐ。相手のカップに移った量は？","Milch und Kaffee wandern hin und her. Wie viel landet in der anderen Tasse?","Lait et café passent d’une tasse à l’autre. En quelles quantités ?","Susu dan kopi dituang bolak-balik. Berapa banyak yang berpindah cangkir?","우유와 커피를 번갈아 따라요. 서로의 잔에 얼마나 옮겨 갔을까요?"],"cues":[[0.08,2.81,"coffee"],[2.9,3.57,"metal"],[4.34,5.3,"glass"],[5.98,8.23,"coffee"],[8.3,11.35,"water"]]},
 "fish":{"hook":["The artist painted one goldfish. Where did the second come from?","画家只画了一条金鱼，第二条是从哪儿来的？","畫家只畫了一條金魚，第二條是從哪裡來的？","El artista pintó un solo pez dorado. ¿De dónde salió el segundo?","O artista pintou só um peixinho dourado. De onde veio o outro?","描いた金魚は一匹だけ。もう一匹はどこから来た？","Nur ein Goldfisch wurde gemalt. Woher kommt der zweite?","L’artiste n’a peint qu’un poisson rouge. D’où vient le deuxième ?","Hanya satu ikan mas yang dilukis. Dari mana datangnya ikan kedua?","금붕어는 한 마리만 그렸어요. 다른 한 마리는 어디서 왔을까요?"],"cues":[[0.23,3.69,"bubbles"],[3.75,4.66,"glass"],[4.83,6.52,"brush"],[7.21,7.91,"brush"],[7.98,11.88,"wave"]]},
 "bell":{"hook":["The lock clicks, then the bell rings. When did the vault open?","锁先响，铃声慢了一拍。金库究竟几点打开？","鎖先響，鈴聲慢了一拍。金庫究竟幾點打開？","Primero la cerradura, luego la alarma. ¿A qué hora se abrió la bóveda?","Primeiro a fechadura, depois o alarme. A que horas o cofre abriu?","鍵の音から少し遅れてベルが鳴った。金庫が開いたのは何時？","Erst klickt das Schloss, dann klingelt es. Wann ging der Tresor auf?","Un déclic, puis la cloche. À quelle heure le coffre s’est-il ouvert ?","Kunci berbunyi, lalu bel berdering. Pukul berapa brankas terbuka?","잠금장치 소리 뒤에 벨이 울렸어요. 금고가 열린 건 몇 시일까요?"],"cues":[[0.12,1.71,"clock"],[2.89,5.34,"signal"],[6.12,7.54,"clock"],[8.36,9.99,"lock"],[10.34,11.98,"bell"]]},
 "film":{"hook":["The projector stops mid-scene. Which strip comes next?","放映机突然停了。接下来该接上哪段胶片？","放映機突然停了。接下來該接上哪段膠卷？","El proyector se detiene en plena escena. ¿Qué fragmento sigue?","O projetor parou no meio da cena. Qual trecho vem agora?","上映の途中で映写機が止まった。次につなぐフィルムはどれ？","Mitten in der Szene stoppt der Projektor. Welcher Filmstreifen folgt?","Le projecteur s’arrête en pleine scène. Quel bout de pellicule raccorder ?","Proyektor berhenti di tengah adegan. Potongan film mana yang menyusul?","장면 한가운데서 영사기가 멈췄어요. 어떤 필름 조각을 이어야 할까요?"],"cues":[[0,2.28,"projector"],[2.31,2.98,"snap"],[3.11,6.15,"rustle"],[6.53,7.23,"click"],[7.25,10.91,"music"],[10.95,11.94,"click"]]},
 "moonstone":{"hook":["The display case is still locked. Where’s the moonstone?","展柜明明还锁着，月光石怎么不见了？","展示櫃明明還鎖著，月光石怎麼不見了？","La vitrina sigue bajo llave. ¿Dónde está la piedra lunar?","A vitrine continua trancada. Cadê a pedra lunar?","展示ケースにはまだ鍵が。月の宝石はどこへ消えた？","Die Vitrine ist noch verschlossen. Wo ist der Mondstein?","La vitrine est toujours fermée à clé. Où est la pierre de lune ?","Etalase masih terkunci. Ke mana perginya batu bulan?","진열장은 여전히 잠겨 있어요. 월장석은 어디로 사라졌을까요?"],"cues":[[0.18,1.95,"clock"],[3.79,6.29,"chime"],[6.4,6.87,"rustle"],[6.88,7.37,"metal"],[7.72,9.04,"glass"],[10.46,11.9,"bell"]]},
 "blue-envelope":{"hook":["The front desk drawer is locked. How did an invitation get inside?","前台的抽屉锁着，里面怎么会有一封邀请函？","櫃檯的抽屜鎖著，裡面怎麼會有一封邀請函？","El cajón de recepción está bajo llave. ¿Cómo llegó ahí una invitación?","A gaveta da recepção está trancada. Como o convite foi parar lá?","鍵のかかったフロントの引き出しに、なぜ招待状が？","Wie kam die Einladung in die verschlossene Schublade an der Rezeption?","Une invitation dans le tiroir fermé à clé de l’accueil. Qui l’a déposée ?","Laci resepsionis terkunci. Bagaimana undangan itu bisa masuk?","프런트 서랍은 잠겨 있어요. 초대장은 어떻게 그 안에 들어갔을까요?"],"cues":[[0.2,1.72,"steps"],[2.03,2.58,"keys"],[3.43,3.69,"lock"],[3.73,4.42,"wood"],[5.78,9.22,"paper"],[9.46,11.73,"steps"]]},
 "fourth-bell":{"hook":["Three bells were on the schedule. Why a fourth after lights out?","彩排表上只有三声铃。熄灯后怎么又响了一声？","彩排表上只有三聲鈴。熄燈後怎麼又響了一聲？","Solo debían sonar tres timbres. ¿Por qué sonó otro a oscuras?","Eram só três toques. Por que veio outro depois que as luzes se apagaram?","予定のベルは三回。消灯後になぜもう一度鳴った？","Dreimal sollte es klingeln. Warum ein viertes Mal im Dunkeln?","Trois sonneries étaient prévues. Pourquoi une quatrième dans le noir ?","Seharusnya bel berbunyi tiga kali. Mengapa terdengar lagi saat gelap?","예정된 벨은 세 번뿐인데, 왜 불이 꺼진 뒤 한 번 더 울렸을까요?"],"cues":[[0.42,2.29,"bell"],[2.65,4.49,"bell"],[4.88,6.75,"bell"],[7.34,8.24,"switch"],[8.38,8.86,"silence"],[8.98,11.86,"bell"]]},
 "last-train":{"hook":["The carriage was empty. The clock stops. Who’s at the window?","站钟一停，空车厢的窗边怎么多了位乘客？","車站的鐘一停，空車廂的窗邊怎麼多了位乘客？","El reloj se para. Si el vagón estaba vacío, ¿quién está en la ventana?","O relógio parou. O vagão estava vazio. Quem está na janela?","駅の時計が止まった。空っぽだった車両の窓際にいるのは誰？","Die Bahnhofsuhr steht. Wer sitzt im eben noch leeren Wagen am Fenster?","L’horloge s’arrête. Qui est à la fenêtre du wagon jusque-là vide ?","Jam stasiun berhenti. Siapa di dekat jendela gerbong yang tadi kosong?","역 시계가 멈추자 빈 객차 창가에 나타난 승객은 누구일까요?"],"cues":[[0.4,1.75,"train"],[1.76,4.95,"clock"],[5.25,6.8,"bell"],[6.85,8.8,"piano"],[9.75,11.65,"impact"]]},
 "lantern-window":{"hook":["The gallery is empty. Why does a light drift across the window?","展厅里空无一人，窗上那点灯光怎么会动？","展廳裡空無一人，窗上那點燈光怎麼會動？","La sala está vacía. ¿Por qué se mueve una luz en la ventana?","A galeria está vazia. Por que há uma luz se movendo na janela?","展示室には誰もいない。窓をよぎる灯りはどこから？","Der Saal ist leer. Warum wandert ein Licht über die Scheibe?","La galerie est vide. D’où vient cette lueur qui glisse sur la vitre ?","Galeri kosong. Mengapa ada cahaya yang bergerak di kaca jendela?","전시실은 비어 있는데 창문에 비친 불빛은 왜 움직일까요?"],"cues":[[0.3,2.06,"steps"],[2.56,4.93,"piano"],[5.28,9.23,"chime"],[9.43,10.4,"breath"],[10.66,11.88,"piano"]]},
 "observatory":{"hook":["The blackout drill begins. How do you get out of the observatory?","停电演练开始了。怎样才能打开天文台的出口？","停電演練開始了。怎樣才能打開天文台的出口？","Empieza el simulacro de apagón. ¿Cómo saldrás del observatorio?","Começou a simulação de apagão. Como sair do observatório?","停電訓練が始まった。天文台からどうやって出る？","Stromausfall zur Probe. Wie kommst du aus der Sternwarte?","La simulation de panne commence. Comment sortir de l’observatoire ?","Simulasi mati lampu dimulai. Bagaimana caramu keluar dari observatorium?","정전 훈련이 시작됐어요. 천문대에서 어떻게 빠져나갈까요?"],"cues":[[0.2,2.9,"hum"],[3.7,5.65,"click"],[5.89,6.82,"switch"],[7.07,8.64,"alarm"],[8.93,10.59,"heartbeat"],[10.81,11.46,"signal"]]},
 "clockwork-garden":{"hook":["The gates lock at dusk. Which one will let you out?","天色渐暗，园门接连落锁。哪扇门还能出去？","天色漸暗，園門接連上鎖。哪扇門還能出去？","Al anochecer se cierran las puertas del jardín. ¿Por cuál podrás salir?","Os portões se trancam ao anoitecer. Por qual dá para sair?","日暮れとともに門が次々と閉まる。外に出られるのはどの門？","Im Abendlicht verriegeln sich die Tore. Welches führt noch hinaus?","À la tombée du jour, les grilles se verrouillent. Par où sortir ?","Gerbang taman terkunci saat senja. Lewat mana kamu bisa keluar?","해가 지자 정원 문이 하나씩 잠겨요. 어느 문으로 나갈 수 있을까요?"],"cues":[[0.18,1.98,"steps"],[2.18,3.71,"mechanism"],[3.79,5.38,"creak"],[5.41,6.18,"lock"],[8.69,9.77,"mechanism"],[9.92,11.72,"steps"]]},
 "weightless-parcel":{"hook":["The label says heavy. Why is the sealed parcel so light?","标签上写着重物，封好的包裹怎么这么轻？","標籤上寫著重物，封好的包裹怎麼這麼輕？","La etiqueta dice «Pesado». ¿Por qué pesa tan poco el paquete sellado?","A etiqueta diz “Pesado”. Por que a caixa lacrada está tão leve?","「重量物」と書かれた未開封の荷物。なぜこんなに軽い？","Auf dem Etikett steht „Schwer“. Warum ist das versiegelte Paket so leicht?","L’étiquette indique « lourd ». Pourquoi ce colis scellé est-il si léger ?","Labelnya bertuliskan “Berat”. Mengapa paket tersegel ini begitu ringan?","무겁다고 적힌 택배 상자예요. 봉인도 그대로인데 왜 이렇게 가벼울까요?"],"cues":[[0.11,0.7,"wood"],[0.75,1.9,"door"],[3.24,3.91,"paper"],[4.31,4.75,"click"],[5.28,8.23,"paper"],[10.91,11.9,"chime"]]},
 "silent-applause":{"hook":["Every seat is empty. Whose applause did the mic pick up?","音乐厅里空无一人，话筒录下了谁的掌声？","音樂廳裡空無一人，麥克風錄下了誰的掌聲？","La sala está vacía. ¿De quién son los aplausos que captó el micrófono?","A plateia está vazia. De quem são os aplausos que o microfone captou?","客席は空っぽ。マイクが拾ったのは誰の拍手？","Alle Plätze sind leer. Wessen Applaus hat das Mikrofon aufgenommen?","La salle est vide. Qui applaudit sur l’enregistrement ?","Semua kursi kosong. Tepuk tangan siapa yang tertangkap mikrofon?","음악당은 텅 비었는데 녹음된 박수 소리는 누구의 것일까요?"],"cues":[[0.19,4.87,"piano"],[5.14,6.54,"claps"],[6.68,8.08,"claps"],[8.22,9.72,"claps"],[10.01,10.56,"click"],[10.63,11.94,"piano"]]}
};
// Order: play, titles, prompts, debrief, answer, captions, media fallback.
const films={
 en:["Play with sound","Sleight of Time","The Corridor Rule","Three cascades. Which one ran backwards?","She hears a whisper. Who else is in the library?","Check your guess","The second one. At 0:05 the cards spring from the lower hand back to the upper one.","Cards flutter","Clock ticking","Cards fan out","Footsteps","A book slides out","Shh…","Two echoes","Open video"],
 "zh-CN":["有声播放","倒流的牌","走廊禁语","三次飞牌，哪一次时间倒流了？","书架后传来一声「嘘」。图书馆里还有谁？","看看猜对了吗","第二次。回到第 5 秒，盯住下方那只手。牌从它的掌心飞回了上方。","纸牌接连弹响","钟表滴答声","纸牌刷地展开","脚步声","书从架上抽出","嘘……","两声回响","打开视频"],
 "zh-TW":["有聲播放","倒流的牌","走廊禁語","三次飛牌，哪一次時間倒流了？","書架後傳來一聲「噓」。圖書館裡還有誰？","看看猜對了嗎","第二次。回到第 5 秒，盯住下方那隻手。牌從它的掌心飛回了上方。","紙牌接連彈響","時鐘滴答聲","紙牌唰地展開","腳步聲","書從架上抽出","噓……","兩聲回響","開啟影片"],
 es:["Reproducir con sonido","Cartas a contratiempo","La regla del pasillo","Tres cascadas de cartas. ¿Cuál va al revés?","Oye un susurro. ¿Quién más está en la biblioteca?","Ver la solución","La segunda. En el segundo 5, las cartas vuelven de la mano de abajo a la de arriba.","Crujir de cartas","Tictac","Se abre el abanico de cartas","Pasos","Un libro se desliza","Chis…","Dos ecos","Abrir vídeo"],
 "pt-BR":["Reproduzir com som","Cartas contra o tempo","A regra do corredor","Três cascatas de cartas. Qual delas está de trás para a frente?","Ela ouve um sussurro. Quem mais está na biblioteca?","Conferir a resposta","A segunda. Aos 5 segundos, as cartas voltam da mão de baixo para a de cima.","Som das cartas","Tique-taque","As cartas se abrem em leque","Passos","Um livro sai da estante","Psiu…","Dois ecos","Abrir vídeo"],
 ja:["音声付きで再生","時を戻すカード","廊下の決まり","カードが流れるのは3回。時間が逆に進むのは何回目？","本棚の向こうで「シーッ」。図書館にはほかに誰がいる？","答えを見る","2回目。5秒あたりで、下の手から上の手へカードが戻ります。","カードが弾ける音","時計の音","カードを広げる音","足音","本を抜く音","シーッ…","2回の反響","動画を開く"],
 de:["Mit Ton abspielen","Zeittrick","Die Flurregel","Drei Kartenkaskaden. Welche läuft rückwärts?","Ein Flüstern. Wer ist noch in der Bibliothek?","Lösung ansehen","Die zweite. Ab Sekunde 5 springen die Karten von der unteren Hand zurück in die obere.","Karten flattern","Eine Uhr tickt","Karten fächern sich auf","Schritte","Ein Buch wird herausgezogen","Psst…","Zwei Echos","Video öffnen"],
 fr:["Lire avec le son","Le temps d’un tour","La règle du couloir","Trois cascades de cartes. Laquelle passe à l’envers ?","Un murmure. Qui d’autre se trouve dans la bibliothèque ?","Voir la réponse","La deuxième. À la cinquième seconde, les cartes remontent de la main du bas vers celle du haut.","Bruissement des cartes","Tic-tac","Les cartes se déploient","Des pas","Un livre glisse","Chut…","Deux échos","Ouvrir la vidéo"],
 id:["Putar dengan suara","Kartu pemutar waktu","Aturan lorong","Tiga kali kartu meluncur. Mana yang diputar mundur?","Ia mendengar bisikan. Siapa lagi yang ada di perpustakaan?","Lihat jawaban","Yang kedua. Pada detik ke-5, kartu melompat dari tangan di bawah kembali ke tangan di atas.","Desir kartu","Detak jam","Kartu terbuka seperti kipas","Langkah kaki","Buku ditarik dari rak","Ssst…","Dua gema","Buka video"],
 ko:["소리와 함께 재생","시간을 거스르는 카드","복도의 규칙","카드가 세 번 쏟아집니다. 몇 번째가 역재생일까요?","책장 너머에서 들리는 쉿 소리. 도서관에 누가 더 있을까요?","정답 보기","두 번째예요. 5초쯤 아래쪽 손에 있던 카드가 위쪽 손으로 되돌아갑니다.","카드가 튕기는 소리","시계 초침 소리","카드가 펼쳐지는 소리","발소리","책을 꺼내는 소리","쉿…","메아리 두 번","영상 열기"]
};
function film(name,lang,storyTitle,showTitle=false){
 const index=Math.max(0,languages.indexOf(lang)),c=films[languages[index]],echo=name==="echo";
 const item=Object.hasOwn(shorts,name)?shorts[name]:null;
 if(!item&&!echo&&name!=="sleight")return null;
 const title=storyTitle||c[echo?2:1],prompt=item?item.hook[index]:c[echo?4:3];
 const path="vq-film-"+name,box=el("figure","vq-film");
 const start=el("button","vq-film-start"),still=el("span","vq-film-still"),poster=el("img","vq-film-poster");
 box.dataset.film=name;box.lang=lang;start.type="button";poster.alt="";poster.src=path+".webp";poster.decoding="async";
 const copy=el("span","vq-film-copy"),action=el("span","vq-film-play",c[0]+"  ·  "+(item?"0:12":"0:16"));
 copy.append(action);if(name==="sleight"||showTitle)copy.append(el("strong","",title));copy.append(el("span","vq-film-hook",prompt));
 still.append(poster);start.append(still,copy);box.append(start);
 start.addEventListener("click",()=>{
  const v=el("video","vq-film-video"),caption=el("figcaption","vq-film-caption");
  v.controls=true;v.playsInline=true;v.preload="none";v.poster=poster.src;v.setAttribute("aria-label",title);
  v.src=path+".mp4";caption.append(el("strong","",title),el("span","",prompt));
  box.replaceChildren(v,caption);
  // Native CC is optional. Keep the puzzle playable with the sound off.
  if(typeof w.VTTCue==="function"&&v.addTextTrack){
   const track=v.addTextTrack("captions",title,lang);track.mode="hidden";
   const cues=item?item.cues:echo?[[.31,3.54,10],[6.21,8.65,11],[8.82,9.6,10],[10.1,10.54,12],[10.55,11.53,13]]:
      [[.74,1.62,7],[2.1,4.19,8],[5.31,6.26,7],[7.88,8.87,7],[10.95,12.49,9]];
   for(const [s,e,i] of cues)track.addCue(new w.VTTCue(s,e,"["+(item?sounds[i][index]:c[i])+"]"));
  }
  if(name==="sleight")v.addEventListener("ended",()=>{
   const reveal=el("details","vq-film-reveal");
   reveal.append(el("summary","",c[5]),el("p","",c[6]));caption.append(reveal)
  },{once:true});
  function fallback(){
   if(!v.isConnected||caption.querySelector("a"))return;
   const link=el("a","",c[14]);link.href=path+".mp4";caption.append(link);
  }
  v.addEventListener("error",fallback,{once:true});
  v.focus({preventScroll:true});v.scrollIntoView({block:"nearest"});v.play()?.catch(e=>{if(e?.name!=="AbortError")fallback()});
 },{once:true});
 return box
}
w.VQGameFilm=film;
})();
