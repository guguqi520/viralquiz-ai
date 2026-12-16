"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const {createQuizCountdown}=require("../quick-round-clock.js");

let millis=1234567,id=0,callbacks=new Map(),expired=0,ticks=[];
const now=()=>millis;
const repeat=fn=>{callbacks.set(++id,fn);return id};
const cancel=id=>callbacks.delete(id);
const clock=createQuizCountdown({
 seconds:20,onTick:v=>ticks.push(v),onExpire:()=>expired++,now,repeat,cancel
});
clock.start();
assert.equal(clock.isActive(),true);
assert.deepEqual(ticks,[20]);
millis+=19000;
for(const fn of [...callbacks.values()])fn();
assert.equal(ticks.at(-1),1);
assert.equal(expired,0);
millis+=1000;
for(const fn of [...callbacks.values()])fn();
assert.equal(expired,1);
assert.equal(clock.isActive(),false);
assert.equal(callbacks.size,0);
assert.equal(clock.remaining(),0);
clock.stop();
assert.equal(expired,1);
clock.start();
assert.equal(ticks.at(-1),20);
clock.stop();
millis+=30000;
assert.equal(expired,1,"Paused or exited quiz must never expire later.");
for(const bad of [0,-1,181,1.5])assert.throws(()=>createQuizCountdown({seconds:bad,onTick(){},onExpire(){}}));

const sandbox=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root,"ai.js"),"utf8"),sandbox);
vm.runInContext(fs.readFileSync(path.join(root,"daily.js"),"utf8"),sandbox);
const selector=vm.runInContext("dailyPublishedAIPicks",sandbox);
const payload=JSON.parse(fs.readFileSync(path.join(root,"ai-questions.json"),"utf8"));
assert(["openai","mixed-reviewed-general"].includes(payload.source));
const date="2026-12-09";
const a=selector(payload.questions,date);
const b=selector(payload.questions,date);
const c=selector(payload.questions,"2026-12-10");
assert.equal(a.length,5);
assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
assert.equal(new Set(a.map(q=>q[0])).size,5);
assert.equal(new Set(c.map(q=>q[0])).size,5);
assert.equal(new Set([...a,...c].map(q=>q[0])).size,10,
 "29 archived AI questions can provide consecutive five-question days without duplication.");
assert.notDeepEqual(a.map(q=>q[0]),c.map(q=>q[0]));
assert.equal(selector([],date).length,0);
assert.equal(selector(payload.questions,"not-a-date").length,0);

const index=fs.readFileSync(path.join(root,"index.html"),"utf8");
const daily=fs.readFileSync(path.join(root,"daily.js"),"utf8");
assert(index.includes('quick-round-clock.js?v=1'));
assert(index.includes('speed-reasoning.js?v=1'),"Daily challenge must load validated time-pressure puzzles.");
assert(index.includes("level>=5?70:level>=4?55:level>=3?45:level>=2?35:25"),"Harder puzzles must have more time.");
const timerCode=index.slice(index.indexOf("function quizClockSeconds(){"),index.indexOf("function quizClockBegin(){"));
const seconds=(level)=>vm.runInNewContext(timerCode+";quizClockSeconds()",{
 kind:"daily-adaptive",adaptiveDailyNow:{level},game:{id:"daily-adaptive"}
});
assert.equal(seconds(5),70);
assert.equal(seconds(4),55);
assert.equal(seconds(3),45);
assert.equal(seconds(2),35);
assert.equal(seconds(1),25);

