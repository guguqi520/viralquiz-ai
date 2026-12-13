/* Synthetic server clocks/events only; no accounts, reward grants or notifications. */
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const rules=require('../daily-habit-rules.js');
let round=0;
const create=(timeZone='UTC',serverNow='2026-01-01T00:00:00Z')=>rules.createState({accountId:'synthetic-account',timeZone,serverNow});
function event(completedAt,options={}){const roundId='synthetic-round-'+(++round);return {accountId:'synthetic-account',roundId,completedAt,canonicalQuestionIds:Array.from({length:5},(_,i)=>roundId+':source:'+i),...options};}
const finish=(state,completedAt,serverNow=completedAt)=>rules.applyCompletion(state,event(completedAt),{serverNow});
const view=(state,serverNow)=>rules.project(state,{serverNow});
const utcDay=(day,year=2026,month=1)=>`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}T12:00:00Z`;
function run(days){let state=create();for(let day=1;day<=days;day++)state=finish(state,utcDay(day)).state;return state;}
function code(expected){return error=>error?.code===expected;}
function freeze(value){if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;}

test('the module exposes browser and CommonJS APIs without consulting a device clock or I/O',()=>{
 class ExplicitDate extends Date{constructor(...args){assert(args.length>0,'No implicit current time');super(...args);}static now(){assert.fail('Device clock must not be read');}}
 const context={Date:ExplicitDate,Intl,fetch(){assert.fail('No network');}};context.window=context;
 for(const name of ['localStorage','sessionStorage'])Object.defineProperty(context,name,{get(){assert.fail('No browser storage');}});
 vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../daily-habit-rules.js'),'utf8'),context);
 assert.equal(typeof context.VQDailyHabitRules.applyCompletion,'function');
 const state=context.VQDailyHabitRules.createState({accountId:'synthetic-account',timeZone:'UTC',serverNow:new Date('2026-01-01T00:00:00Z')});
 assert.equal(context.VQDailyHabitRules.project(state,{serverNow:'2026-01-01T00:00:00Z'}).current,0);
});

test('UTC clocks accept actual Dates and strict ISO-Z forms, rejecting rollover and ambiguous local values',()=>{
 assert.equal(create('UTC','2026-01-01T00:00:00.1Z').timeZoneSetAt,'2026-01-01T00:00:00.100Z');
 const date=new Date('2026-01-01T00:00:00Z');assert.equal(create('UTC',date).timeZoneSetAt,date.toISOString());
 for(const invalid of [undefined,null,0,Date.now(),'2026-01-01','2026-01-01T00:00:00','2026-01-01T00:00:00+00:00',
  '2026-01-01T08:00:00+08:00','2026-02-30T00:00:00Z','2026-13-01T00:00:00Z','2026-01-01T24:00:00Z',
  '2026-01-01T00:60:00Z','2026-01-01T00:00:60Z','2026-01-01T00:00:00.0001Z','2026-01-01T00:00:00z',
  ' 2026-01-01T00:00:00Z','0000-01-01T00:00:00Z',new Date(NaN),{getTime:()=>0}]){
  assert.throws(()=>rules.createState({accountId:'synthetic-account',timeZone:'UTC',serverNow:invalid}),code('invalid_utc_clock'));
 }
});

test('named IANA identifiers are validated; numeric offsets and unknown names never fall back to host time',()=>{
 for(const zone of ['UTC','Australia/Perth','America/New_York','Europe/Berlin','Asia/Kathmandu','Australia/Lord_Howe','Etc/GMT+5','US/Eastern'])assert.equal(typeof rules.validateTimeZone(zone),'string');
 assert.equal(rules.validateTimeZone('Australia/Perth'),'Australia/Perth');
 for(const zone of ['',undefined,null,'+08:00','-0800','UTC+08:00','Australia/Not_real',' Australia/Perth','America//New_York','__proto__'])
  assert.throws(()=>rules.validateTimeZone(zone),code('invalid_time_zone'));
});

test('saved Perth and fractional-offset Kathmandu zones determine calendar midnight',()=>{
 assert.equal(rules.localDate('2026-12-07T15:59:59.999Z','Australia/Perth'),'2026-12-07');
 assert.equal(rules.localDate('2026-12-07T16:00:00Z','Australia/Perth'),'2026-12-08');
 assert.equal(rules.localDate('2026-01-01T18:14:59Z','Asia/Kathmandu'),'2026-01-01');
 assert.equal(rules.localDate('2026-01-01T18:15:00Z','Asia/Kathmandu'),'2026-01-02');
});

