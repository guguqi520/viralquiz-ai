/* Premium 5-question challenge: adaptive time pressure.
 * The player starts at 45 seconds. Server-side question selection and answer
 * verification remain authoritative; this only changes the NEXT timer.
 * No player identity, API calls, data storage or public answer keys.
 */
(function(root){"use strict";
 const clamp=n=>Math.max(25,Math.min(60,n));
 function initial(){return {seconds:45,correctStreak:0,signal:"opening"};}
 function advance(previous,result){
  if(!previous||!Number.isInteger(previous.seconds)||
     previous.seconds<25||previous.seconds>60||
     !Number.isInteger(previous.correctStreak)||previous.correctStreak<0||
     !result||typeof result.correct!=="boolean"||
     typeof result.timeout!=="boolean"||
     typeof result.elapsed!=="number"||!Number.isFinite(result.elapsed)||
     result.elapsed<0||result.elapsed>previous.seconds||
     (result.timeout&&result.correct))
    throw Error("Invalid Premium tempo state or answer signal");
  if(result.correct){
   const fast=result.elapsed<=9;
   const streak=Math.min(previous.correctStreak+1,5);
   return {seconds:clamp(45-(fast?10:5)-5*Math.min(streak-1,2)),
    correctStreak:streak,signal:fast?"fast-correct":"correct"};
  }
  return {seconds:result.timeout?60:55,
   correctStreak:0,signal:result.timeout?"timeout":"wrong"};
 }
 root.VQPremiumTempo=Object.freeze({initial,advance});
})(typeof window!=="undefined"?window:globalThis);