assert(index.includes('id="quiz-countdown"'));
assert(index.includes('Time is up — no answer submitted. 0 points. The correct answer is outlined for learning.'));
assert(index.includes('picked===-2?(o.i===q[3]?\'revealed\':\'\')'),"Timeout reveal must not use the green correct-answer success style.");
assert(index.includes('.answers button.revealed{'),"Timeout reveal must use distinct neutral styling.");
const feedback=index.slice(index.indexOf('function quizCoachStatus()'),index.indexOf('function quiz(){'));
assert(feedback,"Homepage must provide a timeout-specific coach message.");
const expiredFeedback=vm.runInNewContext(feedback+';quizCoachStatus()',{
 picked:-2,t:(_en,zh)=>zh,adaptiveDailyMessage:()=> '此前题目答对了！'
});
assert.match(expiredFeedback,/(?:没有作答|未作答).*0分/);
assert(!expiredFeedback.includes('此前题目答对了'),"Timeout must override prior question praise.");
const awaitingFeedback=vm.runInNewContext(feedback+';quizCoachStatus()',{
 picked:-1,t:(en)=>en,adaptiveDailyMessage:()=> 'Starting challenge'
});
assert.equal(awaitingFeedback,'Starting challenge');
const makeFeedback=(picked,actual)=>vm.runInNewContext(feedback+';quizCoachStatus()',{
 picked,n:0,round:[{q:['sample','测试',['A','B','C','D'],2],opts:[
 {i:0},{i:1},{i:2},{i:3}]}],t:(_en,zh)=>zh,
 adaptiveDailyMessage:()=> '此前题目答对了！'
});
assert.equal(makeFeedback(2), '本题答对，获得1分。');
assert.equal(makeFeedback(1), '本题答错，得0分。可以查看正确答案。');
assert.equal(makeFeedback(-2), '时间已到，你没有作答，本题得0分。');
assert(!makeFeedback(1).includes('此前题目答对了'));
assert(!makeFeedback(-2).includes('此前题目答对了'));

assert(index.includes('function answer(i){if(picked!==-1)return;'), 'Expired answers remain locked before any owner check or scoring.');
assert(index.includes('picked=-2;quickTimeOuts++;streak=0;'), 'Timeout resets streak without awarding points.');
assert(index.includes("picked=-2;quickTimeOuts++;streak=0;"));
assert(index.includes("if(picked===-1)return;quizClockStop();if(kind==='daily-adaptive'&&!adaptiveDailyAddNext())return;n++;"));
// Execute the actual exit hooks before homepage rendering. Additional game
// cleanup must not make this depend on two calls being adjacent in the source.
const homePrelude=index.match(/function home\(\)\{([\s\S]*?)\n app\.innerHTML=/);
assert(homePrelude,"Home must clear the current game before rendering the homepage.");
const stopped=[],homeState={mode:"quiz",dailyFreshRequest:0,timer:77,coupleA:[1],coupleB:[2],
 VQAchievementShare:{close:()=>stopped.push("share")},
 VQPlayer:{end:completed=>{assert.equal(completed,false);stopped.push("player");}},
 VQVisualArcade:{stop:()=>stopped.push("visual")},
 VQPuzzleLab:{stop:()=>stopped.push("puzzle")},
 quizClockStop:()=>stopped.push("quiz"),
 clearTimeout:timer=>{assert.equal(timer,77);stopped.push("extra");}
};
homeState.window=homeState;
vm.runInNewContext("function home(){"+homePrelude[1]+"}\nhome();",homeState);
assert.deepEqual(stopped.sort(),["extra","player","puzzle","quiz","share","visual"]);
assert.equal(homeState.mode,"home");
assert.equal(homeState.dailyFreshRequest,1,'Returning home cancels an earlier asynchronous daily start.');
assert(index.includes("function answer(i){if(picked!==-1)return;"));
assert(daily.includes("dailyPublishedAIFallback(request)"));
assert(daily.includes("Try five more →"),"Daily picks retain a simple player action.");
assert(!daily.slice(daily.indexOf("function dailyHomeMarkup(){"),daily.indexOf("function dailyRenderHome(){")).includes("Last new AI publication"),"Player page must not expose operator publication history.");
assert(daily.includes("dailyPerthDay()"),"Daily selection must use the configured calendar date.");
assert(daily.includes("dailyRefreshDate"),"Long-lived pages must refresh the daily date.");
assert(!daily.slice(daily.indexOf("function dailyHomeMarkup(){"),daily.indexOf("function dailyRenderHome(){")).includes("newly generated"),"Do not explain AI generation status to players.");
assert(daily.includes('["openai","mixed-reviewed-general"].includes(response?.source)'));
assert(!daily.slice(daily.indexOf("function dailyHomeMarkup(){"),daily.indexOf("function dailyRenderHome(){")).includes("published AI bank"),"Internal bank mechanics stay off the player page.");
assert(daily.includes("quizClockStop();n=score=streak"));
assert(!daily.includes("daily_ai.py run"));
console.log("PASS: expired, paused and restarted countdown; 5 deterministic rotated published AI picks; UI timeout integration.");