test('viewing or signing in does not create a completion, streak day or reward',()=>{
 const state=create(),original=JSON.stringify(state),result=view(state,'2026-12-31T23:59:59Z');
 assert.equal(result.current,0);assert.equal(result.best,0);assert.equal(result.lifetimeCompletedDays,0);
 assert.equal(result.completedDate,null);assert.equal(result.resetOnDate,null);assert.equal(result.completedToday,false);
 assert.equal(result.nextMilestone.milestone,3);assert(result.achievements.every(item=>!item.earned&&!item.claimed));
 assert.equal(JSON.stringify(state),original);
});

test('only exactly five distinct canonical question IDs can describe an eligible completed round',()=>{
 const state=create();
 for(const ids of [[],['a','b','c','d'],['a','b','c','d','e','f']])
  assert.throws(()=>rules.applyCompletion(state,event(utcDay(1),{canonicalQuestionIds:ids}),{serverNow:utcDay(1)}),code('invalid_round_size'));
 assert.throws(()=>rules.applyCompletion(state,event(utcDay(1),{canonicalQuestionIds:['source-a','source-a','source-c','source-d','source-e']}),{serverNow:utcDay(1)}),code('duplicate_round_question'));
 assert.throws(()=>rules.applyCompletion(state,event(utcDay(1),{canonicalQuestionIds:['a','b','c','d','invalid id']}),{serverNow:utcDay(1)}),code('invalid_canonical_id'));
 assert.equal(finish(state,utcDay(1)).progress.current,1);
});

test('completion identity must match the saved account',()=>{
 assert.throws(()=>rules.applyCompletion(create(),event(utcDay(1),{accountId:'other-synthetic-account'}),{serverNow:utcDay(1)}),code('account_mismatch'));
 assert.throws(()=>rules.applyCompletion(create(),event(utcDay(1),{roundId:''}),{serverNow:utcDay(1)}),code('invalid_round_id'));
});

test('repeated or distinct rounds on the same date credit exactly one day',()=>{
 const firstEvent=event(utcDay(1)),first=rules.applyCompletion(create(),firstEvent,{serverNow:utcDay(1)});
 for(const nextEvent of [firstEvent,event('2026-01-01T23:59:59Z')]){
  const result=rules.applyCompletion(first.state,nextEvent,{serverNow:'2026-01-01T23:59:59Z'});
  assert.equal(result.credited,false);assert.equal(result.reason,'already_completed_date');
  assert.equal(result.progress.current,1);assert.equal(result.progress.lifetimeCompletedDays,1);assert.deepEqual(result.newlyEarned,[]);
  assert.deepEqual(result.state,first.state);
 }
});

test('one millisecond across saved-zone midnight is a new completed date',()=>{
 const state=finish(create('Australia/Perth'),'2026-01-01T15:59:59.999Z').state;
 const result=finish(state,'2026-01-01T16:00:00Z');
 assert.equal(result.progress.current,2);assert.equal(result.progress.completedDate,'2026-01-02');assert.equal(result.progress.lifetimeCompletedDays,2);
});

test('Monday completion keeps grace through Wednesday and resets at Thursday local day start',()=>{
 const monday=finish(create('Australia/Perth'),'2026-12-07T04:00:00Z').state;
 const tuesday=view(monday,'2026-12-08T04:00:00Z'),wednesday=view(monday,'2026-12-09T15:59:59.999Z');
 assert.equal(tuesday.current,1);assert.equal(tuesday.missedFullDays,0);assert.equal(wednesday.current,1);assert.equal(wednesday.missedFullDays,1);
 const thursday=view(monday,'2026-12-09T16:00:00Z');
 assert.equal(thursday.today,'2026-12-10');assert.equal(thursday.current,0);assert.equal(thursday.missedFullDays,2);
 assert.equal(thursday.best,1);assert.equal(thursday.lifetimeCompletedDays,1);assert.equal(thursday.resetOnDate,'2026-12-10');
 assert.equal(monday.runLength,1,'Projection does not overwrite the history at the last completion');
});

