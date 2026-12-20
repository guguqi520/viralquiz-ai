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
 else root.VQSeasonFor=eventFor;
})(typeof window==='undefined'?globalThis:window);
