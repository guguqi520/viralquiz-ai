/* Local calendar shared by the event, lobby, daily journey and library scorecards. */
(function(root){
 'use strict';
 function eventFor(date=new Date()){
  const month=date.getMonth()+1,day=date.getDate();
  if(month===12&&day>=15&&day<=26)return 'christmas';
  if((month===12&&day>=27)||(month===1&&day<=7))return 'newyear';
  return null;
 }
 if(typeof module!=='undefined'&&module.exports)module.exports=eventFor;
 else {
  root.VQSeasonFor=eventFor;
  // The lobby has its own clock for the playable event. Other screens
  // only switch artwork, leaving focus, forms and active rounds untouched.
  const doc=root.document, data=doc?.documentElement?.dataset;
  if(!data)return;
  let timer;
  function stop(){root.clearTimeout(timer);}
  function refresh(){
   stop();
   if(root.VQHoliday||doc.hidden)return;
   const now=new Date(), kind=eventFor(now);
   if(kind)data.vqSeason=kind;
   else delete data.vqSeason;
   const next=new Date(now.getTime());
   next.setHours(24,0,0,50);
   timer=root.setTimeout(refresh,Math.max(100,next-now));
  }
  function start(){
   if(root.VQHoliday)return;
   doc.addEventListener('visibilitychange',refresh);
   root.addEventListener('pageshow',refresh);
   root.addEventListener('pagehide',stop);
   refresh();
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
 }
})(typeof window==='undefined'?globalThis:window);