test('a Wednesday completion preserves Monday progress but the missing Tuesday adds no day',()=>{
 const monday=finish(create(),'2026-12-07T00:01:00Z').state;
 const result=finish(monday,'2026-12-09T23:59:00Z');
 assert.equal(result.progress.current,2);assert.equal(result.progress.lifetimeCompletedDays,2);
 assert.equal(view(result.state,'2026-12-10T00:00:00Z').current,2);
});

test('calendar gaps, not 48 or 72 elapsed hours, determine the boundary',()=>{
 const lateMonday='2026-12-07T23:59:00Z',thursday='2026-12-10T00:00:00Z';
 assert.equal(new Date(thursday)-new Date(lateMonday),48*3600000+60000);
 const state=finish(create(),lateMonday).state;assert.equal(view(state,thursday).current,0);assert.equal(finish(state,thursday).progress.current,1);
 const earlyMonday='2026-12-07T00:01:00Z',lateWednesday='2026-12-09T23:59:00Z';
 assert.equal(new Date(lateWednesday)-new Date(earlyMonday),72*3600000-120000);
 assert.equal(finish(finish(create(),earlyMonday).state,lateWednesday).progress.current,2);
});

test('partial rounds on the two missed days cannot defer reset',()=>{
 const monday=freeze(finish(create(),'2026-12-07T12:00:00Z').state);
 for(const at of ['2026-12-08T12:00:00Z','2026-12-09T23:59:00Z'])
  assert.throws(()=>rules.applyCompletion(monday,event(at,{canonicalQuestionIds:['a','b','c','d']}),{serverNow:at}),code('invalid_round_size'));
 assert.equal(view(monday,'2026-12-10T00:00:00Z').current,0);assert.equal(monday.completedDate,'2026-12-07');
});

test('a delayed trusted Wednesday event is credited by its server completion instant, then projected at Thursday',()=>{
 const monday=finish(create(),'2026-12-07T12:00:00Z').state;
 const result=finish(monday,'2026-12-09T23:59:59Z','2026-12-10T00:00:01Z');
 assert.equal(result.progress.current,2);assert.equal(result.progress.today,'2026-12-10');assert.equal(result.progress.completedDate,'2026-12-09');assert.equal(result.progress.completedToday,false);
});

test('older dates cannot rewind or retroactively extend the serialized streak',()=>{
 const monday=finish(create(),'2026-12-07T12:00:00Z').state,wednesday=finish(monday,'2026-12-09T12:00:00Z').state;
 const result=finish(wednesday,'2026-12-08T12:00:00Z','2026-12-10T12:00:00Z');
 assert.equal(result.credited,false);assert.equal(result.reason,'older_event_ignored');assert.deepEqual(result.state,wednesday);
 assert.equal(result.progress.current,2);assert.equal(result.progress.lifetimeCompletedDays,2);
});

test('future completions, clock rollback and completions before timezone enrollment are rejected',()=>{
 const state=finish(create(),utcDay(2)).state;
 assert.throws(()=>view(state,utcDay(1)),code('clock_before_state'));
 assert.throws(()=>finish(state,utcDay(4),utcDay(3)),code('completion_in_future'));
 assert.throws(()=>finish(create(),'2025-12-31T23:59:59Z',utcDay(1)),code('completion_before_timezone_set'));
});

test('completion-supplied timezone and client clock fields cannot change the saved habit day',()=>{
 const state=create('Australia/Perth'),at='2026-01-01T16:30:00Z';
 const result=rules.applyCompletion(state,event(at,{timeZone:'America/New_York',clientNow:'2099-01-01T00:00:00Z'}),{serverNow:at});
 assert.equal(result.progress.completedDate,'2026-01-02');assert.equal(result.state.timeZone,'Australia/Perth');
 assert.equal(result.state.timeZoneSetAt,state.timeZoneSetAt);
});

