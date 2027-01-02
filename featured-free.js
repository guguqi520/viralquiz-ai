// Original, manually checked all-ages five-question featured free challenge.
// Separate from unapproved AI drafts and from every premium/adult bank.
const FREE_FEATURED_QUESTIONS = [
  [
    "Three runners finish in order. Maya finishes ahead of Leo, and Leo ahead of Nina. Who finishes second?",
    "三名跑者依次冲线。玛雅领先里奥，里奥领先妮娜。谁获得第二名？",
    [
      "Maya|玛雅",
      "Leo|里奥",
      "Nina|妮娜",
      "Cannot tell|无法判断"
    ],
    1
  ],
  [
    "A two-digit lock code has digits adding to 9. The tens digit is twice the ones digit. What is the code?",
    "一个两位数密码的数字之和为9，十位数字是个位数字的两倍。密码是什么？",
    [
      "36|36",
      "63|63",
      "72|72",
      "54|54"
    ],
    1
  ],
  [
    "A robot faces north, then makes three right-angle turns to the right. Which way does it face?",
    "机器人起初面朝北，接着连续向右转三次，每次转90度。最后它面朝哪个方向？",
    [
      "East|东",
      "South|南",
      "West|西",
      "North|北"
    ],
    2
  ],
  [
    "A bag contains three red tokens and two blue ones. Draw one at a time without looking or putting any back. How many must you draw to guarantee two of the same color?",
    "袋里有3枚红色棋子和2枚蓝色棋子。闭眼一次摸一枚，摸完不放回。至少摸几枚才能保证有两枚同色？",
    [
      "2|2",
      "3|3",
      "4|4",
      "5|5"
    ],
    1
  ],
  [
    "Four books stand on a shelf. Red is first; yellow is last; green stands immediately after blue. Which book is second?",
    "书架上有红、黄、蓝、绿四本书。从左往右看，红书排第一，黄书排最后，绿书紧挨着蓝书的右边。第二本书是什么颜色？",
    [
      "Green|绿色",
      "Yellow|黄色",
      "Blue|蓝色",
      "Red|红色"
    ],
    2
  ],
  [
    "The first message goes out at 08:00. A new message goes out every 12 minutes after that. When is the fourth message sent?",
    "第一条消息在08:00发出，以后每隔12分钟发一条。第四条消息几点发出？",
    [
      "08:24|08:24",
      "08:36|08:36",
      "08:48|08:48",
      "09:00|09:00"
    ],
    1
  ],
  [
    "In the sequence A, C, F, J, O, each jump in the alphabet is one place longer than the previous jump. Which letter comes next?",
    "观察字母序列 A、C、F、J、O。按 A 到 Z 的顺序，每次跳的步数都比上一次多一步。下一个字母是什么？",
    [
      "T|T",
      "U|U",
      "V|V",
      "S|S"
    ],
    1
  ],
  [
    "A row of four lights starts off. You toggle light 1, then light 2, then light 1 again. Which light remains on?",
    "一排四盏灯原本全部关闭。依次切换第1盏、第2盏、再切换第1盏。最后哪盏亮着？",
    [
      "Light 1|第1盏",
      "Light 2|第2盏",
      "Both 1 and 2|第1和第2盏",
      "None|全都不亮"
    ],
    1
  ],
  [
    "If today is Tuesday, what day will it be ten days from now?",
    "如果今天是星期二，十天后是星期几？",
    [
      "Thursday|星期四",
      "Friday|星期五",
      "Saturday|星期六",
      "Sunday|星期日"
    ],
    1
  ],
  [
    "One box contains 12 pencils and another box is empty. You move 5 pencils from the first box to the second. How many pencils are in the two boxes altogether?",
    "一个盒子里有12支铅笔，另一个盒子是空的。把其中5支移到空盒子里后，两个盒子里一共有多少支铅笔？",
    [
      "5|5",
      "7|7",
      "12|12",
      "17|17"
    ],
    2
  ],
  [
    "Which pair of numbers makes 15, if one number is exactly twice the other?",
    "两个数相加为15，其中一个正好是另一个的两倍。它们是哪一组？",
    [
      "4 and 11|4和11",
      "5 and 10|5和10",
      "6 and 9|6和9",
      "7 and 8|7和8"
    ],
    1
  ],
  [
    "A prize is in one of three envelopes numbered 1, 2 and 3. It is in neither 1 nor 3. Which envelope contains it?",
    "奖品放在1号、2号、3号信封中的一个。已知奖品不在1号，也不在3号。它在哪个信封里？",
    [
      "1|1",
      "2|2",
      "3|3",
      "Cannot tell|无法判断"
    ],
    1
  ],
  [
    "Each stair is 15 cm higher than the one below it. How much higher is the fifth step than the first?",
    "楼梯每一级都比下面一级高15厘米。第5级比第1级高多少？",
    [
      "45 cm|45厘米",
      "60 cm|60厘米",
      "75 cm|75厘米",
      "90 cm|90厘米"
    ],
    1
  ],
  [
    "A three-digit code uses 2, 4 and 7 once each. It is even and greater than 700. Which option lists all the codes that fit?",
    "一个三位数密码用到2、4、7各一次。它是偶数，而且大于700。哪个选项列出了所有符合条件的密码？",
    [
      "724|724",
      "742|742",
      "472|472",
      "Both 724 and 742|724和742都符合"
    ],
    3
  ],
  [
    "A painter mixes equal amounts of blue and yellow paint. Which colour is most commonly produced?",
    "画家把等量蓝色和黄色颜料混合，通常得到什么颜色？",
    [
      "Purple|紫色",
      "Orange|橙色",
      "Green|绿色",
      "Brown|棕色"
    ],
    2
  ],
  [
    "A farmer has chickens and rabbits: five heads and fourteen legs in total. How many rabbits?",
    "农场有鸡和兔，共5个头、14条腿。兔子有几只？",
    [
      "1|1只",
      "2|2只",
      "3|3只",
      "4|4只"
    ],
    1
  ],
  [
    "Five friends each shake hands with every other friend exactly once. How many handshakes?",
    "5位朋友两两握手各一次，总共握手多少次？",
    [
      "5|5次",
      "8|8次",
      "10|10次",
      "20|20次"
    ],
    2
  ],
  [
    "One of three boxes holds a key. Exactly one note is true: A says 'key in B'; B says 'key in C'; C says 'key not in C'. Where is the key?",
    "三个盒子A、B、C中只有一个装钥匙。三张纸条恰好一句为真：A说“钥匙在B”；B说“钥匙在C”；C说“钥匙不在C”。钥匙在哪？",
    [
      "Box A|A盒",
      "Box B|B盒",
      "Box C|C盒",
      "Cannot decide|无法确定"
    ],
    3
  ],
  [
    "A train departs at 09:45 and arrives 1 hour 35 minutes later. When does it arrive?",
    "火车09:45出发，行驶1小时35分钟。什么时候到达？",
    [
      "10:55|10:55",
      "11:10|11:10",
      "11:20|11:20",
      "11:30|11:30"
    ],
    2
  ],
  [
    "A square paper is folded exactly in half twice. How many equal layers are stacked?",
    "一张正方形纸连续对折两次，此时叠成多少层？",
    [
      "2|2层",
      "3|3层",
      "4|4层",
      "8|8层"
    ],
    2
  ],
  [
    "Which is certain when you roll a standard six-sided die?",
    "投掷一枚标准六面骰子，下列哪件事一定发生？",
    [
      "You roll an odd number|掷出奇数",
      "You roll less than seven|掷出小于7",
      "You roll a six|掷出6",
      "You roll an even number|掷出偶数"
    ],
    1
  ],
  [
    "Four people stand in line. Anna is ahead of Ben, Ben is ahead of Cara, and Dan is behind Cara. Who is last?",
    "四个人排队。安娜在本前面，本在卡拉前面，丹在卡拉后面。谁排最后？",
    [
      "Anna|安娜",
      "Ben|本",
      "Cara|卡拉",
      "Dan|丹"
    ],
    3
  ],
  [
    "A store gives you one free pen for every two identical $4 pens you pay for. How much do you pay to take home six pens in all?",
    "同款笔每支4美元，每付两支的钱就送一支。要拿到一共6支笔，需要付多少钱？",
    [
      "$8|8美元",
      "$12|12美元",
      "$16|16美元",
      "$24|24美元"
    ],
    2
  ],
  [
    "A sealed envelope contains a number from 1 to 10. You are told it is even and greater than 6. Which numbers remain possible?",
    "信封里有张纸，上面写着1到10之间的一个整数，1和10也算在内。已知它是大于6的偶数，可能是哪几个数？",
    [
      "6 or 8|6或8",
      "7 or 9|7或9",
      "8 or 10|8或10",
      "9 or 10|9或10"
    ],
    2
  ],
  [
    "A snail starts at the foot of a 5-metre wall. It climbs 3 metres each day and slips back 2 metres each night. On which day does it first reach the top?",
    "蜗牛从一面5米高的墙脚出发。它白天向上爬3米，夜里下滑2米。第几天白天能第一次爬到墙顶？",
    [
      "2|2天",
      "3|3天",
      "4|4天",
      "5|5天"
    ],
    1
  ],
  [
    "Starting with the third term, each number is the sum of the two just before it. What follows 1, 1, 2, 3, 5, 8?",
    "从第三项起，每个数都是前两个数的和。数列“1、1、2、3、5、8”的下一个数是多少？",
    [
      "10|10",
      "11|11",
      "13|13",
      "16|16"
    ],
    2
  ],
  [
    "A 24-hour clock reads 23:50. What time is it twenty minutes later?",
    "24小时制时钟显示23:50。20分钟后显示什么时间？",
    [
      "23:70|23:70",
      "00:10|00:10",
      "00:20|00:20",
      "01:10|01:10"
    ],
    1
  ],
  [
    "A drawer holds four black socks and four white socks. What is the fewest you must take out without looking to guarantee two of the same color?",
    "抽屉里有4只黑袜和4只白袜。闭眼至少拿几只才能保证一双同色？",
    [
      "2|2只",
      "3|3只",
      "4|4只",
      "5|5只"
    ],
    1
  ],
  [
    "Two identical right triangles are joined along their entire longest sides without overlapping. You may line up the ends either way. Which statement about the resulting shape is correct?",
    "把两块全等的直角三角形沿斜边拼在一起，斜边完全重合，两块不重叠。斜边的两个端点可以任选一种方式对齐。关于拼成的图形，哪个说法正确？",
    [
      "A rectangle in every case|一定是长方形",
      "A kite in every case|一定是风筝形",
      "A square when both triangles are 45-45-90|当两块都是等腰直角三角形时可拼成正方形",
      "A pentagon|五边形"
    ],
    2
  ],
  [
    "A coin is hidden under one of three cups, A, B or C, with equal probability. You decide to check A first and find it empty. What is the probability the coin is under B?",
    "一枚硬币藏在A、B、C三个杯子中的一个下面，每个杯子的机会相同。你事先决定先看A，结果A下面没有硬币。现在硬币在B下面的概率是多少？",
    [
      "One third|三分之一",
      "One half|二分之一",
      "Two thirds|三分之二",
      "Certain|百分之百"
    ],
    1
  ],
  [
    "Which word is an anagram of LISTEN?",
    "下列哪个英文单词可以由LISTEN重新排列字母组成？",
    [
      "SILENT|SILENT",
      "SILVER|SILVER",
      "LITTLE|LITTLE",
      "STONE|STONE"
    ],
    0
  ],
  [
    "A gardener plants a tree at each corner of a square garden. How many trees are needed?",
    "园丁在正方形花园的每个角种一棵树，一共要种几棵？",
    [
      "3|3棵",
      "4|4棵",
      "5|5棵",
      "8|8棵"
    ],
    1
  ],
  [
    "Alex says, “Blair did it.” Blair says, “I didn’t do it.” Both are talking about the same incident. Can both statements be true?",
    "亚历克斯说“这件事是布莱尔干的”，布莱尔说“这件事不是我干的”。两个人说的可能都是真话吗？",
    [
      "Yes|可以",
      "No|不可以",
      "Only at night|只有夜里",
      "Not enough to tell|信息不足"
    ],
    1
  ],
  [
    "A password has exactly three digits. The first is 4, the second is 1 more than the first, and the last is 2 less than the second. What is it?",
    "三位数字密码：第一位为4，第二位比第一位大1，第三位比第二位小2。密码是什么？",
    [
      "453|453",
      "452|452",
      "435|435",
      "543|543"
    ],
    0
  ],
  [
    "You have three identical boxes. One contains a prize. Choosing randomly, what is your chance of winning on the first pick?",
    "三个相同盒子中只有一个有奖品。随机选一个，第一次就选中的概率是多少？",
    [
      "One in two|二分之一",
      "One in three|三分之一",
      "Two in three|三分之二",
      "One in four|四分之一"
    ],
    1
  ],
  [
    "Six people meet. Each pair has one conversation, just the two of them. How many conversations take place?",
    "一组6个人，每两个人之间恰好进行一次单独交谈，共有多少次交谈？",
    [
      "6|6次",
      "12|12次",
      "15|15次",
      "30|30次"
    ],
    2
  ],
  [
    "A bridge holds at most 200 kg. Two people weigh 90 kg and 120 kg. Can they cross simultaneously?",
    "桥最多承重200公斤，两人分别重90公斤和120公斤。他们能同时过桥吗？",
    [
      "Yes, just|可以，刚好",
      "No|不可以",
      "Only if they run|只有跑步时",
      "Cannot tell|无法判断"
    ],
    1
  ],
  [
    "A game gives 3 points for a win and 1 for a draw. How many points do two wins and one draw earn?",
    "比赛胜一场得3分，平一场得1分。两胜一平共得几分？",
    [
      "6|6分",
      "7|7分",
      "8|8分",
      "9|9分"
    ],
    1
  ],
  [
    "In a code, each letter shifts forward one place: CAT becomes DBU. What does DOG become?",
    "把每个英文字母都换成字母表中的下一个字母。例如，CAT 变成 DBU。按这个规则，DOG 会变成什么？",
    [
      "EPH|EPH",
      "ENH|ENH",
      "FPI|FPI",
      "DOG|DOG"
    ],
    0
  ],
  [
    "A 4 by 4 grid has how many small unit squares?",
    "一个4行4列的方格阵列中有多少个最小单位正方形？",
    [
      "8|8个",
      "12|12个",
      "16|16个",
      "20|20个"
    ],
    2
  ],
  [
    "An arrow turns 90 degrees clockwise each step: ↑, →, ↓, ←. What comes next?",
    "箭头每次顺时针转90度：↑、→、↓、←。下一项是什么？",
    [
      "↑|↑",
      "→|→",
      "↓|↓",
      "←|←"
    ],
    0
  ],
  [
    "The same three symbols repeat in order. What comes after ▲ ● ■ ▲ ● ■ ▲?",
    "这排图案每三个一组，按相同的顺序重复。▲ ● ■ ▲ ● ■ ▲ 后面是什么符号？",
    [
      "■|■",
      "▲|▲",
      "●|●",
      "◆|◆"
    ],
    2
  ],
  [
    "A black and white checkerboard has 3 rows and 3 columns, starting black at the top-left. How many black squares?",
    "一个3行3列的黑白棋盘，左上角是黑色，颜色交替。黑色格子共有几个？",
    [
      "3|3个",
      "4|4个",
      "5|5个",
      "6|6个"
    ],
    2
  ],
  [
    "A shape rotates 180 degrees. Which arrow does ↗ become?",
    "一个箭头旋转180度。↗ 会变成哪个方向？",
    [
      "↖|↖",
      "↘|↘",
      "↙|↙",
      "↗|↗"
    ],
    2
  ],
  [
    "Fill a 2 × 2 grid in alphabetical order, reading each row from left to right, top row first. The top row is A B. The bottom row starts with C. Which letter goes in the last cell?",
    "在 2×2 方格里按英文字母顺序填字母，先填上排，再填下排，每排从左到右。上排是 A、B，下排左边是 C。右下角该填哪个字母？",
    [
      "D|D",
      "E|E",
      "A|A",
      "F|F"
    ],
    0
  ],
  [
    "A square has one diagonal drawn from its top-left corner to its bottom-right. How many triangular regions are formed?",
    "在正方形内，从左上角到右下角画一条对角线。正方形被分成几个三角形区域？",
    [
      "1|1个",
      "2|2个",
      "3|3个",
      "4|4个"
    ],
    1
  ],
  [
    "A cube has six faces. You paint only its top and bottom faces red. How many faces remain unpainted?",
    "一个立方体有六个面，只把顶部和底部涂成红色。还有几个面没有涂色？",
    [
      "2|2个",
      "3|3个",
      "4|4个",
      "5|5个"
    ],
    2
  ],
  [
    "A pattern doubles the number of dots each step: ●, ●●, ●●●●. How many dots belong in the next group?",
    "每一步圆点数量翻倍：●、●●、●●●●。下一组有几个圆点？",
    [
      "5|5个",
      "6|6个",
      "8|8个",
      "10|10个"
    ],
    2
  ],
  [
    "In a 4 × 4 grid, you shade the top row and the leftmost column. How many different cells are shaded?",
    "一个4×4方格里，第一行与第一列合计覆盖多少个不同的格子？",
    [
      "7|7个",
      "8|8个",
      "9|9个",
      "6|6个"
    ],
    0
  ],
  [
    "A clock's minute hand starts at 12 and rotates 90 degrees clockwise. Which number does it point to?",
    "时钟的分针从12出发顺时针旋转90度，会指向哪个数字？",
    [
      "3|3",
      "6|6",
      "9|9",
      "12|12"
    ],
    0
  ],
  [
    "The clue says: 'The prize is behind a door whose number is even and greater than 3.' Doors are numbered 1 to 5. Which door must it be?",
    "提示写着：奖品在编号为偶数且大于3的门后。门编号1至5。奖品必在哪扇门后？",
    [
      "Door 2|2号门",
      "Door 3|3号门",
      "Door 4|4号门",
      "Door 5|5号门"
    ],
    2
  ],
  [
    "A museum has a red room, a blue room and a green room arranged in a row. The blue room is not first. The green room comes immediately after the blue room. What is the order?",
    "博物馆里的红厅、蓝厅和绿厅排成一排。蓝厅不排第一，绿厅紧跟在蓝厅后面。三个展厅的顺序是什么？",
    [
      "Blue Green Red|蓝绿红",
      "Red Blue Green|红蓝绿",
      "Green Red Blue|绿红蓝",
      "Blue Red Green|蓝红绿"
    ],
    1
  ],
  [
    "Two friends each have a key. Only one key opens the gate. You try the first key and it fails. Which key should you try next?",
    "两位朋友各有一把钥匙，只有一把能开门。第一把试过打不开，下一步应该试哪把？",
    [
      "First key again|再试第一把",
      "Second key|第二把",
      "Both together|两把一起",
      "Neither key|都不用"
    ],
    1
  ],
  [
    "Four students finish a contest. Priya finishes ahead of Omar, Omar ahead of Sam, and Sam ahead of Tess. Who comes third?",
    "比赛结束，四位选手的最终排名中，普丽雅排在奥马尔前面，奥马尔排在萨姆前面，萨姆排在泰丝前面。谁是第三名？",
    [
      "Priya|普丽雅",
      "Omar|奥马尔",
      "Sam|萨姆",
      "Tess|泰丝"
    ],
    2
  ],
  [
    "A baker fills four trays with six cookies each, then sells seven cookies. How many remain?",
    "面包师把饼干放满四个托盘，每盘六块，随后卖出七块。还剩多少块？",
    [
      "17|17块",
      "18|18块",
      "19|19块",
      "24|24块"
    ],
    0
  ],
  [
    "You have a single 10-minute sand timer. It has just finished. If you flip it immediately, how many minutes until it empties again?",
    "你有一个10分钟沙漏，刚好漏完。立刻把它翻过来，还需要多少分钟再次漏完？",
    [
      "5|5分钟",
      "10|10分钟",
      "15|15分钟",
      "20|20分钟"
    ],
    1
  ],
  [
    "Exactly one of paths A, B and C is safe. Paths A and B are unsafe. Which path is safe?",
    "A、B、C三条路中恰好有一条安全。已知A和B都不安全，哪条路安全？",
    [
      "A|A",
      "B|B",
      "C|C",
      "None|都不安全"
    ],
    2
  ],
  [
    "A group of nine players forms three teams of equal size. How many players are on each team?",
    "9名玩家平均分成3支人数相同的队伍，每队几人？",
    [
      "2|2人",
      "3|3人",
      "4|4人",
      "6|6人"
    ],
    1
  ],
  [
    "A shop sells a puzzle for $12 and offers $3 off. You pay with a $20 note. How much change should you receive?",
    "一家店的拼图标价12美元，优惠3美元。用20美元付款应找零多少？",
    [
      "$8|8美元",
      "$9|9美元",
      "$11|11美元",
      "$12|12美元"
    ],
    2
  ],
  [
    "A message reads 'MEET AT FOUR'. You remove all spaces. How many letters remain?",
    "消息是“MEET AT FOUR”，去掉所有空格后还剩多少个英文字母？",
    [
      "9|9个",
      "10|10个",
      "11|11个",
      "12|12个"
    ],
    1
  ],
  [
    "A room has four corners, with exactly one cat sitting in each corner. How many cats are sitting in the corners?",
    "房间有四个角，每个角恰好坐着一只猫。这几个角里一共有几只猫？",
    [
      "2|2只",
      "3|3只",
      "4|4只",
      "8|8只"
    ],
    2
  ],
  [
    "Three signs say: 'Turn left', 'Turn right', 'Go straight'. You are instructed to ignore the first and last signs. Which direction remains?",
    "三个路牌分别写着“左转”“右转”“直走”。按指示忽略第一和最后一个，应该往哪里走？",
    [
      "Left|左转",
      "Right|右转",
      "Straight|直走",
      "Back|后退"
    ],
    1
  ],
  [
    "A phone is charged from 20% to 65%, then loses 15 percentage points. What percentage remains?",
    "手机电量从20%充到65%，随后消耗15个百分点。还剩多少电量？",
    [
      "35%|35%",
      "45%|45%",
      "50%|50%",
      "55%|55%"
    ],
    2
  ],
  [
    "A library's shelves are numbered 11 through 15, inclusive. How many shelves is that?",
    "图书馆书架编号从11到15（包含两端）。一共有几个书架？",
    [
      "4|4个",
      "5|5个",
      "6|6个",
      "15|15个"
    ],
    1
  ],
  [
    "An 8-seat table has three empty seats after everyone sits down. How many people are seated?",
    "一张桌子有8个座位，大家坐下后还空着3个座位。坐了几个人？",
    [
      "3|3人",
      "4|4人",
      "5|5人",
      "6|6人"
    ],
    2
  ],
  [
    "Cut a square into equal left and right halves. Cut each half horizontally into two equal pieces. How many equal pieces do you have now?",
    "一个正方形先左右平分，再把左右两半各水平平分一次。总共有几个相等区域？",
    [
      "2|2块",
      "3|3块",
      "4|4块",
      "6|6块"
    ],
    2
  ],
  [
    "Replace each letter in CODE with the next letter in the alphabet. What do you get?",
    "把 CODE 中的每个字母都换成英文字母表中的下一个字母，会得到什么？",
    [
      "DPEF|DPEF",
      "DODF|DODF",
      "CPEF|CPEF",
      "EPGF|EPGF"
    ],
    0
  ],
  [
    "A 24-hour digital clock shows 12:59. What will it show exactly two minutes later?",
    "一台24小时制的电子钟显示12:59。恰好两分钟后，时钟显示几点几分？",
    [
      "12:61|12:61",
      "13:00|13:00",
      "13:01|13:01",
      "13:02|13:02"
    ],
    2
  ],
  [
    "A puzzle board has six tiles numbered 1 through 6. You remove every tile with an even number. How many tiles remain?",
    "拼图板有六块，编号分别为1到6。拿走所有偶数编号的拼图后，还剩几块？",
    [
      "2|2块",
      "3|3块",
      "4|4块",
      "6|6块"
    ],
    1
  ],
  [
    "A cyclist rides east for 2 km, then west for 2 km on the same straight road. How far is the cyclist from the starting point?",
    "骑车人沿直路向东骑2公里，再沿原路向西骑2公里。离出发点还有多远？",
    [
      "0 km|0公里",
      "2 km|2公里",
      "4 km|4公里",
      "1 km|1公里"
    ],
    0
  ],
  [
    "A three-digit code uses 1, 2 and 3 once each. It is greater than 200, odd, and its tens digit is 1. Which code fits?",
    "一个三位数密码用到1、2、3各一次。它是大于200的奇数，十位数字是1。密码是什么？",
    [
      "213|213",
      "231|231",
      "312|312",
      "321|321"
    ],
    0
  ],
  [
    "A team of five chooses a captain and a deputy. They must be different people. How many ways can the two roles be assigned?",
    "从5名成员中选出队长与副队长各一人，两种职务不能兼任。共有多少种安排？",
    [
      "10|10种",
      "15|15种",
      "20|20种",
      "25|25种"
    ],
    2
  ],
  [
    "Three switches are each either on or off. How many distinct switch settings are possible?",
    "三个开关各有开或关两种状态。共有多少种不同组合？",
    [
      "3|3种",
      "6|6种",
      "8|8种",
      "9|9种"
    ],
    2
  ],
  [
    "There are four cards labelled A, B, C, D. You choose two without regard to order. How many pairs can be formed?",
    "四张卡片标为A、B、C、D，任选两张且不计顺序。能组成多少组？",
    [
      "4|4组",
      "5|5组",
      "6|6组",
      "8|8组"
    ],
    2
  ],
  [
    "A lighthouse flashes every 7 seconds. The first flash is at 12:00:00. When is the sixth flash?",
    "灯塔每隔7秒闪烁一次，第一次在12:00:00。第六次在何时？",
    [
      "12:00:35|12:00:35",
      "12:00:42|12:00:42",
      "12:00:49|12:00:49",
      "12:00:28|12:00:28"
    ],
    0
  ],
  [
    "A prize is hidden in exactly one of five boxes. You open four and find them empty. Where must the prize be?",
    "五个盒子里只有一个藏着奖品。打开四个，发现都是空的。奖品一定在哪里？",
    [
      "One of the open boxes|已打开盒子之一",
      "The unopened box|唯一未开的盒子",
      "Outside the boxes|盒子外",
      "There is no prize|根本没有奖品"
    ],
    1
  ],
  [
    "You roll two standard six-sided dice numbered 1 through 6. Which total is impossible?",
    "同时掷两枚标准六面骰子，哪个点数总和不可能出现？",
    [
      "2|2",
      "7|7",
      "12|12",
      "13|13"
    ],
    3
  ],
  [
    "If all zogs are blips and no blips are red, can a zog be red?",
    "如果所有佐格都属于布利普，且没有布利普是红色的，那么佐格可能是红色吗？",
    [
      "Yes|可以",
      "No|不可以",
      "Only one|只有一个可以",
      "Not enough information|信息不足"
    ],
    1
  ],
  [
    "Ten balls look alike. Nine weigh the same and one is lighter. A balance scale shows which side is lighter or whether the sides balance. What is the fewest weighings you need to guarantee finding the lighter ball?",
    "10个球外观相同，其中9个一样重，另一个较轻。天平能显示哪边轻，或两边是否一样重。最少要准备称几次，才能保证找出较轻的球？",
    [
      "2|2次",
      "3|3次",
      "4|4次",
      "5|5次"
    ],
    1
  ],
  [
    "A four-digit PIN has no repeated digits. The first digit is zero. How many choices are left for the second digit?",
    "四位PIN码允许首位为0，数字不能重复。首位已定为0，第二位还有多少种选择？",
    [
      "8|8种",
      "9|9种",
      "10|10种",
      "7|7种"
    ],
    1
  ],
  [
    "Which number belongs in a two-by-two number grid? Top row: 2, 6. Bottom row: 4, ?. Each row's right number is three times its left number.",
    "在 2×2 的方格里，每一排右边的数都是左边的3倍。上排从左到右是2和6，下排左边是4。右下角应该填几？",
    [
      "8|8",
      "10|10",
      "12|12",
      "14|14"
    ],
    2
  ],
  [
    "An alarm rings at 08:00, then every 15 minutes. How many times does it ring between 08:00 and 09:00 inclusive?",
    "闹钟在08:00响起，此后每隔15分钟响一次。从08:00到09:00（含两端）共响几次？",
    [
      "4|4次",
      "5|5次",
      "6|6次",
      "3|3次"
    ],
    1
  ],
  [
    "A box contains four blue and four green marbles. You draw one at a time without looking or putting any back. How many must you draw to guarantee three of the same color?",
    "盒里有4颗蓝珠和4颗绿珠。闭眼一次摸一颗，摸完不放回。至少摸几颗才能保证有3颗同色？",
    [
      "3|3颗",
      "4|4颗",
      "5|5颗",
      "6|6颗"
    ],
    2
  ],
  [
    "A rectangle measures 3 cm by 5 cm. You double its length and its width. How many times the original area is the new area?",
    "长方形长5厘米、宽3厘米。如果长和宽都翻倍，面积变成原来的多少倍？",
    [
      "2|2倍",
      "3|3倍",
      "4|4倍",
      "8|8倍"
    ],
    2
  ],
  [
    "A locked door has two clues: the code is a two-digit multiple of 5 greater than 40 but less than 60, and the digits sum to 9. Which code works?",
    "门锁密码是一个大于40、小于60的两位数。它是5的倍数，两个数字相加等于9。密码是什么？",
    [
      "45|45",
      "50|50",
      "65|65",
      "90|90"
    ],
    0
  ],
  ["A sign has six arrows: ↑ ↑ → ↑ ↑ →. Repeat the same three-arrow pattern. Which arrow comes next?","路牌上有六个箭头：↑ ↑ → ↑ ↑ →。按相同的三个箭头循环，下一个是什么？",["↑|↑","→|→","↓|↓","←|←"],0],
  ["A row of cards shows ★1, ●2, ★3, ●4, ★5. Keep cards that have a star AND an even number. How many remain?","五张卡片依次是 ★1、●2、★3、●4、★5。只留下画着星星、数字又是偶数的卡片。还剩几张？",["3|3","0|0","2|2","1|1"],1],
  ["The letters TOP appear in reverse order in a mirror. Which letter is on the far right in the reflection?","招牌上写着 TOP。镜中三个字母的左右顺序正好相反。镜中最右边对应原来的哪个字母？",["P|P","O|O","T|T","None|没有字母"],2],
  ["A museum label says 'Do not count the red circles.' The display has 4 red circles, 2 blue circles and 3 red squares. How many shapes should you count?","图中有4个红色圆形、2个蓝色圆形和3个红色正方形。除了红色圆形，其他图形都要数。你会数到几个？",["2|2","3|3","4|4","5|5"],3],
  ["Four tiles form a square: top row A B, bottom row C D. Rotate the whole square 90 degrees clockwise. Which tile is now at top right?","四个小方格拼成一个正方形。从左到右，上排是 A、B，下排是 C、D。整个正方形顺时针转90度后，哪一格在右上角？",["A|A","B|B","C|C","D|D"],0],
  ["Only the four corners and the centre of a 3-by-3 grid are filled. How many other filled cells share an edge with the centre cell?","一幅3×3方格图只有四个角与中心格涂色。与中心格共用一条边的涂色格有几个？",["4|4","0|0","1|1","2|2"],1],
  ["Four friends choose different drinks: tea, cocoa, juice and water. Remy chooses cocoa. Imani chooses neither tea nor water. Noor chooses water. What does Imani choose?","四位朋友各选一种不同饮品：茶、可可、果汁、水。雷米选可可，伊玛妮不选茶也不选水，努尔选水。伊玛妮选什么？",["Tea|茶","Cocoa|可可","Juice|果汁","Water|水"],2],
  ["A robot starts at the left end of the middle row of a 3-by-3 grid. It must reach the right end of that row. The centre is blocked. Each move is one square up, down, left or right. What is the minimum number of moves?","在 3×3 的方格中，机器人要从中间一排的最左格走到最右格。正中间那格不能走。每步只能向上、下、左或右走一格。最少要走几步？",["2|2","3|3","5|5","4|4"],3],
  ["Which two compass directions are exactly opposite each other?","哪一组里的两个方向正好相反？",["Northwest and southeast|西北与东南","North and east|北与东","Southwest and northwest|西南与西北","East and northeast|东与东北"],0],
  ["Four cards show 2, 5, 8, 11. Pick exactly two cards whose sum is 13 and whose difference is 3. Which pair works?","四张卡分别写着2、5、8、11。恰好选两张，使两数之和为13、相差3。选哪两张？",["2 and 11|2和11","5 and 8|5和8","2 and 8|2和8","5 and 11|5和11"],1],
  ["An exhibition badge is hidden in exactly one of drawers A, B and C. Exactly two notes are true: A says 'Badge in B'; B says 'Badge not in C'; C says 'Badge in C'. Where is the badge?","徽章藏在 A、B、C 三个抽屉中的一个。有三条线索，恰好两条是真的。① 在 B。② 不在 C。③ 在 C。徽章藏在哪儿？",["Drawer C|C抽屉","Drawer A|A抽屉","Cannot tell|无法确定","Drawer B|B抽屉"],3],
  ["Three display lights A, B and C start off. Button X toggles A and B; Y toggles B and C. Press X, Y, X. Which lights are now on?","A、B、C 三盏灯起初都不亮。X 控制 A 和 B，Y 控制 B 和 C。每按一次，对应的灯原来亮着的就灭，原来灭着的就亮。依次按 X、Y、X，最后哪些灯亮着？",["A and B|A和B","A and C|A和C","B and C|B和C","All three|全部"],2],
  ["A 4-by-4 paper grid is folded left half onto right, then top half onto bottom, without rotation. A hole is punched through all layers in the lower-right corner cell. Unfold it. Which cells have holes?","把 4×4 方格纸的左半边向右对折，再把上半边向下对折，全程不转动纸张。在折好后右下角那一格的中心打孔，一次打穿所有纸层。展开后，哪些格子有孔？",["Only the center four|中间四格","All four corners|四个角格","The whole bottom row|最下排四格","Two diagonal corners|对角两个角格"],1],
  ["Five parcels are lined up in an unknown order. Their colours are blue, orange, silver, green and purple. Orange is in the middle. Silver is immediately to its left. Green is at the right end. Purple is at neither end. Which parcel is immediately to the left of silver?","五个包裹排成一排，蓝、橙、银、绿、紫各一个。橙色在正中间，银色紧挨着橙色的左边。绿色在最右边，紫色不在两端。银色左边的包裹是什么颜色？",["Purple|紫色","Orange|橙色","Green|绿色","Blue|蓝色"],3],
  ["A 3-by-3 mosaic has exactly one filled cell per row and per column. The top row's filled cell is in the middle. The bottom row's filled cell is not on the right. Where is the middle row's filled cell?","在 3×3 的方格中，每行每列都恰好有一格涂色。上排涂的是中间那格，下排涂的不是最右边那格。中间一排涂的是哪一格？",["Right|右边","Left|左边","Middle|中间","Cannot tell|无法确定"],0],
  ["A code has three distinct digits from 1, 2, 3, 4. The first digit is twice the last digit; the middle digit is one greater than the last digit. Which code fits?","从1、2、3、4中选三个不同的数字，组成一组密码。首位是末位的两倍，中间那一位比末位大1。哪组密码符合条件？",["231|231","321|321","432|432","421|421"],2],
  ["Read each row of beads from left to right, then from right to left. Which row changes when you reverse it?","从左往右和从右往左各读一遍。哪串珠子的图案顺序会变？",["●▲■▲●|●▲■▲●","■●▲■●|■●▲■●","▲●■●▲|▲●■●▲","●■▲■●|●■▲■●"],1],
  ["A courier visits a gallery one evening. The entrance clock is 4 minutes fast and shows 18:06 on arrival. The exit clock is 3 minutes slow and shows 18:11 on departure. How long was the courier inside?","快递员走进画廊时，入口的钟显示 18:06，这座钟快了4分钟。当天离开时，出口的钟显示 18:11，这座钟慢了3分钟。快递员在画廊里待了多久？",["12 min|12分钟","5 min|5分钟","6 min|6分钟","9 min|9分钟"],0],
  ["Four friends, A, B, C and D, exchanged anonymous notes. Each sent one and received one. No one wrote to themselves. A wrote to B, and C wrote to A. Who wrote to D?","A、B、C、D 四人互递匿名纸条，每人各写一张、收到一张，不能写给自己。查出 A 写给了 B，C 写给了 A。D 收到的纸条是谁写的？",["A|A","B|B","C|C","D|D"],1],
  ["The total on a bill is correct, but one digit to the left of the equals sign is wrong. The bill reads 34 × 17 + 89 = 565. Which change fixes the bill?","账单上印着“34 × 17 + 89 = 565”。总额565正确，等号左边恰好印错了一位数字。该怎么改？",["17 → 14|17 → 14","34 → 24|34 → 24","17 → 37|17 → 37","89 → 79|89 → 79"],0],
  ["A cube has one symbol per face: ● ▲ ■ ★ ◆ ○, each used once. Three photos show the faces meeting at three corners: ●▲■, ●▲★, ●★◆. Which symbol is opposite ○?","正方体的六个面分别标着 ● ▲ ■ ★ ◆ ○。在三个不同的顶点，相交的三个面分别是 ●▲■、●▲★ 和 ●★◆。哪个符号和 ○ 正好相对？",["▲|▲","★|★","■|■","●|●"],3],
  ["Four photos taken within ten minutes around midnight have lost their dates. Their times are 00:02, 23:56, 23:59 and 00:00. Which photo was taken second?","同一晚临近午夜时拍了四张照片，前后不到10分钟。日期被抹去了，只剩 00:02、23:56、23:59 和 00:00。按拍摄先后排序，第二张是几点拍的？",["00:00|00:00","00:02|00:02","23:59|23:59","23:56|23:56"],2],
  ["One theatre mask is still on loan. Each letter represents the person who borrowed or returned one mask. The loan list reads B D A C D A B. The return list reads A B D A C B. Who still has a mask?","剧团有一副面具还没收回来。每借出或收回一副面具，就记下借用人的代号。借出记录是 B D A C D A B，归还记录是 A B D A C B。谁还有一副没还？",["A|A","B|B","D|D","C|C"],2],
  ["Two ink blots hide the same digit on a receipt. 4□7 + □68 = 1135. Which digit belongs in both squares?","小票上两处墨迹遮住了同一个数字。4□7 + □68 = 1135。两个方框里都该填几？",["4|4","5|5","6|6","7|7"],2],
  ["Read left to right. A robot moves one square per arrow: ↑ → ↑ ↓ ← ↑. Reverse one arrow to return to the start on move 6 without revisiting any square sooner. Which step?","机器人依次走 ↑ → ↑ ↓ ← ↑，每步走一格。只能把一个箭头改成相反方向。该改第几步，才能到第6步才回到起点，途中也不重复经过其他格子？",["1|1","4|4","3|3","6|6"],2],
  ["A vault opened at the start of a minute, after 21:04 and before 21:09. Its bell rang 4 to 6 minutes later, including both limits. A clock running 2 minutes fast showed 21:11 when the bell rang. What time did the vault open?","金库在 21:04 之后、21:09 之前开门，当时秒数正好为零。开门后过了4、5或6分钟，铃声响起。这时一座快了2分钟的钟显示 21:11。金库几点开的门？",["21:05|21:05","21:04|21:04","21:06|21:06","21:07|21:07"],0],
  ["Someone altered a poster. A single gold stamp mark crosses the edge of a red sticker onto the poster. Blue tape covers part of the mark. Nothing was moved. What was added second?","有人在海报上贴了红贴纸、贴了蓝胶带、盖了金章，顺序不明。每件事只做一次，贴好后没有挪动。金色印迹从海报延伸到红贴纸上，一部分又被蓝胶带盖住。第二步做了什么？",["Gold stamp|盖金章","Red sticker|贴红贴纸","Blue tape|贴蓝胶带","Impossible to tell|无法判断"],0],
  ["Box A holds only 26 star cards. Box B holds only 17 moon cards. Move 8 cards from A to B, then move any 5 of the 25 cards in B to A. How many more stars are in B than moons in A?","甲盒原本只有26张星星卡，乙盒只有17张月亮卡。从甲移8张到乙，再从乙盒的全部25张卡中任选5张移到甲盒。乙盒的星星卡比甲盒的月亮卡多几张？",["0|0","3|3","5|5","8|8"],1],
  ["In ●●●○●○○○○, how many adjacent pairs match? Count overlaps. For example, ●●● has two pairs.","●●●○●○○○○ 中有几对相邻且相同的圆点？允许重叠，例如 ●●● 算两对。",["5|5","3|3","4|4","7|7"],0],
  ["One signal takes 4 seconds to reach A, 9 to reach B and 6 to reach C. They log its arrival at 21:00:02, 21:00:08 and 21:00:04 respectively. Exactly one clock is wrong. What time should that clock have shown?","同一信号传到 A、B、C 三站分别要4秒、9秒和6秒。A 记录的接收时间是 21:00:02，B 是 21:00:08，C 是 21:00:04。只有一站的钟不准。那一站收到信号时，正确时间是几点？",["20:59:58|20:59:58","21:00:07|21:00:07","21:00:09|21:00:09","21:00:03|21:00:03"],1],
  ["Of four seals A–D, three weigh the same. One fake is heavier or lighter. A+B outweighs C+D. A+C is lighter than B+D. A+D outweighs B+C. Which seal is fake, and how does it differ?","A、B、C、D 四枚印章中，三枚真品等重，一枚赝品偏重或偏轻。A+B 比 C+D 重，A+C 比 B+D 轻，A+D 比 B+C 重。哪枚是赝品，重量有何不同？",["A is heavier|A 偏重","B is heavier|B 偏重","C is lighter|C 偏轻","D is lighter|D 偏轻"],2],
  ["At the rink you pay 24 credits for skates, including an 8-credit deposit. On return you get only 6 credits back. With no other payments, what did skating cost you in credits?","租冰鞋时，你付了24点，其中包括8点押金。还鞋时只拿回6点，没有其他收支。这次租鞋实际花了多少点？",["16|16","22|22","26|26","18|18"],3],
  ["The sign reads ← ↑ → →. Flip the whole image left to right, as in a mirror. What do you see?","路牌上的箭头从左到右是 ← ↑ → →。把整张图左右翻转后，从左到右看到的箭头是哪一组？",["→ → ↑ ←|→ → ↑ ←","→ ↑ ← ←|→ ↑ ← ←","← ↓ → →|← ↓ → →","← ← ↑ →|← ← ↑ →"],3],
  ["An uncut video shows a countdown in real seconds. A door opens with 48 seconds left and closes with 12 left. You watch at 1.5× speed. How long does the door stay open on your screen?","一段未经剪辑的录像里，计时器按实际秒数倒计时。还剩48秒时门打开，还剩12秒时门关上。用1.5倍速回放，从看到门打开到看到门关上，你要等几秒？",["18 s|18秒","36 s|36秒","54 s|54秒","24 s|24秒"],3],
  ["A lost film strip had six frames, A to F, each used once. Three photos show consecutive frames: DAF, BEF, EBC. Each photo may read backwards. Which two frames were in the middle?","一段胶片有六帧，分别标为 A 到 F，各出现一次。三张照片分别拍到连续三帧 DAF、BEF 和 EBC。每张照片都可能是正着拍，也可能是反着拍。胶片正中间是哪两帧？",["A and F|A 和 F","B and E|B 和 E","A and D|A 和 D","E and F|E 和 F"],3],
  ["A gives B enough cards to double B’s pile. B then doubles C’s pile, and finally C doubles A’s pile. Each gives cards from their own pile, using the pile sizes at that moment. They finish with 24 cards each. How many cards did A have at the start?","三人依次送卡片。甲给乙，接着乙给丙，最后丙给甲。每次都从自己的卡片中拿出一些，张数正好等于对方当时的卡片数。最后三人各有24张。甲起初有几张？",["30|30","33|33","36|36","42|42"],1]
];
const FREE_FEATURED_EXPLANATIONS = new Map([
  [
    "Three runners finish in order. Maya finishes ahead of Leo, and Leo ahead of Nina. Who finishes second?",
    [
      "Leo is behind Maya and ahead of Nina, so he is second.",
      "里奥在玛雅之后、妮娜之前，因此是第二名。"
    ]
  ],
  [
    "A two-digit lock code has digits adding to 9. The tens digit is twice the ones digit. What is the code?",
    [
      "The ones digit counts once and the tens digit counts twice as much. Divide 9 by 3 to get 3, then double it to get 6. The code is 63.",
      "把个位数字看作一份，十位数字就是两份。三份相加得9，所以个位是3，十位是6，密码是63。"
    ]
  ],
  [
    "A robot faces north, then makes three right-angle turns to the right. Which way does it face?",
    [
      "North to east, south, then west.",
      "从北转向东，再转向南，最后转向西。"
    ]
  ],
  [
    "A bag contains three red tokens and two blue ones. Draw one at a time without looking or putting any back. How many must you draw to guarantee two of the same color?",
    [
      "Two draws might give one of each color. If they do, the third token must match one of them. If the first two match, you already have a pair.",
      "前两枚可能一红一蓝，这时第三枚一定能和其中一枚配对。如果前两枚已经同色，就更早凑成了一对。"
    ]
  ],
  [
    "Four books stand on a shelf. Red is first; yellow is last; green stands immediately after blue. Which book is second?",
    [
      "Only red, blue, green, yellow satisfies every clue.",
      "唯一符合全部条件的顺序是红、蓝、绿、黄。"
    ]
  ],
  [
    "The first message goes out at 08:00. A new message goes out every 12 minutes after that. When is the fourth message sent?",
    [
      "The first message is at 08:00; the fourth follows three intervals of 12 minutes.",
      "第一条在08:00，第四条经过三个12分钟间隔，于08:36发送。"
    ]
  ],
  [
    "In the sequence A, C, F, J, O, each jump in the alphabet is one place longer than the previous jump. Which letter comes next?",
    [
      "The jumps are 2, 3, 4 and 5 places. Move 6 places past O to reach U.",
      "从 A 到 C 走2步，接着分别走3、4、5步。再从 O 往后数6个字母，依次是 P、Q、R、S、T、U。"
    ]
  ],
  [
    "A row of four lights starts off. You toggle light 1, then light 2, then light 1 again. Which light remains on?",
    [
      "Light 1 is toggled twice and ends off. Light 2 is toggled once and stays on.",
      "第1盏切换两次后关闭，第2盏只切换一次，所以亮着。"
    ]
  ],
  [
    "If today is Tuesday, what day will it be ten days from now?",
    [
      "Ten days is one full week plus three days, so Tuesday becomes Friday.",
      "十天等于一周加三天，星期二往后三天是星期五。"
    ]
  ],
  [
    "One box contains 12 pencils and another box is empty. You move 5 pencils from the first box to the second. How many pencils are in the two boxes altogether?",
    [
      "Moving pencils changes their location, not the total.",
      "移动铅笔只改变位置，总数仍为12。"
    ]
  ],
  [
    "Which pair of numbers makes 15, if one number is exactly twice the other?",
    [
      "5 plus 10 is 15, and 10 is twice 5.",
      "5加10等于15，且10是5的两倍。"
    ]
  ],
  [
    "A prize is in one of three envelopes numbered 1, 2 and 3. It is in neither 1 nor 3. Which envelope contains it?",
    [
      "Only envelope 2 is left after excluding 1 and 3.",
      "排除1号与3号，奖品只可能在2号。"
    ]
  ],
  [
    "Each stair is 15 cm higher than the one below it. How much higher is the fifth step than the first?",
    [
      "Four rises times 15 cm equals 60 cm.",
      "四段高度差，每段15厘米，共60厘米。"
    ]
  ],
  [
    "A three-digit code uses 2, 4 and 7 once each. It is even and greater than 700. Which option lists all the codes that fit?",
    [
      "Both 724 and 742 begin with 7 and end in an even digit.",
      "724和742都以7开头并以偶数结尾，都满足条件。"
    ]
  ],
  [
    "A painter mixes equal amounts of blue and yellow paint. Which colour is most commonly produced?",
    [
      "In ordinary pigment mixing, blue and yellow usually make green.",
      "按一般颜料混色规律，蓝色加黄色通常得到绿色。"
    ]
  ],
  [
    "A farmer has chickens and rabbits: five heads and fourteen legs in total. How many rabbits?",
    [
      "Two rabbits have eight legs and three chickens have six, totalling fourteen.",
      "2只兔子有8条腿，3只鸡有6条腿，总共14条。"
    ]
  ],
  [
    "Five friends each shake hands with every other friend exactly once. How many handshakes?",
    [
      "Each of the five friends shakes hands with four others. That counts every handshake twice, so the total is 5 × 4 ÷ 2 = 10.",
      "每个人都要和另外4人握手。按人头算，每次握手会算两遍，所以总共是 5 × 4 ÷ 2 = 10 次。"
    ]
  ],
  [
    "One of three boxes holds a key. Exactly one note is true: A says 'key in B'; B says 'key in C'; C says 'key not in C'. Where is the key?",
    [
      "The notes on B and C contradict each other, so exactly one of them is true. The note on A must be false. That rules out B but leaves both A and C possible.",
      "B和C的纸条正好一真一假，所以A的纸条一定是假话。只能排除B，钥匙在A或C都符合条件。"
    ]
  ],
  [
    "A train departs at 09:45 and arrives 1 hour 35 minutes later. When does it arrive?",
    [
      "From 09:45, one hour is 10:45 and thirty-five more minutes is 11:20.",
      "09:45加1小时为10:45，再加35分钟到11:20。"
    ]
  ],
  [
    "A square paper is folded exactly in half twice. How many equal layers are stacked?",
    [
      "Each fold doubles the number of layers: one to two to four.",
      "每对折一次层数翻倍：1层、2层、4层。"
    ]
  ],
  [
    "Which is certain when you roll a standard six-sided die?",
    [
      "Every face on a standard die is numbered one through six.",
      "标准六面骰子的点数只有1到6，因此一定小于7。"
    ]
  ],
  [
    "Four people stand in line. Anna is ahead of Ben, Ben is ahead of Cara, and Dan is behind Cara. Who is last?",
    [
      "The order must be Anna, Ben, Cara, then Dan.",
      "顺序必然是安娜、本、卡拉、丹。"
    ]
  ],
  [
    "A store gives you one free pen for every two identical $4 pens you pay for. How much do you pay to take home six pens in all?",
    [
      "For every three pens you pay for two. Six pens cost four times four dollars.",
      "每3支笔只付2支的钱。6支分成两组，只要付4支的钱，共 4 × 4 = 16 美元。"
    ]
  ],
  [
    "A sealed envelope contains a number from 1 to 10. You are told it is even and greater than 6. Which numbers remain possible?",
    [
      "Among the even numbers, only eight and ten are greater than six.",
      "从1到10的偶数有2、4、6、8、10，其中大于6的只有8和10。"
    ]
  ],
  [
    "A snail starts at the foot of a 5-metre wall. It climbs 3 metres each day and slips back 2 metres each night. On which day does it first reach the top?",
    [
      "It is at one metre after the first night and two after the second; on day three it reaches five before slipping.",
      "第一晚后在1米，第二晚后在2米，第三天白天爬到5米，已抵达墙顶。"
    ]
  ],
  [
    "Starting with the third term, each number is the sum of the two just before it. What follows 1, 1, 2, 3, 5, 8?",
    [
      "The last two terms are 5 and 8. Adding them gives 13.",
      "最后两个数是5和8，相加得到 5 + 8 = 13。"
    ]
  ],
  [
    "A 24-hour clock reads 23:50. What time is it twenty minutes later?",
    [
      "Ten minutes reaches midnight and ten more gives 00:10.",
      "10分钟到午夜，再过10分钟为00:10。"
    ]
  ],
  [
    "A drawer holds four black socks and four white socks. What is the fewest you must take out without looking to guarantee two of the same color?",
    [
      "The first two socks could be different colors. In that case the third sock must match one of them. Three socks always include a matching pair.",
      "前两只袜子可能一黑一白，这时第三只一定能和其中一只配成同色的一双。如果前两只就是同色，已经配成一双了。"
    ]
  ],
  [
    "Two identical right triangles are joined along their entire longest sides without overlapping. You may line up the ends either way. Which statement about the resulting shape is correct?",
    [
      "If both triangles are 45°–45°–90° triangles, they form a square. With unequal legs, one alignment gives a non-square rectangle and the other gives a kite. The shared side leaves four outer edges.",
      "两块等腰直角三角形沿斜边拼起来是正方形。如果两条直角边不等长，一种拼法能拼出长方形，另一种能拼出风筝形。外边始终只有四条。"
    ]
  ],
  [
    "A coin is hidden under one of three cups, A, B or C, with equal probability. You decide to check A first and find it empty. What is the probability the coin is under B?",
    [
      "Only B and C remain, and both were equally likely before looking under A.",
      "排除A后只剩B和C，二者原先机会相同，因此各有二分之一概率。"
    ]
  ],
  [
    "Which word is an anagram of LISTEN?",
    [
      "SILENT uses exactly the same six letters as LISTEN.",
      "SILENT与LISTEN恰好由相同的六个英文字母组成。"
    ]
  ],
  [
    "A gardener plants a tree at each corner of a square garden. How many trees are needed?",
    [
      "A square has four corners.",
      "正方形恰好有四个角，因此每个角种一棵，一共需要四棵树。"
    ]
  ],
  [
    "Alex says, “Blair did it.” Blair says, “I didn’t do it.” Both are talking about the same incident. Can both statements be true?",
    [
      "If Blair did it, Alex tells the truth and Blair lies; otherwise Alex lies and Blair tells the truth. The statements are opposites.",
      "两句话说的是同一件事，意思正好相反。无论布莱尔有没有做，都只有一句是真话。"
    ]
  ],
  [
    "A password has exactly three digits. The first is 4, the second is 1 more than the first, and the last is 2 less than the second. What is it?",
    [
      "The digits are 4, 5 and 3, giving 453.",
      "三位依次是4、5、3，因此密码为453。"
    ]
  ],
  [
    "You have three identical boxes. One contains a prize. Choosing randomly, what is your chance of winning on the first pick?",
    [
      "Only one of the three equally likely boxes contains the prize.",
      "三个盒子被选中的机会相同，只有一个盒子里有奖品，所以选中的概率是三分之一。"
    ]
  ],
  [
    "Six people meet. Each pair has one conversation, just the two of them. How many conversations take place?",
    [
      "Each of the six people takes part in five conversations. Each conversation has two people, so the total is 6 × 5 ÷ 2 = 15.",
      "每个人都参加了5次交谈，每次交谈有两个人。总次数是 6 × 5 ÷ 2 = 15。"
    ]
  ],
  [
    "A bridge holds at most 200 kg. Two people weigh 90 kg and 120 kg. Can they cross simultaneously?",
    [
      "Their combined weight is 210 kg, exceeding the limit.",
      "两人总重210公斤，超过200公斤承重限制。"
    ]
  ],
  [
    "A game gives 3 points for a win and 1 for a draw. How many points do two wins and one draw earn?",
    [
      "Two wins yield six points and one draw adds one: seven.",
      "两场胜利共6分，加上一场平局1分，总计7分。"
    ]
  ],
  [
    "In a code, each letter shifts forward one place: CAT becomes DBU. What does DOG become?",
    [
      "D shifts to E, O to P, and G to H.",
      "D变E，O变P，G变H，所以结果为EPH。"
    ]
  ],
  [
    "A 4 by 4 grid has how many small unit squares?",
    [
      "Four rows of four unit squares give sixteen unit squares.",
      "每行4个，共4行，即16个最小方格。"
    ]
  ],
  [
    "An arrow turns 90 degrees clockwise each step: ↑, →, ↓, ←. What comes next?",
    [
      "Four quarter-turns complete a full circle, so the arrow points up again.",
      "四次顺时针转90度恰好转满一圈，所以下一个箭头再次朝上。"
    ]
  ],
  [
    "The same three symbols repeat in order. What comes after ▲ ● ■ ▲ ● ■ ▲?",
    [
      "Each block repeats triangle, circle, square; after the triangle comes the circle.",
      "每组三个符号按三角形、圆形、正方形重复，三角形后面是圆形。"
    ]
  ],
  [
    "A black and white checkerboard has 3 rows and 3 columns, starting black at the top-left. How many black squares?",
    [
      "The first and last rows each have two black squares; the middle row has one.",
      "第一行和第三行各有两个黑格，中间一行有一个，总共五个。"
    ]
  ],
  [
    "A shape rotates 180 degrees. Which arrow does ↗ become?",
    [
      "A half-turn reverses both the horizontal and vertical directions, making ↙.",
      "旋转半圈会让水平和垂直方向同时反转，↗因此变为↙。"
    ]
  ],
  [
    "Fill a 2 × 2 grid in alphabetical order, reading each row from left to right, top row first. The top row is A B. The bottom row starts with C. Which letter goes in the last cell?",
    [
      "Reading the cells in row order gives A, B, C, D.",
      "依次按行阅读四个格子，字母顺序就是A、B、C、D。"
    ]
  ],
  [
    "A square has one diagonal drawn from its top-left corner to its bottom-right. How many triangular regions are formed?",
    [
      "One diagonal divides the square into exactly two triangular regions.",
      "一条对角线把正方形分成两个全等的三角形区域。"
    ]
  ],
  [
    "A cube has six faces. You paint only its top and bottom faces red. How many faces remain unpainted?",
    [
      "Only two of the six faces are painted, leaving four unpainted.",
      "六个面中只有上面和下面两个涂色，因此还剩四个面。"
    ]
  ],
  [
    "A pattern doubles the number of dots each step: ●, ●●, ●●●●. How many dots belong in the next group?",
    [
      "The groups contain one, two and four dots, so the next contains eight.",
      "前三组依次有1、2、4个圆点，数量翻倍，下一组有8个。"
    ]
  ],
  [
    "In a 4 × 4 grid, you shade the top row and the leftmost column. How many different cells are shaded?",
    [
      "The row has four cells and the column has four, but their shared corner counts once: 4+4−1=7.",
      "第一行4格、第一列4格，左上角重复计算一次，合计4+4−1＝7格。"
    ]
  ],
  [
    "A clock's minute hand starts at 12 and rotates 90 degrees clockwise. Which number does it point to?",
    [
      "A right-angle clockwise turn from 12 points to 3.",
      "从12的位置顺时针转四分之一圈，即90度，会指向3。"
    ]
  ],
  [
    "The clue says: 'The prize is behind a door whose number is even and greater than 3.' Doors are numbered 1 to 5. Which door must it be?",
    [
      "Among the numbers one to five, only four is both even and greater than three.",
      "1到5中只有数字4既是偶数，又大于3，所以只能是4号门。"
    ]
  ],
  [
    "A museum has a red room, a blue room and a green room arranged in a row. The blue room is not first. The green room comes immediately after the blue room. What is the order?",
    [
      "Blue cannot be first, and it must be followed by Green. They occupy positions two and three.",
      "蓝色不在第一位且后面必须紧跟绿色，因此只能依次是红、蓝、绿。"
    ]
  ],
  [
    "Two friends each have a key. Only one key opens the gate. You try the first key and it fails. Which key should you try next?",
    [
      "If exactly one of the two keys works and the first failed, the second must work.",
      "已知两把中恰好有一把有效，而第一把失败，另一把就是可用的。"
    ]
  ],
  [
    "Four students finish a contest. Priya finishes ahead of Omar, Omar ahead of Sam, and Sam ahead of Tess. Who comes third?",
    [
      "The order is Priya, Omar, Sam, Tess, so Sam is in third place.",
      "顺序是普丽雅、奥马尔、萨姆、泰丝，因此第三名是萨姆。"
    ]
  ],
  [
    "A baker fills four trays with six cookies each, then sells seven cookies. How many remain?",
    [
      "Four trays hold 24 cookies; after selling seven, 17 remain.",
      "四盘共有4×6＝24块饼干，卖出7块，还剩17块。"
    ]
  ],
  [
    "You have a single 10-minute sand timer. It has just finished. If you flip it immediately, how many minutes until it empties again?",
    [
      "Turning over a completely emptied ten-minute timer starts a full ten-minute interval.",
      "一个完全漏完的10分钟沙漏翻转后，又重新开始完整的10分钟计时。"
    ]
  ],
  [
    "Exactly one of paths A, B and C is safe. Paths A and B are unsafe. Which path is safe?",
    [
      "The only remaining path is C, so it must be the safe path.",
      "三条路中排除了A和B，唯一剩下的C必然是安全路线。"
    ]
  ],
  [
    "A group of nine players forms three teams of equal size. How many players are on each team?",
    [
      "Nine players divided equally among three teams gives three per team.",
      "9个人平均分给3支队伍，9除以3等于3人。"
    ]
  ],
  [
    "A shop sells a puzzle for $12 and offers $3 off. You pay with a $20 note. How much change should you receive?",
    [
      "The discounted price is nine dollars, so twenty minus nine leaves eleven.",
      "原价12美元减优惠3美元后实付9美元，20美元找零11美元。"
    ]
  ],
  [
    "A message reads 'MEET AT FOUR'. You remove all spaces. How many letters remain?",
    [
      "MEET has four letters, AT has two and FOUR has four, totalling ten.",
      "MEET有4个字母，AT有2个，FOUR有4个，总数是10个。"
    ]
  ],
  [
    "A room has four corners, with exactly one cat sitting in each corner. How many cats are sitting in the corners?",
    [
      "There is exactly one cat per corner, and the room has four corners.",
      "房间共有四个角，每个角只有一只猫，所以一共有四只。"
    ]
  ],
  [
    "Three signs say: 'Turn left', 'Turn right', 'Go straight'. You are instructed to ignore the first and last signs. Which direction remains?",
    [
      "Ignoring the first and third signs leaves the middle sign, Turn right.",
      "排除第一和第三块路牌后，只剩中间那块“右转”。"
    ]
  ],
  [
    "A phone is charged from 20% to 65%, then loses 15 percentage points. What percentage remains?",
    [
      "Subtract 15 percentage points from 65%, leaving 50%.",
      "从65%扣掉15个百分点，剩下50%电量。"
    ]
  ],
  [
    "A library's shelves are numbered 11 through 15, inclusive. How many shelves is that?",
    [
      "The shelf numbers are 11, 12, 13, 14 and 15: five shelves.",
      "从11到15依次有11、12、13、14、15五个编号，所以共5个书架。"
    ]
  ],
  [
    "An 8-seat table has three empty seats after everyone sits down. How many people are seated?",
    [
      "Eight seats minus three empty seats gives five occupied seats.",
      "8个座位减去3个空位，共有5个座位坐了人。"
    ]
  ],
  [
    "Cut a square into equal left and right halves. Cut each half horizontally into two equal pieces. How many equal pieces do you have now?",
    [
      "Two equal vertical halves, each split into two equal parts, create four regions.",
      "先分成左右两半，每半再分上下两份，因此共四个相等区域。"
    ]
  ],
  [
    "Replace each letter in CODE with the next letter in the alphabet. What do you get?",
    [
      "C becomes D, O becomes P, D becomes E, and E becomes F.",
      "C变D，O变P，D变E，E变F，因此答案为DPEF。"
    ]
  ],
  [
    "A 24-hour digital clock shows 12:59. What will it show exactly two minutes later?",
    [
      "One minute brings the time to 13:00 and another minute to 13:01.",
      "过一分钟是13:00，再过一分钟就是13:01。"
    ]
  ],
  [
    "A puzzle board has six tiles numbered 1 through 6. You remove every tile with an even number. How many tiles remain?",
    [
      "Only the odd-numbered tiles one, three and five remain, giving three tiles.",
      "偶数2、4、6都被移走，剩下奇数1、3、5，共3块。"
    ]
  ],
  [
    "A cyclist rides east for 2 km, then west for 2 km on the same straight road. How far is the cyclist from the starting point?",
    [
      "The westward journey exactly cancels the eastward journey, returning to the start.",
      "向西骑行的2公里正好抵消向东骑行的2公里，最终回到起点。"
    ]
  ],
  [
    "A three-digit code uses 1, 2 and 3 once each. It is greater than 200, odd, and its tens digit is 1. Which code fits?",
    [
      "With 1 in the middle, the last digit must be 3 to make the number odd. That leaves 2 for the first digit, giving 213.",
      "十位已经用了1，剩下2和3。要得到奇数，个位只能是3，所以百位是2，密码是213。"
    ]
  ],
  [
    "A team of five chooses a captain and a deputy. They must be different people. How many ways can the two roles be assigned?",
    [
      "Five choices for captain, then four remaining choices for deputy: 5×4=20.",
      "队长有5种选法，副队长有剩下4种，合计5×4＝20种。"
    ]
  ],
  [
    "Three switches are each either on or off. How many distinct switch settings are possible?",
    [
      "Two independent states for each of three switches yield 2×2×2=8.",
      "三个开关各有2种独立状态，组合总数是2×2×2＝8。"
    ]
  ],
  [
    "There are four cards labelled A, B, C, D. You choose two without regard to order. How many pairs can be formed?",
    [
      "The six pairs are AB, AC, AD, BC, BD and CD.",
      "所有组合为AB、AC、AD、BC、BD、CD，共6组。"
    ]
  ],
  [
    "A lighthouse flashes every 7 seconds. The first flash is at 12:00:00. When is the sixth flash?",
    [
      "Six flashes are separated by five intervals, so 5×7=35 seconds pass.",
      "从第1次到第6次只有5段间隔，共5×7＝35秒。"
    ]
  ],
  [
    "A prize is hidden in exactly one of five boxes. You open four and find them empty. Where must the prize be?",
    [
      "All four inspected boxes are empty, leaving only the fifth box.",
      "四个打开的盒子都为空，所以奖品只可能在剩下的第五个盒子。"
    ]
  ],
  [
    "You roll two standard six-sided dice numbered 1 through 6. Which total is impossible?",
    [
      "The largest total is six plus six, which equals twelve.",
      "两枚骰子最高分别为6点，因此最大总和为12，不可能掷出13。"
    ]
  ],
  [
    "If all zogs are blips and no blips are red, can a zog be red?",
    [
      "Every zog is a blip and no blip is red, so no zog can be red.",
      "佐格都是布利普，布利普都不是红色，因此佐格也不可能是红色。"
    ]
  ],
  [
    "Ten balls look alike. Nine weigh the same and one is lighter. A balance scale shows which side is lighter or whether the sides balance. What is the fewest weighings you need to guarantee finding the lighter ball?",
    [
      "Two weighings have at most 3 × 3 = 9 outcomes, too few for 10 balls. Weigh four against four. If they balance, compare the two left out. Otherwise split the lighter four into two pairs, compare the pairs and then compare the two balls in the lighter pair. Three weighings always suffice.",
      "每次称有3种结果，称两次最多区分9种情况，分不出10个球。先称4个对4个。若平衡，就比较剩下的两个。若不平衡，把较轻的4个分成两对再称，最后比较较轻那一对里的两个球。最多称3次就能找到。"
    ]
  ],
  [
    "A four-digit PIN has no repeated digits. The first digit is zero. How many choices are left for the second digit?",
    [
      "Any digit except the already used zero can fill position two: nine options.",
      "第二位可以选0以外的数字1至9，共9种。"
    ]
  ],
  [
    "Which number belongs in a two-by-two number grid? Top row: 2, 6. Bottom row: 4, ?. Each row's right number is three times its left number.",
    [
      "The second row follows the same rule: four times three equals twelve.",
      "第二行也按相同规则运算：4乘3等于12。"
    ]
  ],
  [
    "An alarm rings at 08:00, then every 15 minutes. How many times does it ring between 08:00 and 09:00 inclusive?",
    [
      "It rings at 08:00, 08:15, 08:30, 08:45 and 09:00: five times.",
      "分别在08:00、08:15、08:30、08:45和09:00响，共5次。"
    ]
  ],
  [
    "A box contains four blue and four green marbles. You draw one at a time without looking or putting any back. How many must you draw to guarantee three of the same color?",
    [
      "You could first draw two of each color. The fifth marble must complete a triple.",
      "前4颗可能刚好是2颗蓝珠和2颗绿珠。第5颗无论是什么颜色，都能凑齐3颗同色的珠子。"
    ]
  ],
  [
    "A rectangle measures 3 cm by 5 cm. You double its length and its width. How many times the original area is the new area?",
    [
      "Doubling length and width multiplies area by two times two, which is four.",
      "长宽各乘2，面积乘数为2×2，所以变成4倍。"
    ]
  ],
  [
    "A locked door has two clues: the code is a two-digit multiple of 5 greater than 40 but less than 60, and the digits sum to 9. Which code works?",
    [
      "The multiples of 5 strictly between 40 and 60 are 45, 50 and 55. Only 45 has digits that add up to 9.",
      "大于40、小于60的5的倍数有45、50、55，只有45的两个数字相加等于9。"
    ]
  ],
  ["A sign has six arrows: ↑ ↑ → ↑ ↑ →. Repeat the same three-arrow pattern. Which arrow comes next?",["The repeating block is ↑ ↑ →. The next block starts with ↑.","每组三个箭头都是↑ ↑ →，下一组从↑开始。"]],
  ["A row of cards shows ★1, ●2, ★3, ●4, ★5. Keep cards that have a star AND an even number. How many remain?",["The stars appear on cards 1, 3 and 5. All three numbers are odd, so no card meets both conditions.","带星星的三张卡上写的是1、3、5，都是奇数，所以一张也不剩。"]],
  ["The letters TOP appear in reverse order in a mirror. Which letter is on the far right in the reflection?",["Read the reflected letters from left to right. They appear in the order P, O, T. The last letter is T.","原来从左到右是 T、O、P，反过来是 P、O、T，最右边是 T。"]],
  ["A museum label says 'Do not count the red circles.' The display has 4 red circles, 2 blue circles and 3 red squares. How many shapes should you count?",["Exclude only red circles. The two blue circles and three red squares remain, making five.","只排除红色圆形，2个蓝圆和3个红方块都要数，共5个。"]],
  ["Four tiles form a square: top row A B, bottom row C D. Rotate the whole square 90 degrees clockwise. Which tile is now at top right?",["The rotated top row is C A and the bottom row is D B, so A is at top right.","旋转后上排是 C、A，下排是 D、B，所以右上角是 A。"]],
  ["Only the four corners and the centre of a 3-by-3 grid are filled. How many other filled cells share an edge with the centre cell?",["Each corner touches the centre at a single point. None shares an edge with it.","四个角上的涂色格只和中心格共用一个顶点，都不共边。"]],
  ["Four friends choose different drinks: tea, cocoa, juice and water. Remy chooses cocoa. Imani chooses neither tea nor water. Noor chooses water. What does Imani choose?",["Cocoa belongs to Remy, and Imani excludes tea and water, leaving juice.","可可已由雷米选走，伊玛妮排除茶和水，所以只剩果汁。"]],
  ["A robot starts at the left end of the middle row of a 3-by-3 grid. It must reach the right end of that row. The centre is blocked. Each move is one square up, down, left or right. What is the minimum number of moves?",["Move up or down once, take two steps to the right, then return to the middle row. That takes four moves.","横向要走两步。绕过中心格还得上下各走一步，所以至少走4步。"]],
  ["Which two compass directions are exactly opposite each other?",["Northwest and southeast are half a turn apart on a compass. That is 180 degrees.","西北和东南正好相差180度。沿着同一条直线往西北走，掉头后就是东南。"]],
  ["Four cards show 2, 5, 8, 11. Pick exactly two cards whose sum is 13 and whose difference is 3. Which pair works?",["Both 2+11 and 5+8 sum to 13, but only 5 and 8 differ by 3.","2+11与5+8都等于13，但只有5与8相差3。"]],
  ["An exhibition badge is hidden in exactly one of drawers A, B and C. Exactly two notes are true: A says 'Badge in B'; B says 'Badge not in C'; C says 'Badge in C'. Where is the badge?",["If the badge is in B, A and B are true; if it is in A or C, only one note is true. So it is in B.","② 和 ③ 的意思正好相反，一定一真一假。要有两条真线索，① 就必须是真的，所以徽章在 B。"]],
  ["Three display lights A, B and C start off. Button X toggles A and B; Y toggles B and C. Press X, Y, X. Which lights are now on?",["The two X presses cancel. One Y press leaves B and C on.","两次X的效果互相抵消，只剩一次Y的效果，B和C亮着。"]],
  ["A 4-by-4 paper grid is folded left half onto right, then top half onto bottom, without rotation. A hole is punched through all layers in the lower-right corner cell. Unfold it. Which cells have holes?",["The folds reflect the bottom-right corner across the horizontal and vertical middle lines, creating a hole in every corner.","右下角经过水平与竖直中线的两次镜像，四个角都会有孔。"]],
  ["Five parcels are lined up in an unknown order. Their colours are blue, orange, silver, green and purple. Orange is in the middle. Silver is immediately to its left. Green is at the right end. Purple is at neither end. Which parcel is immediately to the left of silver?",["Silver is second, orange third and green fifth. Purple cannot go first, so it must be fourth. That leaves blue first.","银色排第二，橙色排第三，绿色排第五。紫色不能在两端，只能排第四，排第一的就是蓝色。"]],
  ["A 3-by-3 mosaic has exactly one filled cell per row and per column. The top row's filled cell is in the middle. The bottom row's filled cell is not on the right. Where is the middle row's filled cell?",["The middle column is taken by the top row; the bottom row must use the left column, leaving the right column for the middle row.","第一行占中列，第三行不能在中列或右列，只能在左列，所以第二行在右列。"]],
  ["A code has three distinct digits from 1, 2, 3, 4. The first digit is twice the last digit; the middle digit is one greater than the last digit. Which code fits?",["If the last digit is 1, the first and middle would both be 2, violating distinctness. With last digit 2, the code is 432.","首位最大是4，所以末位只能是1或2。末位是1时，前两位都会是2。末位是2时，首位是4，中间是3，得到432。"]],
  ["Read each row of beads from left to right, then from right to left. Which row changes when you reverse it?",["Only ■●▲■● has different end beads. In the other rows, the first and last beads match, as do the second and fourth.","只有 ■●▲■● 两端不同。其余三串首尾相同，第二颗和第四颗也相同。"]],
  ["A courier visits a gallery one evening. The entrance clock is 4 minutes fast and shows 18:06 on arrival. The exit clock is 3 minutes slow and shows 18:11 on departure. How long was the courier inside?",["Subtract 4 minutes at the entrance to get 18:02. Add 3 at the exit to get 18:14. The visit lasted 12 minutes.","入口时间减4分钟是 18:02，出口时间加3分钟是 18:14，实际停留了12分钟。"]],
  ["Four friends, A, B, C and D, exchanged anonymous notes. Each sent one and received one. No one wrote to themselves. A wrote to B, and C wrote to A. Who wrote to D?",["B and D still have to send their notes to C and D. D cannot write to D, so D writes to C and B writes to D.","剩下的写信人是 B 和 D，收信人是 C 和 D。D 不能写给自己，只能写给 C，所以给 D 的是 B。"]],
  ["The total on a bill is correct, but one digit to the left of the equals sign is wrong. The bill reads 34 × 17 + 89 = 565. Which change fixes the bill?",["The product alone is 578, so changing 89 cannot work. Subtract 89 to get 476. That is 34 × 14 or 28 × 17. Of these two fixes, only 17 → 14 changes a single digit.","34 × 17 = 578，已超过565，只改89行不通。减去89后，乘积应为476。把17改成14，只动了一位数字，且 34 × 14 + 89 = 565。"]],
  ["A cube has one symbol per face: ● ▲ ■ ★ ◆ ○, each used once. Three photos show the faces meeting at three corners: ●▲■, ●▲★, ●★◆. Which symbol is opposite ○?",["The photos show ● next to ▲, ■, ★ and ◆. A cube face has only four neighbours. That leaves ○ opposite ●.","● 与 ▲、■、★、◆ 都相邻。每个面只有四个邻面，所以剩下的 ○ 就在 ● 的对面。"]],
  ["Four photos taken within ten minutes around midnight have lost their dates. Their times are 00:02, 23:56, 23:59 and 00:00. Which photo was taken second?",["The dates change at midnight. The order is 23:56, 23:59, 00:00, then 00:02.","跨过午夜就换了日期。拍摄顺序为 23:56、23:59、00:00、00:02。"]],
  ["One theatre mask is still on loan. Each letter represents the person who borrowed or returned one mask. The loan list reads B D A C D A B. The return list reads A B D A C B. Who still has a mask?",["A and B each borrowed and returned two. C borrowed and returned one. D borrowed two but returned only one.","A 和 B 各借两副、还两副，C 借一还一。只有 D 借了两副却只还了一副。"]],
  ["Two ink blots hide the same digit on a receipt. 4□7 + □68 = 1135. Which digit belongs in both squares?",["7 + 8 gives 15, so carry 1. The tens column must make 13. The missing digit is 6, and 467 + 668 = 1135.","个位相加，7 + 8 = 15，向十位进1。十位要写3，而 □ + 6 + 1 至少是7，所以和必须是13。填6正好，467 + 668 = 1135。"]],
  ["Read left to right. A robot moves one square per arrow: ↑ → ↑ ↓ ← ↑. Reverse one arrow to return to the start on move 6 without revisiting any square sooner. Which step?",["Moves 3 and 4 undo each other, so one must change. The route ends two squares too high. Reversing step 3 fixes both problems and closes the loop.","第3、4步原路往返，必须改其中一步。终点原本在起点上方两格，要把 ↑ 改为 ↓。改第3步后，路线是 ↑ → ↓ ↓ ← ↑，刚好绕一圈。"]],
  ["A vault opened at the start of a minute, after 21:04 and before 21:09. Its bell rang 4 to 6 minutes later, including both limits. A clock running 2 minutes fast showed 21:11 when the bell rang. What time did the vault open?",["The bell rang at 21:09, so the vault opened between 21:03 and 21:05 inclusive. Only 21:05 is strictly after 21:04.","铃响的实际时间是 21:09，往前推4到6分钟，开门时间在 21:03 至 21:05 之间。只有 21:05 晚于 21:04。"]],
  ["Someone altered a poster. A single gold stamp mark crosses the edge of a red sticker onto the poster. Blue tape covers part of the mark. Nothing was moved. What was added second?",["The red sticker was already there when the gold mark was stamped. The blue tape went over the mark.","金色印迹在红贴纸上面、蓝胶带下面，所以先贴红贴纸，再盖章，最后贴胶带。"]],
  ["Box A holds only 26 star cards. Box B holds only 17 moon cards. Move 8 cards from A to B, then move any 5 of the 25 cards in B to A. How many more stars are in B than moons in A?",["Box A ends up with three fewer cards than it started with. Each moon card that came back accounts for one missing star. Three more stars must still be in B than there are moons in A.","假设从乙拿回的5张全是星星卡，乙就剩3张星星卡，甲没有月亮卡。每改拿一张月亮卡，乙就多留一张星星卡，两边都多一张，差距仍是3张。"]],
  ["In ●●●○●○○○○, how many adjacent pairs match? Count overlaps. For example, ●●● has two pairs.",["The first three solid dots make 2 pairs. The last four hollow dots make 3. No other neighbours match, so there are 5 pairs.","开头三个实心圆有两对，末尾四个空心圆有三对。中间没有相同的相邻圆点，一共五对。"]],
  ["One signal takes 4 seconds to reach A, 9 to reach B and 6 to reach C. They log its arrival at 21:00:02, 21:00:08 and 21:00:04 respectively. Exactly one clock is wrong. What time should that clock have shown?",["Subtract the delays. A and C agree the signal left at 20:59:58. B should show 9 seconds later, at 21:00:07.","减去传输时间，A 和 C 都推得信号在 20:59:58 发出。B 应在9秒后的 21:00:07 收到。"]],
  ["Of four seals A–D, three weigh the same. One fake is heavier or lighter. A+B outweighs C+D. A+C is lighter than B+D. A+D outweighs B+C. Which seal is fake, and how does it differ?",["The heavier pairs are AB, BD and AD. No seal is in all three, so a heavy fake is impossible. Only C is always on the lighter side.","较重的三组是 AB、BD、AD，没有一枚章三次都在重的一侧，排除赝品偏重。只有 C 三次都在轻的一侧。"]],
  ["At the rink you pay 24 credits for skates, including an 8-credit deposit. On return you get only 6 credits back. With no other payments, what did skating cost you in credits?",["You paid 24 and got 6 back. The 8-credit deposit was already part of the 24, so the net cost is 18.","24点里已经包括押金，只需减去退回的6点。实际花了 24 − 6 = 18 点。"]],
  ["The sign reads ← ↑ → →. Flip the whole image left to right, as in a mirror. What do you see?",["Reverse the order to get → → ↑ ←. Then swap left and right arrows. The up arrow still points up, giving ← ← ↑ →.","先倒排成 → → ↑ ←，再将左右箭头换向。向上的不变，得到 ← ← ↑ →。"]],
  ["An uncut video shows a countdown in real seconds. A door opens with 48 seconds left and closes with 12 left. You watch at 1.5× speed. How long does the door stay open on your screen?",["The door was open for 48 − 12 = 36 seconds. At 1.5× speed, you see it open for 36 ÷ 1.5 = 24 seconds.","门实际开了 48 − 12 = 36 秒。用1.5倍速回放，画面中持续了 36 ÷ 1.5 = 24 秒。"]],
  ["A lost film strip had six frames, A to F, each used once. Three photos show consecutive frames: DAF, BEF, EBC. Each photo may read backwards. Which two frames were in the middle?",["Join DAF to FEB, the reverse of BEF, at F. EBC completes DAFEBC. Reversing the entire strip still leaves F and E in the middle.","将 BEF 倒读为 FEB，在 F 处与 DAF 相接，再接上 EBC，得到 DAFEBC。整条倒过来，中间仍是 F 和 E。"]],
  ["A gives B enough cards to double B’s pile. B then doubles C’s pile, and finally C doubles A’s pile. Each gives cards from their own pile, using the pile sizes at that moment. They finish with 24 cards each. How many cards did A have at the start?",["Work backwards. Before C’s gift, A had 12 and C had 36. B had just given C 18, so B had 42 before that. A gave B half of 42 and kept 12, so A started with 33.","每次收卡后，手里的卡片都会翻倍。倒推回去，丙最后给了甲12张，之前有36张。乙先前给了丙18张，当时有42张。所以甲一开始给了乙21张，自己还剩12张，起初共有33张。"]]
]);
function featuredFreeExplanation(question,language){
  if(typeof VQLocale!=="undefined"&&VQLocale.isExtended())return question?.locale===VQLocale.get()&&typeof question.explanation==="string"?question.explanation:"";
  return FREE_FEATURED_EXPLANATIONS.get(question?.[0])?.[language] || '';
}

// Player-facing logic rounds prioritize diverse reasoning over arithmetic spam.
// The original published archive is preserved, never modified or deleted.
function featuredFreeLogicPool(existing){
  const original=Array.isArray(existing)?existing.filter(q=>
    Array.isArray(q)&&typeof q[0]==='string'&&
    !/^(?:complete the sequence|what is half of|halve [0-9]+, then add|what is .+ squared plus|you have \d+ coins and give away|what is \d+ ×|what comes next:)/i.test(q[0])):[];
  const seen=new Set();
  return [...FREE_FEATURED_QUESTIONS,...original].filter(q=>{
    const key=q[0].normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    if(!key||seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
