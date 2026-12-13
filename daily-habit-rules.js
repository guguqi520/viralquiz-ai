/* Pure daily-habit policy. Call only with server-trusted state, clocks and events.
 * This module performs no I/O, grants no rewards and schedules no notifications. */
(function(root){'use strict';
 const ROUND_SIZE=5,DAY_MS=86400000;
 const ACHIEVEMENTS=Object.freeze([
  Object.freeze({id:'daily_habit_3',milestone:3,kind:'badge'}),
  Object.freeze({id:'daily_habit_7',milestone:7,kind:'frame'}),
  Object.freeze({id:'daily_habit_14',milestone:14,kind:'theme'}),
  Object.freeze({id:'daily_habit_30',milestone:30,kind:'frame'})
 ]);
 const ID=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
 const UTC_ISO=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
 const CALENDAR_DATE=/^(\d{4})-(\d{2})-(\d{2})$/;
 function fail(code){throw Object.assign(new Error(code),{code});}
 function identifier(value,code){if(typeof value!=='string'||!ID.test(value))fail(code);return value;}
 function integer(value,code){if(!Number.isSafeInteger(value)||value<0)fail(code);return value;}
 function dateFromParts(year,month,day,hour=0,minute=0,second=0,millisecond=0){
  if(year<1||year>9999||month<1||month>12||day<1||day>31||hour>23||minute>59||second>59)fail('invalid_utc_clock');
  const date=new Date(0);date.setUTCFullYear(year,month-1,day);date.setUTCHours(hour,minute,second,millisecond);
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day||
     date.getUTCHours()!==hour||date.getUTCMinutes()!==minute||date.getUTCSeconds()!==second)fail('invalid_utc_clock');
  return date;
 }
 function instant(value){
  if(typeof value==='string'){
   const parts=UTC_ISO.exec(value);if(!parts)fail('invalid_utc_clock');
   return dateFromParts(...parts.slice(1,7).map(Number),Number((parts[7]||'').padEnd(3,'0')));
  }
  let milliseconds;
  try{milliseconds=Date.prototype.getTime.call(value);}catch{fail('invalid_utc_clock');}
  if(!Number.isFinite(milliseconds))fail('invalid_utc_clock');
  const date=new Date(milliseconds);if(date.getUTCFullYear()<1||date.getUTCFullYear()>9999)fail('invalid_utc_clock');return date;
 }
 function validateTimeZone(value){
  // Intl also accepts numeric offsets. Habit days require a named IANA zone/link.
  if(typeof value!=='string'||value.length>100||! /^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value))fail('invalid_time_zone');
  try{return new Intl.DateTimeFormat('en-US',{timeZone:value}).resolvedOptions().timeZone;}
  catch{fail('invalid_time_zone');}
 }
 function dateLabel(year,month,day){return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');}
 function localDate(value,timeZone){
  const date=instant(value),zone=validateTimeZone(timeZone);
  const formatter=new Intl.DateTimeFormat('en-US',{timeZone:zone,calendar:'gregory',numberingSystem:'latn',era:'short',year:'numeric',month:'2-digit',day:'2-digit'});
  const parts=Object.fromEntries(formatter.formatToParts(date).map(part=>[part.type,part.value]));
  if(parts.era!=='AD')fail('date_out_of_range');
  return dateLabel(Number(parts.year),Number(parts.month),Number(parts.day));
 }
 function ordinal(value){
  const parts=typeof value==='string'?CALENDAR_DATE.exec(value):null;if(!parts)fail('invalid_calendar_date');
  let date;try{date=dateFromParts(...parts.slice(1).map(Number));}catch{fail('invalid_calendar_date');}
  // This is arithmetic on Gregorian date labels, not elapsed local 24-hour blocks.
  return date.getTime()/DAY_MS;
 }
 function addCalendarDays(value,days){
  const date=new Date((ordinal(value)+days)*DAY_MS);
  return dateLabel(date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate());
 }
 function readState(value,now){
  if(!value||typeof value!=='object'||value.schemaVersion!==1)fail('invalid_habit_state');
  const accountId=identifier(value.accountId,'invalid_account_id'),timeZone=validateTimeZone(value.timeZone),setAt=instant(value.timeZoneSetAt);
  if(setAt.getTime()>now.getTime())fail('clock_before_state');
  const runLength=integer(value.runLength,'invalid_habit_state'),best=integer(value.best,'invalid_habit_state');
  const lifetimeCompletedDays=integer(value.lifetimeCompletedDays,'invalid_habit_state');
  if(runLength>best||best>lifetimeCompletedDays)fail('invalid_habit_state');
  const completedDate=value.completedDate,lastCompletionAt=value.lastCompletionAt;
  if(completedDate===null){
   if(lastCompletionAt!==null||runLength!==0||best!==0||lifetimeCompletedDays!==0)fail('invalid_habit_state');
  }else{
   ordinal(completedDate);
   const last=instant(lastCompletionAt);
   if(runLength<1||last.getTime()<setAt.getTime()||localDate(last,timeZone)!==completedDate)fail('invalid_habit_state');
   if(last.getTime()>now.getTime())fail('clock_before_state');
  }
  if(!Array.isArray(value.claimedAchievementIds)||new Set(value.claimedAchievementIds).size!==value.claimedAchievementIds.length)fail('invalid_claim_state');
  for(const id of value.claimedAchievementIds){
   const achievement=ACHIEVEMENTS.find(item=>item.id===id);
   if(!achievement||achievement.milestone>best)fail('invalid_claim_state');
  }
  return {schemaVersion:1,accountId,timeZone,timeZoneSetAt:setAt.toISOString(),runLength,best,lifetimeCompletedDays,
   completedDate,lastCompletionAt:lastCompletionAt===null?null:instant(lastCompletionAt).toISOString(),
   claimedAchievementIds:ACHIEVEMENTS.filter(item=>value.claimedAchievementIds.includes(item.id)).map(item=>item.id)};
 }
 function progressOf(state,now){
  const today=localDate(now,state.timeZone),gap=state.completedDate===null?null:Math.max(0,ordinal(today)-ordinal(state.completedDate));
  const current=gap===null||gap>=3?0:state.runLength;
  const achievements=ACHIEVEMENTS.map(item=>({...item,earned:state.best>=item.milestone,claimed:state.claimedAchievementIds.includes(item.id)}));
  const upcoming=ACHIEVEMENTS.find(item=>item.milestone>state.best);
  return {current,best:state.best,lifetimeCompletedDays:state.lifetimeCompletedDays,completedDate:state.completedDate,today,
   completedToday:state.completedDate===today,missedFullDays:gap===null?0:Math.max(0,gap-1),
   resetOnDate:state.completedDate===null?null:addCalendarDays(state.completedDate,3),timeZone:state.timeZone,
   nextMilestone:upcoming?{...upcoming,remainingCompletions:Math.max(0,upcoming.milestone-current)}:null,achievements};
 }
 function createState({accountId,timeZone,serverNow}={}){
  const now=instant(serverNow);
  return {schemaVersion:1,accountId:identifier(accountId,'invalid_account_id'),timeZone:validateTimeZone(timeZone),
   timeZoneSetAt:now.toISOString(),runLength:0,best:0,lifetimeCompletedDays:0,completedDate:null,lastCompletionAt:null,claimedAchievementIds:[]};
 }
 function project(state,{serverNow}={}){const now=instant(serverNow);return progressOf(readState(state,now),now);}
 function applyCompletion(state,event,{serverNow}={}){
  const now=instant(serverNow),previous=readState(state,now);
  if(!event||typeof event!=='object')fail('invalid_completion');
  if(identifier(event.accountId,'invalid_account_id')!==previous.accountId)fail('account_mismatch');
  identifier(event.roundId,'invalid_round_id');
  const completed=instant(event.completedAt);
  if(completed.getTime()>now.getTime())fail('completion_in_future');
  if(completed.getTime()<instant(previous.timeZoneSetAt).getTime())fail('completion_before_timezone_set');
  const ids=event.canonicalQuestionIds;
  if(!Array.isArray(ids)||ids.length!==ROUND_SIZE)fail('invalid_round_size');
  ids.forEach(id=>identifier(id,'invalid_canonical_id'));
  if(new Set(ids).size!==ROUND_SIZE)fail('duplicate_round_question');
  const date=localDate(completed,previous.timeZone),gap=previous.completedDate===null?null:ordinal(date)-ordinal(previous.completedDate);
  let next=previous,credited=false,reason;
  if(gap===0)reason='already_completed_date';
  else if(gap!==null&&gap<0)reason='older_event_ignored';
  else{
   const runLength=gap!==null&&gap<=2?previous.runLength+1:1;
   if(!Number.isSafeInteger(runLength)||!Number.isSafeInteger(previous.lifetimeCompletedDays+1))fail('counter_overflow');
   next={...previous,runLength,best:Math.max(previous.best,runLength),lifetimeCompletedDays:previous.lifetimeCompletedDays+1,
    completedDate:date,lastCompletionAt:completed.toISOString(),claimedAchievementIds:[...previous.claimedAchievementIds]};
   credited=true;reason='counted';
  }
  const progress=progressOf(next,now);
  return {state:next,progress,credited,reason,
   newlyEarned:ACHIEVEMENTS.filter(item=>previous.best<item.milestone&&next.best>=item.milestone).map(item=>({...item})),
   awardCandidates:progress.achievements.filter(item=>item.earned&&!item.claimed).map(item=>item.id)};
 }
 function exclusions(value){
  if(!Array.isArray(value)&&!(value instanceof Set))fail('invalid_question_history');
  const result=new Set();for(const id of value){identifier(id,'invalid_canonical_id');result.add(id);}return result;
 }
 function selectFreshQuestions({candidates,answeredHistory=[],activeReservations=[]}={}){
  if(!Array.isArray(candidates))fail('invalid_question_pool');
  const excluded=exclusions(answeredHistory);for(const id of exclusions(activeReservations))excluded.add(id);
  const unique=new Map();
  for(const question of candidates){
   if(!question||typeof question!=='object'||Array.isArray(question))fail('invalid_question_pool');
   const id=identifier(question.canonicalSourceId,'invalid_canonical_id');
   if(!excluded.has(id)&&!unique.has(id))unique.set(id,question);
  }
  if(unique.size<ROUND_SIZE)return {ok:false,reason:'insufficient_fresh_questions',questions:[],canonicalIds:[],required:ROUND_SIZE,available:unique.size};
  const chosen=[...unique.entries()].slice(0,ROUND_SIZE);
  return {ok:true,questions:chosen.map(([,question])=>question),canonicalIds:chosen.map(([id])=>id),required:ROUND_SIZE,available:unique.size};
 }
 const api=Object.freeze({ROUND_SIZE,ACHIEVEMENTS,validateTimeZone,localDate,createState,project,applyCompletion,selectFreshQuestions});
 root.VQDailyHabitRules=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
