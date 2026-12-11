/* Local conversational quiz coach. No network calls, no identity claims.
   Keeps a small per-device no-repeat deck; never stores individual answers. */
(function(root){
"use strict";
const lines={
personality:[
["That was a fun set of choices. There is no right personality answer here. Want to try a different route?","这组选择还挺有意思的。性格题没有标准答案，想不想换条路线再试试？"],
["I like that you followed your own instinct. Curious what you would pick in another round?","跟着自己的直觉选就好。换一组题，你会不会选出不一样的结果？"],
["The fun part is comparing what feels right to you. Send this one to a friend and see what happens.","这种题好玩的地方，就是看看自己和朋友会怎么选。发给朋友比一比？"],
["No need to overthink this one. Your choices make a good conversation starter.","这次不用想太复杂。你的选择本身就是个不错的聊天话题。"],
["A little curiosity goes a long way. There is another playful round whenever you feel like it.","保持一点好奇心就很好。想玩的时候，随时可以再来一局。"],
["That result is one snapshot, not a label. Another set of questions might surprise you.","这个结果只是一次有趣的小观察，不是给你贴标签。换一组题说不定有惊喜。"]
],
zero:[
["Oof, these five did not go your way. No big deal. Want to take another shot together?","哎呀，这五题今天有点不给面子。不过没关系，要不要再来一轮，把场子找回来？"],
["Well, that was a tough round! The good news: you have already seen five traps. Ready to dodge the next ones?","这局确实有点难！好消息是，五个坑你都见过了。下一轮准备绕过去吗？"],
["A zero does not say much about how you think. Sometimes the questions just do not click. Try another set?","零分不代表你的思考能力。有时只是题目不对胃口。换套题试试？"],
["That one was a rough ride. I would switch categories and start fresh. What do you say?","这一局有点坎坷。我建议换个题型重新出发，你觉得呢？"],
["Nobody gets every puzzle on the first try. This round is useful practice, even if the score looks dramatic.","没有人一上来就能拿下所有谜题。分数看着夸张，但这一轮也算练到手了。"],
["All right, fresh start. You have nothing to lose on the next five, and quite a bit to discover.","好，重新开始！下一轮五题没有什么包袱，说不定还有意外收获。"]
],
one:[
["You cracked one! That is your foothold. Want to see if we can turn it into two or three?","至少拿下一题了！有了突破口，下轮试着拿两题、三题，怎么样？"],
["One point on the board. I bet a different mix of questions will suit you better.","已经有一分入账啦。换种题型，也许就更适合你了。"],
["Not an easy set, was it? You found one answer. Let us build from there.","这组题不轻松吧？不过你已经找到一个正确答案了，接着往上加。"],
["You got one across the line. Next time, do not rush the tricky wording.","一题成功过关。下次碰到绕弯的题干，先看清再下手。"],
["That first correct answer counts. Want a little rematch?","第一道答对的题当然算数！要不要来个小小的复仇局？"],
["A slow start is still a start. Try again and see which clue you catch faster.","起步慢一点也没关系。再来一轮，看看哪些线索你能更快抓到。"]
],
two:[
["Two out of five! A couple of clues clearly clicked. Another round could be a different story.","五题拿下两题！有些线索你已经抓住了。再来一局，结果可能完全不同。"],
["That was not bad for a tricky set. Three more questions to figure out—want a rematch?","这组不简单，两题拿下已经不错。剩下那三种套路，要不要再挑战一下？"],
["You have a good starting point here. Give the next set a try without rushing.","这已经是个不错的起点了。下一局别着急，慢慢抓关键字。"],
["Two wins, three lessons. I would call that a useful round.","两题答对，三题涨经验。这一局不算白玩。"],
["Nice, you are warming up. One more correct answer gets you over the halfway mark.","不错，手感开始热了。下局多拿一题就能超过半数。"],
["A couple of good calls there. Curious whether you can keep that rhythm going?","刚才有两题判断得挺准。好奇下一轮能不能把节奏保持住？"]
],
three:[
["Three out of five—there we go! You have got the hang of this. Fancy aiming for four?","三题答对，有点感觉了吧！下一轮要不要冲四题？"],
["A solid round. You got more right than wrong, and that is worth a little celebration.","这局稳！答对的比答错的多，值得小小庆祝一下。"],
["Nice work. Three tricky questions did not fool you. Think you can beat that?","干得漂亮，有三道题都没绕住你。下次能不能刷新一下？"],
["That is a good score. I am curious what happens if you try a tougher category.","这个分数不错！如果换成更难一点的题型，你会拿几分？"],
["Three correct! You are one answer away from a really strong round.","答对三题！距离非常亮眼的成绩就差一道了。"],
["You found your rhythm. Want to keep going while the ideas are flowing?","找到节奏了！趁思路还在线，要不要再来一局？"]
],
four:[
["Four out of five? So close to perfect! That last one is begging for a rematch.","五题拿下四题？离满分就差一步！最后那题简直在邀请你再战。"],
["That was sharp. Four correct answers is seriously good on a timed round.","反应很快啊！限时五题里拿下四题，确实很不错。"],
["Oh, that is a lovely score. Next stop: five out of five?","哇，这分数好看！下一站是不是五题全对？"],
["Four right and only one slipped past. I like those odds for the next round.","只漏了一题，其他全拿下。下一局冲满分很有希望。"],
["So close! I would absolutely give that one another go.","就差一点点！这不得再来一次冲一冲？"],
["Very nicely done. You handled nearly everything this round threw at you.","这轮真不错，基本把所有难题都接住了。"]
],
five:[
["Five out of five! Okay, that was impressive. Do we make the next round harder?","五题全对！这波真的漂亮。要不要把下一局难度再拉高一点？"],
["A clean sweep! Not a single question got past you. That deserves a proper celebration.","全对！一题都没漏掉，这必须好好庆祝一下。"],
["Wait, perfect score? You made that look easy. Think you can do it twice?","等等，满分？你答得也太顺了吧。敢不敢再来一次？"],
["That is a perfect round. I think we have found someone who enjoys a challenge.","完美的一局！看来你是真喜欢挑战脑力题。"],
["Boom—five for five! Save that score and challenge a friend.","漂亮！五题全拿下！把这个成绩发给朋友，看谁敢来挑战。"],
["No mistakes this time. I am tempted to bring out the harder puzzles now.","这次零失误。我都想给你上点更难的题了。"]
]
};
// Optional light teasing, aimed at the round rather than the person.
// Used sparingly, never for personality polls and never in consecutive rounds.
const playful={
zero:[
["Okay, this round was a bit of a disaster. Even the multiple-choice buttons look surprised. Rematch?","好家伙，这局有点菜啊，连选项按钮都看愣了。要不要再来一局找回场子？"],
["Zero out of five? The questions won this battle. They have not won the war.","五题全军覆没？这局题目赢麻了。不过别急，战争还没结束！"],
["These five questions really took you for a ride. I have seen kinder warm-ups!","这五道题真是把你绕晕了。说好的热身局，怎么直接变成翻车现场？"],
["The scoreboard is being brutally honest today. Let us give it a better story next round.","这分数牌今天说话有点不留情面啊。下一局咱们给它改改剧本。"]
],
one:[
["One point! I will not call that a masterclass... but hey, the comeback starts somewhere.","才一分！大师级发挥暂时谈不上，不过逆袭总得有个开头嘛。"],
["You and these riddles are clearly not best friends yet. One correct answer is a start.","你跟这几道题显然还没混熟。只拿下一道，看来还得多过几招。"],
["The questions were feeling confident against you today. Shall we ruin their confidence next round?","题目今天有点嚣张啊，只让你答对一题。下一局把它们的气焰压一压？"],
["One out of five. A tiny victory, but a victory. I am keeping the celebration suitably tiny.","五题只对一题，这成绩有点小菜，不过那一题也确实是你赢了。小小鼓掌一下！"]
],
two:[
["Two out of five—close, but the scoreboard is still teasing you. One more point next round?","五题对两题，差点意思啊。分数牌都想调侃你了，下局多拿一分？"],
["Not bad... but I am not ordering the championship trophy just yet.","还行还行，不过冠军奖杯先别急着订，咱们还得练练。"],
["Two points. The brain is warming up; the trophy committee remains unconvinced.","两分到手，脑子开始热起来了。不过奖杯评委会表示：还得再看看。"],
["Three questions escaped. Shall we chase them down in the next round?","跑掉了三道题！这局有点小翻车，下轮把它们抓回来？"]
],
three:[
["Three correct. Respectable! I will stop teasing you once you get four.","对三题，有两下子！不过还没到让我闭嘴夸你的程度，冲四题？"],
["You win this round against the questions, three to two. A narrow victory still counts.","三比二险胜题目！赢是赢了，不过这比分看着还挺惊险。"]
],
four:[
["Four out of five. Brilliant... except for that one question waving at you from the corner.","四题全对，厉害！不过角落里那一道错题好像还在冲你招手呢。"],
["That missing fifth point is being rather cheeky. Want to go get it?","就差那最后一分了！它是不是故意躲着你？要不要把它揪出来？"]
]
};
let previousPlayful=false;
const trailing={
streak:[
["And that answer streak? Lovely. You were really on a roll.","而且你刚才那波连对，节奏是真的好。"],
["That run of correct answers was a nice touch.","那一串连续答对，确实很加分。"],
["Your winning streak deserves a little credit too.","连续答对的表现，也必须单独表扬一下。"]
],
timeout:[
["The clock caught you on some questions. Maybe give yourself a second to read each clue next time.","有几题是被倒计时追上了。下次先抓住题干重点，再选也不迟。"],
["A few questions ran out of time. Speed comes with familiarity—try another set.","有几题来不及选。多熟悉几种套路，速度自然会跟上。"],
["Time pressure is sneaky. No need to let the clock rush your thinking.","倒计时确实会给人压力。下局试着稳住思路。"]
]
};
const cache=new Map();
function draw(key,choices){
  let state=cache.get(key);
  if(!state){
    state={remaining:[],last:-1};
    cache.set(key,state);
  }
  if(!state.remaining.length){
    state.remaining=choices.map((_,i)=>i);
    for(let i=state.remaining.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [state.remaining[i],state.remaining[j]]=[state.remaining[j],state.remaining[i]];
    }
    if(state.remaining.length>1&&state.remaining[state.remaining.length-1]===state.last){
      [state.remaining[0],state.remaining[state.remaining.length-1]]=
        [state.remaining[state.remaining.length-1],state.remaining[0]];
    }
  }
  const next=state.remaining.pop();
  state.last=next;
  return choices[next];
}
function make({score=0,total=5,streak=0,timeouts=0,personality=false}={}){
  if(typeof VQLocale!=="undefined"&&VQLocale.isExtended()){
   const messages=score===5?[["Five out of five. Brilliant work!","五题全对，太棒了！"],["Perfect round. Ready for another challenge?","满分通关，再来一局？"]]:score>=3?[["Great effort. Keep that momentum going!","表现不错，继续保持！"],["Every round makes your thinking sharper.","每一轮都让思路更清晰。"]]:[["Every attempt helps you learn. Try again!","每次尝试都有收获，再试一次！"],["Take a breath, read carefully, and have another go.","放松一下，仔细读题，再挑战一次。"]];
   const pair=draw("localized-"+Math.min(score,5),messages),value=VQLocale.pair(pair);return [value,value];
  }

  const bucket=personality?"personality":["zero","one","two","three","four","five"][Math.max(0,Math.min(5,Math.floor(Number.isFinite(score)?score:0)))];
  const usePlayful=!personality&&Object.hasOwn(playful,bucket)&&!previousPlayful&&Math.random()<0.3;
  const main=usePlayful?draw("playful-"+bucket,playful[bucket]):draw(bucket,lines[bucket]);
  previousPlayful=usePlayful;
  const tag= !personality&&timeouts>0?"timeout":
    !personality&&streak>=3?"streak":null;
  const detail=tag?draw("detail-"+tag,trailing[tag]):["",""];
  return [main[0]+(tag?" "+detail[0]:""),main[1]+(tag?" "+detail[1]:"")];
}
root.VQCoach=Object.freeze({make});
if(typeof module!=="undefined"&&module.exports)module.exports=root.VQCoach;
})(typeof window!=="undefined"?window:{});
