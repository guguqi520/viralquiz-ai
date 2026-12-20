/* ViralQuiz free playful fortunes: 24 original bilingual scenarios.
   This game is fiction/entertainment, never a real-world prediction or personal assessment.
   No OpenAI API or purchases. Optional account measurement stores aggregate play counts, never chosen doors or generated fortunes. */
(function(root){
"use strict";
const SCENARIOS=[{"mode":"doors","id":"doors01","prompt":["A mysterious hallway has three doors. Which one is calling your name?","走廊尽头有三扇神秘的门，你最想推开哪扇？"],"choices":[["🌙 Moon door","🌙 月亮门"],["🌻 Sunflower door","🌻 向日葵门"],["🪐 Space door","🪐 宇宙门"]],"replies":[["The moon has approved your dramatic entrance. Your reward: an unusually peaceful afternoon.","月亮批准了你的神秘登场。奖励是一个难得清静的下午。"],["The sunflower says your luck grows faster than your unread messages.","向日葵说你的好运长得比未读消息还快。"],["The universe offers cosmic VIP access. Sadly, the snacks are still on Earth.","宇宙给你开了VIP通道，可惜零食还留在地球。"]]},{"mode":"doors","id":"doors02","prompt":["Three tiny doors appear in your fridge. Where do you peek first?","冰箱里突然出现三扇小门，你先探哪一扇？"],"choices":[["🍰 Cake kingdom","🍰 蛋糕王国"],["🥒 Pickle tunnel","🥒 酸黄瓜隧道"],["🧊 Ice palace","🧊 冰雪宫殿"]],"replies":[["Cake kingdom appoints you official taste tester. A very demanding job.","蛋糕王国任命你为首席试吃官。工作很辛苦，尤其是嘴巴。"],["You found the pickle tunnel. Apparently your future has a little extra crunch.","恭喜进入酸黄瓜隧道。今天的运势主打一个脆爽。"],["Ice palace offers cool confidence and a warning about brain freeze.","冰雪宫殿送你冷静的自信，并提醒你小心脑袋冻住。"]]},{"mode":"doors","id":"doors03","prompt":["A game show offers three doors, all completely ridiculous. Choose your prize.","游戏节目给你三扇荒唐的门，选一扇领奖吧。"],"choices":[["🦆 Dancing duck","🦆 跳舞鸭"],["🎸 Air guitar","🎸 空气吉他"],["👑 Paper crown","👑 纸皇冠"]],"replies":[["You win a dancing duck. It judges your rhythm, but kindly.","你赢了一只跳舞鸭。它会评价你的节奏，但嘴下留情。"],["Air guitar champion! The imaginary crowd is absolutely losing it.","空气吉他冠军诞生！虚拟观众已经喊破喉咙。"],["The paper crown fits perfectly. Please rule your kitchen wisely.","纸皇冠刚好合适。请善待你的厨房子民。"]]},{"mode":"doors","id":"doors04","prompt":["You find three secret elevator buttons. Which floor do you visit?","电梯里多了三个秘密按钮，你想去几楼？"],"choices":[["🌈 Rainbow floor","🌈 彩虹层"],["📚 Story floor","📚 故事层"],["🛸 UFO floor","🛸 飞碟层"]],"replies":[["Rainbow floor gives your day a splash of colour. No paint cleanup required.","彩虹层免费给今天上了点颜色，还不用你洗画笔。"],["Story floor says you are the hero. The plot twist is that you need lunch.","故事层宣布你是主角。剧情反转：主角现在该吃饭了。"],["The UFO floor has aliens asking for your Wi-Fi password. Stay mysterious.","飞碟层的外星人只想蹭你的Wi-Fi。保持神秘！"]]},{"mode":"doors","id":"doors05","prompt":["Three paths lead to a surprise party. Which entrance do you choose?","三条路都通向惊喜派对，你选择哪个入口？"],"choices":[["🎈 Balloon arch","🎈 气球拱门"],["🥁 Drum tunnel","🥁 鼓点隧道"],["🐱 Cat door","🐱 猫咪小门"]],"replies":[["You arrive in style. One balloon immediately applauds by popping.","你闪亮登场，一只气球激动得当场鼓掌爆炸。"],["The drums announce your arrival. Subtlety has officially left the building.","鼓声宣布你来了。低调二字已经被踢出群聊。"],["The cat door makes you crawl in. The cats are impressed by your commitment.","从猫洞钻进派对。猫咪们对你的敬业精神很满意。"]]},{"mode":"doors","id":"doors06","prompt":["At midnight a vending machine offers three mysterious doors. Pick one.","午夜的自动贩卖机弹出三扇秘密门，选一个。"],"choices":[["🍀 Lucky leaf","🍀 幸运叶"],["🧃 Mystery juice","🧃 神秘果汁"],["🕶️ Cool shades","🕶️ 酷炫墨镜"]],"replies":[["A lucky leaf! Your next tiny win may be finding both socks immediately.","幸运叶到手。今天的小确幸可能是两只袜子一次就配对。"],["Mystery juice tastes like ambition and a suspicious amount of mango.","神秘果汁喝起来像野心，还带点可疑的芒果味。"],["You gain cool shades. Your problems are now the same, just better dressed.","你获得酷炫墨镜。烦恼没变，但你的出场造型赢了。"]]},{"mode":"doors","id":"doors07","prompt":["Behind three doors are three sounds. Which one do you follow?","三扇门后传来三种声音，你跟着哪一种走？"],"choices":[["🎶 Jazz music","🎶 爵士乐"],["🌊 Ocean waves","🌊 海浪声"],["🔔 Tiny bell","🔔 小铃铛"]],"replies":[["Jazz leads to an unexpected dance break. Please warn nearby furniture.","爵士乐把你带进一段即兴舞蹈。附近家具可能要报警了。"],["Ocean waves say your brain deserves a holiday, even a five-minute one.","海浪提醒你：脑子也需要度假，五分钟也算。"],["The tiny bell summons a very tiny victory. Small wins count.","小铃铛召唤了一场迷你胜利。小小赢也是真赢。"]]},{"mode":"doors","id":"doors08","prompt":["Three doors have warning signs. Which warning do you ignore?","三扇门贴着不同的警示，你偏要开哪个？"],"choices":[["⚠️ Too much confetti","⚠️ 彩纸过量"],["⚠️ Excessive compliments","⚠️ 夸奖过量"],["⚠️ Singing vegetables","⚠️ 蔬菜唱歌"]],"replies":[["Confetti everywhere. Someone will be finding glitter next Tuesday.","彩纸满天飞。估计下周二还能从头发里抖出来。"],["Compliments pour in. Your ego requests a slightly larger chair.","夸奖多到爆棚。你的自尊心申请换一张大椅子。"],["The carrots sing beautifully. The broccoli insists on being lead singer.","胡萝卜歌声动人，西兰花非要抢主唱位。"]]},{"mode":"doors","id":"doors09","prompt":["An old arcade machine displays three glowing portals. Tap one.","老街机突然出现三个发光传送门，选一个。"],"choices":[["🕹️ Pixel city","🕹️ 像素城"],["🌳 Giant forest","🌳 巨树森林"],["🧁 Cupcake planet","🧁 纸杯蛋糕星球"]],"replies":[["Pixel city gives you an extra life and exactly zero instructions.","像素城送你一条额外生命，使用说明却一个字都没有。"],["Giant forest says slow down. Even trees do not answer emails instantly.","巨树森林劝你慢点。树都不会秒回邮件，你急啥。"],["Cupcake planet welcomes you. The local gravity is mostly frosting.","纸杯蛋糕星球欢迎你。这里的重力主要由奶油提供。"]]},{"mode":"doors","id":"doors10","prompt":["A friendly dragon guards three doors. What gift do you ask for?","一只友善小龙守着三扇门，你想要什么礼物？"],"choices":[["🔥 Pocket courage","🔥 随身勇气"],["💤 Perfect nap","💤 完美午觉"],["✨ Sparkle boost","✨ 闪亮加成"]],"replies":[["Pocket courage unlocked. Your next awkward hello might feel easier.","随身勇气已解锁。下次打招呼尴尬程度或许下降一点。"],["Perfect nap granted. Even your alarm clock seems impressed.","完美午觉获批。连闹钟都觉得你这觉睡得漂亮。"],["Sparkle boost active. Ordinary errands now have movie-trailer energy.","闪亮加成启动。出门买菜都有电影预告片的气势。"]]},{"mode":"doors","id":"doors11","prompt":["Pick a door based only on its doorknob. No peeking.","只能看门把手选门，不准偷看里面。"],"choices":[["🟡 Golden knob","🟡 金色把手"],["🔵 Blue knob","🔵 蓝色把手"],["🟢 Green knob","🟢 绿色把手"]],"replies":[["Golden knob! Your reward is excellent imaginary customer service.","金色把手！奖励是五星级的虚拟客服体验。"],["Blue knob gives you cool-headed superpowers until the next snack break.","蓝色把手给你冷静超能力，保质期到下一次吃零食。"],["Green knob reveals a secret garden. A squirrel demands rent.","绿色把手打开秘密花园，一只松鼠立刻来收房租。"]]},{"mode":"doors","id":"doors12","prompt":["Your future self leaves three gift boxes behind different doors. Which one?","未来的你在三扇门后各放了一个礼盒，你拿哪个？"],"choices":[["📦 Small box","📦 小盒子"],["🎁 Fancy box","🎁 精装盒"],["🧳 Huge case","🧳 超大箱"]],"replies":[["The small box contains a note: remember to drink water. Practical legend.","小盒子里是一张纸条：记得喝水。未来的你很务实。"],["The fancy box contains a mirror. Future you clearly has confidence.","精装盒里竟然是一面镜子。未来的你对颜值相当有信心。"],["The huge case contains a pillow. Future you knows exactly what matters.","超大箱里是一只枕头。未来的你知道什么才是人生大事。"]]},{"mode":"luck","id":"luck01","prompt":["Your day starts with a surprise button. Which one do you press?","今天早上有三个神秘按钮，你想按哪个？"],"choices":[["🍀 Good luck","🍀 好运键"],["☕ More energy","☕ 精神键"],["🎭 Plot twist","🎭 反转键"]],"replies":[["Good-luck mode activated. Your next lost pen may appear before panic sets in.","好运模式开启。下一次找不到笔，可能在抓狂前就看到了。"],["Extra energy granted. Your coffee is now officially your sidekick.","精神加成已到账。咖啡今天正式升任你的副驾驶。"],["Plot twist: you are the main character, but the cat gets top billing.","剧情反转：你本来是主角，结果猫抢了海报C位。"]]},{"mode":"luck","id":"luck02","prompt":["Choose today's imaginary lucky charm.","选一个今天的虚拟幸运物吧。"],"choices":[["🧦 Lucky sock","🧦 幸运袜"],["🍋 Lucky lemon","🍋 幸运柠檬"],["🪨 Lucky pebble","🪨 幸运石"]],"replies":[["Lucky sock says your small plans are ready for a big entrance.","幸运袜宣布：你的小计划也可以闪亮登场。"],["Lucky lemon predicts a zesty surprise. Please do not bite strangers.","幸运柠檬预告今天有点酸爽。请不要乱咬别人。"],["Lucky pebble says you are grounded. Literally, it is a rock.","幸运石表示你很稳。毕竟，它真的是一块石头。"]]},{"mode":"luck","id":"luck03","prompt":["A silly horoscope offers one superpower for today. Take your pick.","搞笑星象台提供一个今日超能力，你选哪个？"],"choices":[["🧠 Find missing keys","🧠 秒找钥匙"],["💬 Perfect comeback","💬 神级接话"],["😴 Instant nap","😴 秒睡午觉"]],"replies":[["Key-finding power! Your sofa cushions look nervous.","秒找钥匙能力解锁！沙发缝已经开始瑟瑟发抖。"],["Perfect comeback enabled. Unfortunately, it arrives three seconds late.","神级接话技能已点亮，可惜每次都晚三秒想到。"],["Instant nap power achieved. Your meetings are trembling.","秒睡午觉能力达成。所有会议都开始紧张。"]]},{"mode":"luck","id":"luck04","prompt":["The universe sends you a notification. Which one do you open?","宇宙给你发来三条通知，你先点哪条？"],"choices":[["💌 Unexpected hello","💌 意外问候"],["🎟️ Small surprise","🎟️ 小惊喜"],["📅 Free afternoon","📅 空闲下午"]],"replies":[["An unexpected hello may brighten your mood. Or it is the pizza delivery.","意外问候可能让心情变好，也可能只是外卖员。"],["Small surprise unlocked. Keep an eye on the little wins.","小惊喜已解锁。注意那些不值钱但很开心的小收获。"],["A free afternoon? The universe knows your calendar deserves mercy.","居然是空闲下午？宇宙终于想起你的日程需要善待。"]]},{"mode":"luck","id":"luck05","prompt":["Which imaginary weather forecast matches your mood today?","选一个最符合今天心情的虚拟天气预报。"],"choices":[["☀️ Confident sunshine","☀️ 自信晴天"],["🌦️ Creative showers","🌦️ 创意阵雨"],["🌙 Quiet starlight","🌙 安静星光"]],"replies":[["Sunshine forecast: an excellent day to try one thing you have been delaying.","自信晴天预报：适合完成一件你一直拖着的小事。"],["Creative showers: ideas may fall everywhere. Bring a notebook.","创意阵雨来了。灵感可能乱掉下来，记得拿本子接。"],["Quiet starlight: your energy needs a gentle soundtrack today.","安静星光：今天适合给自己配一点温柔背景音乐。"]]},{"mode":"luck","id":"luck06","prompt":["A fortune cookie has three suspiciously specific fortunes. Pick one.","幸运饼干里藏着三条过于具体的预言，你选哪条？"],"choices":[["🧾 A tiny bargain","🧾 小优惠"],["🐶 A friendly animal","🐶 毛茸茸缘分"],["🎵 A catchy song","🎵 洗脑神曲"]],"replies":[["A tiny bargain appears. Your wallet raises one eyebrow.","小优惠闪现。钱包挑了挑眉，问：真的需要买吗？"],["A friendly animal may improve your mood. Please ask its human before petting.","小动物可能治愈心情。摸之前记得先问它的主人。"],["A catchy song gets stuck in your head. The chorus pays no rent.","一首神曲钻进你脑袋，副歌赖着不交房租。"]]},{"mode":"luck","id":"luck07","prompt":["Today's luck meter is stuck on one symbol. Which one?","今日运气仪表盘卡在一个符号上，你希望是哪个？"],"choices":[["⭐ Lucky star","⭐ 幸运星"],["🧲 Lucky magnet","🧲 幸运磁铁"],["🧩 Lucky puzzle","🧩 幸运拼图"]],"replies":[["Star mode says your effort deserves a little applause today.","幸运星模式：今天努力过的自己值得一点掌声。"],["Lucky magnet attracts good ideas. Sadly it also attracts fridge magnets.","幸运磁铁会吸引好点子，顺带吸来一堆冰箱贴。"],["Lucky puzzle reminds you that one piece at a time is enough.","幸运拼图提醒你：一块一块拼，也能拼成大作品。"]]},{"mode":"luck","id":"luck08","prompt":["Your imaginary lucky colour today should be...","今天的虚拟幸运色应该是？"],"choices":[["💛 Bold yellow","💛 活力黄"],["💜 Playful purple","💜 调皮紫"],["💚 Calm green","💚 治愈绿"]],"replies":[["Yellow suits a day of little brave decisions. Wear it like a tiny sunrise.","活力黄适合给小小勇气加个太阳滤镜。"],["Purple predicts spontaneous silliness. Please use responsibly.","调皮紫预告今天偶尔会犯点可爱的傻，请合理使用。"],["Green suggests slowing down. Your to-do list can wait one minute.","治愈绿劝你慢一点。待办事项晚一分钟也不会跑。"]]},{"mode":"luck","id":"luck09","prompt":["A cartoon fortune teller asks about your next adventure. Choose a ticket.","卡通占卜师让你选张下一场冒险的车票。"],"choices":[["🚂 Surprise train","🚂 惊喜列车"],["🚲 Scenic ride","🚲 风景骑行"],["🚀 Moon express","🚀 月球快车"]],"replies":[["Surprise train: you may discover joy in an ordinary stop.","惊喜列车：平平无奇的一站，也可能让你开心一下。"],["Scenic ride: the best part might be the detour, not the destination.","风景骑行：最有趣的也许是绕路，不是终点。"],["Moon express: pack light. Space luggage fees are outrageous.","月球快车：行李少带点，太空托运费据说很离谱。"]]},{"mode":"luck","id":"luck10","prompt":["A mischievous robot calculates your fortune. What should it optimise?","调皮机器人要帮你计算今日运势，你要它优化什么？"],"choices":[["😂 More laughter","😂 多点笑声"],["🪄 Less awkwardness","🪄 少点尴尬"],["🍕 Better snacks","🍕 零食升级"]],"replies":[["Laughter algorithm complete. One excellent joke is probably hiding nearby.","笑声算法完成。一个好笑的段子可能就在附近埋伏。"],["Awkwardness reduced by 2%. The robot calls that a breakthrough.","尴尬值下降2%。机器人表示这绝对是重大突破。"],["Snack optimisation successful. This is extremely serious science.","零食优化成功。这可是非常严肃的科学研究。"]]},{"mode":"luck","id":"luck11","prompt":["The lucky animal for your cartoon horoscope is...","卡通运势的幸运动物由你决定："],"choices":[["🦊 Clever fox","🦊 机智狐狸"],["🐢 Patient turtle","🐢 慢悠悠乌龟"],["🐧 Bold penguin","🐧 社牛企鹅"]],"replies":[["Fox says clever ideas beat frantic rushing.","狐狸说：聪明一点，比瞎忙一通更有用。"],["Turtle reminds you that slow progress still counts as progress.","乌龟提醒：慢慢前进也算前进，又不是竞速投胎。"],["Penguin says confidence is a walk, not a weather forecast.","企鹅说：自信是一种走路姿势，不看天气预报。"]]},{"mode":"luck","id":"luck12","prompt":["Choose one ridiculous good omen to take into today.","选一个荒诞的今日吉兆带走吧。"],"choices":[["🌼 Flower on the path","🌼 路边小花"],["🪙 Shiny coin","🪙 发亮硬币"],["🫧 Floating bubble","🫧 漂浮泡泡"]],"replies":[["Flower omen: there is room for one little nice moment today.","小花吉兆：今天总能腾出一个位置，放下一件开心小事。"],["Shiny coin omen: spot value in the small things. Not investment advice!","硬币吉兆：小东西也有价值，不过这不是投资建议！"],["Bubble omen: let one unnecessary worry float away.","泡泡吉兆：试着让一个不必要的烦恼飘走吧。"]]}];
const pools={doors:SCENARIOS.filter(x=>x.mode==="doors"),luck:SCENARIOS.filter(x=>x.mode==="luck")};
const seen={doors:new Set(),luck:new Set()};
let category="doors",questions=[],step=0,chosen=-1,outcomes=[],finished=false;
const flair=[
["Fate just raised one eyebrow. Interesting choice.","命运刚刚挑了一下眉。你这选择有点意思。"],
["The imaginary fortune desk has stamped your form: APPROVED.","虚拟命运办事处给你盖章了：准！"],
["Not bad. Even my imaginary crystal ball stopped scrolling.","不错啊，连我的虚拟水晶球都不刷手机了。"],
["A tiny plot twist has entered the chat.","一个小小的剧情反转，已加入群聊。"],
["Congratulations, your vibe just got a free upgrade.","恭喜，你今天的气场免费升级了。"],
["The universe laughed. In a friendly way, probably.","宇宙笑出了声。应该是善意的吧，大概。"]
];
let lastLine=-1,ending=null;
function language(en,zh){return typeof t==="function"?t(en,zh):en;}
function shuffled(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function chooseFive(mode){
 const pool=shuffled(pools[mode]);
 let take=pool.filter(q=>!seen[mode].has(q.id)).slice(0,5);
 if(take.length<5){seen[mode].clear();for(const q of take)seen[mode].add(q.id);
  take.push(...pool.filter(q=>!seen[mode].has(q.id)).slice(0,5-take.length));}
 for(const q of take)seen[mode].add(q.id);
 return take;
}
function start(mode){
 if(typeof VQLocale!=="undefined"&&VQLocale.isExtended())return localizedUnavailable();
 if(mode!=="doors"&&mode!=="luck")return;
 if(typeof VQPlayer!=="undefined"&&!VQPlayer.require(()=>start(mode),VQPlayer.route("fortune-"+mode)))return;
 category=mode;questions=chooseFive(mode);step=0;chosen=-1;outcomes=[];finished=false;ending=null;
 if(typeof quizClockStop==="function")quizClockStop();
 if(typeof VQVisualArcade!=="undefined")VQVisualArcade.stop();
 if(typeof trackGame==="function")trackGame("fortune-"+mode,"start");
 render();
}
function choose(index){
 if(finished||chosen!==-1||!Number.isInteger(index)||index<0||index>2)return;
 const q=questions[step];if(!q)return;
 chosen=index;outcomes.push([q.id,index]);
 if(typeof VQPlayer!=="undefined")VQPlayer.answer();
 render();
}
function next(){
 if(finished||chosen===-1)return;
 step++;chosen=-1;
 if(step>=questions.length){finish();return;}
 render();
}
function render(){
 if(!questions.length)return;
 mode="fortunePlay";
 const q=questions[step];
 const prompt=q.prompt;
 const cards=q.choices.map((v,i)=>'<button type="button" class="fortune-pick'+(chosen===i?' selected':'')+'" onclick="VQFortune.choose('+i+')" '+(chosen!==-1?'disabled':'')+'><span>'+language(v[0],v[1])+'</span></button>').join("");
 const note=chosen<0?'':'<div class="fortune-reveal" role="status"><p>'+language(q.replies[chosen][0],q.replies[chosen][1])+'</p></div><button onclick="VQFortune.next()">'+(step===4?language("Reveal my playful fortune →","揭晓我的趣味运势 →"):language("One more mystery →","再来一个惊喜 →"))+'</button>';
 app.innerHTML='<section class="panel fortune-panel"><button class="secondary" onclick="home()">← '+language("Home","首页")+'</button><small>'+language(category==="doors"?"MYSTERY DOORS · FREE":"TODAY’S PLAYFUL LUCK · FREE",category==="doors"?"神秘门后 · 免费":"今日趣味运势 · 免费")+' · '+(step+1)+'/5</small><div class="bar"><i style="width:'+((step+(chosen>=0?1:0))*20)+'%"></i></div><h2>'+language(prompt[0],prompt[1])+'</h2><div class="fortune-picks">'+cards+'</div>'+note+'<p class="muted fortune-disclaimer">'+language("Just a game: no real predictions or guarantees.","纯属趣味游戏，不是真实预测，也不保证吉凶。")+'</p></section>';
 root.VQQuestionFeedback?.attach(app.firstElementChild,{surface:'fortune',mode:'fortune-'+category,questionRef:'fortune:v1:'+q.id});
}
function finish(){
 finished=true;mode="fortuneResult";
 if(typeof trackGame==="function")trackGame("fortune-"+category,"finish");
 const value=outcomes.reduce((n,x)=>n+x[1]+x[0].length,0);
 const fortunes=[
   [
     "🌞 Big luck (pretend)",
     "🌞 大吉（娱乐版）",
     "Great news: your imaginary luck is shining. Even your missing sock might make a comeback.",
     "大吉！虚拟好运亮得像开了远光灯。连失踪的袜子都有机会回家。"
   ],
   [
     "🍀 Small luck",
     "🍀 小吉",
     "A quiet win is coming in this fictional forecast. Maybe the lift arrives on the first try.",
     "小吉！本台虚构预测：今天也许会遇到小确幸，比如电梯一按就来。"
   ],
   [
     "⚖️ Half lucky, half chaos",
     "⚖️ 吉凶参半",
     "One hand offers good luck; the other drops your biscuit in the tea. Balance restored.",
     "吉凶参半：好运递来一块饼干，倒霉手却把它掉进茶里。宇宙主打平衡。"
   ],
   [
     "🫣 Tiny bad luck (comic edition)",
     "🫣 小凶（搞笑限定）",
     "Beware! A sleeve may get wet while washing your hands. The tragedy ends after you dry it.",
     "小凶警报：洗手时袖口可能沾到水。别慌，用纸巾擦一下，灾难就结束了。"
   ],
   [
     "⚡ Ridiculously lucky",
     "⚡ 大吉到离谱",
     "Your pretend luck is so good that even a traffic light in a video game turns green for you.",
     "大吉到离谱！好到连游戏里的红绿灯都想给你开绿灯。"
   ],
   [
     "💤 Luck buffering",
     "💤 好运加载中",
     "Today's fortune is buffering at 99%. Try a snack, then refresh your sense of humour.",
     "今日运势加载到99%卡住了。建议先吃点零食，再刷新一下幽默感。"
   ]
 ];
 const f=fortunes[value%fortunes.length];
 ending=f;
 renderResult();
}
function renderResult(){
 if(!finished||!ending)return;
 mode="fortuneResult";
 app.innerHTML='<section class="panel fortune-panel"><small>'+language("YOUR MAKE-BELIEVE FORTUNE","你的虚构趣味运势")+'</small><h1>'+language(ending[0],ending[1])+'</h1><p class="result-encouragement">'+language(ending[2],ending[3])+'</p><p class="muted">'+language("Purely entertainment, not an actual forecast or guidance for real-world decisions.","仅供娱乐，不代表真实运势，也不用于现实决策。")+'</p><div class="actions"><button onclick="VQFortune.start(\''+category+'\')">'+language("Play five more →","再玩五个新情境 →")+'</button><button class="secondary" onclick="VQFortune.start(\''+(category==="doors"?"luck":"doors")+'\')">'+language("Switch the game →","换个趣味游戏 →")+'</button><button class="secondary" onclick="home()">'+language("Back to games","返回游戏首页")+'</button></div></section>';
 root.VQPlayPicks?.recommend?.(app.querySelector(".panel"));
}
function relabel(){if(finished)renderResult();else render();}
root.VQFortune=Object.freeze({start,choose,next,relabel,items:SCENARIOS});
})(typeof window!=="undefined"?window:{});
