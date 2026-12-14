/* Advertising decisions are stricter than gameplay access. Unknown entitlement
 * always means no advertising or promotion; this module never grants Premium. */
(function(root){'use strict';
 const LIMITS=Object.freeze({rounds:4,intervalMs:300000,daily:3,freshMs:120000});
 const REASONS=new Set(['permanent_monthly','permanent_annual','permanent_purchase','three_day','active_membership','none']);
 function day(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');}
 function valid(value,now=Date.now()){
  const at=Date.parse(value?.checkedAt||'');
  if(value?.ok!==true||value.verified!==true||typeof value.isAdFree!=='boolean'||typeof value.activeMembership!=='boolean'||
    !['production','test'].includes(value.environment)||!REASONS.has(value.reason)||!Number.isFinite(at)||at>now+30000||now-at>LIMITS.freshMs)return false;
  if(value.expiresAt!==null&&(typeof value.expiresAt!=='string'||!Number.isFinite(Date.parse(value.expiresAt))))return false;
  if(value.reason==='none'&&(value.isAdFree||value.activeMembership||value.expiresAt!==null))return false;
  if(value.reason!=='none'&&!value.isAdFree)return false;
  if(value.reason.startsWith('permanent_')&&value.expiresAt!==null)return false;
  if(value.isAdFree&&value.expiresAt!==null&&Date.parse(value.expiresAt)<=now)return false;
  return true;
 }
 function free(value,now=Date.now()){return valid(value,now)&&value.isAdFree===false&&value.activeMembership===false&&value.reason==='none';}
 function compatible(value,readiness){return readiness?.configured===true&&['test','production'].includes(readiness.mode)&&
  (readiness.mode==='test'||value?.environment==='production');}
 function offer({entitlement,readiness,now=Date.now(),atHome=false,visible=false,busy=false,shownDay=null,priceReady=false}){
  return free(entitlement,now)&&compatible(entitlement,readiness)&&atHome&&visible&&!busy&&priceReady&&shownDay!==day(new Date(now));
 }
 function interstitial({entitlement,readiness,now=Date.now(),safeBreak=false,visible=false,busy=false,completedRounds=0,
  startedAt=now,lastAdAt=0,lastOfferAt=0,dailyCount=0,dailyDate=null,protectedResult=false}){
  if(!free(entitlement,now)||!compatible(entitlement,readiness)||readiness.firstSession!==false||!safeBreak||!visible||busy||protectedResult)return false;
  if(!Number.isSafeInteger(completedRounds)||!Number.isSafeInteger(dailyCount)||dailyCount<0||!Number.isFinite(startedAt)||!Number.isFinite(lastAdAt)||!Number.isFinite(lastOfferAt))return false;
  if(completedRounds<LIMITS.rounds||now-startedAt<LIMITS.intervalMs||now-lastAdAt<LIMITS.intervalMs||now-lastOfferAt<LIMITS.intervalMs)return false;
  return dailyDate!==day(new Date(now))||dailyCount<LIMITS.daily;
 }
 const api=Object.freeze({LIMITS,day,valid,free,compatible,offer,interstitial});root.VQAdPolicy=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
