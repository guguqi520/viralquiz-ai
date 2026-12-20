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
    "机器人最初面朝北，随后连续向右转三个90度。现在朝向哪里？",
    [
      "East|东",
      "South|南",
      "West|西",
      "North|北"
    ],
    2
  ],
  [
    "A bag has three red and two blue tokens. What is the fewest draws, without looking, to guarantee a matching-color pair?",
    "袋中有3枚红色和2枚蓝色棋子。不看颜色，最少摸出几枚就能保证有两枚同色？",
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
    "书架上依次放着红、黄、蓝、绿四本书。红色在第一位，黄色在最后，绿色紧挨着蓝色之后。第二本是什么颜色？",
    [
      "Green|绿色",
      "Yellow|黄色",
      "Blue|蓝色",
      "Red|红色"
    ],
    2
  ],
  [
    "A message is sent every 12 minutes, starting at 08:00. When is the fourth message sent?",
    "从08:00开始，每隔12分钟发送一条消息。第四条消息何时发送？",
    [
      "08:24|08:24",
      "08:36|08:36",
      "08:48|08:48",
      "09:00|09:00"
    ],
    1
  ],
  [
    "What letter comes next in this pattern: A, C, F, J, O, ?",
    "字母规律：A、C、F、J、O，下一项是什么？",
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
    "A box holds 12 pencils. You move 5 pencils into a second box. How many pencils are there altogether?",
    "一个盒子里有12支铅笔，你把其中5支移到另一个盒子。两个盒子合计还有多少支？",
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
    "Three envelopes are numbered 1, 2, 3. The prize is not in 1 or 3. Which envelope contains it?",
    "三个信封分别编号1、2、3，奖品不在1号也不在3号。它在哪个信封里？",
    [
      "1|1",
      "2|2",
      "3|3",
      "Cannot tell|无法判断"
    ],
    1
  ],
  [
    "A five-step staircase takes four equal rises between its first and fifth steps. Each rise is 15 cm. How much higher is step five than step one?",
    "从楼梯第1级到第5级共有4段等高的上升，每段15厘米。第5级比第1级高多少？",
    [
      "45 cm|45厘米",
      "60 cm|60厘米",
      "75 cm|75厘米",
      "90 cm|90厘米"
    ],
    1
  ],
  [
    "A 3-digit code uses 2, 4 and 7 exactly once. It is even and greater than 700. Which code fits?",
    "一个三位数密码恰好使用数字2、4、7各一次。它是偶数且大于700。哪个符合？",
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
    "A shop has a buy-two-get-one-free offer on identical $4 pens. What is the cost of six pens?",
    "每支笔4美元，商店同款笔买二送一。买6支笔需要多少钱？",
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
    "信封中写着1到10中的一个数字。已知是偶数且大于6，还可能是哪些数字？",
    [
      "6 or 8|6或8",
      "7 or 9|7或9",
      "8 or 10|8或10",
      "9 or 10|9或10"
    ],
    2
  ],
  [
    "A snail climbs 3 metres each day and slips 2 metres each night. How many days to reach the top of a 5-metre wall?",
    "蜗牛每天向上爬3米，夜里下滑2米。爬到5米高的墙顶需要几天？",
    [
      "2|2天",
      "3|3天",
      "4|4天",
      "5|5天"
    ],
    2
  ],
  [
    "Which number completes 1, 1, 2, 3, 5, 8, ?",
    "规律：1、1、2、3、5、8，下一项是什么？",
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
    "A drawer has four black socks and four white socks. How many must you take in darkness to guarantee a matching pair?",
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
    "Which shape can be made from two identical right triangles joined along their longest sides?",
    "两块全等的直角三角形沿最长边拼接，可能组成什么图形？",
    [
      "A rectangle in every case|一定是长方形",
      "A kite in every case|一定是风筝形",
      "A rectangle when both triangles are 45-45-90|当两块都是等腰直角三角形时可拼成正方形",
      "A pentagon|五边形"
    ],
    2
  ],
  [
    "One coin is hidden under one of three cups. After lifting cup A and finding nothing, what is the probability it is under B if all cups were equally likely?",
    "硬币等概率藏在三个杯子A、B、C之一。打开A发现没有，硬币在B下的概率是多少？",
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
    "园丁在正方形花园的每个角落各种一棵树，需要几棵？",
    [
      "3|3棵",
      "4|4棵",
      "5|5棵",
      "8|8棵"
    ],
    1
  ],
  [
    "A detective knows that exactly one of two suspects is lying. Alex says 'Blair did it'; Blair says 'I did not do it'. Can both statements be true?",
    "侦探知道两名嫌疑人中恰好一人在说谎。亚历克斯说“布莱尔干的”；布莱尔说“不是我干的”。两句话可能都为真吗？",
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
    "A group contains six people. Everyone speaks to everyone else once in a two-person conversation. How many conversations?",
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
    "字母密码将每个英文字母向后移一位：CAT变成DBU。DOG会变成什么？",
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
    "Follow the repeating pattern: ▲, ●, ■, ▲, ●, ■, ▲, ?. Which symbol is next?",
    "观察重复规律：▲、●、■、▲、●、■、▲、？下一符号是什么？",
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
    "In this 2-by-2 grid, the top row is A B and the bottom row is C ?. Which letter follows alphabet order left to right, top to bottom?",
    "一个2×2方格，上排是A、B，下排是C、？。按从左到右、从上到下的字母顺序，缺什么？",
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
    "In a 4-by-4 grid, how many cells lie in the entire top row and entire left column combined?",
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
    "A museum has three rooms in a row: Red, Blue, Green. Blue is not first, and Green is immediately after Blue. What is their order?",
    "博物馆三个房间排成一行：红、蓝、绿。蓝色不是第一个，绿色紧跟蓝色之后。顺序是什么？",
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
    "A school contest has four finalists. Priya is ahead of Omar, Omar is ahead of Sam, and Sam is ahead of Tess. Who finishes third?",
    "比赛有四名决赛选手。普丽雅领先奥马尔，奥马尔领先萨姆，萨姆领先泰丝。第三名是谁？",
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
    "A guard says exactly one path is safe. Path A is unsafe; Path B is unsafe; only A, B, C exist. Which path is safe?",
    "守卫说三条路A、B、C中恰好一条安全。已知A、B都不安全，哪条安全？",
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
    "A room has four corners. A cat sits at each corner. How many cats are there if each corner has exactly one cat?",
    "房间有四个角，每个角恰好坐一只猫。房间里有几只猫？",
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
    "A square is split into a left half and a right half. Each half is split horizontally once. How many equal regions exist?",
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
    "The letters of CODE are shifted one position forward in the alphabet. Which result is correct?",
    "将CODE每个字母按英文字母表向后移动一位，会得到什么？",
    [
      "DPEF|DPEF",
      "DODF|DODF",
      "CPEF|CPEF",
      "EPGF|EPGF"
    ],
    0
  ],
  [
    "A digital clock shows 12:59. Exactly two minutes later, what time does it show?",
    "电子时钟显示12:59。恰好两分钟后显示什么？",
    [
      "12:61|12:61",
      "13:00|13:00",
      "13:01|13:01",
      "13:02|13:02"
    ],
    2
  ],
  [
    "A puzzle board has six numbered tiles. All even-numbered tiles are removed. How many tiles remain?",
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
    "三位密码由1、2、3各组成一次。它大于200、是奇数，且十位是1。密码是什么？",
    [
      "213|213",
      "231|231",
      "312|312",
      "321|321"
    ],
    0
  ],
  [
    "A two-person team must choose a captain and a deputy from five members. How many different assignments exist?",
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
    "Five boxes contain a prize in exactly one box. Opening four boxes reveals nothing. If you know the rules are reliable, where must the prize be?",
    "五个盒子只有一个藏奖品。已经打开四个，全部为空。假设规则可靠，奖品一定在哪里？",
    [
      "One of the open boxes|已打开盒子之一",
      "The unopened box|唯一未开的盒子",
      "Outside the boxes|盒子外",
      "There is no prize|根本没有奖品"
    ],
    1
  ],
  [
    "Two dice are rolled. Which total is impossible?",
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
    "You have 10 identical balls. One is lighter, and a balance scale identifies which side is lighter. What is the minimum number of weighings guaranteed if you plan optimally?",
    "10个外观相同的球中有一个较轻。用可比较左右轻重的天平，采用最优策略，保证找到轻球最少需要称几次？",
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
    "一个2×2数字方格：上排2、6，下排4、？。每一行右边的数是左边的3倍。缺失的是？",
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
    "A box contains four blue and four green marbles. What is the fewest blind draws needed to guarantee three marbles of the same color?",
    "盒中有4颗蓝珠和4颗绿珠。闭眼摸珠，至少摸几颗才能保证拿到3颗同色？",
    [
      "3|3颗",
      "4|4颗",
      "5|5颗",
      "6|6颗"
    ],
    2
  ],
  [
    "A rectangle measures 3 cm by 5 cm. If both dimensions are doubled, how many times larger is its area?",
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
    "门锁密码是大于40但小于60的两位5的倍数，且两位数字之和为9。哪个符合？",
    [
      "45|45",
      "50|50",
      "65|65",
      "90|90"
    ],
    0
  ],
  ["A sign has six arrows: ↑ ↑ → ↑ ↑ →. Repeat the same three-arrow pattern. Which arrow comes next?","路牌上有六个箭头：↑ ↑ → ↑ ↑ →。按相同的三个箭头循环，下一个是什么？",["↑|↑","→|→","↓|↓","←|←"],0],
  ["A row of cards shows ★1, ●2, ★3, ●4, ★5. Keep cards that have a star AND an even number. How many remain?","卡片依次为★1、●2、★3、●4、★5。只保留同时有星星且数字为偶数的卡片。还剩几张？",["3|3","0|0","2|2","1|1"],1],
  ["You face east. A mirror reverses the left-to-right order of the letters in TOP. Which letter is at the right end of that order?","你面朝东。一面镜子将TOP的字母排列顺序左右反转。反转后最右端是哪一个字母？",["P|P","O|O","T|T","None|没有字母"],2],
  ["A museum label says 'Do not count the red circles.' The display has 4 red circles, 2 blue circles and 3 red squares. How many shapes should you count?","展品标牌写着“不要数红色圆形”。画面上有4个红圆、2个蓝圆、3个红方块。应数几个图形？",["2|2","3|3","4|4","5|5"],3],
  ["Four tiles form a square: top row A B, bottom row C D. Rotate the whole square 90 degrees clockwise. Which tile is now at top right?","四块方格组成正方形：上排A B，下排C D。整体顺时针旋转90度后，右上角是哪块？",["A|A","B|B","C|C","D|D"],0],
  ["A 3-by-3 picture has filled cells at the four corners and the center. How many filled cells share an edge with the center?","一幅3×3方格图只有四个角与中心格涂色。与中心格共用一条边的涂色格有几个？",["4|4","0|0","1|1","2|2"],1],
  ["Four friends choose different drinks: tea, cocoa, juice and water. Remy chooses cocoa. Imani chooses neither tea nor water. Noor chooses water. What does Imani choose?","四位朋友各选一种不同饮品：茶、可可、果汁、水。雷米选可可，伊玛妮不选茶也不选水，努尔选水。伊玛妮选什么？",["Tea|茶","Cocoa|可可","Juice|果汁","Water|水"],2],
  ["A robot is on the left-middle cell of a 3-by-3 grid and must reach the right-middle cell. The center is blocked. It can move only up, down, left or right. What is the shortest route in moves?","机器人在3×3方格的左中格，要到右中格，但中心格不可通行。只能上下左右移动。最少走几步？",["2|2","3|3","5|5","4|4"],3],
  ["Which pair belongs together by the rule 'a pair of opposite directions'?","按照“两个方向完全相反”的规则，哪一组词属于同一组？",["Northwest and southeast|西北与东南","North and east|北与东","Southwest and northwest|西南与西北","East and northeast|东与东北"],0],
  ["Four cards show 2, 5, 8, 11. Pick exactly two cards whose sum is 13 and whose difference is 3. Which pair works?","四张卡分别写着2、5、8、11。恰好选两张，使两数之和为13、相差3。选哪两张？",["2 and 11|2和11","5 and 8|5和8","2 and 8|2和8","5 and 11|5和11"],1],
  ["An exhibition badge is hidden in exactly one of drawers A, B and C. Exactly two notes are true: A says 'Badge in B'; B says 'Badge not in C'; C says 'Badge in C'. Where is the badge?","展览徽章只藏在A、B、C三个抽屉之一。三张纸条恰好两句为真：A说“徽章在B”，B说“不在C”，C说“在C”。徽章在哪？",["Drawer C|C抽屉","Drawer A|A抽屉","Cannot tell|无法确定","Drawer B|B抽屉"],3],
  ["Three display lights A, B and C start off. Button X toggles A and B; Y toggles B and C. Press X, Y, X. Which lights are now on?","展台灯A、B、C起初全灭。按钮X切换A和B，Y切换B和C。依次按X、Y、X，现在哪些灯亮？",["A and B|A和B","A and C|A和C","B and C|B和C","All three|全部"],2],
  ["A 4-by-4 paper grid is folded left half onto right, then top half onto bottom, without rotation. A hole is punched through all layers in the lower-right corner cell. Unfold it. Which cells have holes?","一张4×4方格纸左半向右折，再上半向下折，不旋转。在右下角格贯穿所有层打孔。展开后哪些格有孔？",["Only the center four|中间四格","All four corners|四个角格","The whole bottom row|最下排四格","Two diagonal corners|对角两个角格"],1],
  ["Five parcels—blue, orange, silver, green and purple—are placed left to right. Orange is in the middle. Silver is immediately left of orange. Green is at the right end. Purple is not at either end. Which parcel is left of silver?","蓝、橙、银、绿、紫五个包裹从左到右摆放。橙色居中，银色紧挨橙色左侧，绿色在最右端，紫色不在两端。银色左边是什么颜色？",["Purple|紫色","Orange|橙色","Green|绿色","Blue|蓝色"],3],
  ["A 3-by-3 mosaic has exactly one filled cell per row and per column. The top row's filled cell is in the middle. The bottom row's filled cell is not on the right. Where is the middle row's filled cell?","3×3马赛克每行每列恰有一个涂色格。第一行涂色格在中间，第三行涂色格不在右边。第二行的涂色格在哪里？",["Right|右边","Left|左边","Middle|中间","Cannot tell|无法确定"],0],
  ["A code has three distinct digits from 1, 2, 3, 4. The first digit is twice the last digit; the middle digit is one greater than the last digit. Which code fits?","密码由1、2、3、4中的三个互不相同数字组成。首位是末位的两倍，中间位比末位大1。哪个密码符合？",["231|231","321|321","432|432","421|421"],2],
  ["Read each row of beads from both ends. Which is the only row that gives two different sequences?","从左往右和从右往左各读一遍。哪串珠子的图案顺序会变？",["●▲■▲●|●▲■▲●","■●▲■●|■●▲■●","▲●■●▲|▲●■●▲","●■▲■●|●■▲■●"],1],
  ["A courier visits a gallery one evening. The entrance clock is 4 minutes fast and shows 18:06 on arrival. The exit clock is 3 minutes slow and shows 18:11 on departure. How long was the courier inside?","傍晚，快递员进画廊时，快了4分钟的入口时钟显示 18:06。当天离开时，慢了3分钟的出口时钟显示 18:11。快递员在里面待了多久？",["12 min|12分钟","5 min|5分钟","6 min|6分钟","9 min|9分钟"],0],
  ["Four friends, A, B, C and D, exchanged anonymous notes. Each sent one and received one. No one wrote to themselves. A wrote to B, and C wrote to A. Who wrote to D?","A、B、C、D 四人互递匿名纸条，每人各写一张、收到一张，不能写给自己。查出 A 写给了 B，C 写给了 A。D 收到的纸条是谁写的？",["A|A","B|B","C|C","D|D"],1],
  ["The total on a bill is verified, but exactly one digit on the left is wrong. 34 × 17 + 89 = 565. What should the misprinted number read?","账单总额已核实，但等号左边恰好印错了一位数字。34 × 17 + 89 = 565。印错的那个数应改成多少？",["17 → 14|17 → 14","34 → 24|34 → 24","17 → 37|17 → 37","89 → 79|89 → 79"],0],
  ["A cube has one symbol per face: ● ▲ ■ ★ ◆ ○, each used once. Three photos show the faces meeting at three corners: ●▲■, ●▲★, ●★◆. Which symbol is opposite ○?","立方体的六个面分别标着 ● ▲ ■ ★ ◆ ○。三张照片拍到三个顶点，各顶点相接的三个面分别是 ●▲■、●▲★、●★◆。○ 的对面是什么？",["▲|▲","★|★","■|■","●|●"],3],
  ["Four photos taken within ten minutes around midnight have lost their dates. Their times are 00:02, 23:56, 23:59 and 00:00. Which photo was taken second?","午夜前后十分钟内拍了四张照片，日期都被抹去了，只剩 00:02、23:56、23:59、00:00。第二张拍摄于几点？",["00:00|00:00","00:02|00:02","23:59|23:59","23:56|23:56"],2],
  ["One stage mask is still out. Each letter logs one mask under its borrower’s ID. Loans: B D A C D A B. Returns: A B D A C B. Who still owes a mask?","剧团少了一副面具。每个字母代表一副面具的借用人编号。借出记录为 B D A C D A B，归还记录为 A B D A C B。谁还欠一副？",["A|A","B|B","D|D","C|C"],2],
  ["Two ink blots hide the same digit on a receipt. 4□7 + □68 = 1135. Which digit belongs in both squares?","小票上两处墨迹遮住了同一个数字。4□7 + □68 = 1135。两个方框里都该填几？",["4|4","5|5","6|6","7|7"],2],
  ["Read left to right. A robot moves one square per arrow: ↑ → ↑ ↓ ← ↑. Reverse one arrow to return to the start on move 6 without revisiting any square sooner. Which step?","机器人按从左到右的箭头每步走一格：↑ → ↑ ↓ ← ↑。把第几步的箭头反向，才能在第6步回到起点，且此前不重复经过任何格子？",["1|1","4|4","3|3","6|6"],2],
  ["A vault opened after 21:04 but before 21:09, exactly as a minute began. Its bell rang 4 to 6 minutes later, inclusive. A clock 2 minutes fast showed 21:11 when it rang. When did the vault open?","金库开门的时间晚于 21:04、早于 21:09，且秒数恰好为零。开门4到6分钟后铃响，包含两个端点。铃响时，一座快了2分钟的钟显示 21:11。金库几点开的门？",["21:05|21:05","21:04|21:04","21:06|21:06","21:07|21:07"],0],
  ["Someone altered a poster. A single gold stamp mark crosses the edge of a red sticker onto the poster. Blue tape covers part of the mark. Nothing was moved. What was added second?","海报被人动过。一枚只盖了一次的金色印迹横跨红贴纸边缘和海报，蓝胶带又盖住了部分印迹。三者都没挪动过。第二步做了什么？",["Gold stamp|盖金章","Red sticker|贴红贴纸","Blue tape|贴蓝胶带","Impossible to tell|无法判断"],0],
  ["Box A holds only 26 star cards. Box B holds only 17 moon cards. Move 8 cards from A to B, then move any 5 of the 25 cards in B to A. How many more stars are in B than moons in A?","甲盒原本只有26张星星卡，乙盒只有17张月亮卡。从甲移8张到乙，再从乙盒的全部25张卡中任选5张移到甲盒。乙盒的星星卡比甲盒的月亮卡多几张？",["0|0","3|3","5|5","8|8"],1],
  ["In ●●●○●○○○○, how many adjacent pairs match? Count overlaps. For example, ●●● has two pairs.","●●●○●○○○○ 中有几对相邻且相同的圆点？允许重叠，例如 ●●● 算两对。",["5|5","3|3","4|4","7|7"],0],
  ["One signal takes 4 seconds to reach A, 9 to reach B and 6 to reach C. They log its arrival at 21:00:02, 21:00:08 and 21:00:04 respectively. Exactly one clock is wrong. What time should that clock have shown?","同一信号传到 A、B、C 三站分别要4秒、9秒、6秒。三站记录的接收时间依次为 21:00:02、21:00:08、21:00:04。只有一站的钟不准。那座钟当时应该显示几点？",["20:59:58|20:59:58","21:00:07|21:00:07","21:00:09|21:00:09","21:00:03|21:00:03"],1],
  ["Of four seals A–D, three weigh the same. One fake is heavier or lighter. A+B outweighs C+D. A+C is lighter than B+D. A+D outweighs B+C. Which seal is fake, and how does it differ?","A、B、C、D 四枚印章中，三枚真品等重，一枚赝品偏重或偏轻。A+B 比 C+D 重，A+C 比 B+D 轻，A+D 比 B+C 重。哪枚是赝品，重量有何不同？",["A is heavier|A 偏重","B is heavier|B 偏重","C is lighter|C 偏轻","D is lighter|D 偏轻"],2],
  ["At the rink you pay 24 credits for skates, including an 8-credit deposit. On return you get only 6 credits back. With no other payments, what did skating cost you in credits?","租冰鞋时你付了24点，里面含8点押金。还鞋时只退回6点，没有其他收支。这次滑冰实际花了多少点？",["16|16","22|22","26|26","18|18"],3],
  ["The sign reads ← ↑ → →. Flip the whole image left to right, as in a mirror. What do you see?","路牌上写着 ← ↑ → →。把整张图左右镜像翻转，结果是什么？",["→ → ↑ ←|→ → ↑ ←","→ ↑ ← ←|→ ↑ ← ←","← ↓ → →|← ↓ → →","← ← ↑ →|← ← ↑ →"],3],
  ["An uncut video shows a countdown in real seconds. A door opens with 48 seconds left and closes with 12 left. You watch at 1.5× speed. How long does the door stay open on your screen?","一段未剪辑的录像里，倒计时按实际秒数走。还剩48秒时门打开，还剩12秒时门关上。你用1.5倍速回放，屏幕上的门一共开了多久？",["18 s|18秒","36 s|36秒","54 s|54秒","24 s|24秒"],3],
  ["A lost film strip had six frames, A to F, each used once. Three photos show consecutive frames: DAF, BEF, EBC. Each photo may read backwards. Which two frames were in the middle?","遗失的胶片有 A 到 F 六帧，各出现一次。三张照片分别拍到连续的三帧 DAF、BEF、EBC。每张照片都可能是反着看的。正中间是哪两帧？",["A and F|A 和 F","B and E|B 和 E","A and D|A 和 D","E and F|E 和 F"],3],
  ["A gives B enough cards to double B’s pile. Then B does the same for C, then C for A. Each gift comes from the giver’s pile. All three end with 24 cards each. How many did A start with?","甲拿自己的卡片给乙，让乙的卡片翻倍。接着乙同样给丙，最后丙同样给甲，每次都让收卡人的卡片翻倍。最后三人各有24张。甲起初有几张？",["30|30","33|33","36|36","42|42"],1]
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
      "Let the ones digit be 3; the tens digit is 6, giving 63.",
      "个位是3，十位是6，合计9，因此密码是63。"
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
    "A bag has three red and two blue tokens. What is the fewest draws, without looking, to guarantee a matching-color pair?",
    [
      "With two colors, the third token must match one of the first two.",
      "只有两种颜色，第三枚必定与前两枚中的至少一枚同色。"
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
    "A message is sent every 12 minutes, starting at 08:00. When is the fourth message sent?",
    [
      "The first message is at 08:00; the fourth follows three intervals of 12 minutes.",
      "第一条在08:00，第四条经过三个12分钟间隔，于08:36发送。"
    ]
  ],
  [
    "What letter comes next in this pattern: A, C, F, J, O, ?",
    [
      "The alphabet positions increase by 2, 3, 4, 5, then 6: O to U.",
      "字母序号依次增加2、3、4、5、6，因此O之后是U。"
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
    "A box holds 12 pencils. You move 5 pencils into a second box. How many pencils are there altogether?",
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
    "Three envelopes are numbered 1, 2, 3. The prize is not in 1 or 3. Which envelope contains it?",
    [
      "Only envelope 2 is left after excluding 1 and 3.",
      "排除1号与3号，奖品只可能在2号。"
    ]
  ],
  [
    "A five-step staircase takes four equal rises between its first and fifth steps. Each rise is 15 cm. How much higher is step five than step one?",
    [
      "Four rises times 15 cm equals 60 cm.",
      "四段高度差，每段15厘米，共60厘米。"
    ]
  ],
  [
    "A 3-digit code uses 2, 4 and 7 exactly once. It is even and greater than 700. Which code fits?",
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
      "Five people form five times four divided by two unique pairs: ten.",
      "5人形成5乘4再除以2，即10对不同组合。"
    ]
  ],
  [
    "One of three boxes holds a key. Exactly one note is true: A says 'key in B'; B says 'key in C'; C says 'key not in C'. Where is the key?",
    [
      "The statements do not determine a unique box: both A and C satisfy exactly one true note.",
      "这些陈述无法唯一确定位置：钥匙在A或C时，都恰好只有一句为真。"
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
    "A shop has a buy-two-get-one-free offer on identical $4 pens. What is the cost of six pens?",
    [
      "For every three pens you pay for two. Six pens cost four times four dollars.",
      "每3支只需付2支的钱，6支付4支，即16美元。"
    ]
  ],
  [
    "A sealed envelope contains a number from 1 to 10. You are told it is even and greater than 6. Which numbers remain possible?",
    [
      "Among the even numbers, only eight and ten are greater than six.",
      "偶数中只有8和10大于6。"
    ]
  ],
  [
    "A snail climbs 3 metres each day and slips 2 metres each night. How many days to reach the top of a 5-metre wall?",
    [
      "It is at one metre after the first night and two after the second; on day three it reaches five before slipping.",
      "第一晚后在1米，第二晚后在2米，第三天白天爬到5米，已抵达墙顶。"
    ]
  ],
  [
    "Which number completes 1, 1, 2, 3, 5, 8, ?",
    [
      "Each term is the sum of the previous two: five plus eight is thirteen.",
      "每项等于前两项之和，5加8等于13。"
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
    "A drawer has four black socks and four white socks. How many must you take in darkness to guarantee a matching pair?",
    [
      "With only two colors, the third sock must match the color of at least one other sock.",
      "只有两种颜色，第三只一定与前两只中的一只同色。"
    ]
  ],
  [
    "Which shape can be made from two identical right triangles joined along their longest sides?",
    [
      "Joining two equal 45-45-90 triangles along their hypotenuses forms a square.",
      "两块45-45-90等腰直角三角形沿斜边拼接能组成正方形。"
    ]
  ],
  [
    "One coin is hidden under one of three cups. After lifting cup A and finding nothing, what is the probability it is under B if all cups were equally likely?",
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
    "A detective knows that exactly one of two suspects is lying. Alex says 'Blair did it'; Blair says 'I did not do it'. Can both statements be true?",
    [
      "If Blair did it, Alex tells the truth and Blair lies; otherwise Alex lies and Blair tells the truth. The statements are opposites.",
      "如果布莱尔干的，亚历克斯真、布莱尔假；否则相反。两句话互相矛盾，不可能同时为真。"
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
      "三个等可能盒子中只有一个有奖，概率为三分之一。"
    ]
  ],
  [
    "A group contains six people. Everyone speaks to everyone else once in a two-person conversation. How many conversations?",
    [
      "There are six times five divided by two distinct pairs: fifteen.",
      "共有6乘5除以2，即15组不同的两人组合。"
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
    "Follow the repeating pattern: ▲, ●, ■, ▲, ●, ■, ▲, ?. Which symbol is next?",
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
    "In this 2-by-2 grid, the top row is A B and the bottom row is C ?. Which letter follows alphabet order left to right, top to bottom?",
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
    "In a 4-by-4 grid, how many cells lie in the entire top row and entire left column combined?",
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
    "A museum has three rooms in a row: Red, Blue, Green. Blue is not first, and Green is immediately after Blue. What is their order?",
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
    "A school contest has four finalists. Priya is ahead of Omar, Omar is ahead of Sam, and Sam is ahead of Tess. Who finishes third?",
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
    "A guard says exactly one path is safe. Path A is unsafe; Path B is unsafe; only A, B, C exist. Which path is safe?",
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
    "A room has four corners. A cat sits at each corner. How many cats are there if each corner has exactly one cat?",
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
    "A square is split into a left half and a right half. Each half is split horizontally once. How many equal regions exist?",
    [
      "Two equal vertical halves, each split into two equal parts, create four regions.",
      "先分成左右两半，每半再分上下两份，因此共四个相等区域。"
    ]
  ],
  [
    "The letters of CODE are shifted one position forward in the alphabet. Which result is correct?",
    [
      "C becomes D, O becomes P, D becomes E, and E becomes F.",
      "C变D，O变P，D变E，E变F，因此答案为DPEF。"
    ]
  ],
  [
    "A digital clock shows 12:59. Exactly two minutes later, what time does it show?",
    [
      "One minute brings the time to 13:00 and another minute to 13:01.",
      "过一分钟是13:00，再过一分钟就是13:01。"
    ]
  ],
  [
    "A puzzle board has six numbered tiles. All even-numbered tiles are removed. How many tiles remain?",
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
      "Greater than 200 and an odd last digit with tens digit 1 leaves 213.",
      "大于200且十位为1、末位为奇数，符合的排列是213。"
    ]
  ],
  [
    "A two-person team must choose a captain and a deputy from five members. How many different assignments exist?",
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
    "Five boxes contain a prize in exactly one box. Opening four boxes reveals nothing. If you know the rules are reliable, where must the prize be?",
    [
      "All four inspected boxes are empty, leaving only the fifth box.",
      "四个打开的盒子都为空，所以奖品只可能在剩下的第五个盒子。"
    ]
  ],
  [
    "Two dice are rolled. Which total is impossible?",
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
    "You have 10 identical balls. One is lighter, and a balance scale identifies which side is lighter. What is the minimum number of weighings guaranteed if you plan optimally?",
    [
      "Each balance weighing has three outcomes. Two weighings distinguish at most nine cases, while three can handle ten.",
      "每次称重有左轻、右轻、相等三种结果。两次至多区分9种情况，不足10种；三次可以。"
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
    "A box contains four blue and four green marbles. What is the fewest blind draws needed to guarantee three marbles of the same color?",
    [
      "You could first draw two of each color. The fifth marble must complete a triple.",
      "最不利情况先各摸出两颗蓝珠和绿珠；第五颗必定让某种颜色达到三颗。"
    ]
  ],
  [
    "A rectangle measures 3 cm by 5 cm. If both dimensions are doubled, how many times larger is its area?",
    [
      "Doubling length and width multiplies area by two times two, which is four.",
      "长宽各乘2，面积乘数为2×2，所以变成4倍。"
    ]
  ],
  [
    "A locked door has two clues: the code is a two-digit multiple of 5 greater than 40 but less than 60, and the digits sum to 9. Which code works?",
    [
      "Multiples of five end in 0 or 5; among the choices, 45 sums to nine.",
      "5的倍数个位为0或5；选项中只有45同时满足4+5＝9。"
    ]
  ],
  ["A sign has six arrows: ↑ ↑ → ↑ ↑ →. Repeat the same three-arrow pattern. Which arrow comes next?",["The repeating block is ↑ ↑ →. The next block starts with ↑.","每组三个箭头都是↑ ↑ →，下一组从↑开始。"]],
  ["A row of cards shows ★1, ●2, ★3, ●4, ★5. Keep cards that have a star AND an even number. How many remain?",["The star cards have odd numbers 1, 3 and 5; none satisfies both rules.","所有带星星的卡片都是奇数1、3、5，没有卡片同时满足两个条件。"]],
  ["You face east. A mirror reverses the left-to-right order of the letters in TOP. Which letter is at the right end of that order?",["Reversing left-to-right order gives P, O, T; facing east does not affect the order.","左右翻转后顺序为P、O、T；朝向不影响字母顺序。"]],
  ["A museum label says 'Do not count the red circles.' The display has 4 red circles, 2 blue circles and 3 red squares. How many shapes should you count?",["Exclude only red circles. The two blue circles and three red squares remain, making five.","只排除红色圆形，2个蓝圆和3个红方块都要数，共5个。"]],
  ["Four tiles form a square: top row A B, bottom row C D. Rotate the whole square 90 degrees clockwise. Which tile is now at top right?",["The rotated top row is C A and the bottom row is D B, so A is at top right.","旋转后上排是C A，下排是D B，所以右上角是A。"]],
  ["A 3-by-3 picture has filled cells at the four corners and the center. How many filled cells share an edge with the center?",["The corner cells touch the center only diagonally, never along an edge.","四个角只与中心格斜向相邻，没有任何一格与中心格共边。"]],
  ["Four friends choose different drinks: tea, cocoa, juice and water. Remy chooses cocoa. Imani chooses neither tea nor water. Noor chooses water. What does Imani choose?",["Cocoa belongs to Remy, and Imani excludes tea and water, leaving juice.","可可已由雷米选走，伊玛妮排除茶和水，所以只剩果汁。"]],
  ["A robot is on the left-middle cell of a 3-by-3 grid and must reach the right-middle cell. The center is blocked. It can move only up, down, left or right. What is the shortest route in moves?",["Going around the center via the top or bottom row takes four moves; the direct two-move route is blocked.","绕上排或下排都需要4步；直接横向走2步的路线被中心格阻断。"]],
  ["Which pair belongs together by the rule 'a pair of opposite directions'?",["Northwest and southeast differ by 180 degrees; the other pairs do not.","西北与东南相差180度，其他组合并不是完全相反的方向。"]],
  ["Four cards show 2, 5, 8, 11. Pick exactly two cards whose sum is 13 and whose difference is 3. Which pair works?",["Both 2+11 and 5+8 sum to 13, but only 5 and 8 differ by 3.","2+11与5+8都等于13，但只有5与8相差3。"]],
  ["An exhibition badge is hidden in exactly one of drawers A, B and C. Exactly two notes are true: A says 'Badge in B'; B says 'Badge not in C'; C says 'Badge in C'. Where is the badge?",["If the badge is in B, A and B are true; if it is in A or C, only one note is true. So it is in B.","徽章在B时，A、B两句话为真；若在A或C，均只有一句为真。因此在B。"]],
  ["Three display lights A, B and C start off. Button X toggles A and B; Y toggles B and C. Press X, Y, X. Which lights are now on?",["The two X presses cancel. One Y press leaves B and C on.","两次X的效果互相抵消，只剩一次Y的效果，B和C亮着。"]],
  ["A 4-by-4 paper grid is folded left half onto right, then top half onto bottom, without rotation. A hole is punched through all layers in the lower-right corner cell. Unfold it. Which cells have holes?",["The folds reflect the bottom-right corner across the horizontal and vertical middle lines, creating a hole in every corner.","右下角经过水平与竖直中线的两次镜像，四个角都会有孔。"]],
  ["Five parcels—blue, orange, silver, green and purple—are placed left to right. Orange is in the middle. Silver is immediately left of orange. Green is at the right end. Purple is not at either end. Which parcel is left of silver?",["The positions are blue, silver, orange, purple, green: purple must be fourth and blue fills the first position.","从左至右为蓝、银、橙、紫、绿。紫色只能在第四位，蓝色填第一位。"]],
  ["A 3-by-3 mosaic has exactly one filled cell per row and per column. The top row's filled cell is in the middle. The bottom row's filled cell is not on the right. Where is the middle row's filled cell?",["The middle column is taken by the top row; the bottom row must use the left column, leaving the right column for the middle row.","第一行占中列，第三行不能在中列或右列，只能在左列，所以第二行在右列。"]],
  ["A code has three distinct digits from 1, 2, 3, 4. The first digit is twice the last digit; the middle digit is one greater than the last digit. Which code fits?",["If the last digit is 1, the first and middle would both be 2, violating distinctness. With last digit 2, the code is 432.","末位若为1，则首位和中间位都是2，不符合互异条件；末位为2时得到432。"]],
  ["Read each row of beads from both ends. Which is the only row that gives two different sequences?",["Only ■●▲■● has different end beads. In the other rows, the first and last beads match, as do the second and fourth.","只有 ■●▲■● 两端不同。其余三串首尾相同，第二颗和第四颗也相同。"]],
  ["A courier visits a gallery one evening. The entrance clock is 4 minutes fast and shows 18:06 on arrival. The exit clock is 3 minutes slow and shows 18:11 on departure. How long was the courier inside?",["Subtract 4 minutes at the entrance to get 18:02. Add 3 at the exit to get 18:14. The visit lasted 12 minutes.","入口时间减4分钟是 18:02，出口时间加3分钟是 18:14，实际停留了12分钟。"]],
  ["Four friends, A, B, C and D, exchanged anonymous notes. Each sent one and received one. No one wrote to themselves. A wrote to B, and C wrote to A. Who wrote to D?",["B and D still have to send their notes to C and D. D cannot write to D, so D writes to C and B writes to D.","剩下的写信人是 B 和 D，收信人是 C 和 D。D 不能写给自己，只能写给 C，所以给 D 的是 B。"]],
  ["The total on a bill is verified, but exactly one digit on the left is wrong. 34 × 17 + 89 = 565. What should the misprinted number read?",["The product alone is 578, so changing 89 cannot work. Subtract 89 to get 476. That is 34 × 14 or 28 × 17. Of these two fixes, only 17 → 14 changes a single digit.","原乘积578已超过总额，改89无用。565减89得476，可写成34 × 14或28 × 17。只有把17改成14才只动一位。"]],
  ["A cube has one symbol per face: ● ▲ ■ ★ ◆ ○, each used once. Three photos show the faces meeting at three corners: ●▲■, ●▲★, ●★◆. Which symbol is opposite ○?",["The photos show ● next to ▲, ■, ★ and ◆. A cube face has only four neighbours. That leaves ○ opposite ●.","从三张照片可知，● 与 ▲、■、★、◆ 都相邻。每个面只有四个邻面，所以剩下的 ○ 就在 ● 的对面。"]],
  ["Four photos taken within ten minutes around midnight have lost their dates. Their times are 00:02, 23:56, 23:59 and 00:00. Which photo was taken second?",["The dates change at midnight. The order is 23:56, 23:59, 00:00, then 00:02.","跨过午夜就换了日期。拍摄顺序为 23:56、23:59、00:00、00:02。"]],
  ["One stage mask is still out. Each letter logs one mask under its borrower’s ID. Loans: B D A C D A B. Returns: A B D A C B. Who still owes a mask?",["A and B each borrowed and returned two. C borrowed and returned one. D borrowed two but returned only one.","A 和 B 各借两副、还两副，C 借一还一。只有 D 借了两副却只还了一副。"]],
  ["Two ink blots hide the same digit on a receipt. 4□7 + □68 = 1135. Which digit belongs in both squares?",["7 + 8 gives 15, so carry 1. The tens column must make 13. The missing digit is 6, and 467 + 668 = 1135.","个位7加8得15，向十位进1。十位相加要得13，缺的数字是6。验算为467 + 668 = 1135。"]],
  ["Read left to right. A robot moves one square per arrow: ↑ → ↑ ↓ ← ↑. Reverse one arrow to return to the start on move 6 without revisiting any square sooner. Which step?",["Moves 3 and 4 undo each other, so one must change. The route ends two squares too high. Reversing step 3 fixes both problems and closes the loop.","第3、4步原路往返，必须改其中一步。原路线终点偏上两格，把第3步改成向下就能绕一圈回到起点。"]],
  ["A vault opened after 21:04 but before 21:09, exactly as a minute began. Its bell rang 4 to 6 minutes later, inclusive. A clock 2 minutes fast showed 21:11 when it rang. When did the vault open?",["The bell rang at 21:09, so the vault opened between 21:03 and 21:05 inclusive. Only 21:05 is strictly after 21:04.","铃响的实际时间是 21:09，往前推4到6分钟，开门时间在 21:03 至 21:05 之间。只有 21:05 晚于 21:04。"]],
  ["Someone altered a poster. A single gold stamp mark crosses the edge of a red sticker onto the poster. Blue tape covers part of the mark. Nothing was moved. What was added second?",["The red sticker was already there when the gold mark was stamped. The blue tape went over the mark.","金色印迹在红贴纸上面、蓝胶带下面，所以先贴红贴纸，再盖章，最后贴胶带。"]],
  ["Box A holds only 26 star cards. Box B holds only 17 moon cards. Move 8 cards from A to B, then move any 5 of the 25 cards in B to A. How many more stars are in B than moons in A?",["A lost 3 cards overall. For every moon now in A, one extra star must be in B. That leaves a difference of 3.","甲盒总共少了3张。每回来一张月亮卡，就多一张星星卡留在乙盒，两者始终相差3张。"]],
  ["In ●●●○●○○○○, how many adjacent pairs match? Count overlaps. For example, ●●● has two pairs.",["The first three solid dots make 2 pairs. The last four hollow dots make 3. No other neighbours match, so there are 5 pairs.","开头三个实心圆有两对，末尾四个空心圆有三对。中间没有相同的相邻圆点，一共五对。"]],
  ["One signal takes 4 seconds to reach A, 9 to reach B and 6 to reach C. They log its arrival at 21:00:02, 21:00:08 and 21:00:04 respectively. Exactly one clock is wrong. What time should that clock have shown?",["Subtract the delays. A and C agree the signal left at 20:59:58. B should show 9 seconds later, at 21:00:07.","减去传输时间，A 和 C 都推得信号在 20:59:58 发出。B 应在9秒后的 21:00:07 收到。"]],
  ["Of four seals A–D, three weigh the same. One fake is heavier or lighter. A+B outweighs C+D. A+C is lighter than B+D. A+D outweighs B+C. Which seal is fake, and how does it differ?",["The heavier pairs are AB, BD and AD. No seal is in all three, so a heavy fake is impossible. Only C is always on the lighter side.","较重的三组是 AB、BD、AD，没有一枚章三次都在重的一侧，排除赝品偏重。只有 C 三次都在轻的一侧。"]],
  ["At the rink you pay 24 credits for skates, including an 8-credit deposit. On return you get only 6 credits back. With no other payments, what did skating cost you in credits?",["You paid 24 and got 6 back. The 8-credit deposit was already part of the 24, so the net cost is 18.","押金已算在24点里。扣掉退回的6点，实际花了18点。"]],
  ["The sign reads ← ↑ → →. Flip the whole image left to right, as in a mirror. What do you see?",["Reverse the order to get → → ↑ ←. Then swap left and right arrows. The up arrow still points up, giving ← ← ↑ →.","先倒排成 → → ↑ ←，再将左右箭头换向。向上的不变，得到 ← ← ↑ →。"]],
  ["An uncut video shows a countdown in real seconds. A door opens with 48 seconds left and closes with 12 left. You watch at 1.5× speed. How long does the door stay open on your screen?",["The door was open for 48 − 12 = 36 seconds. At 1.5× speed, you see it open for 36 ÷ 1.5 = 24 seconds.","门实际开了 48 − 12 = 36 秒。用1.5倍速回放，画面中持续了 36 ÷ 1.5 = 24 秒。"]],
  ["A lost film strip had six frames, A to F, each used once. Three photos show consecutive frames: DAF, BEF, EBC. Each photo may read backwards. Which two frames were in the middle?",["Join DAF to FEB, the reverse of BEF, at F. EBC completes DAFEBC. Reversing the entire strip still leaves F and E in the middle.","将 BEF 倒读为 FEB，在 F 处与 DAF 相接，再接上 EBC，得到 DAFEBC。整条倒过来，中间仍是 F 和 E。"]],
  ["A gives B enough cards to double B’s pile. Then B does the same for C, then C for A. Each gift comes from the giver’s pile. All three end with 24 cards each. How many did A start with?",["Work backwards. Before C’s gift, A had 12 and C had 36. B had just given C 18, so B had 42 before that. A gave B half of 42 and kept 12, so A started with 33.","倒推最后一步，甲有12张，丙有36张。丙刚收到乙的18张，所以乙之前有42张。甲给乙21张后剩12张，故起初有33张。"]]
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
    !/^(?:complete the sequence|what is half of|what is .+ squared plus|you have \d+ coins and give away|what is \d+ ×|what comes next:)/i.test(q[0])):[];
  const seen=new Set();
  return [...FREE_FEATURED_QUESTIONS,...original].filter(q=>{
    const key=q[0].normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    if(!key||seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
