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
 if(new Set(bank.map(q=>q[0])).size!==bank.length)throw Error("Duplicate localized prompt");
 return bank;
}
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
const api=Object.freeze({locales:Object.freeze([...LOCALES]),categories:Object.freeze([...CATEGORIES]),list,getRound,getRows,count:(locale,category)=>rows(locale,category).length});
root.VQLocalQuestions=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
