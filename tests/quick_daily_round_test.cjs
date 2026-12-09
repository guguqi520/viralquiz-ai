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
assert.equal(payload.source,"openai");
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
assert(index.includes('id="quiz-countdown"'));
assert(index.includes('Time is up — no answer submitted. 0 points. The correct answer is outlined for learning.'));
assert(index.includes('picked===-2?(o.i===q[3]?\'revealed\':\'\')'),"Timeout reveal must not use the green correct-answer success style.");
assert(index.includes('.answers button.revealed{'),"Timeout reveal must use distinct neutral styling.");
const feedback=index.match(/function quizCoachStatus\(\)\{[^}]+\}/)?.[0];
assert(feedback,"Homepage must provide a timeout-specific coach message.");
const expiredFeedback=vm.runInNewContext(feedback+';quizCoachStatus()',{
 picked:-2,t:(_en,zh)=>zh,adaptiveDailyMessage:()=> '答得这么快？换个题型，难度升两档！'
});
assert.match(expiredFeedback,/未作答.*0分/);
assert(!expiredFeedback.includes('答得这么快'),"Timeout must override stale fast-correct praise.");
const awaitingFeedback=vm.runInNewContext(feedback+';quizCoachStatus()',{
 picked:-1,t:(en)=>en,adaptiveDailyMessage:()=> 'Starting challenge'
});
assert.equal(awaitingFeedback,'Starting challenge');
assert(index.includes("picked=-2;quickTimeOuts++;streak=0;"));
assert(index.includes("if(picked===-1)return;quizClockStop();if(kind==='daily-adaptive')adaptiveDailyAddNext();n++;"));
assert(index.includes("function home(){")&&index.includes("VQVisualArcade.stop();quizClockStop();"),"Home must stop both visual arcade and quiz countdown timers.");
assert(index.includes("function answer(i){if(picked!==-1)return;quizClockStop();"));
assert(daily.includes("dailyPublishedAIFallback(request)"));
assert(daily.includes("TODAY’S ROTATING PICKS"),"Daily selection must clearly be a rotating archive, not newly generated.");
assert(daily.includes("Last new AI publication:"),"Daily page must state last confirmed AI publish date.");
assert(daily.includes("dailyPerthDay()"),"Daily selection must use the configured calendar date.");
assert(daily.includes("dailyRefreshDate"),"Long-lived pages must refresh the daily date.");
assert(daily.includes("these are not newly generated questions"),"Do not mislabel archived AI as fresh generation.");
assert(daily.includes('response?.source!=="openai"'));
assert(daily.includes("published AI bank"),"The page must identify daily picks as existing published questions.");
assert(daily.includes("quizClockStop();n=score=streak"));
assert(!daily.includes("daily_ai.py run"));
console.log("PASS: expired, paused and restarted countdown; 5 deterministic rotated published AI picks; UI timeout integration.");
