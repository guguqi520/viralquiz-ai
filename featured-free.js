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
  ]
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
  ]
]);
function featuredFreeExplanation(question,language){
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