test('milestones 3, 7, 14 and 30 become eligible once, with only cosmetic kinds',()=>{
 let state=create();const unlocked=[];
 for(let day=1;day<=30;day++){
  const result=finish(state,utcDay(day));unlocked.push(...result.newlyEarned.map(item=>item.milestone));
  if([3,7,14,30].includes(day)){
   const achievement=result.progress.achievements.find(item=>item.milestone===day);
   assert.equal(achievement.earned,true);assert.equal(achievement.claimed,false,'Eligibility is not a grant');
   assert(result.awardCandidates.includes(achievement.id));
  }
  if(day===29){assert.equal(result.progress.nextMilestone.milestone,30);assert.equal(result.progress.nextMilestone.remainingCompletions,1);}
  state=result.state;
  // Simulate an independently authorized, persisted claim receipt; the core never does this.
  state={...state,claimedAchievementIds:[...new Set([...state.claimedAchievementIds,...result.awardCandidates])]};
 }
 assert.deepEqual(unlocked,[3,7,14,30]);assert.equal(view(state,utcDay(30)).nextMilestone,null);
 assert(rules.ACHIEVEMENTS.every(item=>['badge','frame','theme'].includes(item.kind)));
 assert.deepEqual(Object.keys(rules.ACHIEVEMENTS[0]).sort(),['id','kind','milestone']);
});

test('reset preserves best, lifetime counts and claimed cosmetics; rebuilding an old streak does not re-award them',()=>{
 let state={...run(7),claimedAchievementIds:['daily_habit_3','daily_habit_7']};
 const reset=view(state,utcDay(11));
 assert.equal(reset.current,0);assert.equal(reset.best,7);assert.equal(reset.lifetimeCompletedDays,7);
 assert.equal(reset.nextMilestone.milestone,14);assert.equal(reset.nextMilestone.remainingCompletions,14);
 assert(reset.achievements.filter(item=>item.milestone<=7).every(item=>item.earned&&item.claimed));
 for(let day=11;day<=17;day++){
  const result=finish(state,utcDay(day));assert.deepEqual(result.newlyEarned,[]);assert.deepEqual(result.awardCandidates,[]);state=result.state;
 }
 assert.equal(view(state,utcDay(17)).current,7);assert.equal(state.lifetimeCompletedDays,14);assert.equal(state.best,7);
 assert.deepEqual(state.claimedAchievementIds,['daily_habit_3','daily_habit_7']);
});

test('unclaimed earned cosmetics remain eligible after reset without a second unlock or an automatic claim',()=>{
 const state=run(3),result=finish(state,utcDay(7));
 assert.equal(result.progress.current,1);assert.equal(result.progress.best,3);assert.deepEqual(result.newlyEarned,[]);
 assert.deepEqual(result.awardCandidates,['daily_habit_3']);assert.deepEqual(result.state.claimedAchievementIds,[]);
});

test('New York spring DST has a 23-hour day yet each local date counts once',()=>{
 const first='2026-03-08T05:00:00Z',second='2026-03-09T04:00:00Z';
 assert.equal(new Date(second)-new Date(first),23*3600000);
 const state=finish(create('America/New_York'),first).state;
 assert.equal(rules.localDate('2026-03-09T03:59:59Z','America/New_York'),'2026-03-08');
 const result=finish(state,second);assert.equal(result.progress.current,2);assert.equal(result.progress.completedDate,'2026-03-09');
});

test('New York repeated autumn hour cannot count twice; its 25-hour day still has one date boundary',()=>{
 const first='2026-11-01T04:00:00Z',next='2026-11-02T05:00:00Z';assert.equal(new Date(next)-new Date(first),25*3600000);
 let state=finish(create('America/New_York'),first).state;
 for(const at of ['2026-11-01T05:30:00Z','2026-11-01T06:30:00Z']){
  const result=finish(state,at);assert.equal(result.credited,false);assert.equal(result.progress.current,1);state=result.state;
 }
 const result=finish(state,next);assert.equal(result.progress.current,2);assert.equal(result.progress.lifetimeCompletedDays,2);
});

test('southern-hemisphere and half-hour DST transitions do not change date counting',()=>{
 for(const [zone,first,next,hours] of [
  ['Australia/Sydney','2026-10-03T14:00:00Z','2026-10-04T13:00:00Z',23],
  ['Australia/Lord_Howe','2026-04-04T13:00:00Z','2026-04-05T13:30:00Z',24.5]
 ]){
  assert.equal(new Date(next)-new Date(first),hours*3600000);
  const state=finish(create(zone),first).state;assert.equal(finish(state,next).progress.current,2,zone);
 }
});

