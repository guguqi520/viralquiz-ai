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
