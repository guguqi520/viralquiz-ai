/* Original, public Free puzzles. Every returned question is in one locale.
 * Numeric variants are practice variations, not newly authored concepts.
 * This module never reads private/member content or calls a translation API. */
(function(root){"use strict";
const extra=root.VQNewLocaleContent||(typeof module!=="undefined"&&module.exports?require("./localized-content-new-locales.js"):null);
const BASE_LOCALES=["en","zh-CN","es","pt-BR","ja","de","fr"];
const LOCALES=[...BASE_LOCALES,...Object.keys(extra?.free||{})];
const CATEGORIES=["logic","math","patterns","science","words"];
const L=(...values)=>Object.fromEntries(BASE_LOCALES.map((locale,i)=>[locale,values[i]]));
const COPY={
 groups:L("There are {a} bags with {b} marbles in each bag. How many marbles are there altogether?","有{a}个袋子，每袋装{b}颗弹珠。一共有多少颗弹珠？","Hay {a} bolsas con {b} canicas en cada una. ¿Cuántas canicas hay en total?","Há {a} sacos com {b} bolinhas de gude em cada um. Quantas bolinhas há ao todo?","袋が{a}個あり、それぞれにビー玉が{b}個入っています。ビー玉は全部で何個ですか？","Es gibt {a} Beutel mit jeweils {b} Murmeln. Wie viele Murmeln sind es insgesamt?","Il y a {a} sacs contenant chacun {b} billes. Combien y a-t-il de billes au total ?"),
 groupsE:L("Multiply the number of bags by the number in each bag: {a} × {b} = {answer}.","袋数乘以每袋数量：{a} × {b} = {answer}。","Multiplica el número de bolsas por las canicas de cada bolsa: {a} × {b} = {answer}.","Multiplique o número de sacos pela quantidade em cada saco: {a} × {b} = {answer}.","袋の数に、1袋あたりの個数を掛けます。{a} × {b} = {answer}。","Anzahl der Beutel mal Murmeln pro Beutel: {a} × {b} = {answer}.","Multipliez le nombre de sacs par le nombre de billes dans chaque sac : {a} × {b} = {answer}."),
 remain:L("A box holds {a} tokens. You remove {b} tokens without adding any. How many remain?","盒子里有{a}枚代币，取出{b}枚，没有放入新的代币。还剩多少枚？","Una caja contiene {a} fichas. Sacas {b} sin añadir ninguna. ¿Cuántas quedan?","Uma caixa contém {a} fichas. Você retira {b} e não acrescenta nenhuma. Quantas restam?","箱にコマが{a}個あります。新しく入れずに{b}個取り出すと、残りは何個ですか？","In einer Schachtel liegen {a} Spielsteine. Du nimmst {b} heraus und legst keine hinein. Wie viele bleiben übrig?","Une boîte contient {a} jetons. Vous en retirez {b} sans en ajouter. Combien en reste-t-il ?"),
 remainE:L("Subtract the removed tokens: {a} − {b} = {answer}.","用原有数量减去取出的数量：{a} − {b} = {answer}。","Resta las fichas retiradas: {a} − {b} = {answer}.","Subtraia as fichas retiradas: {a} − {b} = {answer}.","取り出した数を引きます。{a} − {b} = {answer}。","Ziehe die entnommenen Spielsteine ab: {a} − {b} = {answer}.","Soustrayez les jetons retirés : {a} − {b} = {answer}."),
 share:L("{a} counters are shared equally among {b} people, with none left over. How many does each person get?","把{a}枚筹码平均分给{b}个人，恰好分完。每个人得到多少枚？","Se reparten {a} fichas por igual entre {b} personas, sin que sobre ninguna. ¿Cuántas recibe cada persona?","{a} fichas são divididas igualmente entre {b} pessoas, sem sobrar nenhuma. Quantas cada pessoa recebe?","{a}個のコマを{b}人で同じ数ずつ、余りなく分けます。1人あたり何個ですか？","{a} Spielsteine werden gleichmäßig auf {b} Personen verteilt, ohne Rest. Wie viele erhält jede Person?","On partage équitablement {a} jetons entre {b} personnes, sans reste. Combien chaque personne reçoit-elle ?"),
 shareE:L("Divide the total by the number of people: {a} ÷ {b} = {answer}.","总数除以人数：{a} ÷ {b} = {answer}。","Divide el total entre el número de personas: {a} ÷ {b} = {answer}.","Divida o total pelo número de pessoas: {a} ÷ {b} = {answer}.","合計を人数で割ります。{a} ÷ {b} = {answer}。","Teile die Gesamtzahl durch die Personenzahl: {a} ÷ {b} = {answer}.","Divisez le total par le nombre de personnes : {a} ÷ {b} = {answer}."),
 rectangle:L("A rectangle has sides of {a} cm and {b} cm. What is its perimeter in centimetres?","一个长方形的两条邻边分别长{a}厘米和{b}厘米。它的周长是多少厘米？","Un rectángulo tiene lados de {a} cm y {b} cm. ¿Cuál es su perímetro en centímetros?","Um retângulo tem lados de {a} cm e {b} cm. Qual é o seu perímetro em centímetros?","長方形の縦は{a}センチ、横は{b}センチです。周の長さは何センチですか？","Ein Rechteck hat Seitenlängen von {a} cm und {b} cm. Wie groß ist sein Umfang in Zentimetern?","Un rectangle a des côtés de {a} cm et de {b} cm. Quel est son périmètre en centimètres ?"),
 rectangleE:L("There are two sides of each length: 2 × ({a} + {b}) = {answer}.","两种长度的边各有两条：2 × ({a} + {b}) = {answer}。","Hay dos lados de cada longitud: 2 × ({a} + {b}) = {answer}.","Há dois lados de cada medida: 2 × ({a} + {b}) = {answer}.","それぞれの長さの辺が2本ずつあります。2 × ({a} + {b}) = {answer}。","Jede Seitenlänge kommt zweimal vor: 2 × ({a} + {b}) = {answer}.","Chaque longueur apparaît deux fois : 2 × ({a} + {b}) = {answer}."),
 mean:L("What is the arithmetic mean of {a}, {b} and {c}?","{a}、{b}和{c}的算术平均数是多少？","¿Cuál es la media aritmética de {a}, {b} y {c}?","Qual é a média aritmética de {a}, {b} e {c}?","{a}、{b}、{c}の算術平均はいくつですか？","Wie groß ist das arithmetische Mittel von {a}, {b} und {c}?","Quelle est la moyenne arithmétique de {a}, {b} et {c} ?"),
 meanE:L("Add the three values and divide by three: ({a} + {b} + {c}) ÷ 3 = {answer}.","把三个数相加，再除以3：({a} + {b} + {c}) ÷ 3 = {answer}。","Suma los tres valores y divide entre tres: ({a} + {b} + {c}) ÷ 3 = {answer}.","Some os três valores e divida por três: ({a} + {b} + {c}) ÷ 3 = {answer}.","3つの数を足して3で割ります。({a} + {b} + {c}) ÷ 3 = {answer}。","Addiere die drei Werte und teile durch drei: ({a} + {b} + {c}) ÷ 3 = {answer}.","Additionnez les trois valeurs et divisez par trois : ({a} + {b} + {c}) ÷ 3 = {answer}."),
 discount:L("An item costs {a} tokens. Its price is reduced by 10%. What is the new price in tokens?","一件物品原价为{a}枚代币，降价10%后，价格是多少枚代币？","Un artículo cuesta {a} fichas. Su precio se reduce un 10 %. ¿Cuál es el nuevo precio en fichas?","Um item custa {a} fichas. O preço é reduzido em 10%. Qual é o novo preço em fichas?","ある品物の値段は{a}枚のコインです。10％値引きした後の値段は何枚ですか？","Ein Gegenstand kostet {a} Spielmünzen. Der Preis sinkt um 10 %. Wie viele Spielmünzen kostet er danach?","Un objet coûte {a} jetons. Son prix baisse de 10 %. Quel est son nouveau prix en jetons ?"),
 discountE:L("The discount is {discount} tokens. Subtract it from {a}: {a} − {discount} = {answer}.","折扣为{discount}枚代币，从原价中减去：{a} − {discount} = {answer}。","El descuento es de {discount} fichas. Réstalo de {a}: {a} − {discount} = {answer}.","O desconto é de {discount} fichas. Subtraia-o de {a}: {a} − {discount} = {answer}.","値引きは{discount}枚分です。元の値段から引くと、{a} − {discount} = {answer}。","Der Rabatt beträgt {discount} Spielmünzen. Ziehe ihn von {a} ab: {a} − {discount} = {answer}.","La réduction est de {discount} jetons. Soustrayez-la de {a} : {a} − {discount} = {answer}."),
 reverse:L("A number is multiplied by {a}, then {b} is added. The result is {total}. What was the original number?","一个数先乘以{a}，再加上{b}，结果是{total}。原来的数是多少？","Se multiplica un número por {a} y después se le suma {b}. El resultado es {total}. ¿Cuál era el número inicial?","Um número é multiplicado por {a} e depois recebe mais {b}. O resultado é {total}. Qual era o número inicial?","ある数を{a}倍し、その後{b}を足すと{total}になります。元の数はいくつですか？","Eine Zahl wird mit {a} multipliziert, danach wird {b} addiert. Das Ergebnis ist {total}. Wie lautet die ursprüngliche Zahl?","On multiplie un nombre par {a}, puis on ajoute {b}. Le résultat est {total}. Quel était le nombre de départ ?"),
 reverseE:L("Undo the addition, then the multiplication: ({total} − {b}) ÷ {a} = {answer}.","先撤销加法，再撤销乘法：({total} − {b}) ÷ {a} = {answer}。","Deshaz primero la suma y luego la multiplicación: ({total} − {b}) ÷ {a} = {answer}.","Desfaça primeiro a adição e depois a multiplicação: ({total} − {b}) ÷ {a} = {answer}.","足し算、掛け算の順に逆の計算をします。({total} − {b}) ÷ {a} = {answer}。","Mache zuerst die Addition und dann die Multiplikation rückgängig: ({total} − {b}) ÷ {a} = {answer}.","Annulez d’abord l’addition, puis la multiplication : ({total} − {b}) ÷ {a} = {answer}."),
 time:L("A timer starts at {start} and runs for {minutes} minutes. At what time does it finish? Use the 24-hour clock.","计时器于{start}开始，运行{minutes}分钟后结束。结束时是几点？请使用24小时制。","Un temporizador empieza a las {start} y dura {minutes} minutos. ¿A qué hora termina? Usa el formato de 24 horas.","Um cronômetro começa às {start} e dura {minutes} minutos. A que horas termina? Use o formato de 24 horas.","タイマーが{start}に始まり、{minutes}分後に終わります。終わる時刻は何時ですか？24時間表記で答えてください。","Ein Timer startet um {start} Uhr und läuft {minutes} Minuten. Wann endet er? Verwende das 24-Stunden-Format.","Un minuteur démarre à {start} et dure {minutes} minutes. À quelle heure se termine-t-il ? Utilisez le format 24 heures."),
 timeE:L("Add {minutes} minutes to {start}. Each complete 60 minutes adds one hour, giving {answer}.","在{start}的基础上加{minutes}分钟，每满60分钟进1小时，得到{answer}。","Suma {minutes} minutos a {start}. Cada 60 minutos completos forman una hora: {answer}.","Some {minutes} minutos a {start}. Cada 60 minutos completos formam uma hora: {answer}.","{start}に{minutes}分を足します。60分ごとに1時間進むので、答えは{answer}です。","Addiere {minutes} Minuten zu {start}. Je 60 Minuten ergeben eine Stunde. Das ergibt {answer}.","Ajoutez {minutes} minutes à {start}. Chaque tranche complète de 60 minutes fait une heure, ce qui donne {answer}."),
 pigeon:L("A bag contains {a} different colours of beads, with {b} beads of each colour. Without looking, how many beads must you draw to guarantee two of the same colour?","袋中有{a}种颜色的珠子，每种颜色有{b}颗。不看颜色取珠子，至少取多少颗，才能保证有两颗颜色相同？","Una bolsa contiene cuentas de {a} colores, con {b} de cada color. Sin mirar, ¿cuántas debes sacar para garantizar dos del mismo color?","Um saco contém contas de {a} cores, com {b} de cada cor. Sem olhar, quantas você precisa retirar para garantir duas da mesma cor?","袋に{a}色のビーズが各色{b}個ずつあります。中を見ずに取り出すとき、同じ色のビーズが必ず2個そろうには、最低何個取り出す必要がありますか？","Ein Beutel enthält Perlen in {a} Farben, jeweils {b} pro Farbe. Wie viele musst du blind ziehen, um sicher zwei derselben Farbe zu haben?","Un sac contient des perles de {a} couleurs, avec {b} perles de chaque couleur. Sans regarder, combien faut-il en tirer pour être certain d’en avoir deux de la même couleur ?"),
 pigeonE:L("The first {a} beads could all have different colours. The next bead must repeat a colour: {a} + 1 = {answer}.","前{a}颗可能颜色各不相同，再取1颗必然重复某种颜色：{a} + 1 = {answer}。","Las primeras {a} cuentas podrían ser todas de colores distintos. La siguiente debe repetir un color: {a} + 1 = {answer}.","As primeiras {a} contas podem ter cores diferentes. A próxima necessariamente repete uma cor: {a} + 1 = {answer}.","最初の{a}個は全部違う色かもしれません。次の1個は必ずどれかと同じ色なので、{a} + 1 = {answer}です。","Die ersten {a} Perlen könnten alle verschiedene Farben haben. Die nächste muss eine Farbe wiederholen: {a} + 1 = {answer}.","Les {a} premières perles pourraient toutes être de couleurs différentes. La suivante répète forcément une couleur : {a} + 1 = {answer}."),
 coins:L("You have {a} coins. Every coin is worth either 1 or 2 tokens. Their total value is {total} tokens. How many coins are worth 2 tokens?","你有{a}枚硬币，每枚面值为1或2代币，总面值为{total}代币。面值为2的硬币有多少枚？","Tienes {a} monedas. Cada una vale 1 o 2 fichas y el valor total es {total} fichas. ¿Cuántas monedas valen 2 fichas?","Você tem {a} moedas. Cada uma vale 1 ou 2 fichas, e o valor total é {total} fichas. Quantas moedas valem 2 fichas?","硬貨が{a}枚あり、1枚の価値は1点か2点です。合計{total}点のとき、2点の硬貨は何枚ですか？","Du hast {a} Münzen. Jede ist 1 oder 2 Punkte wert, zusammen {total} Punkte. Wie viele Münzen sind 2 Punkte wert?","Vous avez {a} pièces valant chacune 1 ou 2 jetons. Leur valeur totale est de {total} jetons. Combien de pièces valent 2 jetons ?"),
 coinsE:L("If every coin were worth 1, the total would be {a}. Each 2-token coin adds 1 extra: {total} − {a} = {answer}.","若全部面值为1，总面值应为{a}。每枚面值为2的硬币多出1，因此{total} − {a} = {answer}。","Si todas valieran 1, el total sería {a}. Cada moneda de 2 añade 1 más: {total} − {a} = {answer}.","Se todas valessem 1, o total seria {a}. Cada moeda de 2 acrescenta 1: {total} − {a} = {answer}.","全部1点なら合計は{a}点です。2点の硬貨1枚につき1点増えるので、{total} − {a} = {answer}。","Wäre jede Münze 1 Punkt wert, wäre die Summe {a}. Jede 2-Punkte-Münze erhöht sie um 1: {total} − {a} = {answer}.","Si chaque pièce valait 1, le total serait {a}. Chaque pièce de 2 ajoute 1 de plus : {total} − {a} = {answer}."),
 age:L("Person A is {a} years old and person B is {b}. How many years older will B be than A after {years} years?","甲现在{a}岁，乙现在{b}岁。{years}年后，乙比甲大多少岁？","La persona A tiene {a} años y la persona B, {b}. Dentro de {years} años, ¿cuántos años mayor será B que A?","A pessoa A tem {a} anos e a pessoa B tem {b}. Daqui a {years} anos, quantos anos B será mais velha que A?","Aさんは{a}歳、Bさんは{b}歳です。{years}年後、BさんはAさんより何歳年上ですか？","Person A ist {a} Jahre alt, Person B ist {b}. Um wie viele Jahre wird B in {years} Jahren älter als A sein?","La personne A a {a} ans et la personne B en a {b}. Dans {years} ans, de combien d’années B sera-t-elle plus âgée que A ?"),
 ageE:L("Both ages increase by the same amount, so the difference stays {b} − {a} = {answer}.","两人的年龄同时增加相同年数，年龄差不变：{b} − {a} = {answer}。","Ambas edades aumentan lo mismo, por lo que la diferencia sigue siendo {b} − {a} = {answer}.","As duas idades aumentam igualmente, então a diferença continua sendo {b} − {a} = {answer}.","2人とも同じだけ年を取るので、年齢差は変わりません。{b} − {a} = {answer}。","Beide werden gleich viel älter. Der Unterschied bleibt daher {b} − {a} = {answer}.","Les deux âges augmentent autant. L’écart reste donc de {b} − {a} = {answer}."),
 overlap:L("All {total} people in a group like tea, coffee, or both. {a} like tea and {b} like coffee. How many like both?","一组共{total}人，每个人都喜欢茶、咖啡或两者都喜欢。其中{a}人喜欢茶，{b}人喜欢咖啡。两者都喜欢的有多少人？","En un grupo de {total} personas, todas prefieren té, café o ambos. A {a} les gusta el té y a {b} el café. ¿A cuántas les gustan ambos?","Em um grupo de {total} pessoas, todas gostam de chá, café ou dos dois. {a} gostam de chá e {b} de café. Quantas gostam dos dois?","{total}人全員が、お茶かコーヒー、または両方を好きです。お茶が好きな人は{a}人、コーヒーが好きな人は{b}人です。両方好きな人は何人ですか？","Alle {total} Personen einer Gruppe mögen Tee, Kaffee oder beides. {a} mögen Tee und {b} Kaffee. Wie viele mögen beides?","Dans un groupe de {total} personnes, tout le monde aime le thé, le café ou les deux. {a} aiment le thé et {b} le café. Combien aiment les deux ?"),
 overlapE:L("Adding the two counts counts people who like both twice. Subtract the group total: {a} + {b} − {total} = {answer}.","两组人数相加时，两者都喜欢的人被算了两次。减去总人数：{a} + {b} − {total} = {answer}。","Al sumar ambos grupos, quienes prefieren las dos bebidas se cuentan dos veces. Resta el total: {a} + {b} − {total} = {answer}.","Ao somar os grupos, quem gosta das duas bebidas é contado duas vezes. Subtraia o total: {a} + {b} − {total} = {answer}.","両方好きな人は2回数えられています。全体の人数を引くと、{a} + {b} − {total} = {answer}。","Wer beides mag, wird beim Addieren doppelt gezählt. Ziehe die Gesamtzahl ab: {a} + {b} − {total} = {answer}.","Les personnes qui aiment les deux sont comptées deux fois. Soustrayez l’effectif total : {a} + {b} − {total} = {answer}."),
 toggle:L("A lamp starts off. Each press of its button changes it from off to on or from on to off. During {a} presses, how many times does the lamp change from off to on?","灯最初是关闭的，每按一次按钮就切换一次开关状态。按{a}次按钮的过程中，灯从关闭变为打开共发生多少次？","Una lámpara empieza apagada. Cada pulsación cambia entre encendida y apagada. Durante {a} pulsaciones, ¿cuántas veces pasa de apagada a encendida?","Uma lâmpada começa apagada. Cada toque no botão alterna entre acesa e apagada. Em {a} toques, quantas vezes ela passa de apagada para acesa?","ランプは最初消えています。ボタンを押すたびに点灯と消灯が切り替わります。{a}回押す間に、消灯から点灯に変わるのは何回ですか？","Eine Lampe ist anfangs aus. Jeder Tastendruck schaltet zwischen an und aus um. Wie oft wechselt sie bei {a} Tastendrücken von aus zu an?","Une lampe est éteinte au départ. Chaque pression sur le bouton l’allume ou l’éteint. En {a} pressions, combien de fois passe-t-elle d’éteinte à allumée ?"),
 toggleE:L("It switches on at presses 1, 3, 5, and so on. Counting those odd-numbered presses gives {answer}.","第1、3、5……次按按钮时，灯由关变开。统计这些奇数次操作，共{answer}次。","Se enciende en las pulsaciones 1, 3, 5 y así sucesivamente. Hay {answer} pulsaciones impares.","Ela acende nos toques 1, 3, 5 e assim por diante. Há {answer} toques em posições ímpares.","1回目、3回目、5回目……と、奇数回目に点灯します。その回数は{answer}です。","Sie geht beim 1., 3., 5. und jedem weiteren ungeraden Tastendruck an. Das sind {answer} Mal.","Elle s’allume aux pressions 1, 3, 5, et ainsi de suite. On compte {answer} pressions impaires."),
 inclusive:L("Count every whole number from {a} to {b}, including both endpoints. How many numbers are there?","从整数{a}数到整数{b}，两端的数也算在内。一共有多少个整数？","Cuenta todos los números enteros desde {a} hasta {b}, incluidos ambos extremos. ¿Cuántos hay?","Conte todos os números inteiros de {a} a {b}, incluindo os dois extremos. Quantos são?","整数{a}から{b}までを、両端の数も含めて数えます。全部でいくつありますか？","Zähle alle ganzen Zahlen von {a} bis {b}, einschließlich beider Grenzen. Wie viele sind es?","Comptez tous les nombres entiers de {a} à {b}, en incluant les deux bornes. Combien y en a-t-il ?"),
 inclusiveE:L("Subtract the first number from the last, then include the starting number: {b} − {a} + 1 = {answer}.","末尾数减去起始数，再加上起始数本身：{b} − {a} + 1 = {answer}。","Resta el primero del último y añade uno para incluir el número inicial: {b} − {a} + 1 = {answer}.","Subtraia o primeiro do último e acrescente um para incluir o número inicial: {b} − {a} + 1 = {answer}.","最後の数から最初の数を引き、最初の数の分を1足します。{b} − {a} + 1 = {answer}。","Ziehe die erste von der letzten Zahl ab und zähle die erste Zahl mit: {b} − {a} + 1 = {answer}.","Soustrayez le premier nombre du dernier, puis ajoutez un pour inclure le premier : {b} − {a} + 1 = {answer}."),
 balance:L("A balanced scale has {a} identical blocks on one side and a {total}-gram weight on the other. What is the mass of one block in grams?","天平一端放着{a}个质量相同的积木，另一端放着{total}克砝码，恰好平衡。每个积木的质量是多少克？","Una balanza equilibrada tiene {a} bloques idénticos a un lado y una pesa de {total} gramos al otro. ¿Cuánto pesa cada bloque en gramos?","Uma balança equilibrada tem {a} blocos idênticos de um lado e um peso de {total} gramas do outro. Qual é a massa de um bloco em gramas?","つり合った天びんの片側に同じ重さのブロックが{a}個、反対側に{total}グラムの分銅があります。ブロック1個は何グラムですか？","Auf einer ausgeglichenen Waage liegen auf einer Seite {a} gleich schwere Klötze, auf der anderen {total} Gramm. Wie viel Gramm wiegt ein Klotz?","Une balance en équilibre porte {a} blocs de même masse d’un côté et un poids de {total} grammes de l’autre. Quelle est la masse d’un bloc en grammes ?"),
 balanceE:L("The blocks together weigh {total} grams. Divide by their number: {total} ÷ {a} = {answer}.","所有积木的总质量为{total}克，除以积木数量：{total} ÷ {a} = {answer}。","Los bloques pesan {total} gramos en total. Divide entre el número de bloques: {total} ÷ {a} = {answer}.","Os blocos juntos pesam {total} gramas. Divida pela quantidade de blocos: {total} ÷ {a} = {answer}.","ブロック全体で{total}グラムです。個数で割ると、{total} ÷ {a} = {answer}。","Alle Klötze zusammen wiegen {total} Gramm. Teile durch ihre Anzahl: {total} ÷ {a} = {answer}.","Les blocs pèsent ensemble {total} grammes. Divisez par leur nombre : {total} ÷ {a} = {answer}."),
 step:L("The rule is to add {step} each time. Continue the sequence: {sequence}, ?","规律是每次加{step}。请继续数列：{sequence}，？","La regla es sumar {step} cada vez. Continúa la sucesión: {sequence}, ?","A regra é somar {step} a cada passo. Continue a sequência: {sequence}, ?","毎回{step}を足す規則です。数列の続きを選んでください：{sequence}、？","Die Regel lautet: Addiere jedes Mal {step}. Setze die Folge fort: {sequence}, ?","La règle consiste à ajouter {step} à chaque étape. Complétez la suite : {sequence}, ?"),
 stepE:L("Add {step} to the last value: {last} + {step} = {answer}.","在最后一个数上加{step}：{last} + {step} = {answer}。","Suma {step} al último valor: {last} + {step} = {answer}.","Some {step} ao último valor: {last} + {step} = {answer}.","最後の数に{step}を足します。{last} + {step} = {answer}。","Addiere {step} zum letzten Wert: {last} + {step} = {answer}.","Ajoutez {step} au dernier nombre : {last} + {step} = {answer}."),
 multiply:L("Each value is multiplied by {factor} to make the next. What comes next: {sequence}, ?","每个数乘以{factor}得到下一个数。接下来是什么：{sequence}，？","Cada valor se multiplica por {factor} para obtener el siguiente. ¿Qué sigue: {sequence}, ?","Cada valor é multiplicado por {factor} para obter o próximo. O que vem a seguir: {sequence}, ?","次の数は、前の数を{factor}倍して作ります。続きは何ですか：{sequence}、？","Jeder Wert wird mit {factor} multipliziert, um den nächsten zu erhalten. Was folgt: {sequence}, ?","Chaque nombre est multiplié par {factor} pour obtenir le suivant. Que vient-il après : {sequence}, ?"),
 multiplyE:L("Apply the stated multiplier once more: {last} × {factor} = {answer}.","再按指定倍数乘一次：{last} × {factor} = {answer}。","Aplica una vez más el multiplicador indicado: {last} × {factor} = {answer}.","Aplique mais uma vez o multiplicador indicado: {last} × {factor} = {answer}.","指定された数をもう一度掛けます。{last} × {factor} = {answer}。","Wende den angegebenen Faktor erneut an: {last} × {factor} = {answer}.","Appliquez encore une fois le multiplicateur indiqué : {last} × {factor} = {answer}."),
 alternate:L("The additions alternate between +{a} and +{b}, starting with +{a}. What comes next: {sequence}, ?","加数交替为+{a}和+{b}，第一次加{a}。接下来是什么：{sequence}，？","Los incrementos alternan entre +{a} y +{b}, empezando por +{a}. ¿Qué sigue: {sequence}, ?","Os aumentos alternam entre +{a} e +{b}, começando por +{a}. O que vem a seguir: {sequence}, ?","+{a}、+{b}の順に交互に足します。最初は+{a}です。続きは何ですか：{sequence}、？","Die Folge addiert abwechselnd {a} und {b}, beginnend mit {a}. Was folgt: {sequence}, ?","On ajoute alternativement {a} puis {b}, en commençant par {a}. Que vient-il après : {sequence}, ?"),
 alternateE:L("Four additions have completed two pairs. The next addition is +{a}: {last} + {a} = {answer}.","前四次加法已完成两组交替，下一次应加{a}：{last} + {a} = {answer}。","Cuatro incrementos completan dos pares. El siguiente es +{a}: {last} + {a} = {answer}.","Quatro aumentos completam dois pares. O próximo é +{a}: {last} + {a} = {answer}.","4回の足し算で2組が終わっています。次は+{a}なので、{last} + {a} = {answer}。","Vier Additionen ergeben zwei vollständige Paare. Als Nächstes kommt +{a}: {last} + {a} = {answer}.","Quatre additions ont formé deux paires. La suivante est +{a} : {last} + {a} = {answer}."),
 symbols:L("This three-symbol block repeats without changing: {block}. Which symbol follows {sequence} ?","这个三符号组合不断重复，顺序不变：{block}。在{sequence}之后应是什么符号？","Este bloque de tres símbolos se repite sin cambios: {block}. ¿Qué símbolo sigue a {sequence} ?","Este bloco de três símbolos se repete sem mudanças: {block}. Qual símbolo vem depois de {sequence} ?","3つの記号{block}を同じ順番で繰り返します。{sequence}の次の記号はどれですか？","Dieser Dreierblock wiederholt sich unverändert: {block}. Welches Zeichen folgt auf {sequence} ?","Ce groupe de trois symboles se répète sans changement : {block}. Quel symbole suit {sequence} ?"),
 symbolsE:L("After two complete blocks, the sequence starts again with {answer}.","两个完整组合结束后，从第一个符号{answer}重新开始。","Después de dos bloques completos, la sucesión vuelve a empezar con {answer}.","Depois de dois blocos completos, a sequência recomeça com {answer}.","2組が終わったので、最初の記号{answer}に戻ります。","Nach zwei vollständigen Blöcken beginnt die Folge wieder mit {answer}.","Après deux groupes complets, la suite recommence avec {answer}."),
 machine:L("A machine doubles its input, then adds {b}. What output does input {a} produce?","机器会把输入的数翻倍，再加{b}。输入{a}时，输出是多少？","Una máquina duplica el número que recibe y después suma {b}. ¿Qué resultado produce si recibe {a}?","Uma máquina dobra o número recebido e depois soma {b}. Qual é o resultado ao receber {a}?","機械は入力された数を2倍し、その後{b}を足します。{a}を入力すると、いくつが出力されますか？","Eine Maschine verdoppelt ihre Eingabe und addiert dann {b}. Welche Ausgabe erzeugt die Eingabe {a}?","Une machine double le nombre reçu, puis ajoute {b}. Quel résultat donne l’entrée {a} ?"),
 machineE:L("Follow the two operations in order: 2 × {a} + {b} = {answer}.","按顺序完成两步运算：2 × {a} + {b} = {answer}。","Sigue las dos operaciones en orden: 2 × {a} + {b} = {answer}.","Siga as duas operações na ordem indicada: 2 × {a} + {b} = {answer}.","2つの計算を順番に行います。2 × {a} + {b} = {answer}。","Führe die beiden Rechenschritte der Reihe nach aus: 2 × {a} + {b} = {answer}.","Effectuez les deux opérations dans l’ordre : 2 × {a} + {b} = {answer}."),
 reverseSymbols:L("Read this row of symbols in reverse order: {sequence}. Which option is correct?","把这排符号的顺序完全倒过来：{sequence}。哪个选项正确？","Lee esta fila de símbolos en orden inverso: {sequence}. ¿Qué opción es correcta?","Leia esta fila de símbolos na ordem inversa: {sequence}. Qual opção está correta?","記号の並び{sequence}を逆の順番にします。正しいものはどれですか？","Lies diese Zeichenreihe in umgekehrter Reihenfolge: {sequence}. Welche Antwort ist richtig?","Lisez cette rangée de symboles dans l’ordre inverse : {sequence}. Quelle proposition est correcte ?"),
 reverseSymbolsE:L("Keep every symbol, but read from the last to the first: {answer}.","保留所有符号，按从最后到最前的顺序排列：{answer}。","Conserva todos los símbolos y léelos del último al primero: {answer}.","Mantenha todos os símbolos e leia do último ao primeiro: {answer}.","すべての記号を、最後から最初へ並べます。{answer}。","Behalte alle Zeichen und lies vom letzten zum ersten: {answer}.","Conservez tous les symboles, mais lisez du dernier au premier : {answer}."),
 stars:L("Which option contains exactly {a} stars? Count the symbols, not their width.","哪个选项恰好有{a}颗星星？请数符号个数，不要凭长度判断。","¿Qué opción contiene exactamente {a} estrellas? Cuenta los símbolos, no su anchura.","Qual opção contém exatamente {a} estrelas? Conte os símbolos, não a largura deles.","星がちょうど{a}個ある選択肢はどれですか？幅ではなく、記号の数を数えてください。","Welche Antwort enthält genau {a} Sterne? Zähle die Zeichen, nicht ihre Breite.","Quelle proposition contient exactement {a} étoiles ? Comptez les symboles, pas leur largeur."),
 starsE:L("Counting the stars in {answer} gives exactly {a}.","逐个数{answer}中的星星，恰好是{a}颗。","Al contar las estrellas de {answer}, hay exactamente {a}.","Contando as estrelas em {answer}, há exatamente {a}.","{answer}の星を数えると、ちょうど{a}個です。","Die Sterne in {answer} ergeben genau {a}.","En comptant les étoiles de {answer}, on en trouve exactement {a}."),
 antonym:L("Which word is the opposite of “{word}”?","哪个词与“{word}”意思相反？","¿Qué palabra significa lo contrario de «{word}»?","Qual palavra tem sentido oposto a “{word}”?","「{word}」の反対の意味を持つ言葉はどれですか？","Welches Wort ist das Gegenteil von „{word}“?","Quel mot est le contraire de « {word} » ?"),
 antonymE:L("“{answer}” expresses the opposite meaning of “{word}”.","“{answer}”与“{word}”的意思相反。","«{answer}» expresa el significado contrario de «{word}».","“{answer}” expressa o sentido oposto de “{word}”.","「{answer}」は「{word}」の反対の意味です。","„{answer}“ drückt das Gegenteil von „{word}“ aus.","« {answer} » exprime le sens contraire de « {word} »."),
 wordLength:L("Ignoring spaces, which word contains exactly {a} letters?","哪个词恰好包含{a}个汉字？","Sin contar espacios, ¿qué palabra contiene exactamente {a} letras?","Sem contar espaços, qual palavra contém exatamente {a} letras?","どの言葉がちょうど{a}文字ですか？","Welches Wort enthält genau {a} Buchstaben? Leerzeichen zählen nicht mit.","Sans compter les espaces, quel mot contient exactement {a} lettres ?"),
 wordLengthE:L("Count each written letter in “{answer}”: {spelled}. There are {a}.","逐字数“{answer}”：{spelled}，共{a}个汉字。","Cuenta las letras escritas de «{answer}»: {spelled}. Son {a}.","Conte cada letra escrita de “{answer}”: {spelled}. São {a}.","「{answer}」を1文字ずつ数えます：{spelled}。{a}文字あります。","Zähle die geschriebenen Buchstaben in „{answer}“: {spelled}. Es sind {a}.","Comptez les lettres écrites de « {answer} » : {spelled}. Il y en a {a}."),
 categoryWord:L("Which option belongs to this group: {group}?","哪个选项属于“{group}”这一类？","¿Qué opción pertenece al grupo «{group}»?","Qual opção pertence ao grupo “{group}”?","「{group}」の仲間はどれですか？","Welche Antwort gehört zur Gruppe „{group}“?","Quelle proposition appartient à la catégorie « {group} » ?"),
 categoryWordE:L("“{answer}” belongs to “{group}”; the other choices do not.","“{answer}”属于“{group}”，其他选项不属于这一类。","«{answer}» pertenece al grupo «{group}»; las otras opciones no.","“{answer}” pertence ao grupo “{group}”; as outras opções não.","「{answer}」は「{group}」の仲間です。他の選択肢は違います。","„{answer}“ gehört zur Gruppe „{group}“, die anderen Antworten nicht.","« {answer} » appartient à la catégorie « {group} », contrairement aux autres propositions."),
 inspect:L("Read the stated rule and check one step at a time.","读清题目给出的规则，逐步核对。","Lee la regla indicada y comprueba cada paso.","Leia a regra indicada e confira cada etapa.","問題に書かれた規則を読み、1つずつ確かめましょう。","Lies die angegebene Regel und prüfe jeden Schritt.","Lisez la règle indiquée et vérifiez chaque étape.")
};

// FACT_CARDS and WORD_CARDS are inserted below; each locale has complete copy.
const FACT_CARDS=[
 {id:"planet-order",locales:L(
  ["Which planet is third from the Sun?",["Earth","Mercury","Venus","Mars"],"The order begins Mercury, Venus, Earth, then Mars."],
  ["从太阳向外数，第三颗行星是哪一颗？",["地球","水星","金星","火星"],"前四颗行星依次是水星、金星、地球和火星。"],
  ["¿Qué planeta ocupa el tercer lugar desde el Sol?",["Tierra","Mercurio","Venus","Marte"],"El orden empieza por Mercurio, Venus, Tierra y Marte."],
  ["Qual é o terceiro planeta a partir do Sol?",["Terra","Mercúrio","Vênus","Marte"],"A ordem começa com Mercúrio, Vênus, Terra e Marte."],
  ["太陽から数えて3番目の惑星はどれですか？",["地球","水星","金星","火星"],"太陽に近い順に、水星、金星、地球、火星と並びます。"],
  ["Welcher Planet ist der dritte von der Sonne aus?",["Erde","Merkur","Venus","Mars"],"Die Reihenfolge beginnt mit Merkur, Venus, Erde und Mars."],
  ["Quelle planète est la troisième à partir du Soleil ?",["Terre","Mercure","Vénus","Mars"],"L’ordre commence par Mercure, Vénus, Terre, puis Mars."] )},
 {id:"sun-class",locales:L(
  ["What kind of object is the Sun?",["A star","A planet","A moon","A comet"],"The Sun is a star that produces energy through nuclear fusion."],
  ["太阳属于哪一类天体？",["恒星","行星","卫星","彗星"],"太阳是一颗恒星，通过核聚变产生能量。"],
  ["¿Qué tipo de astro es el Sol?",["Una estrella","Un planeta","Una luna","Un cometa"],"El Sol es una estrella que produce energía mediante fusión nuclear."],
  ["Que tipo de astro é o Sol?",["Uma estrela","Um planeta","Uma lua","Um cometa"],"O Sol é uma estrela que produz energia por fusão nuclear."],
  ["太陽はどの種類の天体ですか？",["恒星","惑星","衛星","彗星"],"太陽は、核融合によってエネルギーを生み出す恒星です。"],
  ["Was für ein Himmelskörper ist die Sonne?",["Ein Stern","Ein Planet","Ein Mond","Ein Komet"],"Die Sonne ist ein Stern, der durch Kernfusion Energie erzeugt."],
  ["Quel type d’astre est le Soleil ?",["Une étoile","Une planète","Une lune","Une comète"],"Le Soleil est une étoile qui produit de l’énergie par fusion nucléaire."] )},
 {id:"moon-light",locales:L(
  ["Why does the Moon look bright when we see it at night?",["It reflects sunlight","It burns like a fire","It is a light bulb","It makes its own sunlight"],"The Moon reflects light from the Sun toward Earth."],
  ["我们在夜间看到的月亮为什么会发亮？",["它反射太阳光","它像火焰一样燃烧","它是一只灯泡","它自行产生太阳光"],"月亮把来自太阳的光反射到地球。"],
  ["¿Por qué vemos la Luna brillante por la noche?",["Refleja la luz del Sol","Arde como una llama","Es una bombilla","Produce su propia luz solar"],"La Luna refleja hacia la Tierra la luz procedente del Sol."],
  ["Por que vemos a Lua brilhante à noite?",["Ela reflete a luz do Sol","Ela queima como uma chama","Ela é uma lâmpada","Ela produz sua própria luz solar"],"A Lua reflete a luz do Sol em direção à Terra."],
  ["夜に見える月が明るいのはなぜですか？",["太陽の光を反射するから","炎のように燃えるから","電球だから","自分で太陽光を作るから"],"月は太陽の光を地球の方向へ反射しています。"],
  ["Warum erscheint uns der Mond nachts hell?",["Er reflektiert Sonnenlicht","Er brennt wie eine Flamme","Er ist eine Glühbirne","Er erzeugt eigenes Sonnenlicht"],"Der Mond reflektiert das Licht der Sonne zur Erde."],
  ["Pourquoi la Lune nous paraît-elle lumineuse la nuit ?",["Elle réfléchit la lumière du Soleil","Elle brûle comme une flamme","C’est une ampoule","Elle produit sa propre lumière solaire"],"La Lune réfléchit vers la Terre la lumière provenant du Soleil."] )},
 {id:"ice-state",locales:L(
  ["What is the physical state of an ice cube?",["Solid","Liquid","Gas","Plasma"],"Ice is the solid state of water."],
  ["一块冰属于哪种物态？",["固态","液态","气态","等离子态"],"冰是水的固态形式。"],
  ["¿En qué estado físico se encuentra un cubo de hielo?",["Sólido","Líquido","Gas","Plasma"],"El hielo es el estado sólido del agua."],
  ["Qual é o estado físico de um cubo de gelo?",["Sólido","Líquido","Gasoso","Plasma"],"O gelo é a forma sólida da água."],
  ["氷はどの状態の物質ですか？",["固体","液体","気体","プラズマ"],"氷は水が固体になったものです。"],
  ["Welchen Aggregatzustand hat ein Eiswürfel?",["Fest","Flüssig","Gasförmig","Plasma"],"Eis ist der feste Zustand von Wasser."],
  ["Quel est l’état physique d’un glaçon ?",["Solide","Liquide","Gazeux","Plasma"],"La glace est l’état solide de l’eau."] )},
 {id:"evaporation",locales:L(
  ["During evaporation, a liquid changes into which state?",["Gas","Solid","A larger liquid","A metal"],"Evaporation changes a liquid into a gas at its surface."],
  ["蒸发过程中，液体变成哪种状态？",["气态","固态","更多的液体","金属"],"蒸发是液体在表面变成气体的过程。"],
  ["Durante la evaporación, ¿en qué se transforma un líquido?",["En gas","En sólido","En más líquido","En metal"],"La evaporación transforma un líquido en gas desde su superficie."],
  ["Durante a evaporação, em que um líquido se transforma?",["Em gás","Em sólido","Em mais líquido","Em metal"],"A evaporação transforma um líquido em gás a partir da superfície."],
  ["蒸発するとき、液体はどの状態に変わりますか？",["気体","固体","より多くの液体","金属"],"蒸発は液体が表面から気体になる現象です。"],
  ["In welchen Zustand geht eine Flüssigkeit beim Verdunsten über?",["Gasförmig","Fest","In mehr Flüssigkeit","In Metall"],"Beim Verdunsten wird eine Flüssigkeit an ihrer Oberfläche gasförmig."],
  ["Lors de l’évaporation, en quoi un liquide se transforme-t-il ?",["En gaz","En solide","En davantage de liquide","En métal"],"L’évaporation transforme un liquide en gaz à sa surface."] )},
 {id:"condensation",locales:L(
  ["Water vapour cools and forms liquid droplets. What is this change called?",["Condensation","Melting","Freezing","Evaporation"],"Condensation is the change from gas to liquid."],
  ["水蒸气冷却后形成液态小水滴，这种变化叫什么？",["液化","熔化","凝固","蒸发"],"气体变成液体的过程称为液化。"],
  ["El vapor de agua se enfría y forma gotas líquidas. ¿Cómo se llama este cambio?",["Condensación","Fusión","Congelación","Evaporación"],"La condensación es el cambio de gas a líquido."],
  ["O vapor de água esfria e forma gotas líquidas. Como se chama essa mudança?",["Condensação","Fusão","Congelamento","Evaporação"],"Condensação é a passagem do estado gasoso para o líquido."],
  ["水蒸気が冷えて水滴になります。この変化を何といいますか？",["凝結","融解","凝固","蒸発"],"凝結は、気体が液体になる変化です。"],
  ["Wasserdampf kühlt ab und bildet flüssige Tropfen. Wie heißt dieser Vorgang?",["Kondensation","Schmelzen","Gefrieren","Verdunstung"],"Kondensation ist der Übergang vom gasförmigen zum flüssigen Zustand."],
  ["La vapeur d’eau refroidit et forme des gouttes liquides. Comment s’appelle ce changement ?",["Condensation","Fusion","Solidification","Évaporation"],"La condensation est le passage de l’état gazeux à l’état liquide."] )},
 {id:"magnet",locales:L(
  ["Which object is strongly attracted to an ordinary magnet?",["An iron nail","A wooden spoon","A paper sheet","A plastic ruler"],"Iron is a ferromagnetic material and is strongly attracted to an ordinary magnet."],
  ["普通磁铁会明显吸引哪种物品？",["铁钉","木勺","纸张","塑料尺"],"铁具有铁磁性，会被普通磁铁明显吸引。"],
  ["¿Qué objeto atrae con fuerza un imán corriente?",["Un clavo de hierro","Una cuchara de madera","Una hoja de papel","Una regla de plástico"],"El hierro es ferromagnético y un imán corriente lo atrae con fuerza."],
  ["Qual objeto é fortemente atraído por um ímã comum?",["Um prego de ferro","Uma colher de madeira","Uma folha de papel","Uma régua de plástico"],"O ferro é ferromagnético e é fortemente atraído por um ímã comum."],
  ["普通の磁石に強く引きつけられるものはどれですか？",["鉄のくぎ","木のスプーン","紙","プラスチックの定規"],"鉄は強磁性体で、普通の磁石に強く引きつけられます。"],
  ["Welcher Gegenstand wird von einem gewöhnlichen Magneten stark angezogen?",["Ein Eisennagel","Ein Holzlöffel","Ein Blatt Papier","Ein Kunststofflineal"],"Eisen ist ferromagnetisch und wird von einem gewöhnlichen Magneten stark angezogen."],
  ["Quel objet est fortement attiré par un aimant ordinaire ?",["Un clou en fer","Une cuillère en bois","Une feuille de papier","Une règle en plastique"],"Le fer est ferromagnétique et fortement attiré par un aimant ordinaire."] )},
 {id:"transparent",locales:L(
  ["Which material usually lets you see an object clearly through it?",["Clear glass","A brick","A wooden board","Thick cardboard"],"Clear glass transmits light with little scattering, so objects can be seen through it."],
  ["通常透过哪种材料可以清楚看到另一侧的物体？",["透明玻璃","砖块","木板","厚纸板"],"透明玻璃能让光通过且散射较少，因此可以清楚看到另一侧的物体。"],
  ["¿A través de qué material se suele ver un objeto con claridad?",["Vidrio transparente","Un ladrillo","Una tabla de madera","Cartón grueso"],"El vidrio transparente deja pasar la luz con poca dispersión y permite ver a través de él."],
  ["Através de qual material normalmente é possível ver um objeto com clareza?",["Vidro transparente","Um tijolo","Uma tábua de madeira","Papelão grosso"],"O vidro transparente transmite luz com pouca dispersão, permitindo ver através dele."],
  ["向こう側の物体を、はっきり見ることができる材料はどれですか？",["透明なガラス","れんが","木の板","厚い段ボール"],"透明なガラスは光をあまり散乱させずに通すため、向こう側が見えます。"],
  ["Durch welches Material kannst du einen Gegenstand normalerweise deutlich sehen?",["Klares Glas","Einen Ziegelstein","Ein Holzbrett","Dicke Pappe"],"Klares Glas lässt Licht mit geringer Streuung hindurch, sodass Gegenstände dahinter sichtbar sind."],
  ["À travers quel matériau voit-on généralement un objet nettement ?",["Du verre transparent","Une brique","Une planche de bois","Du carton épais"],"Le verre transparent transmet la lumière en la diffusant peu, ce qui permet de voir à travers."] )},
 {id:"thermometer",locales:L(
  ["Which instrument measures temperature?",["A thermometer","A ruler","A stopwatch","A balance"],"A thermometer measures temperature; the others measure length, time or mass."],
  ["哪种仪器用来测量温度？",["温度计","直尺","秒表","天平"],"温度计测量温度；其他选项分别测量长度、时间或质量。"],
  ["¿Qué instrumento mide la temperatura?",["Un termómetro","Una regla","Un cronómetro","Una balanza"],"El termómetro mide temperatura; los demás miden longitud, tiempo o masa."],
  ["Qual instrumento mede a temperatura?",["Um termômetro","Uma régua","Um cronômetro","Uma balança"],"O termômetro mede temperatura; os outros medem comprimento, tempo ou massa."],
  ["温度を測る器具はどれですか？",["温度計","定規","ストップウォッチ","天びん"],"温度計は温度を測ります。他の器具は長さ、時間、質量を測ります。"],
  ["Welches Instrument misst die Temperatur?",["Ein Thermometer","Ein Lineal","Eine Stoppuhr","Eine Waage"],"Ein Thermometer misst die Temperatur. Die anderen messen Länge, Zeit oder Masse."],
  ["Quel instrument mesure la température ?",["Un thermomètre","Une règle","Un chronomètre","Une balance"],"Un thermomètre mesure la température ; les autres mesurent la longueur, le temps ou la masse."] )},
 {id:"insect-legs",locales:L(
  ["How many legs does a typical adult insect have?",["6","4","8","10"],"Adult insects have three pairs of legs, making six in total."],
  ["典型的成年昆虫有多少条腿？",["6","4","8","10"],"成年昆虫有三对足，也就是六条腿。"],
  ["¿Cuántas patas tiene un insecto adulto típico?",["6","4","8","10"],"Los insectos adultos tienen tres pares de patas: seis en total."],
  ["Quantas pernas tem um inseto adulto típico?",["6","4","8","10"],"Insetos adultos têm três pares de pernas, totalizando seis."],
  ["一般的な昆虫の成虫には、脚が何本ありますか？",["6","4","8","10"],"昆虫の成虫の脚は3対、合計6本です。"],
  ["Wie viele Beine hat ein typisches ausgewachsenes Insekt?",["6","4","8","10"],"Ausgewachsene Insekten haben drei Beinpaare, also insgesamt sechs Beine."],
  ["Combien de pattes possède un insecte adulte typique ?",["6","4","8","10"],"Les insectes adultes ont trois paires de pattes, soit six au total."] )},
 {id:"spider-legs",locales:L(
  ["How many legs does a typical adult spider have?",["8","4","6","10"],"Spiders have four pairs of legs, making eight in total."],
  ["典型的成年蜘蛛有多少条腿？",["8","4","6","10"],"蜘蛛有四对足，共八条腿。"],
  ["¿Cuántas patas tiene una araña adulta típica?",["8","4","6","10"],"Las arañas tienen cuatro pares de patas: ocho en total."],
  ["Quantas pernas tem uma aranha adulta típica?",["8","4","6","10"],"Aranhas têm quatro pares de pernas, totalizando oito."],
  ["一般的な成体のクモには、脚が何本ありますか？",["8","4","6","10"],"クモの脚は4対、合計8本です。"],
  ["Wie viele Beine hat eine typische ausgewachsene Spinne?",["8","4","6","10"],"Spinnen haben vier Beinpaare, also insgesamt acht Beine."],
  ["Combien de pattes possède une araignée adulte typique ?",["8","4","6","10"],"Les araignées ont quatre paires de pattes, soit huit au total."] )},
 {id:"minute-seconds",locales:L(
  ["How many seconds are in one minute?",["60","10","100","30"],"A minute is defined as sixty seconds."],
  ["一分钟有多少秒？",["60","10","100","30"],"一分钟等于六十秒。"],
  ["¿Cuántos segundos tiene un minuto?",["60","10","100","30"],"Un minuto equivale a sesenta segundos."],
  ["Quantos segundos há em um minuto?",["60","10","100","30"],"Um minuto equivale a sessenta segundos."],
  ["1分は何秒ですか？",["60","10","100","30"],"1分は60秒です。"],
  ["Wie viele Sekunden hat eine Minute?",["60","10","100","30"],"Eine Minute entspricht sechzig Sekunden."],
  ["Combien y a-t-il de secondes dans une minute ?",["60","10","100","30"],"Une minute correspond à soixante secondes."] )},
 {id:"kilogram",locales:L(
  ["How many grams equal one kilogram?",["1000","100","10","10000"],"The prefix kilo means one thousand, so one kilogram is one thousand grams."],
  ["一千克等于多少克？",["1000","100","10","10000"],"“千”表示1000，因此一千克等于1000克。"],
  ["¿Cuántos gramos equivalen a un kilogramo?",["1000","100","10","10000"],"El prefijo kilo significa mil: un kilogramo equivale a mil gramos."],
  ["Quantos gramas equivalem a um quilograma?",["1000","100","10","10000"],"O prefixo quilo significa mil: um quilograma equivale a mil gramas."],
  ["1キログラムは何グラムですか？",["1000","100","10","10000"],"キロは1000倍を表すので、1キログラムは1000グラムです。"],
  ["Wie viele Gramm entsprechen einem Kilogramm?",["1000","100","10","10000"],"Die Vorsilbe Kilo bedeutet tausend. Ein Kilogramm entspricht tausend Gramm."],
  ["Combien de grammes correspondent à un kilogramme ?",["1000","100","10","10000"],"Le préfixe kilo signifie mille : un kilogramme correspond à mille grammes."] )},
 {id:"metre",locales:L(
  ["How many centimetres equal one metre?",["100","10","1000","60"],"A centimetre is one hundredth of a metre, so one metre contains one hundred centimetres."],
  ["一米等于多少厘米？",["100","10","1000","60"],"一厘米是一米的百分之一，因此一米等于100厘米。"],
  ["¿Cuántos centímetros equivalen a un metro?",["100","10","1000","60"],"Un centímetro es la centésima parte de un metro: un metro tiene cien centímetros."],
  ["Quantos centímetros equivalem a um metro?",["100","10","1000","60"],"Um centímetro é a centésima parte de um metro: um metro tem cem centímetros."],
  ["1メートルは何センチメートルですか？",["100","10","1000","60"],"1センチメートルは1メートルの100分の1なので、1メートルは100センチメートルです。"],
  ["Wie viele Zentimeter entsprechen einem Meter?",["100","10","1000","60"],"Ein Zentimeter ist ein Hundertstel Meter. Ein Meter hat daher hundert Zentimeter."],
  ["Combien de centimètres correspondent à un mètre ?",["100","10","1000","60"],"Un centimètre est un centième de mètre : un mètre contient cent centimètres."] )},
 {id:"photosynthesis",locales:L(
  ["What supplies the energy for photosynthesis in green plants?",["Light","Soil alone","Wind","Sound"],"Photosynthesis uses light energy to make sugars from water and carbon dioxide."],
  ["绿色植物进行光合作用时，能量主要来自什么？",["光","只有土壤","风","声音"],"光合作用利用光能，把水和二氧化碳转变为糖类。"],
  ["¿Qué aporta la energía para la fotosíntesis de las plantas verdes?",["La luz","Solo el suelo","El viento","El sonido"],"La fotosíntesis utiliza energía luminosa para producir azúcares a partir de agua y dióxido de carbono."],
  ["O que fornece energia para a fotossíntese das plantas verdes?",["A luz","Apenas o solo","O vento","O som"],"A fotossíntese usa energia luminosa para produzir açúcares a partir de água e dióxido de carbono."],
  ["緑の植物の光合成に必要なエネルギーは、何から得られますか？",["光","土だけ","風","音"],"光合成では光のエネルギーを使い、水と二酸化炭素から糖を作ります。"],
  ["Was liefert die Energie für die Fotosynthese grüner Pflanzen?",["Licht","Nur die Erde","Wind","Schall"],"Die Fotosynthese nutzt Lichtenergie, um aus Wasser und Kohlenstoffdioxid Zucker herzustellen."],
  ["Qu’est-ce qui fournit l’énergie nécessaire à la photosynthèse des plantes vertes ?",["La lumière","Le sol seul","Le vent","Le son"],"La photosynthèse utilise l’énergie lumineuse pour fabriquer des sucres à partir d’eau et de dioxyde de carbone."] )},
 {id:"conductor",locales:L(
  ["Which material is commonly used inside electrical wires because it conducts electricity well?",["Copper","Rubber","Dry wood","Plastic"],"Copper is a good electrical conductor; the other choices are normally used as insulators."],
  ["哪种材料因为导电性好，常被用作电线内部的导体？",["铜","橡胶","干木头","塑料"],"铜具有良好的导电性，其他选项通常可用作绝缘材料。"],
  ["¿Qué material se usa habitualmente dentro de los cables porque conduce bien la electricidad?",["Cobre","Goma","Madera seca","Plástico"],"El cobre es buen conductor; las otras opciones suelen actuar como aislantes."],
  ["Qual material é comum no interior de fios por conduzir bem a eletricidade?",["Cobre","Borracha","Madeira seca","Plástico"],"O cobre é um bom condutor; as outras opções normalmente são isolantes."],
  ["電気をよく通すため、電線の内部によく使われる材料はどれですか？",["銅","ゴム","乾いた木","プラスチック"],"銅は電気をよく通します。他の選択肢は通常、絶縁体として使われます。"],
  ["Welches Material wird häufig im Inneren von Stromkabeln verwendet, weil es gut leitet?",["Kupfer","Gummi","Trockenes Holz","Kunststoff"],"Kupfer leitet Strom gut. Die anderen Materialien wirken normalerweise als Isolatoren."],
  ["Quel matériau est souvent utilisé dans les fils électriques parce qu’il conduit bien l’électricité ?",["Le cuivre","Le caoutchouc","Le bois sec","Le plastique"],"Le cuivre est un bon conducteur ; les autres matériaux servent généralement d’isolants."] )},
 {id:"day-night",locales:L(
  ["What mainly causes day and night on Earth?",["Earth rotating on its axis","The Moon covering the Sun every day","The Sun switching off","Clouds hiding all sunlight"],"Earth rotates, so a location turns toward the Sun and then away from it."],
  ["地球上昼夜交替的主要原因是什么？",["地球绕地轴自转","月亮每天遮住太阳","太阳自行熄灭","云遮住全部阳光"],"地球不断自转，同一地点会依次转向太阳和背向太阳。"],
  ["¿Qué causa principalmente el día y la noche en la Tierra?",["La rotación terrestre","La Luna tapa el Sol a diario","El Sol se apaga","Las nubes ocultan toda la luz"],"La Tierra gira y cada lugar queda orientado hacia el Sol y después en sentido opuesto."],
  ["O que causa principalmente o dia e a noite na Terra?",["A rotação da Terra","A Lua cobre o Sol diariamente","O Sol se apaga","As nuvens escondem toda a luz"],"A Terra gira, fazendo cada lugar se voltar para o Sol e depois para o lado oposto."],
  ["地球で昼と夜が交互に起こる主な理由は何ですか？",["地球が自転するから","月が毎日太陽を隠すから","太陽が消えるから","雲がすべての光を隠すから"],"地球の自転によって、同じ場所が太陽の方を向いたり、反対側を向いたりします。"],
  ["Was verursacht hauptsächlich Tag und Nacht auf der Erde?",["Die Drehung der Erde um ihre Achse","Der Mond verdeckt täglich die Sonne","Die Sonne schaltet sich aus","Wolken verdecken sämtliches Sonnenlicht"],"Die Erde dreht sich, sodass sich ein Ort der Sonne zuwendet und anschließend von ihr abwendet."],
  ["Qu’est-ce qui cause principalement le jour et la nuit sur Terre ?",["La rotation de la Terre sur elle-même","La Lune cache le Soleil chaque jour","Le Soleil s’éteint","Les nuages cachent toute la lumière"],"En tournant, la Terre expose un lieu au Soleil, puis l’oriente à l’opposé."] )},
 {id:"year-orbit",locales:L(
  ["A year on Earth is approximately the time taken for which motion?",["Earth going once around the Sun","Earth rotating once","The Moon rotating once","A cloud crossing the sky"],"Earth completes one orbit around the Sun in about a year."],
  ["地球上的一年，大约对应哪种运动完成一次所需的时间？",["地球绕太阳公转一周","地球自转一周","月球自转一周","一朵云飘过天空"],"地球绕太阳公转一周，大约需要一年。"],
  ["¿A qué movimiento corresponde aproximadamente un año terrestre?",["Una vuelta de la Tierra alrededor del Sol","Una rotación de la Tierra","Una rotación de la Luna","Una nube cruzando el cielo"],"La Tierra completa una órbita alrededor del Sol en aproximadamente un año."],
  ["Um ano terrestre corresponde aproximadamente a qual movimento?",["Uma volta da Terra ao redor do Sol","Uma rotação da Terra","Uma rotação da Lua","Uma nuvem atravessando o céu"],"A Terra completa uma órbita ao redor do Sol em aproximadamente um ano."],
  ["地球での1年は、およそどの運動にかかる時間ですか？",["地球が太陽の周りを1周する運動","地球が1回自転する運動","月が1回自転する運動","雲が空を横切る運動"],"地球が太陽の周りを1周するには、およそ1年かかります。"],
  ["Ein Erdenjahr entspricht ungefähr der Dauer welcher Bewegung?",["Eines Umlaufs der Erde um die Sonne","Einer Erdumdrehung","Einer Drehung des Mondes","Einer Wolke über den Himmel"],"Die Erde benötigt für einen Umlauf um die Sonne ungefähr ein Jahr."],
  ["Une année terrestre correspond approximativement à quel mouvement ?",["Un tour de la Terre autour du Soleil","Un tour de la Terre sur elle-même","Une rotation de la Lune","Un nuage traversant le ciel"],"La Terre accomplit une orbite autour du Soleil en environ un an."] )},
 {id:"wind",locales:L(
  ["What is wind?",["Moving air","Falling rocks","Flowing lava","Sunlight"],"Wind is air moving from one place to another."],
  ["风是什么？",["流动的空气","落下的石头","流动的岩浆","太阳光"],"风就是空气从一处流向另一处。"],
  ["¿Qué es el viento?",["Aire en movimiento","Rocas que caen","Lava que fluye","Luz solar"],"El viento es aire que se desplaza de un lugar a otro."],
  ["O que é o vento?",["Ar em movimento","Pedras caindo","Lava fluindo","Luz solar"],"O vento é o ar se deslocando de um lugar para outro."],
  ["風とは何ですか？",["動いている空気","落ちてくる石","流れる溶岩","太陽の光"],"風は、ある場所から別の場所へ移動している空気です。"],
  ["Was ist Wind?",["Bewegte Luft","Fallende Steine","Fließende Lava","Sonnenlicht"],"Wind ist Luft, die sich von einem Ort zum anderen bewegt."],
  ["Qu’est-ce que le vent ?",["De l’air en mouvement","Des pierres qui tombent","De la lave qui coule","La lumière du Soleil"],"Le vent est de l’air qui se déplace d’un endroit à un autre."] )},
 {id:"boiling",locales:L(
  ["At standard atmospheric pressure, at what temperature does pure water boil?",["100 °C","0 °C","25 °C","50 °C"],"Pure water boils at about 100 °C under standard atmospheric pressure; pressure changes can change this temperature."],
  ["在标准大气压下，纯水的沸点约为多少？",["100 °C","0 °C","25 °C","50 °C"],"在标准大气压下，纯水约在100 °C沸腾；气压改变时，沸点也会改变。"],
  ["A presión atmosférica estándar, ¿a qué temperatura hierve el agua pura?",["100 °C","0 °C","25 °C","50 °C"],"El agua pura hierve a unos 100 °C a presión atmosférica estándar; al cambiar la presión, cambia la temperatura de ebullición."],
  ["À pressão atmosférica padrão, a que temperatura a água pura ferve?",["100 °C","0 °C","25 °C","50 °C"],"A água pura ferve a cerca de 100 °C à pressão atmosférica padrão; mudanças na pressão alteram essa temperatura."],
  ["標準大気圧では、純粋な水はおよそ何度で沸騰しますか？",["100 °C","0 °C","25 °C","50 °C"],"標準大気圧で純粋な水はおよそ100 °Cで沸騰します。気圧が変わると沸点も変わります。"],
  ["Bei welcher Temperatur kocht reines Wasser unter normalem Atmosphärendruck ungefähr?",["100 °C","0 °C","25 °C","50 °C"],"Reines Wasser kocht bei normalem Atmosphärendruck bei etwa 100 °C. Eine Druckänderung verändert die Siedetemperatur."],
  ["À pression atmosphérique normale, à quelle température l’eau pure bout-elle environ ?",["100 °C","0 °C","25 °C","50 °C"],"L’eau pure bout vers 100 °C à pression atmosphérique normale ; un changement de pression modifie cette température."] )}
];
const ANTONYMS=L(
 ["hot|cold|warm|bright|fast","full|empty|heavy|quiet|wide","early|late|loud|deep|bright","above|below|beside|near|inside","open|closed|flat|red|round","before|after|above|near|inside","heavy|light|long|loud|round","wide|narrow|soft|blue|early","slow|fast|thin|cold|dark","wet|dry|warm|loud|deep"],
 ["热|冷|温暖|明亮|快速","满|空|重|静|宽","早|晚|响|深|亮","上方|下方|旁边|附近|里面","打开|关闭|平坦|红|圆","之前|之后|上方|附近|里面","重|轻|长|响|圆","宽|窄|软|蓝|早","慢|快|薄|冷|暗","湿|干|暖|响|深"],
 ["caliente|frío|tibio|brillante|rápido","lleno|vacío|pesado|tranquilo|ancho","temprano|tarde|ruidoso|profundo|brillante","arriba|abajo|al lado|cerca|dentro","abierto|cerrado|plano|rojo|redondo","antes|después|arriba|cerca|dentro","pesado|ligero|largo|ruidoso|redondo","ancho|estrecho|suave|azul|temprano","lento|rápido|fino|frío|oscuro","mojado|seco|tibio|ruidoso|profundo"],
 ["quente|frio|morno|brilhante|rápido","cheio|vazio|pesado|calmo|largo","cedo|tarde|barulhento|profundo|brilhante","acima|abaixo|ao lado|perto|dentro","aberto|fechado|plano|vermelho|redondo","antes|depois|acima|perto|dentro","pesado|leve|comprido|barulhento|redondo","largo|estreito|macio|azul|cedo","lento|rápido|fino|frio|escuro","molhado|seco|morno|barulhento|profundo"],
 ["熱い|冷たい|暖かい|明るい|速い","いっぱい|空っぽ|重い|静か|広い","早い|遅い|うるさい|深い|明るい","上|下|横|近く|中","開ける|閉める|平ら|赤い|丸い","前|後|上|近く|中","重い|軽い|長い|うるさい|丸い","広い|狭い|柔らかい|青い|早い","遅い|速い|薄い|冷たい|暗い","濡れた|乾いた|暖かい|うるさい|深い"],
 ["heiß|kalt|warm|hell|schnell","voll|leer|schwer|ruhig|breit","früh|spät|laut|tief|hell","oben|unten|nebenan|nah|drinnen","offen|geschlossen|flach|rot|rund","vorher|nachher|oben|nah|drinnen","schwer|leicht|lang|laut|rund","breit|schmal|weich|blau|früh","langsam|schnell|dünn|kalt|dunkel","nass|trocken|warm|laut|tief"],
 ["chaud|froid|tiède|lumineux|rapide","plein|vide|lourd|calme|large","tôt|tard|fort|profond|lumineux","dessus|dessous|à côté|près|dedans","ouvert|fermé|plat|rouge|rond","avant|après|au-dessus|près|dedans","lourd|léger|long|bruyant|rond","large|étroit|doux|bleu|tôt","lent|rapide|mince|froid|sombre","mouillé|sec|tiède|bruyant|profond"]
);
const LENGTH_WORDS=L(["sun","moon","cloud","planet"],["山","月亮","小朋友","春夏秋冬"],["sol","luna","nubes","planeta"],["mar","lago","nuvem","estrela"],["木","やま","つきよ","あおぞら"],["Eis","Wind","Wolke","Sterne"],["eau","lune","nuage","soleil"]);
const SEMANTIC_WORDS=L(
 ["fruits|apple|chair|blue|winter","animals|dog|hammer|red|square","colours|blue|bird|piano|bus","musical instruments|piano|apple|east|four","vehicles|bus|flower|pink|circle","geometric shapes|triangle|water|cat|green"],
 ["水果|苹果|椅子|蓝色|冬天","动物|狗|锤子|红色|正方形","颜色|蓝色|鸟|钢琴|公交车","乐器|钢琴|苹果|东方|四","交通工具|公交车|花|粉色|圆形","几何图形|三角形|水|猫|绿色"],
 ["frutas|manzana|silla|azul|invierno","animales|perro|martillo|rojo|cuadrado","colores|azul|pájaro|piano|autobús","instrumentos musicales|piano|manzana|este|cuatro","vehículos|autobús|flor|rosa|círculo","figuras geométricas|triángulo|agua|gato|verde"],
 ["frutas|maçã|cadeira|azul|inverno","animais|cachorro|martelo|vermelho|quadrado","cores|azul|pássaro|piano|ônibus","instrumentos musicais|piano|maçã|leste|quatro","veículos|ônibus|flor|rosa|círculo","formas geométricas|triângulo|água|gato|verde"],
 ["果物|りんご|椅子|青|冬","動物|犬|金づち|赤|正方形","色|青|鳥|ピアノ|バス","楽器|ピアノ|りんご|東|四","乗り物|バス|花|ピンク|円","図形|三角形|水|猫|緑"],
 ["Obst|Apfel|Stuhl|blau|Winter","Tiere|Hund|Hammer|rot|Quadrat","Farben|blau|Vogel|Klavier|Bus","Musikinstrumente|Klavier|Apfel|Osten|vier","Fahrzeuge|Bus|Blume|rosa|Kreis","geometrische Formen|Dreieck|Wasser|Katze|grün"],
 ["fruits|pomme|chaise|bleu|hiver","animaux|chien|marteau|rouge|carré","couleurs|bleu|oiseau|piano|autobus","instruments de musique|piano|pomme|est|quatre","véhicules|autobus|fleur|rose|cercle","formes géométriques|triangle|eau|chat|vert"]
);
for(const [locale,row]of Object.entries(extra?.free||{})){
 for(const key of Object.keys(COPY))COPY[key][locale]=row.templates[key];
 for(const card of FACT_CARDS)card.locales[locale]=row.facts[card.id];
 ANTONYMS[locale]=row.antonyms;LENGTH_WORDS[locale]=row.lengthWords;SEMANTIC_WORDS[locale]=row.semanticWords;
}
// Editorial clarification of the same canonical pattern across every supported locale.
Object.assign(COPY.step,{"en":"Each term is {step} greater than the previous term. What is the next number in this sequence: {sequence}, ?","zh-CN":"数列中每一项都比前一项大{step}。下一个数字是多少：{sequence}，？","es":"Cada término es {step} mayor que el anterior. ¿Cuál es el siguiente número de la sucesión: {sequence}, ?","pt-BR":"Cada termo é {step} maior que o anterior. Qual é o próximo número da sequência: {sequence}, ?","ja":"各項は直前の項より{step}大きくなります。数列の次の数は何ですか：{sequence}、？","de":"Jedes Glied ist um {step} größer als das vorherige. Welche Zahl folgt in der Reihe: {sequence}, ?","fr":"Chaque terme est supérieur de {step} au précédent. Quel est le nombre suivant : {sequence}, ?","zh-TW":"數列中每一項都比前一項大{step}。下一個數字是多少：{sequence}，？","id":"Setiap suku lebih besar {step} daripada suku sebelumnya. Berapa angka berikutnya dalam barisan: {sequence}, ?","ko":"각 항은 바로 앞 항보다 {step}만큼 큽니다. 다음 수는 무엇인가요? {sequence}, ?"});
const WORD_CARDS=[];
for(let i=0;i<10;i++){
 const locales={};for(const locale of LOCALES){const [word,...options]=ANTONYMS[locale][i].split("|");locales[locale]={word,options};}
 WORD_CARDS.push({id:"antonym-"+i,type:"antonym",locales});
}
for(let i=0;i<4;i++){
 const locales={};for(const locale of LOCALES){const words=LENGTH_WORDS[locale],answer=words[i];locales[locale]={count:Array.from(answer).length,options:[answer,...words.filter(w=>w!==answer)]};}
 WORD_CARDS.push({id:"letters-"+i,type:"wordLength",locales});
}
for(let i=0;i<6;i++){
 const locales={};for(const locale of LOCALES){const [group,...options]=SEMANTIC_WORDS[locale][i].split("|");locales[locale]={group,options};}
 WORD_CARDS.push({id:"semantic-"+i,type:"categoryWord",locales});
}

function normalize(locale){
 if(typeof locale!=="string")return null;const key=locale.replace(/_/g,"-").toLowerCase(),parts=key.split("-");
 if(parts[0]==="zh"){const traditional=parts.includes("hant")||(!parts.includes("hans")&&parts.some(part=>["tw","hk","mo"].includes(part)));return LOCALES.includes(traditional?"zh-TW":"zh-CN")?(traditional?"zh-TW":"zh-CN"):null;}
 if(parts[0]==="pt")return "pt-BR";
 return LOCALES.find(code=>code.toLowerCase()===key)||LOCALES.find(code=>code===parts[0])||null;
}
function text(locale,key,params){const source=COPY[key]?.[locale];if(typeof source!=="string")throw Error("Missing puzzle translation");return source.replace(/\{([a-zA-Z]+)\}/g,(_,name)=>{if(params[name]===undefined)throw Error("Missing puzzle variable");return String(params[name]);});}
function hash(value){let h=2166136261;for(const ch of String(value))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;return h;}
function random(seed){let s=hash(seed);return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function shuffle(values,r){const result=[...values];for(let i=result.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;}
function numericOptions(answer){const out=[answer];for(const d of [-1,1,2,-2,3,-3,4]){const value=answer+d;if(value>=0&&!out.includes(value))out.push(value);if(out.length===4)break;}return out.map(String);}
function clock(minutes){return String(Math.floor(minutes/60)%24).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");}
function create(locale,category,mechanism,index,prompt,options,answer,explanation,proof){
 const id=category+"-local-"+locale+"-"+mechanism+"-"+index;
 options=shuffle(options.map(String),random(id));answer=String(answer);
 if(options.length!==4||new Set(options).size!==4||!options.includes(answer)||!prompt||!explanation)throw Error("Invalid localized puzzle");
 const q=[prompt,prompt,options,options.indexOf(answer)];
 Object.assign(q,{id,canonicalSourceId:category+"-local-"+mechanism+"-"+index,locale,category,mechanism,explanation,hints:[COPY.inspect[locale]],proof});return q;
}
function templated(bank,locale,category,key,index,params,answer,proof,options){
 const values={...params,answer};
 bank.push(create(locale,category,key,index,text(locale,key,values),options||numericOptions(answer),answer,text(locale,key+"E",values),proof));
}
function build(locale){
 const bank=[];
 for(let i=0;i<6;i++){
  let a=3+i,b=4+i;templated(bank,locale,"math","groups",i,{a,b},a*b,{kind:"multiply",a,b});
  a=19+i*3;b=4+i;templated(bank,locale,"math","remain",i,{a,b},a-b,{kind:"subtract",a,b});
  b=3+i;a=b*(5+i);templated(bank,locale,"math","share",i,{a,b},a/b,{kind:"divide",a,b});
  a=4+i;b=7+i;templated(bank,locale,"math","rectangle",i,{a,b},2*(a+b),{kind:"perimeter",a,b});
  b=9+i*2;a=b-3;let c=b+3;templated(bank,locale,"math","mean",i,{a,b,c},b,{kind:"mean",a,b,c});
  a=30+i*20;templated(bank,locale,"math","discount",i,{a,discount:a/10},a*9/10,{kind:"discount",a});
  a=2+i;b=3+i;let answer=4+i,total=answer*a+b;templated(bank,locale,"math","reverse",i,{a,b,total},answer,{kind:"inverse",a,b,total});
  let start=8*60+25+i*17,minutes=35+i*9;answer=clock(start+minutes);
  templated(bank,locale,"math","time",i,{start:clock(start),minutes},answer,{kind:"clock",start,minutes},[answer,clock(start+minutes+15),clock(start+minutes-15),clock(start+minutes+60)]);
 }
 for(let i=0;i<5;i++){
  let a=2+i,b=4+i;templated(bank,locale,"logic","pigeon",i,{a,b},a+1,{kind:"pigeonhole",colours:a,perColour:b});
  a=7+i*2;let answer=2+i,total=a+answer;templated(bank,locale,"logic","coins",i,{a,total},answer,{kind:"coins",coins:a,total});
  a=9+i*2;b=a+4+i;templated(bank,locale,"logic","age",i,{a,b,years:5+i*3},b-a,{kind:"difference",a,b});
  total=12+i*3;a=8+i*2;b=7+i*2;templated(bank,locale,"logic","overlap",i,{a,b,total},a+b-total,{kind:"overlap",a,b,total});
  a=5+i*3;templated(bank,locale,"logic","toggle",i,{a},Math.ceil(a/2),{kind:"toggle",presses:a});
  a=12+i*4;b=a+6+i;templated(bank,locale,"logic","inclusive",i,{a,b},b-a+1,{kind:"inclusive",a,b});
  a=3+i;total=a*(8+i*2);templated(bank,locale,"logic","balance",i,{a,total},total/a,{kind:"balance",blocks:a,total});
 }
 const symbols=["▲","●","■","◆","★","○","□","△"];
 for(let i=0;i<5;i++){
  let start=2+i,step=3+i,sequence=Array.from({length:4},(_,n)=>start+n*step),last=sequence[3];
  templated(bank,locale,"patterns","step",i,{step,sequence:sequence.join(", "),last},last+step,{kind:"step",sequence,step});
  let factor=2+i%2;sequence=Array.from({length:4},(_,n)=>(i+1)*factor**n);last=sequence[3];
  templated(bank,locale,"patterns","multiply",i,{factor,sequence:sequence.join(", "),last},last*factor,{kind:"geometric",sequence,factor});
  let a=2+i,b=5+i;sequence=[i+1];for(let n=0;n<4;n++)sequence.push(sequence[n]+(n%2?b:a));last=sequence[4];
  templated(bank,locale,"patterns","alternate",i,{a,b,sequence:sequence.join(", "),last},last+a,{kind:"alternate",sequence,a,b});
  const block=symbols.slice(i,i+3);templated(bank,locale,"patterns","symbols",i,{block:block.join(" "),sequence:[...block,...block].join(" ")},block[0],{kind:"repeat",block},[...block,symbols[(i+3)%symbols.length]]);
  a=4+i*2;b=1+i;templated(bank,locale,"patterns","machine",i,{a,b},2*a+b,{kind:"machine",a,b});
  const s=symbols.slice(i,i+3),reversed=[...s].reverse().join(" ");
  templated(bank,locale,"patterns","reverseSymbols",i,{sequence:s.join(" ")},reversed,{kind:"reverse",symbols:s},[reversed,s.join(" "),[s[1],s[0],s[2]].join(" "),[s[2],s[0],s[1]].join(" ")]);
  a=3+i;const stars=Array(a).fill("★").join(" ");templated(bank,locale,"patterns","stars",i,{a},stars,{kind:"stars",count:a},[a,a-1,a+1,a+2].map(n=>Array(n).fill("★").join(" ")));
 }
 for(const card of FACT_CARDS){const row=card.locales[locale];bank.push(create(locale,"science",card.id,0,row[0],row[1],row[1][0],row[2],{kind:"fact",fact:card.id}));}
 for(const card of WORD_CARDS){const row=card.locales[locale];const answer=row.options[0];const values={word:row.word,group:row.group,a:row.count,answer,spelled:Array.from(answer).join(" · ")};bank.push(create(locale,"words",card.id,0,text(locale,card.type,values),row.options,answer,text(locale,card.type+"E",values),{kind:card.type,answer,count:row.count}));}
 const twistRows=TWIST_CARDS[locale];
 if(!twistRows||twistRows.length!==TWIST_ANSWERS.length)throw Error("Incomplete localized twist batch");
 for(const [index,[prompt,options,explanation]] of twistRows.entries()){
  const answer=options[TWIST_ANSWERS[index]];
  bank.push(create(locale,"logic","twist-growth-"+(index+1),0,prompt,options,answer,explanation,{kind:"curatedTwist",index,answer}));
 }
 for(const [index,[slug,tier,correct,sourceId]] of SECOND_LOOK.entries()){
  const [prompt,options,explanation]=SECOND_LOOK_CARDS[locale][index];
  const answer=options[correct];
  const q=create(locale,"logic","second-"+slug,0,prompt,options,answer,explanation,{kind:"secondLook",index,tier,answer});
  q.canonicalSourceId=sourceId;
  bank.push(q);
 }
 if(new Set(bank.map(q=>q[0])).size!==bank.length)throw Error("Duplicate localized prompt");
 return bank;
}
// Curated short lateral-reasoning batch: ten individually authored locale versions.
 // Append only: existing stable canonical IDs and catalog order stay intact.
const TWIST_ANSWERS = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 3, 2, 1, 3, 0, 2];
const TWIST_CARDS = {
  "en": [
    ["A sign has six arrows: ↑ ↑ → ↑ ↑ →. Repeat the same three-arrow pattern. Which arrow comes next?",["↑","→","↓","←"],"The repeating block is ↑ ↑ →. The next block starts with ↑."],
    ["A row of cards shows ★1, ●2, ★3, ●4, ★5. Keep cards that have a star AND an even number. How many remain?",["3","0","2","1"],"The star cards have odd numbers 1, 3 and 5; none satisfies both rules."],
    ["You face east. A mirror reverses the left-to-right order of the letters in TOP. Which letter is at the right end of that order?",["P","O","T","None"],"Reversing left-to-right order gives P, O, T; facing east does not affect the order."],
    ["A museum label says 'Do not count the red circles.' The display has 4 red circles, 2 blue circles and 3 red squares. How many shapes should you count?",["2","3","4","5"],"Exclude only red circles. The two blue circles and three red squares remain, making five."],
    ["Four tiles form a square: top row A B, bottom row C D. Rotate the whole square 90 degrees clockwise. Which tile is now at top right?",["A","B","C","D"],"The rotated top row is C A and the bottom row is D B, so A is at top right."],
    ["A 3-by-3 picture has filled cells at the four corners and the center. How many filled cells share an edge with the center?",["4","0","1","2"],"The corner cells touch the center only diagonally, never along an edge."],
    ["Four friends choose different drinks: tea, cocoa, juice and water. Remy chooses cocoa. Imani chooses neither tea nor water. Noor chooses water. What does Imani choose?",["Tea","Cocoa","Juice","Water"],"Cocoa belongs to Remy, and Imani excludes tea and water, leaving juice."],
    ["A robot is on the left-middle cell of a 3-by-3 grid and must reach the right-middle cell. The center is blocked. It can move only up, down, left or right. What is the shortest route in moves?",["2","3","5","4"],"Going around the center via the top or bottom row takes four moves; the direct two-move route is blocked."],
    ["Which pair belongs together by the rule 'a pair of opposite directions'?",["Northwest and southeast","North and east","Southwest and northwest","East and northeast"],"Northwest and southeast differ by 180 degrees; the other pairs do not."],
    ["Four cards show 2, 5, 8, 11. Pick exactly two cards whose sum is 13 and whose difference is 3. Which pair works?",["2 and 11","5 and 8","2 and 8","5 and 11"],"Both 2+11 and 5+8 sum to 13, but only 5 and 8 differ by 3."],
    ["An exhibition badge is hidden in exactly one of drawers A, B and C. Exactly two notes are true: A says 'Badge in B'; B says 'Badge not in C'; C says 'Badge in C'. Where is the badge?",["Drawer C","Drawer A","Cannot tell","Drawer B"],"If the badge is in B, A and B are true; if it is in A or C, only one note is true. So it is in B."],
    ["Three display lights A, B and C start off. Button X toggles A and B; Y toggles B and C. Press X, Y, X. Which lights are now on?",["A and B","A and C","B and C","All three"],"The two X presses cancel. One Y press leaves B and C on."],
    ["A 4-by-4 paper grid is folded left half onto right, then top half onto bottom, without rotation. A hole is punched through all layers in the lower-right corner cell. Unfold it. Which cells have holes?",["Only the center four","All four corners","The whole bottom row","Two diagonal corners"],"The folds reflect the bottom-right corner across the horizontal and vertical middle lines, creating a hole in every corner."],
    ["Five parcels—blue, orange, silver, green and purple—are placed left to right. Orange is in the middle. Silver is immediately left of orange. Green is at the right end. Purple is not at either end. Which parcel is left of silver?",["Purple","Orange","Green","Blue"],"The positions are blue, silver, orange, purple, green: purple must be fourth and blue fills the first position."],
    ["A 3-by-3 mosaic has exactly one filled cell per row and per column. The top row's filled cell is in the middle. The bottom row's filled cell is not on the right. Where is the middle row's filled cell?",["Right","Left","Middle","Cannot tell"],"The middle column is taken by the top row; the bottom row must use the left column, leaving the right column for the middle row."],
    ["A code has three distinct digits from 1, 2, 3, 4. The first digit is twice the last digit; the middle digit is one greater than the last digit. Which code fits?",["231","321","432","421"],"If the last digit is 1, the first and middle would both be 2, violating distinctness. With last digit 2, the code is 432."]
  ],
  "zh-CN": [
    ["路牌上有六个箭头：↑ ↑ → ↑ ↑ →。按相同的三个箭头循环，下一个是什么？",["↑","→","↓","←"],"每组三个箭头都是↑ ↑ →，下一组从↑开始。"],
    ["卡片依次为★1、●2、★3、●4、★5。只保留同时有星星且数字为偶数的卡片。还剩几张？",["3","0","2","1"],"所有带星星的卡片都是奇数1、3、5，没有卡片同时满足两个条件。"],
    ["你面朝东。一面镜子将TOP的字母排列顺序左右反转。反转后最右端是哪一个字母？",["P","O","T","没有字母"],"左右翻转后顺序为P、O、T；朝向不影响字母顺序。"],
    ["展品标牌写着“不要数红色圆形”。画面上有4个红圆、2个蓝圆、3个红方块。应数几个图形？",["2","3","4","5"],"只排除红色圆形，2个蓝圆和3个红方块都要数，共5个。"],
    ["四块方格组成正方形：上排A B，下排C D。整体顺时针旋转90度后，右上角是哪块？",["A","B","C","D"],"旋转后上排是C A，下排是D B，所以右上角是A。"],
    ["一幅3×3方格图只有四个角与中心格涂色。与中心格共用一条边的涂色格有几个？",["4","0","1","2"],"四个角只与中心格斜向相邻，没有任何一格与中心格共边。"],
    ["四位朋友各选一种不同饮品：茶、可可、果汁、水。雷米选可可，伊玛妮不选茶也不选水，努尔选水。伊玛妮选什么？",["茶","可可","果汁","水"],"可可已由雷米选走，伊玛妮排除茶和水，所以只剩果汁。"],
    ["机器人在3×3方格的左中格，要到右中格，但中心格不可通行。只能上下左右移动。最少走几步？",["2","3","5","4"],"绕上排或下排都需要4步；直接横向走2步的路线被中心格阻断。"],
    ["按照“两个方向完全相反”的规则，哪一组词属于同一组？",["西北与东南","北与东","西南与西北","东与东北"],"西北与东南相差180度，其他组合并不是完全相反的方向。"],
    ["四张卡分别写着2、5、8、11。恰好选两张，使两数之和为13、相差3。选哪两张？",["2和11","5和8","2和8","5和11"],"2+11与5+8都等于13，但只有5与8相差3。"],
    ["展览徽章只藏在A、B、C三个抽屉之一。三张纸条恰好两句为真：A说“徽章在B”，B说“不在C”，C说“在C”。徽章在哪？",["C抽屉","A抽屉","无法确定","B抽屉"],"徽章在B时，A、B两句话为真；若在A或C，均只有一句为真。因此在B。"],
    ["展台灯A、B、C起初全灭。按钮X切换A和B，Y切换B和C。依次按X、Y、X，现在哪些灯亮？",["A和B","A和C","B和C","全部"],"两次X的效果互相抵消，只剩一次Y的效果，B和C亮着。"],
    ["一张4×4方格纸左半向右折，再上半向下折，不旋转。在右下角格贯穿所有层打孔。展开后哪些格有孔？",["中间四格","四个角格","最下排四格","对角两个角格"],"右下角经过水平与竖直中线的两次镜像，四个角都会有孔。"],
    ["蓝、橙、银、绿、紫五个包裹从左到右摆放。橙色居中，银色紧挨橙色左侧，绿色在最右端，紫色不在两端。银色左边是什么颜色？",["紫色","橙色","绿色","蓝色"],"从左至右为蓝、银、橙、紫、绿。紫色只能在第四位，蓝色填第一位。"],
    ["3×3马赛克每行每列恰有一个涂色格。第一行涂色格在中间，第三行涂色格不在右边。第二行的涂色格在哪里？",["右边","左边","中间","无法确定"],"第一行占中列，第三行不能在中列或右列，只能在左列，所以第二行在右列。"],
    ["密码由1、2、3、4中的三个互不相同数字组成。首位是末位的两倍，中间位比末位大1。哪个密码符合？",["231","321","432","421"],"末位若为1，则首位和中间位都是2，不符合互异条件；末位为2时得到432。"]
  ],
  "es": [
    ["Un cartel muestra seis flechas: ↑ ↑ → ↑ ↑ →. Repite el mismo patrón de tres flechas. ¿Cuál sigue?",["↑","→","↓","←"],"El bloque se repite como ↑ ↑ →. El siguiente empieza con ↑."],
    ["Hay cinco tarjetas: ★1, ●2, ★3, ●4, ★5. Conserva solo las que tienen una estrella Y un número par. ¿Cuántas quedan?",["3","0","2","1"],"Las estrellas llevan 1, 3 y 5, todos impares. No queda ninguna."],
    ["Miras hacia el este. Un espejo invierte el orden de las letras de TOP de izquierda a derecha. ¿Qué letra queda más a la derecha?",["P","O","T","Ninguna"],"El orden invertido es P, O, T. Tu orientación no cambia ese orden."],
    ["Una etiqueta dice «No cuentes los círculos rojos». Hay 4 círculos rojos, 2 azules y 3 cuadrados rojos. ¿Cuántas figuras debes contar?",["2","3","4","5"],"Solo se excluyen los círculos rojos: 2 + 3 = 5."],
    ["Cuatro fichas forman un cuadrado: arriba A B, abajo C D. Gíralo entero 90 grados en sentido horario. ¿Qué ficha queda arriba a la derecha?",["A","B","C","D"],"Las filas pasan a ser C A y D B, así que A queda arriba a la derecha."],
    ["En una cuadrícula de 3 por 3 están rellenas solo las cuatro esquinas y el centro. ¿Cuántas casillas rellenas comparten un lado con la central?",["4","0","1","2"],"Las esquinas solo tocan el centro en diagonal, no por un lado."],
    ["Cuatro amigos eligen bebidas distintas: té, cacao, zumo y agua. Remy elige cacao; Imani no elige té ni agua; Noor elige agua. ¿Qué elige Imani?",["Té","Cacao","Zumo","Agua"],"El cacao y el agua ya tienen dueño. Imani descarta el té; queda el zumo."],
    ["Un robot va de la casilla central izquierda a la central derecha de una cuadrícula de 3 por 3. El centro está bloqueado. Solo puede moverse arriba, abajo, izquierda o derecha. ¿Mínimo de pasos?",["2","3","5","4"],"Rodear el centro por la fila superior o inferior requiere cuatro pasos."],
    ["¿Qué pareja cumple la regla «dos direcciones opuestas»?",["Noroeste y sureste","Norte y este","Suroeste y noroeste","Este y noreste"],"Noroeste y sureste se separan 180 grados. Las otras parejas no."],
    ["Cuatro tarjetas muestran 2, 5, 8 y 11. Elige exactamente dos cuya suma sea 13 y cuya diferencia sea 3. ¿Cuáles?",["2 y 11","5 y 8","2 y 8","5 y 11"],"2 + 11 y 5 + 8 suman 13, pero solo 5 y 8 difieren en 3."],
    ["Una insignia está en exactamente uno de los cajones A, B y C. Exactamente dos notas son verdaderas: A dice «Está en B»; B, «No está en C»; C, «Está en C». ¿Dónde está?",["Cajón C","Cajón A","No se sabe","Cajón B"],"En B son verdaderas A y B; en A o C solo una nota es verdadera."],
    ["Tres luces A, B y C empiezan apagadas. X cambia el estado de A y B; Y, el de B y C. Pulsa X, Y, X. ¿Qué luces quedan encendidas?",["A y B","A y C","B y C","Las tres"],"Las dos pulsaciones de X se anulan. Solo queda el efecto de Y: B y C."],
    ["Dobla una cuadrícula de papel de 4 por 4 por la mitad izquierda hacia la derecha y después la mitad superior hacia abajo, sin girarla. Perfora todas las capas en la esquina inferior derecha. ¿Dónde quedan los agujeros al desdoblar?",["Solo las cuatro casillas centrales","Las cuatro esquinas","Toda la fila inferior","Dos esquinas diagonales"],"Los dos pliegues reflejan la esquina en los ejes horizontal y vertical: aparecen cuatro agujeros en las esquinas."],
    ["Cinco paquetes están en fila: azul, naranja, plata, verde y morado. Naranja está en el centro; plata justo a su izquierda; verde al extremo derecho; morado no está en ningún extremo. ¿Cuál queda a la izquierda de plata?",["Morado","Naranja","Verde","Azul"],"El orden es azul, plata, naranja, morado, verde. Azul ocupa la primera posición."],
    ["Una cuadrícula de 3 por 3 tiene una única casilla rellena en cada fila y columna. La de arriba está en el centro y la de abajo no está a la derecha. ¿Dónde está la de la fila central?",["Derecha","Izquierda","Centro","No se sabe"],"La fila superior ocupa el centro y la inferior la izquierda; la central debe ocupar la derecha."],
    ["Un código usa tres cifras distintas de 1, 2, 3, 4. La primera es el doble de la última; la cifra central es una más que la última. ¿Cuál es el código?",["231","321","432","421"],"Si termina en 1, las dos primeras serían 2 y 2. Si termina en 2, resulta 432."]
  ],
  "pt-BR": [
    ["Uma placa mostra seis setas: ↑ ↑ → ↑ ↑ →. Repita o mesmo padrão de três setas. Qual vem a seguir?",["↑","→","↓","←"],"O bloco é ↑ ↑ →. O próximo começa com ↑."],
    ["Há cinco cartões: ★1, ●2, ★3, ●4, ★5. Mantenha apenas os que têm estrela E número par. Quantos sobram?",["3","0","2","1"],"Os cartões com estrela têm 1, 3 e 5, todos ímpares. Nenhum sobra."],
    ["Você está de frente para o leste. Um espelho inverte a ordem das letras de TOP da esquerda para a direita. Qual letra fica à direita?",["P","O","T","Nenhuma"],"A ordem invertida é P, O, T. A sua orientação não altera isso."],
    ["Uma placa diz «Não conte os círculos vermelhos». Há 4 círculos vermelhos, 2 azuis e 3 quadrados vermelhos. Quantas figuras contar?",["2","3","4","5"],"Exclua apenas os círculos vermelhos: 2 + 3 = 5."],
    ["Quatro peças formam um quadrado: A B em cima, C D embaixo. Gire todo o quadrado 90 graus no sentido horário. Qual peça fica no canto superior direito?",["A","B","C","D"],"As linhas passam a ser C A e D B. A fica no canto superior direito."],
    ["Em uma grade de 3 por 3, só os quatro cantos e o centro estão preenchidos. Quantas casas preenchidas compartilham um lado com a central?",["4","0","1","2"],"Os cantos tocam o centro apenas na diagonal, não por um lado."],
    ["Quatro amigos escolhem bebidas diferentes: chá, cacau, suco e água. Remy escolhe cacau; Imani não escolhe chá nem água; Noor escolhe água. O que Imani escolhe?",["Chá","Cacau","Suco","Água"],"Cacau e água já foram escolhidos. Imani rejeita chá, então sobra suco."],
    ["Um robô vai da casa central esquerda à central direita de uma grade de 3 por 3. O centro está bloqueado. Ele só anda para cima, para baixo, à esquerda ou à direita. Qual o mínimo de passos?",["2","3","5","4"],"Contornar o centro pela linha de cima ou de baixo leva quatro passos."],
    ["Qual par obedece à regra «duas direções opostas»?",["Noroeste e sudeste","Norte e leste","Sudoeste e noroeste","Leste e nordeste"],"Noroeste e sudeste têm 180 graus de diferença. Os demais pares não."],
    ["Quatro cartões mostram 2, 5, 8 e 11. Escolha exatamente dois cuja soma seja 13 e a diferença seja 3. Quais?",["2 e 11","5 e 8","2 e 8","5 e 11"],"2 + 11 e 5 + 8 somam 13, mas só 5 e 8 têm diferença 3."],
    ["Um crachá está em exatamente uma das gavetas A, B e C. Exatamente duas notas são verdadeiras: A diz «Está em B»; B, «Não está em C»; C, «Está em C». Onde está?",["Gaveta C","Gaveta A","Não dá para saber","Gaveta B"],"Em B, A e B são verdadeiras; em A ou C, só uma nota é verdadeira."],
    ["Três luzes A, B e C começam apagadas. X alterna A e B; Y alterna B e C. Pressione X, Y, X. Quais ficam acesas?",["A e B","A e C","B e C","As três"],"Os dois toques em X se anulam. Resta o efeito de Y: B e C acesas."],
    ["Dobre uma grade de papel de 4 por 4 da metade esquerda para a direita, depois da metade de cima para baixo, sem girar. Fure todas as camadas no canto inferior direito. Ao abrir, onde estão os furos?",["Só as quatro casas centrais","Os quatro cantos","Toda a linha inferior","Dois cantos diagonais"],"As dobras espelham o canto nos dois eixos, deixando um furo em cada canto."],
    ["Cinco pacotes estão em fila: azul, laranja, prata, verde e roxo. Laranja está no meio; prata logo à esquerda; verde no extremo direito; roxo não está nos extremos. O que fica à esquerda de prata?",["Roxo","Laranja","Verde","Azul"],"A ordem é azul, prata, laranja, roxo, verde. Azul ocupa o primeiro lugar."],
    ["Uma grade de 3 por 3 tem uma casa preenchida em cada linha e coluna. A da linha superior está no centro e a da inferior não está à direita. Onde fica a casa da linha central?",["Direita","Esquerda","Centro","Não dá para saber"],"A linha superior ocupa o centro; a inferior, a esquerda. Resta a direita."],
    ["Um código tem três algarismos distintos de 1, 2, 3, 4. O primeiro é o dobro do último; o do meio é um a mais que o último. Qual é o código?",["231","321","432","421"],"Se o último for 1, os primeiros seriam 2 e 2. Com o último igual a 2, o código é 432."]
  ],
  "de": [
    ["Ein Schild zeigt sechs Pfeile: ↑ ↑ → ↑ ↑ →. Das gleiche Dreiermuster wird wiederholt. Welcher Pfeil folgt?",["↑","→","↓","←"],"Der Block lautet ↑ ↑ →. Der nächste beginnt mit ↑."],
    ["Fünf Karten zeigen ★1, ●2, ★3, ●4, ★5. Behalte nur Karten mit Stern UND gerader Zahl. Wie viele bleiben?",["3","0","2","1"],"Die Sternkarten haben die ungeraden Zahlen 1, 3 und 5. Keine bleibt."],
    ["Du blickst nach Osten. Ein Spiegel kehrt die Buchstabenfolge TOP von links nach rechts um. Welcher Buchstabe steht ganz rechts?",["P","O","T","Keiner"],"Die umgekehrte Reihenfolge ist P, O, T. Deine Blickrichtung ändert daran nichts."],
    ["Ein Schild sagt: „Zähle die roten Kreise nicht.“ Zu sehen sind 4 rote Kreise, 2 blaue Kreise und 3 rote Quadrate. Wie viele Formen sollst du zählen?",["2","3","4","5"],"Nur die roten Kreise entfallen. 2 + 3 = 5."],
    ["Vier Plättchen bilden ein Quadrat: oben A B, unten C D. Drehe das ganze Quadrat 90 Grad im Uhrzeigersinn. Welches Plättchen liegt oben rechts?",["A","B","C","D"],"Die neuen Reihen lauten C A und D B. A liegt oben rechts."],
    ["In einem 3-mal-3-Raster sind nur die vier Ecken und die Mitte gefüllt. Wie viele gefüllte Felder teilen eine Kante mit dem mittleren Feld?",["4","0","1","2"],"Die Eckfelder berühren die Mitte nur diagonal, nicht an einer Kante."],
    ["Vier Freunde wählen verschiedene Getränke: Tee, Kakao, Saft und Wasser. Remy wählt Kakao. Imani wählt weder Tee noch Wasser. Noor wählt Wasser. Was wählt Imani?",["Tee","Kakao","Saft","Wasser"],"Kakao und Wasser sind vergeben. Imani schließt Tee aus; übrig bleibt Saft."],
    ["Ein Roboter soll im 3-mal-3-Raster vom mittleren linken zum mittleren rechten Feld. Die Mitte ist gesperrt. Er darf nur nach oben, unten, links oder rechts. Wie viele Schritte braucht er mindestens?",["2","3","5","4"],"Der Umweg über die obere oder untere Reihe dauert vier Schritte."],
    ["Welches Paar erfüllt die Regel „zwei entgegengesetzte Richtungen“?",["Nordwesten und Südosten","Norden und Osten","Südwesten und Nordwesten","Osten und Nordosten"],"Nordwesten und Südosten liegen 180 Grad auseinander. Die anderen Paare nicht."],
    ["Vier Karten zeigen 2, 5, 8 und 11. Wähle genau zwei mit der Summe 13 und der Differenz 3. Welche?",["2 und 11","5 und 8","2 und 8","5 und 11"],"2 + 11 und 5 + 8 ergeben 13, aber nur 5 und 8 unterscheiden sich um 3."],
    ["Ein Abzeichen liegt in genau einer der Schubladen A, B und C. Genau zwei Zettel sind wahr: A sagt „In B“; B sagt „Nicht in C“; C sagt „In C“. Wo liegt es?",["Schublade C","Schublade A","Nicht bestimmbar","Schublade B"],"In B sind A und B wahr. In A oder C ist nur ein Zettel wahr."],
    ["Drei Lampen A, B und C sind anfangs aus. X schaltet A und B um, Y schaltet B und C um. Drücke X, Y, X. Welche Lampen leuchten?",["A und B","A und C","B und C","Alle drei"],"Die beiden X-Betätigungen heben sich auf. Y lässt B und C leuchten."],
    ["Falte ein 4-mal-4-Papierraster von links nach rechts, dann die obere Hälfte nach unten, ohne Drehung. Stanze durch alle Lagen im unteren rechten Eckfeld. Wo sind nach dem Auffalten die Löcher?",["Nur in den vier mittleren Feldern","In allen vier Ecken","In der gesamten unteren Reihe","In zwei diagonalen Ecken"],"Die beiden Falten spiegeln die Ecke an beiden Mittelachsen. So entsteht in jeder Ecke ein Loch."],
    ["Fünf Pakete stehen in einer Reihe: Blau, Orange, Silber, Grün, Lila. Orange steht in der Mitte, Silber direkt links davon, Grün ganz rechts, Lila nicht am Rand. Was steht links von Silber?",["Lila","Orange","Grün","Blau"],"Die Reihenfolge ist Blau, Silber, Orange, Lila, Grün. Blau steht ganz links."],
    ["Ein 3-mal-3-Raster hat genau ein gefülltes Feld pro Zeile und Spalte. Oben ist es mittig, unten nicht rechts. Wo liegt es in der mittleren Zeile?",["Rechts","Links","Mitte","Nicht bestimmbar"],"Oben ist die Mitte belegt, unten bleibt links. In der mittleren Zeile bleibt rechts."],
    ["Ein Code besteht aus drei verschiedenen Ziffern von 1, 2, 3, 4. Die erste ist doppelt so groß wie die letzte; die mittlere ist um eins größer als die letzte. Welcher Code passt?",["231","321","432","421"],"Mit letzter Ziffer 1 wären die ersten beiden 2 und 2. Mit letzter Ziffer 2 ergibt sich 432."]
  ],
  "fr": [
    ["Un panneau affiche six flèches : ↑ ↑ → ↑ ↑ →. Le même motif de trois flèches se répète. Quelle flèche vient ensuite ?",["↑","→","↓","←"],"Le bloc est ↑ ↑ →. Le suivant commence par ↑."],
    ["Voici cinq cartes : ★1, ●2, ★3, ●4, ★5. Garde seulement celles avec une étoile ET un nombre pair. Combien en reste-t-il ?",["3","0","2","1"],"Les étoiles portent les nombres impairs 1, 3 et 5. Aucune carte ne reste."],
    ["Tu regardes vers l'est. Un miroir inverse l'ordre des lettres de TOP de gauche à droite. Quelle lettre est tout à droite ?",["P","O","T","Aucune"],"L'ordre inversé est P, O, T. Ton orientation n'y change rien."],
    ["Un panneau dit « Ne compte pas les cercles rouges ». Il y a 4 cercles rouges, 2 bleus et 3 carrés rouges. Combien de formes faut-il compter ?",["2","3","4","5"],"Seuls les cercles rouges sont exclus : 2 + 3 = 5."],
    ["Quatre pièces forment un carré : A B en haut, C D en bas. Fais pivoter le carré de 90 degrés dans le sens horaire. Quelle pièce est en haut à droite ?",["A","B","C","D"],"Les rangées deviennent C A et D B. A est en haut à droite."],
    ["Dans une grille de 3 sur 3, seuls les quatre coins et le centre sont remplis. Combien de cases remplies partagent un côté avec la case centrale ?",["4","0","1","2"],"Les coins touchent le centre seulement en diagonale, pas par un côté."],
    ["Quatre amis choisissent des boissons différentes : thé, cacao, jus et eau. Remy choisit le cacao ; Imani ne choisit ni thé ni eau ; Noor choisit l'eau. Que choisit Imani ?",["Thé","Cacao","Jus","Eau"],"Le cacao et l'eau sont pris. Imani exclut le thé ; il reste le jus."],
    ["Un robot va de la case centrale gauche à la case centrale droite d'une grille de 3 sur 3. Le centre est bloqué. Il avance uniquement en haut, en bas, à gauche ou à droite. Combien de pas au minimum ?",["2","3","5","4"],"Contourner le centre par la rangée du haut ou du bas demande quatre pas."],
    ["Quelle paire respecte la règle « deux directions opposées » ?",["Nord-ouest et sud-est","Nord et est","Sud-ouest et nord-ouest","Est et nord-est"],"Le nord-ouest et le sud-est sont séparés de 180 degrés. Pas les autres paires."],
    ["Quatre cartes affichent 2, 5, 8 et 11. Choisis exactement deux cartes dont la somme est 13 et la différence 3. Lesquelles ?",["2 et 11","5 et 8","2 et 8","5 et 11"],"2 + 11 et 5 + 8 donnent 13, mais seuls 5 et 8 diffèrent de 3."],
    ["Un badge est caché dans un seul des tiroirs A, B et C. Exactement deux messages sont vrais : A dit « Dans B » ; B dit « Pas dans C » ; C dit « Dans C ». Où est le badge ?",["Tiroir C","Tiroir A","Impossible à savoir","Tiroir B"],"Dans B, les messages A et B sont vrais. Dans A ou C, un seul est vrai."],
    ["Trois lampes A, B et C sont éteintes. X inverse l'état de A et B ; Y celui de B et C. Appuie sur X, Y, X. Lesquelles sont allumées ?",["A et B","A et C","B et C","Les trois"],"Les deux appuis sur X s'annulent. Y laisse B et C allumées."],
    ["Plie une grille de papier de 4 sur 4 en rabattant la moitié gauche à droite puis la moitié haute en bas, sans rotation. Perce toutes les couches dans le coin inférieur droit. Où seront les trous après dépliage ?",["Seulement les quatre cases centrales","Les quatre coins","Toute la rangée du bas","Deux coins en diagonale"],"Les plis reflètent le coin par rapport aux deux axes centraux. Il y a un trou à chaque coin."],
    ["Cinq colis sont alignés : bleu, orange, argenté, vert et violet. Orange est au milieu ; argenté juste à gauche ; vert tout à droite ; violet n'est pas à une extrémité. Quel colis est à gauche d'argenté ?",["Violet","Orange","Vert","Bleu"],"L'ordre est bleu, argenté, orange, violet, vert. Bleu est le premier."],
    ["Une grille de 3 sur 3 contient une seule case remplie par rangée et colonne. En haut, elle est au milieu ; en bas, elle n'est pas à droite. Où est-elle dans la rangée centrale ?",["À droite","À gauche","Au milieu","Impossible à savoir"],"Le milieu est pris en haut ; en bas, il reste la gauche. La rangée centrale prend la droite."],
    ["Un code contient trois chiffres distincts parmi 1, 2, 3, 4. Le premier vaut deux fois le dernier ; celui du milieu vaut le dernier plus un. Quel code convient ?",["231","321","432","421"],"Si le dernier est 1, les deux premiers seraient 2 et 2. Avec 2 en dernier, on obtient 432."]
  ],
  "ja": [
    ["看板に矢印が6つあります：↑ ↑ → ↑ ↑ →。同じ3つのパターンが繰り返されます。次はどの矢印？",["↑","→","↓","←"],"↑ ↑ → の繰り返しなので、次の組は ↑ から始まります。"],
    ["カードが5枚あります：★1、●2、★3、●4、★5。星があり、かつ数字が偶数のカードだけを残すと、何枚残りますか？",["3","0","2","1"],"星のカードの数字は1、3、5で、すべて奇数です。残りは0枚です。"],
    ["あなたは東を向いています。鏡はTOPの文字の並びを左右逆にします。この並びの一番右の文字は？",["P","O","T","該当なし"],"文字の順序は P、O、T になります。向いている方向は関係ありません。"],
    ["「赤い円は数えないでください」という札があります。赤い円4個、青い円2個、赤い四角3個があります。数える図形はいくつ？",["2","3","4","5"],"赤い円だけ除くので、青い円2個と赤い四角3個で5個です。"],
    ["4枚のタイルで正方形を作ります。上段はA B、下段はC D。全体を時計回りに90度回すと、右上はどのタイル？",["A","B","C","D"],"回転後の上段はC A、下段はD Bです。右上はAです。"],
    ["3×3のマス目で、四隅と中央だけに色がついています。中央と辺を共有する色つきのマスはいくつ？",["4","0","1","2"],"四隅は中央と斜めに接するだけで、辺は共有しません。"],
    ["4人はお茶、ココア、ジュース、水を1つずつ別々に選びます。レミはココア、イマニはお茶も水も選ばず、ヌールは水を選びます。イマニは何を選ぶ？",["お茶","ココア","ジュース","水"],"ココアと水は選ばれていて、イマニはお茶も選びません。残るのはジュースです。"],
    ["3×3のマス目で、ロボットは左中央から右中央を目指します。真ん中は通れず、上下左右だけに移動できます。最短で何歩？",["2","3","5","4"],"上段か下段から中央を回り込むと4歩で到着します。"],
    ["「反対方向の組」というルールに当てはまるのは？",["北西と南東","北と東","南西と北西","東と北東"],"北西と南東は180度離れています。他の組は反対方向ではありません。"],
    ["カードに2、5、8、11と書かれています。合計が13で差が3になる2枚を選ぶとしたら、どれ？",["2と11","5と8","2と8","5と11"],"2＋11と5＋8は13ですが、差が3なのは5と8だけです。"],
    ["バッジは引き出しA、B、Cのどれか1つに隠されています。正しいメモはちょうど2枚。A「Bにある」、B「Cにはない」、C「Cにある」。バッジはどこ？",["引き出しC","引き出しA","特定できない","引き出しB"],"BにあればAとBが正しい。AかCにあれば正しいメモは1枚だけです。"],
    ["3つのライトA、B、Cは最初すべて消灯。XはAとB、YはBとCの点灯状態を切り替えます。X、Y、Xの順で押すと、点灯するのは？",["AとB","AとC","BとC","3つすべて"],"Xを2回押す効果は相殺されます。Yだけが残り、BとCが点灯します。"],
    ["4×4のマス目の紙を左半分から右へ、次に上半分から下へ折ります。回転させません。右下隅のマスに全層を貫く穴を開け、広げるとどこに穴がある？",["中央の4マスだけ","四隅すべて","最下段すべて","対角の2つの隅"],"2本の折り目で右下隅が左右・上下に反転し、四隅に穴ができます。"],
    ["青、オレンジ、銀、緑、紫の荷物が一列に並んでいます。オレンジは中央、銀はそのすぐ左、緑は右端、紫は両端ではありません。銀の左は何色？",["紫","オレンジ","緑","青"],"左から青、銀、オレンジ、紫、緑。銀の左は青です。"],
    ["3×3のマス目は各行・各列に色つきのマスが1つだけ。上段の色つきは中央、下段は右ではありません。中段の色つきはどこ？",["右","左","中央","特定できない"],"上段が中央列、下段が左列を使うので、中段は右列です。"],
    ["暗証番号は1、2、3、4から選ぶ異なる3桁。最初は最後の2倍、真ん中は最後より1大きい。どれが正しい？",["231","321","432","421"],"最後が1なら最初と真ん中がともに2で条件違反。最後が2なら432になります。"]
  ],
  "ko": [
    ["표지판에 화살표 6개가 있습니다: ↑ ↑ → ↑ ↑ →. 같은 세 화살표의 패턴이 반복됩니다. 다음 화살표는?",["↑","→","↓","←"],"↑ ↑ →가 반복되므로 다음 묶음은 ↑로 시작합니다."],
    ["카드가 ★1, ●2, ★3, ●4, ★5 순서로 있습니다. 별이 있고 숫자가 짝수인 카드만 남기면 몇 장인가요?",["3","0","2","1"],"별이 있는 카드의 숫자는 1, 3, 5로 모두 홀수입니다. 한 장도 남지 않습니다."],
    ["동쪽을 보고 있습니다. 거울이 TOP의 글자 순서를 좌우로 뒤집습니다. 가장 오른쪽 글자는 무엇인가요?",["P","O","T","없음"],"거꾸로 된 순서는 P, O, T입니다. 바라보는 방향은 순서에 영향을 주지 않습니다."],
    ["안내판에 '빨간 원은 세지 마세요'라고 쓰여 있습니다. 빨간 원 4개, 파란 원 2개, 빨간 사각형 3개가 있습니다. 몇 개의 도형을 세야 하나요?",["2","3","4","5"],"빨간 원만 빼면 파란 원 2개와 빨간 사각형 3개, 총 5개입니다."],
    ["타일 네 개가 정사각형을 이룹니다. 위쪽 A B, 아래쪽 C D. 전체를 시계 방향으로 90도 돌리면 오른쪽 위는 어느 타일인가요?",["A","B","C","D"],"돌린 후 위쪽은 C A, 아래쪽은 D B입니다. 따라서 오른쪽 위는 A입니다."],
    ["3×3 격자에서 네 모서리와 가운데 칸만 색칠되어 있습니다. 가운데 칸과 변을 공유하는 색칠된 칸은 몇 개인가요?",["4","0","1","2"],"모서리는 가운데 칸과 대각선으로만 닿고 변을 공유하지 않습니다."],
    ["네 친구가 차, 코코아, 주스, 물을 각각 다르게 고릅니다. 레미는 코코아, 이마니는 차와 물을 고르지 않고, 누르는 물을 고릅니다. 이마니는 무엇을 고르나요?",["차","코코아","주스","물"],"코코아와 물은 이미 선택되었고, 이마니는 차를 고르지 않습니다. 주스만 남습니다."],
    ["3×3 격자에서 로봇은 왼쪽 가운데 칸에서 오른쪽 가운데 칸으로 갑니다. 중앙은 막혀 있고 상하좌우로만 움직일 수 있습니다. 최소 몇 걸음인가요?",["2","3","5","4"],"위쪽이나 아래쪽 줄로 중앙을 돌아가면 네 걸음이 필요합니다."],
    ["'서로 반대되는 두 방향'에 해당하는 쌍은?",["북서와 남동","북과 동","남서와 북서","동과 북동"],"북서와 남동은 180도 차이입니다. 나머지 쌍은 반대 방향이 아닙니다."],
    ["네 카드에 2, 5, 8, 11이 적혀 있습니다. 합이 13이고 차이가 3인 두 카드는?",["2와 11","5와 8","2와 8","5와 11"],"2+11과 5+8은 모두 13이지만 차이가 3인 쌍은 5와 8뿐입니다."],
    ["배지는 서랍 A, B, C 중 하나에만 있습니다. 메모는 정확히 두 개가 참입니다. A: 'B에 있다', B: 'C에 없다', C: 'C에 있다'. 배지는 어디에 있나요?",["서랍 C","서랍 A","알 수 없음","서랍 B"],"B에 있으면 A와 B 메모가 참입니다. A나 C에 있으면 참인 메모는 하나뿐입니다."],
    ["조명 A, B, C는 모두 꺼져 있습니다. X는 A와 B, Y는 B와 C의 상태를 바꿉니다. X, Y, X 순서로 누르면 어느 조명이 켜지나요?",["A와 B","A와 C","B와 C","세 개 모두"],"X를 두 번 누른 효과는 상쇄됩니다. Y의 효과만 남아 B와 C가 켜집니다."],
    ["4×4 격자 종이를 왼쪽 반에서 오른쪽으로, 위쪽 반에서 아래쪽으로 접습니다. 회전하지 않고 오른쪽 아래 모서리에 모든 겹을 관통하는 구멍을 냅니다. 펼치면 어디에 구멍이 있나요?",["가운데 네 칸만","네 모서리 모두","맨 아래 줄 전체","대각선 모서리 두 개"],"두 접은 선을 기준으로 오른쪽 아래 모서리가 좌우와 상하로 반사되어 네 모서리에 구멍이 생깁니다."],
    ["파랑, 주황, 은색, 초록, 보라의 소포 다섯 개가 줄지어 있습니다. 주황은 가운데, 은색은 바로 왼쪽, 초록은 맨 오른쪽, 보라는 양 끝이 아닙니다. 은색 왼쪽은?",["보라","주황","초록","파랑"],"왼쪽부터 파랑, 은색, 주황, 보라, 초록입니다. 은색 왼쪽은 파랑입니다."],
    ["3×3 격자에서 각 행과 열에 색칠된 칸이 정확히 하나씩 있습니다. 위쪽 행은 가운데, 아래쪽 행은 오른쪽이 아닙니다. 가운데 행의 색칠된 칸은 어디인가요?",["오른쪽","왼쪽","가운데","알 수 없음"],"위쪽 행이 가운데 열을 차지하고 아래쪽은 왼쪽 열을 차지합니다. 가운데 행은 오른쪽입니다."],
    ["1, 2, 3, 4 중 서로 다른 숫자 세 개로 된 암호가 있습니다. 첫 숫자는 마지막의 두 배이며 가운데 숫자는 마지막보다 1 큽니다. 어떤 암호인가요?",["231","321","432","421"],"마지막이 1이면 앞의 두 숫자가 2로 같아집니다. 마지막이 2이면 432입니다."]
  ],
  "zh-TW": [
    ["路牌上有六個箭頭：↑ ↑ → ↑ ↑ →。依照相同的三個箭頭循環排列，下一個是什麼？",["↑","→","↓","←"],"每組都是 ↑ ↑ →，下一組從 ↑ 開始。"],
    ["卡片依序為 ★1、●2、★3、●4、★5。只保留同時有星星且數字為偶數的卡片。還剩幾張？",["3","0","2","1"],"星星卡片的數字是1、3、5，都是奇數，沒有任何卡片符合兩項條件。"],
    ["你面朝東方。鏡子把 TOP 的字母排列左右反轉。反轉後最右邊是哪個字母？",["P","O","T","沒有字母"],"字母順序反轉為 P、O、T，你面朝的方向不影響排列。"],
    ["展品標示寫著「不要數紅色圓形」。有4個紅色圓形、2個藍色圓形和3個紅色正方形。應該數幾個圖形？",["2","3","4","5"],"只排除紅色圓形，2個藍色圓形與3個紅色正方形共5個。"],
    ["四塊方格組成正方形：上排 A B，下排 C D。整體順時針旋轉90度後，右上角是哪一塊？",["A","B","C","D"],"旋轉後上排為 C A，下排為 D B，所以右上角是 A。"],
    ["3×3的方格中，只有四個角落和中央有塗色。與中央共用一條邊的塗色方格有幾個？",["4","0","1","2"],"四個角落只在對角方向與中央相接，並不共用邊。"],
    ["四位朋友各選不同飲料：茶、可可、果汁、水。雷米選可可，伊瑪妮不選茶也不選水，努爾選水。伊瑪妮選哪一種？",["茶","可可","果汁","水"],"可可與水已被選走，伊瑪妮又不選茶，因此只剩果汁。"],
    ["機器人在3×3方格的左側中央，要到右側中央，但是正中央無法通行。只能上下左右移動，最少需要幾步？",["2","3","5","4"],"從上排或下排繞過中央，需要4步。"],
    ["哪一組符合「兩個方向完全相反」的規則？",["西北與東南","北與東","西南與西北","東與東北"],"西北與東南相差180度，其他組合都不是完全相反方向。"],
    ["四張卡片分別寫著2、5、8、11。恰好選兩張，使兩數相加等於13，且相差3。選哪兩張？",["2與11","5與8","2與8","5與11"],"2＋11與5＋8都等於13，但只有5與8相差3。"],
    ["展覽徽章只藏在A、B、C三個抽屜其中之一。三張紙條恰好兩句為真：A說「在B」，B說「不在C」，C說「在C」。徽章在哪？",["C抽屜","A抽屜","無法判斷","B抽屜"],"若在B，A和B的紙條為真；若在A或C，都只有一句為真。"],
    ["三盞展示燈A、B、C起初全滅。X切換A與B的狀態，Y切換B與C。依序按X、Y、X，哪些燈會亮？",["A與B","A與C","B與C","三盞都亮"],"X按兩次的效果互相抵消，剩下Y的效果，所以B與C亮起。"],
    ["將4×4方格紙的左半部向右折，再將上半部向下折，不旋轉。從右下角穿透所有紙層打孔。展開後哪些方格有孔？",["只有中央四格","四個角落","最下面整排","兩個對角"],"兩條摺線讓右下角左右、上下對稱，四個角落都會有孔。"],
    ["藍、橘、銀、綠、紫五個包裹排成一列。橘色居中，銀色緊鄰橘色左邊，綠色在最右端，紫色不在兩端。銀色左邊是什麼顏色？",["紫色","橘色","綠色","藍色"],"由左至右是藍、銀、橘、紫、綠，所以銀色左邊是藍色。"],
    ["3×3方格中，每一橫列和直行恰有一格塗色。上排塗色格在中間，下排塗色格不在右邊。中排塗色格在哪？",["右邊","左邊","中間","無法判斷"],"上排占中間直行，下排只能占左邊，因此中排只能在右邊。"],
    ["密碼由1、2、3、4中的三個不同數字組成。第一個是最後一個的兩倍，中間數字比最後一個大1。哪組密碼符合？",["231","321","432","421"],"末位若是1，第一個和中間都是2，不符合不能重複的條件。末位是2時得到432。"]
  ],
  "id": [
    ["Sebuah papan menampilkan enam panah: ↑ ↑ → ↑ ↑ →. Pola tiga panah yang sama terus berulang. Panah berikutnya apa?",["↑","→","↓","←"],"Pola yang berulang adalah ↑ ↑ →. Kelompok berikutnya dimulai dengan ↑."],
    ["Ada lima kartu: ★1, ●2, ★3, ●4, ★5. Sisakan hanya kartu yang memiliki bintang DAN angka genap. Berapa kartu yang tersisa?",["3","0","2","1"],"Angka pada kartu berbintang adalah 1, 3, dan 5, semuanya ganjil. Tidak ada yang tersisa."],
    ["Kamu menghadap ke timur. Sebuah cermin membalik urutan huruf TOP dari kiri ke kanan. Huruf apa yang berada paling kanan?",["P","O","T","Tidak ada"],"Urutan terbalik adalah P, O, T. Arah hadapmu tidak memengaruhi urutan itu."],
    ["Papan bertuliskan 'Jangan hitung lingkaran merah'. Ada 4 lingkaran merah, 2 lingkaran biru, dan 3 persegi merah. Berapa bentuk yang perlu dihitung?",["2","3","4","5"],"Hanya lingkaran merah yang tidak dihitung. Jadi 2 + 3 = 5."],
    ["Empat ubin membentuk persegi: baris atas A B, bawah C D. Putar seluruh persegi 90 derajat searah jarum jam. Ubin mana berada di kanan atas?",["A","B","C","D"],"Setelah diputar, baris atas menjadi C A dan bawah D B. Kanan atas adalah A."],
    ["Pada kotak 3×3, hanya empat sudut dan bagian tengah yang diwarnai. Berapa kotak berwarna yang berbagi sisi dengan kotak tengah?",["4","0","1","2"],"Kotak sudut hanya bersentuhan secara diagonal dengan tengah, bukan melalui sisi."],
    ["Empat teman memilih minuman berbeda: teh, kakao, jus, dan air putih. Remy memilih kakao. Imani tidak memilih teh atau air putih. Noor memilih air putih. Apa pilihan Imani?",["Teh","Kakao","Jus","Air putih"],"Kakao dan air putih sudah dipilih; Imani juga tidak memilih teh. Tinggal jus."],
    ["Robot bergerak dari kotak kiri tengah ke kanan tengah pada kotak 3×3. Kotak pusat terhalang. Robot hanya bisa bergerak ke atas, bawah, kiri, atau kanan. Berapa langkah paling sedikit?",["2","3","5","4"],"Mengelilingi pusat melalui baris atas atau bawah memerlukan empat langkah."],
    ["Pasangan manakah yang mengikuti aturan 'dua arah yang berlawanan'?",["Barat laut dan tenggara","Utara dan timur","Barat daya dan barat laut","Timur dan timur laut"],"Barat laut dan tenggara berbeda 180 derajat. Pasangan lainnya tidak."],
    ["Empat kartu bertuliskan 2, 5, 8, dan 11. Pilih tepat dua kartu dengan jumlah 13 dan selisih 3. Pasangan mana?",["2 dan 11","5 dan 8","2 dan 8","5 dan 11"],"2 + 11 dan 5 + 8 sama-sama berjumlah 13, tetapi hanya 5 dan 8 berselisih 3."],
    ["Sebuah lencana tersembunyi tepat di satu laci A, B, atau C. Tepat dua catatan benar: A berkata 'Di B'; B berkata 'Bukan di C'; C berkata 'Di C'. Di mana lencana itu?",["Laci C","Laci A","Tidak dapat ditentukan","Laci B"],"Jika di B, catatan A dan B benar. Jika di A atau C, hanya satu catatan benar."],
    ["Tiga lampu A, B, dan C awalnya mati. X membalik keadaan A dan B; Y membalik B dan C. Tekan X, Y, X. Lampu mana yang menyala?",["A dan B","A dan C","B dan C","Ketiganya"],"Dua tekanan X saling meniadakan. Efek Y tersisa: B dan C menyala."],
    ["Lipat kertas berkotak 4×4 dari bagian kiri ke kanan, lalu bagian atas ke bawah, tanpa memutar. Lubangi semua lapisan di kotak sudut kanan bawah. Saat dibuka, di mana lubangnya?",["Hanya empat kotak tengah","Keempat sudut","Seluruh baris bawah","Dua sudut diagonal"],"Kedua lipatan mencerminkan sudut pada sumbu mendatar dan tegak, sehingga semua sudut berlubang."],
    ["Lima paket berderet: biru, jingga, perak, hijau, dan ungu. Jingga di tengah; perak tepat di kirinya; hijau di ujung kanan; ungu tidak di ujung. Warna apa di kiri perak?",["Ungu","Jingga","Hijau","Biru"],"Urutannya biru, perak, jingga, ungu, hijau. Biru ada di kiri perak."],
    ["Kotak 3×3 memiliki tepat satu kotak berwarna di setiap baris dan kolom. Baris atas berwarna di tengah; baris bawah tidak di kanan. Di mana kotak berwarna pada baris tengah?",["Kanan","Kiri","Tengah","Tidak dapat ditentukan"],"Kolom tengah terisi oleh baris atas, kolom kiri oleh baris bawah. Baris tengah harus di kanan."],
    ["Kode terdiri dari tiga angka berbeda yang dipilih dari 1, 2, 3, 4. Angka pertama dua kali angka terakhir; angka tengah satu lebih besar daripada angka terakhir. Kode mana yang cocok?",["231","321","432","421"],"Jika angka terakhir 1, dua angka pertama sama-sama 2. Jika terakhir 2, kodenya 432."]
  ]
};
// Second Look. Match each translation to the same bilingual public shard ID
// so changing language or entering via the ordinary catalog never repeats a card.
// Rows contain mechanism, tier, original choice index and public identity.
const SECOND_LOOK = [
 ["bead-order","easy",1,"public:2fe7526e1b41cef65d09"],
 ["courier-clocks","medium",0,"public:981ec1d756b037d9a5af"],
 ["anonymous-notes","medium",1,"public:d9d2c7cf4ea29da0bcbc"],
 ["invoice-repair","hard",0,"public:60aea12c7bb9ba24ce84"],
 ["cube-witness","hard",3,"public:41edd3a1679b9c8c9a03"],
 ["midnight-photos","easy",2,"public:fca9dfe70f034f07a1e7"],
 ["mask-ledger","medium",2,"public:1b22a61b8458abfd6beb"],
 ["double-smudge","medium",2,"public:426af2d686afebe486dc"],
 ["broken-loop","hard",2,"public:4e50b149bc21cb8e37ec"],
 ["vault-bell","hard",0,"public:427044768b6ca583df80"],
 ["gold-impression","easy",0,"public:93a7c079ead6c464c467"],
 ["star-moon-exchange","medium",1,"public:0a56555561d2d4e21960"],
 ["overlapping-dots","medium",0,"public:f0b467446de407ee10d2"],
 ["signal-log","hard",1,"public:f0253df70947c938a29d"],
 ["counterfeit-seal","hard",2,"public:aae7c53337d2a205cb1b"],
 ["skate-deposit","easy",3,"public:e181636b165b76df146c"],
 ["mirror-strip","medium",3,"public:6b017b254d3c5034a5f5"],
 ["replay-countdown","medium",3,"public:d17dece2d85c210a8ec1"],
 ["lost-film","hard",3,"public:e78de8f6d5fdc60dd5d4"],
 ["triple-doubling","hard",1,"public:20e407653d7f089d57a0"]
];
const SECOND_LOOK_CARDS = {
 "en":[
  ["Read each row of beads from both ends. Which is the only row that gives two different sequences?",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"Only ■●▲■● has different end beads. In the other rows, the first and last beads match, as do the second and fourth."],
  ["A courier visits a gallery one evening. The entrance clock is 4 minutes fast and shows 18:06 on arrival. The exit clock is 3 minutes slow and shows 18:11 on departure. How long was the courier inside?",["12 min","5 min","6 min","9 min"],"Subtract 4 minutes at the entrance to get 18:02. Add 3 at the exit to get 18:14. The visit lasted 12 minutes."],
  ["Four friends, A, B, C and D, exchanged anonymous notes. Each sent one and received one. No one wrote to themselves. A wrote to B, and C wrote to A. Who wrote to D?",["A","B","C","D"],"B and D still have to send their notes to C and D. D cannot write to D, so D writes to C and B writes to D."],
  ["The total on a bill is verified, but exactly one digit on the left is wrong. 34 × 17 + 89 = 565. What should the misprinted number read?",["17 → 14","34 → 24","17 → 37","89 → 79"],"The product alone is 578, so changing 89 cannot work. Subtract 89 to get 476. That is 34 × 14 or 28 × 17. Of these two fixes, only 17 → 14 changes a single digit."],
  ["A cube has one symbol per face: ● ▲ ■ ★ ◆ ○, each used once. Three photos show the faces meeting at three corners: ●▲■, ●▲★, ●★◆. Which symbol is opposite ○?",["▲","★","■","●"],"The photos show ● next to ▲, ■, ★ and ◆. A cube face has only four neighbours. That leaves ○ opposite ●."],
  ["Four photos taken within ten minutes around midnight have lost their dates. Their times are 00:02, 23:56, 23:59 and 00:00. Which photo was taken second?",["00:00","00:02","23:59","23:56"],"The dates change at midnight. The order is 23:56, 23:59, 00:00, then 00:02."],
  ["One stage mask is still out. Each letter logs one mask under its borrower’s ID. Loans: B D A C D A B. Returns: A B D A C B. Who still owes a mask?",["A","B","D","C"],"A and B each borrowed and returned two. C borrowed and returned one. D borrowed two but returned only one."],
  ["Two ink blots hide the same digit on a receipt. 4□7 + □68 = 1135. Which digit belongs in both squares?",["4","5","6","7"],"7 + 8 gives 15, so carry 1. The tens column must make 13. The missing digit is 6, and 467 + 668 = 1135."],
  ["Read left to right. A robot moves one square per arrow: ↑ → ↑ ↓ ← ↑. Reverse one arrow to return to the start on move 6 without revisiting any square sooner. Which step?",["1","4","3","6"],"Moves 3 and 4 undo each other, so one must change. The route ends two squares too high. Reversing step 3 fixes both problems and closes the loop."],
  ["A vault opened after 21:04 but before 21:09, exactly as a minute began. Its bell rang 4 to 6 minutes later, inclusive. A clock 2 minutes fast showed 21:11 when it rang. When did the vault open?",["21:05","21:04","21:06","21:07"],"The bell rang at 21:09, so the vault opened between 21:03 and 21:05 inclusive. Only 21:05 is strictly after 21:04."],
  ["Someone altered a poster. A single gold stamp mark crosses the edge of a red sticker onto the poster. Blue tape covers part of the mark. Nothing was moved. What was added second?",["Gold stamp","Red sticker","Blue tape","Impossible to tell"],"The red sticker was already there when the gold mark was stamped. The blue tape went over the mark."],
  ["Box A holds only 26 star cards. Box B holds only 17 moon cards. Move 8 cards from A to B, then move any 5 of the 25 cards in B to A. How many more stars are in B than moons in A?",["0","3","5","8"],"A lost 3 cards overall. For every moon now in A, one extra star must be in B. That leaves a difference of 3."],
  ["In ●●●○●○○○○, how many adjacent pairs match? Count overlaps. For example, ●●● has two pairs.",["5","3","4","7"],"The first three solid dots make 2 pairs. The last four hollow dots make 3. No other neighbours match, so there are 5 pairs."],
  ["One signal takes 4 seconds to reach A, 9 to reach B and 6 to reach C. They log its arrival at 21:00:02, 21:00:08 and 21:00:04 respectively. Exactly one clock is wrong. What time should that clock have shown?",["20:59:58","21:00:07","21:00:09","21:00:03"],"Subtract the delays. A and C agree the signal left at 20:59:58. B should show 9 seconds later, at 21:00:07."],
  ["Of four seals A–D, three weigh the same. One fake is heavier or lighter. A+B outweighs C+D. A+C is lighter than B+D. A+D outweighs B+C. Which seal is fake, and how does it differ?",["A is heavier","B is heavier","C is lighter","D is lighter"],"The heavier pairs are AB, BD and AD. No seal is in all three, so a heavy fake is impossible. Only C is always on the lighter side."],
  ["At the rink you pay 24 credits for skates, including an 8-credit deposit. On return you get only 6 credits back. With no other payments, what did skating cost you in credits?",["16","22","26","18"],"You paid 24 and got 6 back. The 8-credit deposit was already part of the 24, so the net cost is 18."],
  ["The sign reads ← ↑ → →. Flip the whole image left to right, as in a mirror. What do you see?",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"Reverse the order to get → → ↑ ←. Then swap left and right arrows. The up arrow still points up, giving ← ← ↑ →."],
  ["An uncut video shows a countdown in real seconds. A door opens with 48 seconds left and closes with 12 left. You watch at 1.5× speed. How long does the door stay open on your screen?",["18 s","36 s","54 s","24 s"],"The door was open for 48 − 12 = 36 seconds. At 1.5× speed, you see it open for 36 ÷ 1.5 = 24 seconds."],
  ["A lost film strip had six frames, A to F, each used once. Three photos show consecutive frames: DAF, BEF, EBC. Each photo may read backwards. Which two frames were in the middle?",["A and F","B and E","A and D","E and F"],"Join DAF to FEB, the reverse of BEF, at F. EBC completes DAFEBC. Reversing the entire strip still leaves F and E in the middle."],
  ["A gives B enough cards to double B’s pile. Then B does the same for C, then C for A. Each gift comes from the giver’s pile. All three end with 24 cards each. How many did A start with?",["30","33","36","42"],"Work backwards. Before C’s gift, A had 12 and C had 36. B had just given C 18, so B had 42 before that. A gave B half of 42 and kept 12, so A started with 33."]
 ],
 "zh-CN":[
  ["从左往右和从右往左各读一遍。哪串珠子的图案顺序会变？",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"只有 ■●▲■● 两端不同。其余三串首尾相同，第二颗和第四颗也相同。"],
  ["傍晚，快递员进画廊时，快了4分钟的入口时钟显示 18:06。当天离开时，慢了3分钟的出口时钟显示 18:11。快递员在里面待了多久？",["12分钟","5分钟","6分钟","9分钟"],"入口时间减4分钟是 18:02，出口时间加3分钟是 18:14，实际停留了12分钟。"],
  ["A、B、C、D 四人互递匿名纸条，每人各写一张、收到一张，不能写给自己。查出 A 写给了 B，C 写给了 A。D 收到的纸条是谁写的？",["A","B","C","D"],"剩下的写信人是 B 和 D，收信人是 C 和 D。D 不能写给自己，只能写给 C，所以给 D 的是 B。"],
  ["账单总额已核实，但等号左边恰好印错了一位数字。34 × 17 + 89 = 565。印错的那个数应改成多少？",["17 → 14","34 → 24","17 → 37","89 → 79"],"原乘积578已超过总额，改89无用。565减89得476，可写成34 × 14或28 × 17。只有把17改成14才只动一位。"],
  ["立方体的六个面分别标着 ● ▲ ■ ★ ◆ ○。三张照片拍到三个顶点，各顶点相接的三个面分别是 ●▲■、●▲★、●★◆。○ 的对面是什么？",["▲","★","■","●"],"从三张照片可知，● 与 ▲、■、★、◆ 都相邻。每个面只有四个邻面，所以剩下的 ○ 就在 ● 的对面。"],
  ["午夜前后十分钟内拍了四张照片，日期都被抹去了，只剩 00:02、23:56、23:59、00:00。第二张拍摄于几点？",["00:00","00:02","23:59","23:56"],"跨过午夜就换了日期。拍摄顺序为 23:56、23:59、00:00、00:02。"],
  ["剧团少了一副面具。每个字母代表一副面具的借用人编号。借出记录为 B D A C D A B，归还记录为 A B D A C B。谁还欠一副？",["A","B","D","C"],"A 和 B 各借两副、还两副，C 借一还一。只有 D 借了两副却只还了一副。"],
  ["小票上两处墨迹遮住了同一个数字。4□7 + □68 = 1135。两个方框里都该填几？",["4","5","6","7"],"个位7加8得15，向十位进1。十位相加要得13，缺的数字是6。验算为467 + 668 = 1135。"],
  ["机器人按从左到右的箭头每步走一格：↑ → ↑ ↓ ← ↑。把第几步的箭头反向，才能在第6步回到起点，且此前不重复经过任何格子？",["1","4","3","6"],"第3、4步原路往返，必须改其中一步。原路线终点偏上两格，把第3步改成向下就能绕一圈回到起点。"],
  ["金库开门的时间晚于 21:04、早于 21:09，且秒数恰好为零。开门4到6分钟后铃响，包含两个端点。铃响时，一座快了2分钟的钟显示 21:11。金库几点开的门？",["21:05","21:04","21:06","21:07"],"铃响的实际时间是 21:09，往前推4到6分钟，开门时间在 21:03 至 21:05 之间。只有 21:05 晚于 21:04。"],
  ["海报被人动过。一枚只盖了一次的金色印迹横跨红贴纸边缘和海报，蓝胶带又盖住了部分印迹。三者都没挪动过。第二步做了什么？",["盖金章","贴红贴纸","贴蓝胶带","无法判断"],"金色印迹在红贴纸上面、蓝胶带下面，所以先贴红贴纸，再盖章，最后贴胶带。"],
  ["甲盒原本只有26张星星卡，乙盒只有17张月亮卡。从甲移8张到乙，再从乙盒的全部25张卡中任选5张移到甲盒。乙盒的星星卡比甲盒的月亮卡多几张？",["0","3","5","8"],"甲盒总共少了3张。每回来一张月亮卡，就多一张星星卡留在乙盒，两者始终相差3张。"],
  ["●●●○●○○○○ 中有几对相邻且相同的圆点？允许重叠，例如 ●●● 算两对。",["5","3","4","7"],"开头三个实心圆有两对，末尾四个空心圆有三对。中间没有相同的相邻圆点，一共五对。"],
  ["同一信号传到 A、B、C 三站分别要4秒、9秒、6秒。三站记录的接收时间依次为 21:00:02、21:00:08、21:00:04。只有一站的钟不准。那座钟当时应该显示几点？",["20:59:58","21:00:07","21:00:09","21:00:03"],"减去传输时间，A 和 C 都推得信号在 20:59:58 发出。B 应在9秒后的 21:00:07 收到。"],
  ["A、B、C、D 四枚印章中，三枚真品等重，一枚赝品偏重或偏轻。A+B 比 C+D 重，A+C 比 B+D 轻，A+D 比 B+C 重。哪枚是赝品，重量有何不同？",["A 偏重","B 偏重","C 偏轻","D 偏轻"],"较重的三组是 AB、BD、AD，没有一枚章三次都在重的一侧，排除赝品偏重。只有 C 三次都在轻的一侧。"],
  ["租冰鞋时你付了24点，里面含8点押金。还鞋时只退回6点，没有其他收支。这次滑冰实际花了多少点？",["16","22","26","18"],"押金已算在24点里。扣掉退回的6点，实际花了18点。"],
  ["路牌上写着 ← ↑ → →。把整张图左右镜像翻转，结果是什么？",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"先倒排成 → → ↑ ←，再将左右箭头换向。向上的不变，得到 ← ← ↑ →。"],
  ["一段未剪辑的录像里，倒计时按实际秒数走。还剩48秒时门打开，还剩12秒时门关上。你用1.5倍速回放，屏幕上的门一共开了多久？",["18秒","36秒","54秒","24秒"],"门实际开了 48 − 12 = 36 秒。用1.5倍速回放，画面中持续了 36 ÷ 1.5 = 24 秒。"],
  ["遗失的胶片有 A 到 F 六帧，各出现一次。三张照片分别拍到连续的三帧 DAF、BEF、EBC。每张照片都可能是反着看的。正中间是哪两帧？",["A 和 F","B 和 E","A 和 D","E 和 F"],"将 BEF 倒读为 FEB，在 F 处与 DAF 相接，再接上 EBC，得到 DAFEBC。整条倒过来，中间仍是 F 和 E。"],
  ["甲拿自己的卡片给乙，让乙的卡片翻倍。接着乙同样给丙，最后丙同样给甲，每次都让收卡人的卡片翻倍。最后三人各有24张。甲起初有几张？",["30","33","36","42"],"倒推最后一步，甲有12张，丙有36张。丙刚收到乙的18张，所以乙之前有42张。甲给乙21张后剩12张，故起初有33张。"]
 ],
 "zh-TW":[
  ["從左往右和從右往左各看一次。哪串珠子的圖案順序會改變？",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"只有 ■●▲■● 的兩端不同。其餘三串首尾相同，第二顆和第四顆也相同。"],
  ["傍晚，快遞員走進畫廊時，入口的鐘快了4分鐘，顯示 18:06。當晚離開時，出口的鐘慢了3分鐘，顯示 18:11。快遞員在裡面待了多久？",["12分鐘","5分鐘","6分鐘","9分鐘"],"入口時間減4分鐘是 18:02，出口時間加3分鐘是 18:14，實際停留了12分鐘。"],
  ["A、B、C、D 四人互傳匿名紙條，每人各寫一張、收到一張，不能寫給自己。已知 A 寫給 B，C 寫給 A。D 收到的紙條是誰寫的？",["A","B","C","D"],"剩下 B 和 D 寫的紙條要交給 C 和 D。D 不能寫給自己，只能寫給 C，因此是 B 寫給 D。"],
  ["帳單總額已核實，但等號左邊恰好印錯了一位數字。34 × 17 + 89 = 565。印錯的那個數應改成多少？",["17 → 14","34 → 24","17 → 37","89 → 79"],"原乘積578已超過總額，改89沒有用。565減89得476，可寫成34 × 14或28 × 17。只有把17改成14才只動一位。"],
  ["正方體的六個面分別標有 ● ▲ ■ ★ ◆ ○。三張照片拍到三個頂點，相接的面分別為 ●▲■、●▲★、●★◆。○ 的對面是哪個符號？",["▲","★","■","●"],"從三張照片可知，● 和 ▲、■、★、◆ 都相鄰。每個面只有四個相鄰面，所以剩下的 ○ 就在 ● 的對面。"],
  ["午夜前後十分鐘內拍了四張照片，日期都不見了，只留下 00:02、23:56、23:59、00:00。第二張是幾點拍的？",["00:00","00:02","23:59","23:56"],"午夜一到就換日。拍攝順序是 23:56、23:59、00:00、00:02。"],
  ["劇團少了一副面具。每個字母代表一副面具的借用人代號。借出紀錄為 B D A C D A B，歸還紀錄為 A B D A C B。誰還有一副沒還？",["A","B","D","C"],"A 和 B 各借兩副、還兩副，C 借一還一。只有 D 借了兩副卻只還了一副。"],
  ["收據上兩處墨漬遮住了同一個數字。4□7 + □68 = 1135。兩個方框裡都該填幾？",["4","5","6","7"],"個位7加8得15，向十位進1。十位相加要得13，缺的數字是6。驗算為467 + 668 = 1135。"],
  ["機器人從左到右照著箭頭每步走一格：↑ → ↑ ↓ ← ↑。把第幾步的箭頭反向，才能在第6步回到起點，且之前不重複走過任何一格？",["1","4","3","6"],"第3、4步原路折返，必須改其中一步。原路線的終點偏上兩格，將第3步改成往下就能繞一圈回到起點。"],
  ["金庫開門時已經過了 21:04，還沒到 21:09，秒數正好是零。開門4至6分鐘後響鈴，含4分鐘和6分鐘。鈴響時，一座快了2分鐘的鐘顯示 21:11。金庫幾點開門？",["21:05","21:04","21:06","21:07"],"鈴響的實際時間是 21:09，往前推4至6分鐘，開門時間介於 21:03 和 21:05。只有 21:05 晚於 21:04。"],
  ["海報被動了手腳。金色印章只蓋了一次，印痕橫跨紅貼紙邊緣和海報，藍膠帶蓋住了部分印痕。三者都沒移動過。第二步做了什麼？",["蓋金色印章","貼紅貼紙","貼藍膠帶","無法判斷"],"金色印痕在紅貼紙上面、藍膠帶下面。先貼紅貼紙，再蓋章，最後貼膠帶。"],
  ["甲盒原本只有26張星星卡，乙盒只有17張月亮卡。從甲移8張到乙，再從乙盒的全部25張卡中任選5張移到甲盒。乙盒的星星卡比甲盒的月亮卡多幾張？",["0","3","5","8"],"甲盒總共少了3張。每放回一張月亮卡，就多一張星星卡留在乙盒，兩者始終相差3張。"],
  ["●●●○●○○○○ 中有幾對相鄰且相同的圓點？可以重疊，例如 ●●● 算兩對。",["5","3","4","7"],"開頭三個實心圓有兩對，末尾四個空心圓有三對。中間沒有相同的相鄰圓點，一共五對。"],
  ["同一訊號傳到 A、B、C 三站分別需要4秒、9秒、6秒。三站記下的接收時間依序為 21:00:02、21:00:08、21:00:04。只有一站的時鐘不準。那座鐘當時應該顯示幾點？",["20:59:58","21:00:07","21:00:09","21:00:03"],"扣掉傳輸時間，A 和 C 都推得訊號在 20:59:58 發出。B 應在9秒後的 21:00:07 收到。"],
  ["A、B、C、D 四枚印章中，三枚真品等重，一枚贗品偏重或偏輕。A+B 比 C+D 重，A+C 比 B+D 輕，A+D 比 B+C 重。哪枚是贗品，重量有何不同？",["A 偏重","B 偏重","C 偏輕","D 偏輕"],"較重的三組是 AB、BD、AD。沒有一枚印章三次都在重的一側，因此贗品不可能偏重。只有 C 三次都在輕的一側。"],
  ["租冰鞋時你付了24點，其中含8點押金。還鞋時只退回6點，沒有其他收支。這次溜冰實際花了幾點？",["16","22","26","18"],"押金已含在24點裡。扣掉退回的6點，實際花了18點。"],
  ["路牌上是 ← ↑ → →。把整張圖左右鏡射翻轉，結果是哪一個？",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"先反過來排成 → → ↑ ←，再將左右箭頭換向。朝上的不變，得到 ← ← ↑ →。"],
  ["一段未剪接的影片裡，計時器按實際秒數倒數。剩48秒時門打開，剩12秒時門關上。你用1.5倍速播放，螢幕上的門開了多久？",["18秒","36秒","54秒","24秒"],"門實際開了 48 − 12 = 36 秒。用1.5倍速播放，畫面中持續了 36 ÷ 1.5 = 24 秒。"],
  ["遺失的底片有 A 到 F 六格，各出現一次。三張照片分別拍到連續三格 DAF、BEF、EBC。每張照片的順序都可能是反的。正中間是哪兩格？",["A 和 F","B 和 E","A 和 D","E 和 F"],"把 BEF 反過來讀成 FEB，在 F 處與 DAF 相接，再接上 EBC，得到 DAFEBC。整條反過來，中間仍是 F 和 E。"],
  ["甲拿自己的卡片給乙，讓乙的卡片變成兩倍。接著乙同樣給丙，最後丙同樣給甲，每次都讓收卡人的卡片變成兩倍。最後三人各有24張。甲起初有幾張？",["30","33","36","42"],"從最後一步往回推，甲有12張，丙有36張。丙剛收到乙的18張，所以乙之前有42張。甲給乙21張後剩12張，因此起初有33張。"]
 ],
 "ja":[
  ["ビーズの列を左右の端からそれぞれ読んでみよう。記号の並びが変わるのはどれ？",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"両端が違うのは ■●▲■● だけ。他の列は両端が同じで、2番目と4番目も同じです。"],
  ["ある夕方、配達員が画廊に入ったとき、4分進んでいる入口の時計は18:06を示していた。帰るとき、3分遅れている出口の時計は18:11だった。滞在時間は？",["12分","5分","6分","9分"],"入口では4分引いて18:02、出口では3分足して18:14。滞在時間は12分。"],
  ["A、B、C、Dの4人が匿名の手紙を交換した。全員が1通ずつ書き、1通ずつ受け取った。自分宛ては禁止。AはBに、CはAに書いた。Dに書いたのは誰？",["A","B","C","D"],"残る差出人はBとD、受取人はCとD。Dは自分に書けないのでCに書いた。したがってDに書いたのはB。"],
  ["請求書の合計は正しいが、等号の左側に1桁だけ誤植がある。34 × 17 + 89 = 565。誤植のある数を直すといくつになる？",["17 → 14","34 → 24","17 → 37","89 → 79"],"積だけで578なので89を直しても無理。565から89を引いた476は34 × 14でも28 × 17でもある。1桁で直せるのは17を14にする方だけ。"],
  ["立方体の6つの面に、● ▲ ■ ★ ◆ ○ の6種類の記号が重複なく1面に1つずつ描かれています。3枚の写真に写った頂点で接する3面の組は、●▲■、●▲★、●★◆ です。○ の反対側の記号は？",["▲","★","■","●"],"写真から ● は ▲、■、★、◆ と隣り合うとわかります。隣の面は4つだけなので、残った ○ は ● の反対側です。"],
  ["日付が消えた写真が4枚ある。どれも午前0時を挟む10分間に撮られ、時刻は00:02、23:56、23:59、00:00。2番目に撮った写真の時刻は？",["00:00","00:02","23:59","23:56"],"午前0時に日付が変わる。撮影順は23:56、23:59、00:00、00:02。"],
  ["劇団の仮面が1枚戻っていない。仮面1枚ごとに借りた人の記号を記録した。貸出は B D A C D A B、返却は A B D A C B。まだ1枚返していないのは誰？",["A","B","D","C"],"AとBは2枚ずつ、Cは1枚借りて全部返した。Dだけが2枚借りて1枚しか返していない。"],
  ["レシートの同じ数字が2か所、インクで隠れている。4□7 + □68 = 1135。両方の□に入る数字は？",["4","5","6","7"],"一の位は7と8で15。繰り上がりの1を足して十の位の合計が13になるので、入るのは6。確かに467 + 668 = 1135。"],
  ["ロボットは左から順に矢印1本につき1マス進みます。↑ → ↑ ↓ ← ↑ のうち1本を逆向きにし、途中で同じマスを通らず6歩目で出発点に戻すには、何歩目を変える？",["1","4","3","6"],"3歩目と4歩目で往復するので、どちらかを変えます。今の終点は出発点の2マス上。3歩目を下向きにすれば、重ならずに一周できます。"],
  ["金庫が開いたのは21:04を過ぎてから21:09になる前で、秒の表示がちょうど00の時だった。開いてから4分以上6分以内にベルが鳴った。その時、2分進んでいる時計は21:11を示した。金庫が開いたのは何時何分？",["21:05","21:04","21:06","21:07"],"ベルが鳴ったのは実際には21:09。4〜6分さかのぼると21:03〜21:05で、21:04を過ぎているのは21:05だけ。"],
  ["ポスターに細工があった。一度だけ押された金色のスタンプの跡は赤いシールとポスターにまたがり、一部を青いテープが覆っている。どれも位置は変わっていない。2番目の作業は？",["金色のスタンプを押す","赤いシールを貼る","青いテープを貼る","判断できない"],"赤いシールが先にあり、その上に金色のスタンプを押した。跡を覆う青いテープは最後だ。"],
  ["箱Aには星のカードだけが26枚、箱Bには月のカードだけが17枚ある。AからBに8枚移し、Bの25枚から好きな5枚をAに移す。Bの星はAの月より何枚多い？",["0","3","5","8"],"Aの枚数は差し引き3枚減った。月が1枚Aに戻るごとに、Bに残る星も1枚増えるので、差は常に3枚。"],
  ["●●●○●○○○○ の中で、隣り合う同じ記号のペアはいくつ？ 重なっても数えるので、●●● なら2組です。",["5","3","4","7"],"最初の黒丸3個で2組、最後の白丸4個で3組です。他に同じ記号が隣り合う場所はなく、合計5組です。"],
  ["同じ信号がAに届くまで4秒、Bには9秒、Cには6秒かかる。受信時刻の記録は順に21:00:02、21:00:08、21:00:04。時計がずれているのは1か所だけだ。その時計が受信時に示すべきだった時刻は？",["20:59:58","21:00:07","21:00:09","21:00:03"],"伝わる時間を引くと、AとCの送信時刻は20:59:58で一致する。Bの受信は9秒後の21:00:07。"],
  ["A〜Dの印章のうち本物3個は同じ重さで、偽物1個だけが重いか軽い。A+BはC+Dより重く、A+CはB+Dより軽く、A+DはB+Cより重い。偽物はどれで、重さはどう違う？",["Aが重い","Bが重い","Cが軽い","Dが軽い"],"重い側はAB、BD、AD。3回とも重い側にある印章はないので、偽物は軽い。3回とも軽い側にあるのはCだけだ。"],
  ["スケート靴を借りるのに、保証金8ポイントを含めて24ポイント支払った。靴を返すと6ポイントだけ戻った。ほかに支払いはない。実際に使ったのは何ポイント？",["16","22","26","18"],"保証金は最初の24ポイントに含まれる。戻った6を引くと、支出は18ポイント。"],
  ["標識の矢印は ← ↑ → →。画像全体を鏡に映したように左右反転するとどう見える？",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"並びを逆にすると → → ↑ ←。左右の矢印の向きも入れ替えます。上向きはそのままなので、← ← ↑ → になります。"],
  ["ノーカットの映像に、実際の秒数を刻むカウントダウンが映っている。残り48秒でドアが開き、残り12秒で閉じた。1.5倍速で再生すると、画面上でドアが開いているのは何秒間？",["18秒","36秒","54秒","24秒"],"実際に開いていたのは48 − 12 = 36秒間。1.5倍速では36 ÷ 1.5 = 24秒間になる。"],
  ["紛失したフィルムにはAからFの6コマが1回ずつ並んでいた。連続する3コマを写した写真が3枚あり、DAF、BEF、EBCと読める。各写真は逆向きかもしれない。中央の2コマは？",["AとF","BとE","AとD","EとF"],"BEFを逆にしたFEBをFでDAFにつなぐ。EBCも合わせるとDAFEBC。全体を逆にしても中央はFとEだ。"],
  ["Aが自分のカードをBに渡し、Bの枚数を2倍にする。次はBがCに、最後はCがAに同じように渡し、毎回受け取る人の枚数が2倍になる。最後は全員24枚ずつ。最初にAは何枚持っていた？",["30","33","36","42"],"逆算すると、最後に渡す前はAが12枚でCが36枚。BはCに18枚渡したので、その前は42枚。AはBに21枚渡して12枚残ったから、最初は33枚。"]
 ],
 "ko":[
  ["구슬을 왼쪽부터 읽고 다시 오른쪽부터 읽어 보세요. 기호의 순서가 달라지는 줄은 어느 것일까요?",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"■●▲■●만 양 끝이 다릅니다. 나머지 줄은 양 끝이 같고 두 번째와 네 번째 구슬도 같습니다."],
  ["어느 저녁 배달원이 갤러리에 들어설 때 4분 빠른 입구 시계는 18:06을 가리켰다. 나올 때 3분 느린 출구 시계는 18:11을 가리켰다. 배달원이 안에 머문 시간은?",["12분","5분","6분","9분"],"입구 시각에서 4분을 빼면 18:02, 출구 시각에 3분을 더하면 18:14이다. 머문 시간은 12분이다."],
  ["A, B, C, D가 익명으로 쪽지를 주고받았다. 각자 한 장씩 쓰고 한 장씩 받았으며, 자신에게 쓴 사람은 없다. A는 B에게, C는 A에게 썼다. D에게 쓴 사람은?",["A","B","C","D"],"B와 D가 쓴 쪽지가 C와 D에게 갔다. D는 자신에게 쓸 수 없으므로 C에게 썼고, B가 D에게 썼다."],
  ["청구서의 합계는 맞지만 등호 왼쪽에서 딱 한 자리만 잘못 인쇄됐어요. 34 × 17 + 89 = 565. 오타가 있는 수를 고치면 얼마일까요?",["17 → 14","34 → 24","17 → 37","89 → 79"],"곱이 이미 578이므로 89를 고쳐도 안 돼요. 565에서 89를 빼면 476이고, 이는 34 × 14 또는 28 × 17이에요. 한 자리만 고치려면 17을 14로 바꿔야 해요."],
  ["정육면체의 여섯 면에 ● ▲ ■ ★ ◆ ○를 한 면에 하나씩, 중복 없이 표시했습니다. 사진 세 장에서 각 꼭짓점에 모인 세 면의 기호는 각각 ●▲■, ●▲★, ●★◆입니다. ○의 맞은편에는 어떤 기호가 있을까요?",["▲","★","■","●"],"사진에서 ●는 ▲, ■, ★, ◆와 모두 이웃합니다. 한 면과 이웃한 면은 넷뿐이므로 남은 ○가 ●의 맞은편입니다."],
  ["자정을 전후한 10분 사이에 찍은 사진 네 장에서 날짜가 지워졌다. 남은 시각은 00:02, 23:56, 23:59, 00:00이다. 두 번째로 찍은 사진의 시각은?",["00:00","00:02","23:59","23:56"],"자정이 되면 날짜가 바뀐다. 촬영 순서는 23:56, 23:59, 00:00, 00:02이다."],
  ["극단의 가면 하나가 돌아오지 않았다. 가면 하나마다 빌린 사람의 기호를 적었다. 대여 기록은 B D A C D A B, 반납 기록은 A B D A C B다. 아직 하나를 반납하지 않은 사람은?",["A","B","D","C"],"A와 B는 두 개씩, C는 한 개를 빌려 모두 반납했다. D만 두 개를 빌리고 한 개만 반납했다."],
  ["영수증의 잉크 자국 두 곳이 똑같은 숫자를 가렸어요. 4□7 + □68 = 1135. 두 칸에 공통으로 들어갈 숫자는 무엇일까요?",["4","5","6","7"],"일의 자리에서 7과 8을 더하면 15라서 1을 올려요. 십의 자리 합이 13이 되려면 6이 필요해요. 확인하면 467 + 668 = 1135예요."],
  ["로봇이 왼쪽부터 화살표 순서대로 한 칸씩 움직입니다. ↑ → ↑ ↓ ← ↑ 중 하나를 반대로 바꿔, 중간에 같은 칸을 두 번 밟지 않고 6번째에 출발점으로 돌아가려면 몇 번째를 바꿔야 할까요?",["1","4","3","6"],"3번째와 4번째에 같은 길을 왕복하므로 둘 중 하나를 바꿔야 합니다. 원래 도착점이 두 칸 위이므로 3번째를 아래로 바꾸면 한 바퀴 돌아 출발점에 옵니다."],
  ["금고는 21:04가 지나고 21:09가 되기 전, 초 표시가 정확히 00일 때 열렸다. 열린 지 최소 4분, 최대 6분 뒤에 벨이 울렸다. 그때 2분 빠른 시계가 21:11을 가리켰다. 금고가 열린 시각은?",["21:05","21:04","21:06","21:07"],"벨은 실제로 21:09에 울렸다. 4~6분을 거슬러 올라가면 21:03부터 21:05까지다. 이 중 21:04보다 늦은 시각은 21:05뿐이다."],
  ["누군가 포스터를 바꿔 놓았다. 한 번 찍힌 금색 도장 자국이 빨간 스티커와 포스터에 걸쳐 있고, 파란 테이프가 자국 일부를 덮고 있다. 셋 다 옮긴 적이 없다. 두 번째로 한 일은?",["금색 도장 찍기","빨간 스티커 붙이기","파란 테이프 붙이기","알 수 없다"],"빨간 스티커를 먼저 붙인 뒤 그 위에 도장을 찍었다. 도장 자국을 덮은 파란 테이프는 마지막이다."],
  ["A 상자에는 별 카드 26장만, B 상자에는 달 카드 17장만 있어요. A에서 B로 8장을 옮기고 B의 카드 25장 중 아무거나 5장을 골라 A로 옮겨요. B에 있는 별 카드는 A에 있는 달 카드보다 몇 장 더 많을까요?",["0","3","5","8"],"A의 카드는 모두 3장 줄었어요. A로 옮긴 달 카드 한 장마다 B에 남는 별 카드도 한 장 더 늘어 차이는 늘 3장이에요."],
  ["●●●○●○○○○에서 서로 이웃한 같은 기호는 몇 쌍일까요? 겹쳐도 되므로 ●●●는 두 쌍입니다.",["5","3","4","7"],"처음 검은 원 세 개에서 두 쌍, 끝의 빈 원 네 개에서 세 쌍이 나옵니다. 나머지 이웃은 서로 달라서 모두 다섯 쌍입니다."],
  ["같은 신호가 A에 도달하려면 4초, B에는 9초, C에는 6초가 걸린다. 각 지점에 기록된 수신 시각은 순서대로 21:00:02, 21:00:08, 21:00:04이다. 시계 하나만 틀렸다면 그 시계가 가리켰어야 할 시각은?",["20:59:58","21:00:07","21:00:09","21:00:03"],"전달 시간을 빼면 A와 C에서 계산한 발신 시각은 20:59:58로 일치한다. B의 수신 시각은 9초 뒤인 21:00:07이다."],
  ["도장 A, B, C, D 중 진품 셋은 무게가 같고 가짜 하나만 더 무겁거나 가볍다. A+B는 C+D보다 무겁고, A+C는 B+D보다 가볍고, A+D는 B+C보다 무겁다. 가짜는 무엇이고 무게는 어떻게 다를까?",["A가 더 무겁다","B가 더 무겁다","C가 더 가볍다","D가 더 가볍다"],"무거운 쪽은 AB, BD, AD다. 세 번 다 무거운 쪽에 있는 도장이 없으므로 가짜가 더 가볍다. 세 번 다 가벼운 쪽에 있는 건 C뿐이다."],
  ["스케이트를 빌리면서 보증금 8포인트를 포함해 24포인트를 냈어요. 반납할 때 6포인트만 돌려받았고 다른 거래는 없었어요. 실제로 쓴 포인트는 몇 점일까요?",["16","22","26","18"],"보증금은 24포인트에 이미 포함돼 있어요. 돌려받은 6포인트를 빼면 18포인트를 썼어요."],
  ["표지판에 ← ↑ → →가 그려져 있습니다. 그림 전체를 거울에 비친 것처럼 좌우로 뒤집으면 어떻게 보일까요?",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"순서를 뒤집으면 → → ↑ ←입니다. 좌우 화살표의 방향도 바꾸고 위쪽 화살표는 그대로 두면 ← ← ↑ →가 됩니다."],
  ["편집하지 않은 영상에 실제 시간에 맞춰 초를 세는 타이머가 나온다. 48초가 남았을 때 문이 열리고 12초가 남았을 때 닫힌다. 1.5배속으로 재생하면 화면에서 문이 열려 있는 시간은?",["18초","36초","54초","24초"],"문이 실제로 열린 시간은 48 − 12 = 36초이다. 1.5배속으로 보면 36 ÷ 1.5 = 24초이다."],
  ["사라진 필름에는 A부터 F까지 여섯 컷이 한 번씩 나왔다. 연속 세 컷씩 찍은 사진 세 장에 DAF, BEF, EBC가 보인다. 각 사진의 순서는 반대일 수도 있다. 가운데 두 컷은?",["A와 F","B와 E","A와 D","E와 F"],"BEF를 거꾸로 읽은 FEB를 F에서 DAF와 잇는다. EBC를 합치면 DAFEBC가 된다. 전체를 뒤집어도 가운데는 F와 E다."],
  ["A가 자기 카드를 B에게 줘서 B의 카드 수를 두 배로 만들어요. 이어서 B가 C에게, 마지막으로 C가 A에게 같은 방식으로 줘요. 매번 받는 사람의 카드 수가 두 배가 돼요. 마지막에 셋 다 24장씩이라면 처음에 A는 몇 장이었을까요?",["30","33","36","42"],"거꾸로 보면 마지막 거래 전 A는 12장, C는 36장이었어요. B가 C에게 18장을 줬으니 그전 B는 42장이었어요. A는 B에게 21장을 주고 12장이 남았으니 처음엔 33장이었어요."]
 ],
 "es":[
  ["Lee cada fila de cuentas en ambos sentidos. ¿En cuál cambia el orden de los símbolos?",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"Solo ■●▲■● tiene extremos distintos. En las demás filas coinciden la primera y la última cuenta, y también la segunda y la cuarta."],
  ["Un repartidor visita una galería una tarde. Al entrar, el reloj de la entrada marca las 18:06 y va 4 minutos adelantado. Al salir, el de la salida marca las 18:11 y va 3 minutos atrasado. ¿Cuánto tiempo estuvo dentro?",["12 min","5 min","6 min","9 min"],"Al restar 4 minutos a la hora de entrada se obtiene 18:02. Al sumar 3 a la de salida se obtiene 18:14. Pasaron 12 minutos."],
  ["A, B, C y D se intercambiaron notas anónimas. Cada persona envió una y recibió otra. Nadie se escribió a sí mismo. A escribió a B y C a A. ¿Quién escribió a D?",["A","B","C","D"],"Quedan las notas de B y D para C y D. Como D no puede escribirse a sí mismo, D escribió a C y B a D."],
  ["El total de la factura está verificado, pero hay una sola cifra mal impresa a la izquierda del signo igual. 34 × 17 + 89 = 565. ¿Cuál debe ser el número corregido?",["17 → 14","34 → 24","17 → 37","89 → 79"],"El producto ya es 578, así que cambiar el 89 no sirve. Al restar 89 quedan 476, que son 34 × 14 o 28 × 17. De esas dos soluciones, solo 17 → 14 cambia una cifra."],
  ["Cada cara de un cubo lleva un símbolo distinto: ● ▲ ■ ★ ◆ ○. En tres fotos se ven las caras que coinciden en tres vértices: ●▲■, ●▲★ y ●★◆. ¿Qué símbolo queda frente a ○ en la cara opuesta?",["▲","★","■","●"],"Las fotos muestran que ● toca a ▲, ■, ★ y ◆. Cada cara solo tiene cuatro vecinas. La que queda, ○, tiene que estar en el lado opuesto a ●."],
  ["Cuatro fotos tomadas en un lapso de diez minutos en torno a la medianoche perdieron la fecha. Solo queda la hora de cada una, 00:02, 23:56, 23:59 y 00:00. ¿A qué hora se tomó la segunda?",["00:00","00:02","23:59","23:56"],"A medianoche cambia el día. Las fotos se tomaron a las 23:56, 23:59, 00:00 y 00:02, en ese orden."],
  ["Falta una máscara del teatro. Cada letra identifica a quien pidió prestada una máscara. Préstamos: B D A C D A B. Devoluciones: A B D A C B. ¿Quién debe aún una máscara?",["A","B","D","C"],"A y B se llevaron dos cada uno y devolvieron las dos. C devolvió la única que pidió. D pidió dos y solo devolvió una."],
  ["Dos manchas de tinta tapan la misma cifra en un recibo. 4□7 + □68 = 1135. ¿Qué cifra va en ambas casillas?",["4","5","6","7"],"Al sumar 7 y 8 obtienes 15 y te llevas 1. Las decenas deben sumar 13, así que falta el 6. Se cumple 467 + 668 = 1135."],
  ["Un robot avanza una casilla por flecha de izquierda a derecha: ↑ → ↑ ↓ ← ↑. Invierte una flecha para volver al inicio en el paso 6 sin repetir casillas antes. ¿Qué paso cambias?",["1","4","3","6"],"Los pasos 3 y 4 se anulan y obligan a pisar una casilla dos veces. Hay que cambiar uno. El recorrido acaba dos casillas más arriba, así que invertir el 3 cierra el circuito."],
  ["La cámara acorazada se abrió después de las 21:04 y antes de las 21:09, justo al empezar un minuto. El timbre sonó entre 4 y 6 minutos después, ambos extremos incluidos. En ese instante, un reloj adelantado 2 minutos marcaba las 21:11. ¿Cuándo se abrió la cámara?",["21:05","21:04","21:06","21:07"],"El timbre sonó a las 21:09. La apertura tuvo que ser entre las 21:03 y las 21:05, inclusive. Solo las 21:05 son posteriores a las 21:04."],
  ["Alguien alteró un cartel. Una única marca de sello dorada se extiende desde una pegatina roja hasta el cartel. Una cinta azul tapa parte de la marca. Nada se movió. ¿Qué se añadió en segundo lugar?",["El sello dorado","La pegatina roja","La cinta azul","No se sabe"],"La pegatina ya estaba puesta al estampar el sello. La cinta azul cubrió después la marca dorada."],
  ["La caja A solo contiene 26 cartas de estrellas y la B solo 17 de lunas. Pasas 8 cartas de A a B y luego eliges 5 de las 25 cartas de B y las pasas a A. ¿Cuántas estrellas más hay en B que lunas en A?",["0","3","5","8"],"A perdió 3 cartas en total. Por cada luna que llega a A, una estrella más se queda en B. La diferencia siempre es 3."],
  ["En ●●●○●○○○○, ¿cuántos pares de símbolos iguales hay en posiciones contiguas? Se pueden solapar. Por ejemplo, ●●● da dos pares.",["5","3","4","7"],"Los tres puntos rellenos del inicio forman 2 parejas y los cuatro huecos del final forman 3. No hay más coincidencias. En total son 5."],
  ["Una señal tarda 4 segundos en llegar a A, 9 a B y 6 a C. Los relojes registran su llegada a las 21:00:02, 21:00:08 y 21:00:04, respectivamente. Solo un reloj está mal. ¿Qué hora debería haber marcado ese reloj?",["20:59:58","21:00:07","21:00:09","21:00:03"],"Al restar los tiempos de transmisión, A y C coinciden en que la señal salió a las 20:59:58. B debía marcar 9 segundos más tarde, las 21:00:07."],
  ["De cuatro sellos A–D, tres pesan lo mismo. El sello falso pesa más o pesa menos que los tres auténticos. A+B pesa más que C+D. A+C pesa menos que B+D. A+D pesa más que B+C. ¿Qué sello es falso y en qué se diferencia?",["A pesa más","B pesa más","C pesa menos","D pesa menos"],"Los pares más pesados son AB, BD y AD. Ningún sello está en los tres, así que el falso no pesa más. Solo C está siempre en el lado más ligero."],
  ["Pagas 24 créditos por alquilar unos patines, con un depósito de 8 incluido. Al devolverlos solo recuperas 6 créditos. Sin otros pagos, ¿cuántos créditos te costó patinar?",["16","22","26","18"],"Los 8 de depósito ya estaban en los 24. Recibiste 6 de vuelta, así que gastaste 18 créditos."],
  ["Un cartel muestra ← ↑ → →. Invierte toda la imagen de izquierda a derecha, como en un espejo. ¿Qué aparece?",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"Al invertir el orden queda → → ↑ ←. Intercambia las flechas de izquierda y derecha. La que apunta hacia arriba no cambia. Queda ← ← ↑ →."],
  ["En un vídeo sin cortes, un cronómetro cuenta atrás en tiempo real. Una puerta se abre cuando quedan 48 segundos y se cierra cuando quedan 12. Reproduces el vídeo a velocidad 1,5×. ¿Cuánto tiempo ves la puerta abierta?",["18 s","36 s","54 s","24 s"],"La puerta estuvo abierta 48 − 12 = 36 segundos. A velocidad 1,5× la ves abierta durante 36 ÷ 1,5 = 24 segundos."],
  ["Una tira de película perdida tenía seis fotogramas, de A a F, sin repetir. Cada foto muestra tres fotogramas seguidos, en un sentido u otro: DAF, BEF y EBC. ¿Qué dos fotogramas ocupaban el centro?",["A y F","B y E","A y D","E y F"],"Lee BEF al revés para obtener FEB y únelo a DAF por la F. EBC completa DAFEBC. Incluso al invertir la tira, F y E siguen en el centro."],
  ["A le da cartas a B hasta duplicar la cantidad que tiene B. Luego B hace lo mismo con C y después C con A. Cada uno da cartas de su propio montón. Al final todos tienen 24 cartas. ¿Con cuántas empezó A?",["30","33","36","42"],"Ve hacia atrás. Antes del último reparto A tenía 12 y C tenía 36. B había dado 18 a C, así que antes tenía 42. A le dio 21 a B y se quedó con 12. Empezó con 33."]
 ],
 "pt-BR":[
  ["Leia cada fileira de contas nos dois sentidos. Em qual delas a sequência de símbolos muda?",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"Só ■●▲■● tem pontas diferentes. Nas outras fileiras, a primeira conta é igual à última e a segunda é igual à quarta."],
  ["Um entregador passa numa galeria no fim da tarde. Ao entrar, ele vê 18:06 no relógio da entrada, que está 4 minutos adiantado. Ao sair, vê 18:11 no da saída, que está 3 minutos atrasado. Quanto tempo ficou lá dentro?",["12 min","5 min","6 min","9 min"],"Tire 4 minutos do horário de entrada e some 3 ao de saída. Das 18:02 às 18:14 passaram 12 minutos."],
  ["A, B, C e D trocaram bilhetes anônimos. Cada pessoa enviou um bilhete e recebeu outro. Ninguém escreveu para si. A escreveu para B e C para A. Quem escreveu para D?",["A","B","C","D"],"Restam os bilhetes de B e D para C e D. Como D não pode escrever para si, D escreveu para C e B para D."],
  ["O total da conta foi conferido, mas exatamente um algarismo à esquerda do sinal de igual saiu errado. 34 × 17 + 89 = 565. Como fica o número corrigido?",["17 → 14","34 → 24","17 → 37","89 → 79"],"O produto já dá 578, então não adianta mudar o 89. Tirando 89 de 565, restam 476, que é 34 × 14 ou 28 × 17. Dessas duas soluções, só 17 → 14 altera um algarismo."],
  ["Cada face de um cubo tem um símbolo diferente: ● ▲ ■ ★ ◆ ○. Três fotos mostram as faces que se encontram em três vértices: ●▲■, ●▲★ e ●★◆. Qual símbolo está na face oposta a ○?",["▲","★","■","●"],"As fotos mostram que ● é vizinho de ▲, ■, ★ e ◆. Cada face só tem quatro vizinhas. A que sobra, ○, fica no lado oposto a ●."],
  ["Quatro fotos tiradas num intervalo de dez minutos perto da meia-noite perderam a data. Sobraram os horários 00:02, 23:56, 23:59 e 00:00. Em que horário foi tirada a segunda foto?",["00:00","00:02","23:59","23:56"],"À meia-noite começa o dia seguinte. A ordem é 23:56, 23:59, 00:00 e 00:02."],
  ["Falta uma máscara no teatro. Cada letra identifica quem pegou uma máscara emprestada. Retiradas: B D A C D A B. Devoluções: A B D A C B. Quem ainda precisa devolver uma?",["A","B","D","C"],"A e B pegaram duas máscaras cada e devolveram as duas. C pegou e devolveu uma. D pegou duas e só devolveu uma."],
  ["Duas manchas de tinta cobrem o mesmo algarismo num recibo. 4□7 + □68 = 1135. Qual algarismo entra nos dois quadrados?",["4","5","6","7"],"Nas unidades, 7 + 8 dá 15 e vai 1. As dezenas precisam somar 13, então falta o 6. Confira fazendo 467 + 668 = 1135."],
  ["Um robô anda uma casa por seta, da esquerda para a direita: ↑ → ↑ ↓ ← ↑. Inverta uma seta para voltar ao início no passo 6 sem repetir casas antes disso. Qual passo você muda?",["1","4","3","6"],"Os passos 3 e 4 fazem o robô voltar à mesma casa. É preciso mudar um deles. A rota termina duas casas acima do início. Inverter o passo 3 fecha o circuito."],
  ["Um cofre foi aberto depois das 21:04 e antes das 21:09, no início exato de um minuto. A campainha tocou de 4 a 6 minutos depois, inclusive. Na hora do toque, um relógio 2 minutos adiantado marcava 21:11. Quando o cofre foi aberto?",["21:05","21:04","21:06","21:07"],"A campainha tocou às 21:09. O cofre foi aberto entre 21:03 e 21:05, inclusive. Só 21:05 fica depois de 21:04."],
  ["Uma única marca de carimbo dourado atravessa a borda de um adesivo vermelho e se estende sobre o cartaz. Uma fita azul cobre parte da marca. Nada foi movido. O que veio em segundo lugar?",["O carimbo dourado","O adesivo vermelho","A fita azul","Não dá para saber"],"O adesivo já estava lá quando o cartaz foi carimbado. A fita azul foi colada por cima da marca."],
  ["A caixa A só tem 26 cartas de estrela e a B só tem 17 de lua. Passe 8 cartas de A para B e depois escolha 5 das 25 cartas de B para passar para A. Quantas cartas de estrela há a mais em B do que cartas de lua em A?",["0","3","5","8"],"A ficou com 3 cartas a menos. Para cada lua que vai para A, mais uma estrela fica em B. A diferença é sempre 3."],
  ["Em ●●●○●○○○○, quantos pares de pontos idênticos estão lado a lado? Um ponto pode entrar em dois pares. Por exemplo, ●●● vale dois pares.",["5","3","4","7"],"Os três pontos cheios do início formam 2 pares e os quatro vazados do fim formam 3. Não há outros vizinhos iguais. São 5 pares."],
  ["Um sinal leva 4 segundos para chegar a A, 9 a B e 6 a C. Os relógios registram a chegada às 21:00:02, 21:00:08 e 21:00:04, respectivamente. Só um relógio está errado. Que horário ele deveria ter marcado?",["20:59:58","21:00:07","21:00:09","21:00:03"],"Descontando o tempo de transmissão, A e C indicam que o sinal saiu às 20:59:58. B deveria marcar 9 segundos depois, às 21:00:07."],
  ["Dos quatro sinetes A–D, três têm o mesmo peso. O falso é mais pesado ou mais leve. A+B pesa mais que C+D. A+C pesa menos que B+D. A+D pesa mais que B+C. Qual é o falso e qual é a diferença?",["A é mais pesado","B é mais pesado","C é mais leve","D é mais leve"],"Os pares mais pesados são AB, BD e AD. Nenhum sinete aparece nos três, então o falso não é mais pesado. Só C está sempre no lado mais leve."],
  ["Você paga 24 créditos pelo aluguel dos patins, já incluindo uma caução de 8. Ao devolver os patins, recebe só 6 créditos de volta. Sem outros pagamentos, quantos créditos você gastou?",["16","22","26","18"],"Os 8 de caução já estavam nos 24. Com a devolução de 6, o gasto ficou em 18 créditos."],
  ["A placa mostra ← ↑ → →. Espelhe a imagem inteira da esquerda para a direita. O que aparece?",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"Inverta a ordem para obter → → ↑ ←. Troque as setas para a direita pelas da esquerda e vice-versa. A seta para cima não muda. Fica ← ← ↑ →."],
  ["Um vídeo sem cortes mostra uma contagem regressiva em tempo real. Uma porta se abre quando faltam 48 segundos e se fecha quando faltam 12. Você assiste em velocidade 1,5×. Por quanto tempo vê a porta aberta?",["18 s","36 s","54 s","24 s"],"A porta ficou aberta por 48 − 12 = 36 segundos. Na velocidade 1,5×, você vê a porta aberta por 36 ÷ 1,5 = 24 segundos."],
  ["Uma tira de filme perdida tinha seis quadros, de A a F, sem repetição. Três fotos mostram trechos de quadros consecutivos: DAF, BEF e EBC. Cada foto pode estar invertida. Quais eram os dois quadros centrais?",["A e F","B e E","A e D","E e F"],"Inverta BEF para obter FEB e junte com DAF pela letra F. Com EBC, a sequência fica DAFEBC. Mesmo ao contrário, F e E ficam no centro."],
  ["A dá cartas a B até dobrar a quantidade de B. Depois B faz o mesmo com C e, por fim, C com A. Cada um tira as cartas da própria pilha. No fim, cada um tem 24 cartas. Com quantas A começou?",["30","33","36","42"],"Volte uma jogada. A tinha 12 e C tinha 36. B tinha dado 18 a C, então antes tinha 42. A deu 21 a B e ficou com 12. Logo, começou com 33."]
 ],
 "fr":[
  ["Lis chaque rangée de perles dans les deux sens. Pour laquelle la suite de symboles change-t-elle ?",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"Seule la rangée ■●▲■● a des extrémités différentes. Ailleurs, la première perle est identique à la dernière, et la deuxième à la quatrième."],
  ["Un soir, un coursier entre dans une galerie. L’horloge de l’entrée avance de 4 minutes et indique 18 h 06. Quand il repart, celle de la sortie retarde de 3 minutes et indique 18 h 11. Combien de temps est-il resté ?",["12 min","5 min","6 min","9 min"],"On retire 4 minutes à l’entrée et on en ajoute 3 à la sortie. De 18 h 02 à 18 h 14, il s’est écoulé 12 minutes."],
  ["A, B, C et D ont échangé des billets anonymes. Chacun en a envoyé un et reçu un. Personne ne s’est écrit à soi-même. A a écrit à B et C à A. Qui a écrit à D ?",["A","B","C","D"],"Il reste les billets de B et D, destinés à C et D. Comme D ne peut pas s’écrire, D a écrit à C et B à D."],
  ["Le total de la facture est exact, mais un seul chiffre est faux à gauche du signe égal. 34 × 17 + 89 = 565. Quelle est la valeur du nombre après correction ?",["17 → 14","34 → 24","17 → 37","89 → 79"],"Le produit vaut déjà 578, donc modifier 89 ne suffit pas. En retirant 89 de 565, on obtient 476, soit 34 × 14 ou 28 × 17. De ces deux solutions, seule la correction 17 → 14 ne modifie qu’un chiffre."],
  ["Chaque face d’un cube porte un symbole différent : ● ▲ ■ ★ ◆ ○. Trois photos montrent les faces qui se rejoignent à trois sommets : ●▲■, ●▲★ et ●★◆. Quel symbole est à l’opposé de ○ ?",["▲","★","■","●"],"Les photos montrent que ● touche ▲, ■, ★ et ◆. Une face n’a que quatre voisines. La dernière face, ○, se trouve donc à l’opposé de ●."],
  ["Quatre photos ont été prises en dix minutes autour de minuit. La date a disparu. Il reste les heures 00:02, 23:56, 23:59 et 00:00. À quelle heure la deuxième photo a-t-elle été prise ?",["00:00","00:02","23:59","23:56"],"On change de jour à minuit. Dans l’ordre, les heures sont 23:56, 23:59, 00:00 et 00:02."],
  ["Il manque un masque au théâtre. Chaque lettre identifie la personne qui a emprunté un masque. Emprunts : B D A C D A B. Retours : A B D A C B. Qui doit encore rendre un masque ?",["A","B","D","C"],"A et B ont rendu leurs deux masques et C a rendu son seul masque. D en a emprunté deux et n’en a rendu qu’un."],
  ["Deux taches d’encre cachent le même chiffre sur un reçu. 4□7 + □68 = 1135. Quel chiffre va dans les deux cases ?",["4","5","6","7"],"Les unités donnent 15, on retient donc 1. Pour arriver à 13 dans les dizaines, il manque le 6. On a bien 467 + 668 = 1135."],
  ["Un robot avance d’une case par flèche, de gauche à droite : ↑ → ↑ ↓ ← ↑. Inverse une flèche pour revenir au départ au pas 6 sans repasser sur une case avant cela. Quel pas faut-il changer ?",["1","4","3","6"],"Les pas 3 et 4 font un aller-retour. Il faut en changer un. Le trajet finit deux cases trop haut. Inverser le pas 3 ferme la boucle sans repasser sur une case en chemin."],
  ["Un coffre s’est ouvert après 21 h 04 et avant 21 h 09, à la seconde zéro d’une minute. La sonnerie a retenti au moins 4 et au plus 6 minutes après. À cet instant, une horloge en avance de 2 minutes indiquait 21 h 11. À quelle heure le coffre s’est-il ouvert ?",["21:05","21:04","21:06","21:07"],"La sonnerie a retenti à 21 h 09. Le coffre s’est donc ouvert entre 21 h 03 et 21 h 05 inclus. Seul 21 h 05 est après 21 h 04."],
  ["Quelqu’un a modifié une affiche. Une unique empreinte dorée est à cheval sur un autocollant rouge et l’affiche. Du ruban adhésif bleu en recouvre une partie. Rien n’a bougé. Quel élément a été ajouté en deuxième ?",["L’empreinte dorée","L’autocollant rouge","Le ruban bleu","Impossible à dire"],"L’autocollant était déjà là au moment de tamponner l’affiche. Le ruban bleu a ensuite recouvert l’empreinte."],
  ["La boîte A ne contient que 26 cartes étoile et la boîte B que 17 cartes lune. Passe 8 cartes de A à B, puis choisis 5 des 25 cartes de B et mets-les dans A. Combien y a-t-il d’étoiles de plus dans B que de lunes dans A ?",["0","3","5","8"],"A a perdu 3 cartes au total. Chaque lune qui rejoint A laisse une étoile de plus dans B. L’écart reste donc de 3."],
  ["Dans ●●●○●○○○○, combien de fois deux symboles identiques se suivent-ils ? Les paires peuvent se chevaucher. Ainsi, ●●● donne deux paires.",["5","3","4","7"],"Les trois points pleins du début forment 2 paires et les quatre cercles vides de la fin en forment 3. Aucun autre voisin ne correspond. Cela fait 5 paires."],
  ["Un même signal met 4 secondes à atteindre A, 9 à atteindre B et 6 à atteindre C. Les heures de réception relevées sont, dans cet ordre, 21:00:02, 21:00:08 et 21:00:04. Une seule horloge est déréglée. Qu’aurait-elle dû afficher ?",["20:59:58","21:00:07","21:00:09","21:00:03"],"En retirant les temps de trajet, A et C donnent la même heure d’envoi, 20:59:58. B reçoit le signal 9 secondes plus tard, à 21:00:07."],
  ["Sur quatre sceaux A à D, les trois vrais ont le même poids. Le faux est plus lourd ou plus léger. A+B pèse plus que C+D, A+C moins que B+D et A+D plus que B+C. Quel est le faux et en quoi diffère-t-il ?",["A est plus lourd","B est plus lourd","C est plus léger","D est plus léger"],"Les paires les plus lourdes sont AB, BD et AD. Aucun sceau ne figure dans les trois, donc le faux ne peut pas être plus lourd. Seul C est toujours du côté le plus léger."],
  ["Tu paies 24 crédits pour louer des patins, dont 8 de caution. Quand tu les rends, on ne te rembourse que 6 crédits. Sans autre paiement, combien de crédits as-tu dépensés au total ?",["16","22","26","18"],"La caution est comprise dans les 24 crédits. Après le remboursement de 6 crédits, tu en as dépensé 18."],
  ["Le panneau indique ← ↑ → →. Inverse toute l’image de gauche à droite, comme dans un miroir. Que vois-tu ?",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"En inversant l’ordre, on obtient → → ↑ ←. Échange aussi les directions gauche et droite. La flèche vers le haut ne change pas. On obtient ← ← ↑ →."],
  ["Dans une vidéo sans coupure, un compte à rebours défile en temps réel. Une porte s’ouvre quand il reste 48 secondes et se ferme quand il en reste 12. À la vitesse de lecture 1,5×, combien de temps vois-tu la porte ouverte ?",["18 s","36 s","54 s","24 s"],"La porte est restée ouverte 48 − 12 = 36 secondes. À la vitesse 1,5×, la scène dure 36 ÷ 1,5 = 24 secondes."],
  ["Une pellicule disparue comportait six images de A à F, sans répétition. Trois photos montrent chacune trois images consécutives : DAF, BEF et EBC. Chaque photo peut être inversée. Quelles images occupaient les deux places centrales ?",["A et F","B et E","A et D","E et F"],"Lisons BEF à l’envers, soit FEB, puis raccordons DAF et FEB au niveau du F. Avec EBC, on obtient DAFEBC. Même à l’envers, F et E restent au centre."],
  ["A donne à B assez de cartes pour doubler la pile de B. Puis B fait de même pour C, et enfin C pour A. Chacun puise dans sa propre pile. À la fin, chacun a 24 cartes. Combien A en avait-il au départ ?",["30","33","36","42"],"Remonte les étapes. Avant le dernier don, A avait 12 cartes et C en avait 36. B venait de donner 18 cartes à C et en avait donc 42 avant. A en a donné 21 à B et a gardé 12 cartes. A en avait donc 33."]
 ],
 "de":[
  ["Lies jede Perlenreihe von links und von rechts. Bei welcher ändert sich die Abfolge der Symbole?",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"Nur bei ■●▲■● sind die Enden verschieden. Sonst stimmen die erste und letzte Perle überein, ebenso die zweite und vierte."],
  ["Ein Bote besucht abends eine Galerie. Beim Eintreten zeigt die Uhr am Eingang 18:06 an. Sie geht 4 Minuten vor. Beim Verlassen zeigt die Uhr am Ausgang 18:11 an. Sie geht 3 Minuten nach. Wie lange war er in der Galerie?",["12 Min.","5 Min.","6 Min.","9 Min."],"Am Eingang zieht man 4 Minuten ab, am Ausgang zählt man 3 hinzu. Von 18:02 bis 18:14 vergehen 12 Minuten."],
  ["A, B, C und D haben anonyme Briefe ausgetauscht. Alle haben je einen geschrieben und einen bekommen. Niemand schrieb an sich selbst. A schrieb an B und C an A. Wer schrieb an D?",["A","B","C","D"],"Die Briefe von B und D gingen an C und D. D kann nicht an sich selbst schreiben. Also schrieb D an C und B an D."],
  ["Die Rechnungssumme stimmt, aber links vom Gleichheitszeichen ist genau eine Ziffer falsch gedruckt. 34 × 17 + 89 = 565. Wie lautet die fehlerhafte Zahl nach der Korrektur?",["17 → 14","34 → 24","17 → 37","89 → 79"],"Schon das Produkt ist 578. Eine Änderung an 89 hilft also nicht. 565 minus 89 ergibt 476, also 34 × 14 oder 28 × 17. Von diesen beiden Lösungen ändert nur 17 → 14 eine Ziffer."],
  ["Auf jeder Würfelfläche steht ein anderes Symbol: ● ▲ ■ ★ ◆ ○. Drei Fotos zeigen die Flächen an drei Ecken: ●▲■, ●▲★ und ●★◆. Was liegt gegenüber von ○?",["▲","★","■","●"],"Auf den Fotos grenzt ● an ▲, ■, ★ und ◆. Jede Fläche hat genau vier Nachbarn. Also liegt die übrige Fläche ○ gegenüber von ●."],
  ["Vier Fotos entstanden innerhalb von zehn Minuten rund um Mitternacht. Das Datum fehlt, übrig sind die Uhrzeiten 00:02, 23:56, 23:59 und 00:00. Wann entstand das zweite Foto?",["00:00","00:02","23:59","23:56"],"Um Mitternacht beginnt der nächste Tag. Die zeitliche Reihenfolge ist 23:56, 23:59, 00:00, 00:02."],
  ["Im Theater fehlt eine Maske. Jeder Buchstabe steht für die Person, die eine Maske ausgeliehen hat. Ausleihen: B D A C D A B. Rückgaben: A B D A C B. Wer schuldet noch eine Maske?",["A","B","D","C"],"A und B haben je zwei Masken ausgeliehen und beide zurückgegeben. C hat die einzige zurückgegeben. D hat zwei ausgeliehen und nur eine zurückgegeben."],
  ["Zwei Tintenkleckse verdecken auf einem Beleg dieselbe Ziffer. 4□7 + □68 = 1135. Welche Ziffer gehört in beide Kästchen?",["4","5","6","7"],"7 plus 8 ergibt 15, also 1 Übertrag. Die Zehner müssen zusammen 13 ergeben. Es fehlt die 6, denn 467 + 668 = 1135."],
  ["Ein Roboter folgt den Pfeilen von links nach rechts, ein Feld pro Pfeil: ↑ → ↑ ↓ ← ↑. Kehre einen Pfeil um, damit er bei Schritt 6 zum Start zurückkehrt und vorher kein Feld zweimal betritt. Welchen Schritt änderst du?",["1","4","3","6"],"Schritt 3 und 4 führen sofort zurück auf ein besuchtes Feld. Einer davon muss sich ändern. Das Ziel liegt zwei Felder zu hoch. Dreht man Pfeil 3 um, schließt sich der Rundweg."],
  ["Ein Tresor wurde nach 21:04 und vor 21:09 geöffnet, genau zu Beginn einer Minute. Frühestens 4 und spätestens 6 Minuten später klingelte es. Eine Uhr, die 2 Minuten vorging, zeigte beim Klingeln 21:11 an. Wann wurde der Tresor geöffnet?",["21:05","21:04","21:06","21:07"],"Es klingelte um 21:09. Damit lag die Öffnung zwischen 21:03 und 21:05 einschließlich. Nur 21:05 liegt nach 21:04."],
  ["Ein einziger goldener Stempelabdruck reicht über den Rand eines roten Aufklebers auf das Plakat. Blaues Klebeband verdeckt einen Teil des Abdrucks. Nichts wurde verschoben. Was kam als Zweites dazu?",["Der goldene Abdruck","Der rote Aufkleber","Das blaue Klebeband","Nicht feststellbar"],"Der Aufkleber war beim Stempeln schon da. Das Klebeband kam danach über den Abdruck."],
  ["In A liegen nur 26 Sternkarten, in B nur 17 Mondkarten. Du legst 8 Karten von A nach B und dann 5 beliebige der 25 Karten aus B nach A. Um wie viel übersteigt die Zahl der Sternkarten in B die der Mondkarten in A?",["0","3","5","8"],"In A liegen jetzt 3 Karten weniger. Für jede Mondkarte in A bleibt eine weitere Sternkarte in B. Der Unterschied beträgt immer 3."],
  ["Wie viele benachbarte Paare gleicher Punkte gibt es in ●●●○●○○○○? Überschneidungen zählen mit. So ergibt ●●● zwei Paare.",["5","3","4","7"],"Die drei vollen Punkte am Anfang bilden 2 Paare, die vier leeren am Ende 3. Sonst sind keine Nachbarn gleich. Das ergibt 5 Paare."],
  ["Ein Signal braucht 4 Sekunden bis A, 9 bis B und 6 bis C. Die Uhren zeigen bei Ankunft in dieser Reihenfolge 21:00:02, 21:00:08 und 21:00:04 an. Nur eine Uhr geht falsch. Was hätte sie anzeigen müssen?",["20:59:58","21:00:07","21:00:09","21:00:03"],"Zieht man die Laufzeiten ab, ergibt sich bei A und C dieselbe Sendezeit von 20:59:58. Bei B kommt das Signal 9 Sekunden später um 21:00:07 an."],
  ["Von vier Siegelstempeln A bis D sind drei gleich schwer. Die Fälschung ist schwerer oder leichter. A+B ist schwerer als C+D, A+C leichter als B+D und A+D schwerer als B+C. Welcher Stempel ist falsch und wie weicht sein Gewicht ab?",["A ist schwerer","B ist schwerer","C ist leichter","D ist leichter"],"Die schwereren Paare sind AB, BD und AD. Kein Stempel ist in allen dreien, also kann die Fälschung nicht schwerer sein. Nur C liegt immer auf der leichteren Seite."],
  ["Du zahlst 24 Punkte für Leihschlittschuhe, davon 8 Punkte Pfand. Bei der Rückgabe bekommst du nur 6 Punkte zurück. Weitere Zahlungen gibt es nicht. Wie viele Punkte hat dich der Ausflug gekostet?",["16","22","26","18"],"Das Pfand steckt schon in den 24 Punkten. Nach der Rückzahlung von 6 Punkten bleiben 18 Punkte Kosten."],
  ["Auf dem Schild steht ← ↑ → →. Spiegle das ganze Bild an einer senkrechten Achse. Was siehst du?",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"In umgekehrter Reihenfolge steht dort → → ↑ ←. Vertausche auch die Pfeilrichtungen links und rechts. Der Pfeil nach oben bleibt gleich. Das ergibt ← ← ↑ →."],
  ["In einem ungeschnittenen Video läuft ein Countdown in Echtzeit. Bei 48 Sekunden Restzeit öffnet sich eine Tür, bei 12 Sekunden schließt sie sich. Du spielst das Video mit 1,5-facher Geschwindigkeit ab. Wie lange siehst du die Tür offen?",["18 s","36 s","54 s","24 s"],"Die Tür war 48 − 12 = 36 Sekunden offen. Bei 1,5-facher Geschwindigkeit dauert die Szene 36 ÷ 1,5 = 24 Sekunden."],
  ["Ein verschwundener Filmstreifen zeigte die Bilder A bis F je einmal. Drei Fotos zeigen je drei aufeinanderfolgende Bilder: DAF, BEF und EBC. Jedes Foto kann seitenverkehrt sein. Welche zwei Bilder lagen in der Mitte?",["A und F","B und E","A und D","E und F"],"Lies BEF rückwärts als FEB und verbinde es bei F mit DAF. EBC ergänzt die Folge zu DAFEBC. Auch rückwärts bleiben F und E in der Mitte."],
  ["A gibt B so viele Karten, dass sich der Stapel von B verdoppelt. Dann macht B das Gleiche mit C und zuletzt C mit A. Alle geben Karten vom eigenen Stapel ab. Am Ende hat jeder 24 Karten. Wie viele hatte A zu Beginn?",["30","33","36","42"],"Rechne rückwärts. Vor der letzten Runde hatte A 12 und C 36. B hatte C gerade 18 gegeben, besaß davor also 42. A gab B 21 und behielt 12. Am Anfang hatte A somit 33."]
 ],
 "id":[
  ["Baca setiap deret manik-manik dari kiri lalu dari kanan. Deret mana yang urutan simbolnya berubah?",["●▲■▲●","■●▲■●","▲●■●▲","●■▲■●"],"Hanya ■●▲■● yang kedua ujungnya berbeda. Pada deret lain, manik pertama sama dengan yang terakhir dan manik kedua sama dengan yang keempat."],
  ["Suatu sore seorang kurir masuk ke galeri. Jam di pintu masuk lebih cepat 4 menit dan menunjukkan 18:06. Saat ia keluar, jam di pintu keluar lebih lambat 3 menit dan menunjukkan 18:11. Berapa lama kurir itu di dalam?",["12 menit","5 menit","6 menit","9 menit"],"Kurangi waktu masuk dengan 4 menit dan tambahkan 3 menit pada waktu keluar. Dari 18:02 hingga 18:14 berlalu 12 menit."],
  ["A, B, C, dan D saling berkirim surat tanpa nama. Masing-masing mengirim dan menerima satu surat. Tidak ada yang menulis untuk diri sendiri. A menulis untuk B, dan C untuk A. Siapa yang menulis untuk D?",["A","B","C","D"],"Surat dari B dan D ditujukan kepada C dan D. D tidak bisa menulis untuk diri sendiri, jadi D menulis untuk C dan B untuk D."],
  ["Total tagihan sudah benar, tetapi tepat satu digit di sebelah kiri tanda sama dengan salah cetak. 34 × 17 + 89 = 565. Berapa nilai bilangan yang salah cetak setelah diperbaiki?",["17 → 14","34 → 24","17 → 37","89 → 79"],"Hasil perkaliannya saja sudah 578, jadi mengubah 89 tidak membantu. Kurangi 565 dengan 89, hasilnya 476, yaitu 34 × 14 atau 28 × 17. Dari dua solusi ini, hanya 17 → 14 yang mengubah satu digit."],
  ["Setiap sisi kubus memiliki simbol berbeda: ● ▲ ■ ★ ◆ ○. Tiga foto menunjukkan sisi-sisi yang bertemu di tiga titik sudut: ●▲■, ●▲★ dan ●★◆. Simbol apa yang berseberangan dengan ○?",["▲","★","■","●"],"Dari foto terlihat bahwa ● berdampingan dengan ▲, ■, ★ dan ◆. Setiap sisi hanya memiliki empat tetangga. Sisi yang tersisa, ○, berseberangan dengan ●."],
  ["Empat foto diambil dalam rentang sepuluh menit di sekitar tengah malam. Tanggalnya terhapus. Yang tersisa hanya jam 00:02, 23:56, 23:59 dan 00:00. Pukul berapa foto kedua diambil?",["00:00","00:02","23:59","23:56"],"Hari berganti saat tengah malam. Urutan waktunya adalah 23:56, 23:59, 00:00, lalu 00:02."],
  ["Satu topeng teater belum kembali. Setiap huruf mewakili peminjam satu topeng. Peminjaman: B D A C D A B. Pengembalian: A B D A C B. Siapa yang masih harus mengembalikan satu topeng?",["A","B","D","C"],"A dan B masing-masing meminjam dan mengembalikan dua topeng. C meminjam dan mengembalikan satu. D meminjam dua tetapi baru mengembalikan satu."],
  ["Dua noda tinta menutupi angka yang sama pada struk. 4□7 + □68 = 1135. Angka apa yang mengisi kedua kotak?",["4","5","6","7"],"Satuan menghasilkan 15, jadi simpan 1 ke puluhan. Agar jumlah di kolom puluhan menjadi 13, angkanya harus 6. Terbukti 467 + 668 = 1135."],
  ["Robot bergerak satu petak per panah, dibaca dari kiri ke kanan: ↑ → ↑ ↓ ← ↑. Balik satu panah agar robot kembali ke titik awal pada langkah ke-6 tanpa menginjak petak yang sama sebelumnya. Langkah ke berapa yang diubah?",["1","4","3","6"],"Langkah 3 dan 4 membuat robot langsung berbalik, jadi salah satunya harus diubah. Rute berakhir dua petak terlalu tinggi. Membalik langkah 3 menutup lintasan tanpa mengulang petak di tengah jalan."],
  ["Brankas dibuka setelah pukul 21:04 dan sebelum 21:09, tepat saat angka detik menunjukkan 00. Bel berbunyi paling cepat 4 menit dan paling lambat 6 menit kemudian. Saat itu, jam yang lebih cepat 2 menit menunjukkan 21:11. Pukul berapa brankas dibuka?",["21:05","21:04","21:06","21:07"],"Bel sebenarnya berbunyi pukul 21:09. Mundur 4 hingga 6 menit menghasilkan rentang 21:03 sampai 21:05. Hanya 21:05 yang lewat dari 21:04."],
  ["Satu bekas cap emas melintasi tepi stiker merah hingga ke permukaan poster. Selotip biru menutupi sebagian bekas cap itu. Tidak ada yang dipindahkan. Apa yang ditambahkan pada urutan kedua?",["Cap emas","Stiker merah","Selotip biru","Tidak bisa ditentukan"],"Stiker merah sudah terpasang saat cap emas dibubuhkan. Selotip biru lalu ditempel di atas cap."],
  ["Kotak A hanya berisi 26 kartu bintang dan B hanya 17 kartu bulan. Pindahkan 8 kartu dari A ke B, lalu pilih sembarang 5 dari 25 kartu di B dan pindahkan ke A. Berapa selisih jumlah kartu bintang di B dan kartu bulan di A?",["0","3","5","8"],"Isi A berkurang 3 kartu. Setiap kartu bulan yang masuk ke A membuat satu kartu bintang tambahan tertinggal di B. Selisihnya selalu 3."],
  ["Dalam ●●●○●○○○○, ada berapa pasang titik yang sama dan berdampingan? Pasangan boleh bertumpang tindih. Misalnya, ●●● dihitung dua pasang.",["5","3","4","7"],"Tiga titik penuh di awal membentuk 2 pasang, sedangkan empat lingkaran kosong di akhir membentuk 3 pasang. Tidak ada pasangan lain, jadi totalnya 5."],
  ["Satu sinyal memerlukan 4 detik untuk mencapai A, 9 detik untuk B dan 6 detik untuk C. Waktu tiba yang tercatat berturut-turut adalah 21:00:02, 21:00:08 dan 21:00:04. Hanya satu jam yang keliru. Seharusnya jam itu menunjukkan pukul berapa?",["20:59:58","21:00:07","21:00:09","21:00:03"],"Setelah dikurangi waktu tempuh, A dan C sama-sama menunjukkan waktu pengiriman 20:59:58. B menerima sinyal 9 detik kemudian, pukul 21:00:07."],
  ["Dari empat stempel A sampai D, tiga yang asli sama berat. Satu yang palsu lebih berat atau lebih ringan. A+B lebih berat dari C+D, A+C lebih ringan dari B+D, dan A+D lebih berat dari B+C. Mana yang palsu dan apa bedanya?",["A lebih berat","B lebih berat","C lebih ringan","D lebih ringan"],"Pasangan yang lebih berat adalah AB, BD dan AD. Tidak ada stempel yang muncul di ketiganya, jadi yang palsu lebih ringan. Hanya C yang selalu berada di sisi lebih ringan."],
  ["Kamu membayar 24 poin untuk menyewa sepatu seluncur, termasuk jaminan 8 poin. Saat sepatu dikembalikan, kamu hanya mendapat 6 poin kembali. Tanpa transaksi lain, berapa poin yang sebenarnya kamu habiskan?",["16","22","26","18"],"Jaminan 8 poin sudah termasuk dalam 24 poin. Setelah mendapat 6 poin kembali, kamu menghabiskan 18 poin."],
  ["Papan bertuliskan ← ↑ → →. Balik seluruh gambar dari kiri ke kanan seperti bayangan di cermin. Apa hasilnya?",["→ → ↑ ←","→ ↑ ← ←","← ↓ → →","← ← ↑ →"],"Balik urutannya menjadi → → ↑ ←. Tukar juga arah panah kiri dan kanan. Panah ke atas tidak berubah. Hasilnya ← ← ↑ →."],
  ["Video tanpa potongan memperlihatkan hitung mundur dalam waktu nyata. Pintu terbuka saat tersisa 48 detik dan tertutup saat tersisa 12 detik. Jika diputar dengan kecepatan 1,5×, berapa lama pintu terlihat terbuka di layar?",["18 detik","36 detik","54 detik","24 detik"],"Pintu sebenarnya terbuka selama 48 − 12 = 36 detik. Pada kecepatan 1,5×, durasinya menjadi 36 ÷ 1,5 = 24 detik."],
  ["Sepotong film yang hilang memuat enam gambar A sampai F, masing-masing sekali. Tiga foto memperlihatkan tiga gambar berurutan per foto: DAF, BEF, EBC. Urutan di tiap foto bisa terbalik. Dua gambar mana yang ada di tengah?",["A dan F","B dan E","A dan D","E dan F"],"Balik BEF menjadi FEB, lalu sambungkan dengan DAF di huruf F. Tambahkan EBC hingga terbentuk DAFEBC. Dibaca terbalik pun F dan E tetap di tengah."],
  ["A memberi B kartu dari tumpukannya sendiri hingga jumlah kartu B menjadi dua kali lipat. Lalu B melakukan hal yang sama untuk C, dan terakhir C untuk A. Mereka akhirnya punya 24 kartu masing-masing. Berapa kartu A pada awalnya?",["30","33","36","42"],"Hitung mundur. Sebelum pemberian terakhir, A punya 12 dan C punya 36. B baru saja memberi C 18 kartu, jadi sebelumnya B punya 42. A memberi B 21 dan menyisakan 12. Awalnya A punya 33 kartu."]
 ]
};
const cache=new Map();
const aliases={trivia:"science",visual:"patterns",featured:"logic",ai:"all",aidaily:"all",daily:"all",random:"all","daily-adaptive":"all"};
function categoryKey(category){return aliases[category]||category||"all";}
function rows(locale,category){locale=normalize(locale);if(!locale)return[];if(!cache.has(locale))cache.set(locale,build(locale));category=categoryKey(category);return cache.get(locale).filter(q=>category==="all"||q.category===category);}
function clone(q){const out=[q[0],q[1],[...q[2]],q[3]];Object.assign(out,{id:q.id,canonicalSourceId:q.canonicalSourceId,locale:q.locale,category:q.category,mechanism:q.mechanism,explanation:q.explanation,hints:[...q.hints],proof:JSON.parse(JSON.stringify(q.proof))});return out;}
function list(locale,category){return rows(locale,category).map(clone);}
function getRound(locale,category,count=5,seed=0){
 if(!Number.isInteger(count)||count<1||count>100)return[];
 const pool=rows(locale,category),r=random(String(seed)+":"+String(category));
 if(!pool.length)return[];
 if(categoryKey(category)==="all"){
  const order=shuffle(CATEGORIES,r),queues=order.map(key=>getRound(locale,key,Math.ceil(count/CATEGORIES.length),String(seed)+":"+key)),result=[];
  while(result.length<Math.min(count,pool.length)){let added=false;for(const queue of queues){const q=queue.shift();if(q){result.push(q);added=true;if(result.length===count)break;}}if(!added)break;}return result;
 }
 const groups=new Map();for(const q of pool){const key=q.category+":"+q.mechanism;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);}
 const order=shuffle([...groups.keys()],r);for(const key of order)groups.set(key,shuffle(groups.get(key),r));
 const result=[];while(result.length<Math.min(count,pool.length)){let added=false;for(const key of order){const q=groups.get(key).pop();if(q){result.push(clone(q));added=true;if(result.length===count)break;}}if(!added)break;}return result;
}
function getRows(locale,category){return list(locale,category).map(q=>({id:(category||q.category)+"-"+q.id,canonicalSourceId:q.canonicalSourceId,question:q,free_only:true}));}
const secondLook=Object.freeze(SECOND_LOOK.map(([slug,tier,correct,id])=>Object.freeze({id,tier})));
const api=Object.freeze({secondLook,locales:Object.freeze([...LOCALES]),categories:Object.freeze([...CATEGORIES]),list,getRound,getRows,count:(locale,category)=>rows(locale,category).length});
root.VQLocalQuestions=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