test('month/year changes and leap day use actual Gregorian date ordinals',()=>{
 let state=finish(create(),'2026-12-31T23:59:59Z').state;assert.equal(finish(state,'2027-01-01T00:00:00Z').progress.current,2);
 state=create();for(const at of ['2028-02-28T12:00:00Z','2028-02-29T12:00:00Z','2028-03-01T12:00:00Z'])state=finish(state,at).state;
 assert.equal(state.runLength,3);assert.equal(state.lifetimeCompletedDays,3);
});

test('state and completion inputs are never mutated, and invalid prior claim facts are rejected',()=>{
 const state=freeze(run(3)),completion=freeze(event(utcDay(4))),before=JSON.stringify({state,completion});
 rules.applyCompletion(state,completion,{serverNow:utcDay(4)});view(state,utcDay(8));assert.equal(JSON.stringify({state,completion}),before);
 assert.throws(()=>view({...state,claimedAchievementIds:['daily_habit_30']},utcDay(4)),code('invalid_claim_state'));
 assert.throws(()=>view({...state,claimedAchievementIds:['daily_habit_3','daily_habit_3']},utcDay(4)),code('invalid_claim_state'));
 assert.throws(()=>view({...state,runLength:4},utcDay(4)),code('invalid_habit_state'));
});

test('question selection excludes answered/reserved canonical sources across every locale and dedupes the round',()=>{
 const candidates=[
  {id:'row-en-a',locale:'en',canonicalSourceId:'source-a'},
  {id:'row-fr-a',locale:'fr',canonicalSourceId:'source-a'},
  {id:'row-ja-b',locale:'ja',canonicalSourceId:'source-b'},
  {id:'row-de-b',locale:'de',canonicalSourceId:'source-b'},
  ...['c','d','e','f','g'].flatMap(id=>[{id:'row-en-'+id,locale:'en',canonicalSourceId:'source-'+id},{id:'row-fr-'+id,locale:'fr',canonicalSourceId:'source-'+id}])
 ];
 const result=rules.selectFreshQuestions({candidates,answeredHistory:['source-a'],activeReservations:['source-b']});
 assert.equal(result.ok,true);assert.equal(result.required,5);assert.equal(result.available,5);
 assert.deepEqual(result.canonicalIds,['source-c','source-d','source-e','source-f','source-g']);
 assert.equal(result.questions.length,5);assert.equal(new Set(result.canonicalIds).size,5);
});

test('five display rows with only four canonical questions refuse the whole round',()=>{
 const candidates=['a','a','b','c','d'].map((id,index)=>({id:'row-'+index,canonicalSourceId:'source-'+id}));
 const result=rules.selectFreshQuestions({candidates});
 assert.deepEqual(result,{ok:false,reason:'insufficient_fresh_questions',questions:[],canonicalIds:[],required:5,available:4});
});

test('an exhausted or reserved pool never silently recycles answered questions',()=>{
 const candidates=['a','b','c','d','e'].map(id=>({canonicalSourceId:'source-'+id}));
 for(const values of [{answeredHistory:candidates.map(item=>item.canonicalSourceId)},{activeReservations:new Set(candidates.map(item=>item.canonicalSourceId))}]){
  const result=rules.selectFreshQuestions({candidates,...values});assert.equal(result.ok,false);assert.equal(result.available,0);assert.deepEqual(result.questions,[]);
 }
 const result=rules.selectFreshQuestions({candidates,activeReservations:['source-e']});assert.equal(result.available,4);assert.deepEqual(result.canonicalIds,[]);
});

test('selection requires canonical IDs and preserves caller ordering and all input collections',()=>{
 const candidates=freeze(['a','b','c','d','e','f'].map(id=>({id:'localized-'+id,canonicalSourceId:'source-'+id})));
 const answered=freeze(['source-f']),reserved=freeze([]),before=JSON.stringify({candidates,answered,reserved});
 const result=rules.selectFreshQuestions({candidates,answeredHistory:answered,activeReservations:reserved});
 assert.equal(result.questions[0],candidates[0]);assert.equal(JSON.stringify({candidates,answered,reserved}),before);
 assert.throws(()=>rules.selectFreshQuestions({candidates:[{id:'localized-only'}]}),code('invalid_canonical_id'));
 assert.throws(()=>rules.selectFreshQuestions({candidates,answeredHistory:[{id:'source-a'}]}),code('invalid_canonical_id'));
 assert.throws(()=>rules.selectFreshQuestions({candidates,activeReservations:'source-a'}),code('invalid_question_history'));
});
