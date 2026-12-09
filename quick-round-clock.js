/* Standalone timed five-question challenge clock; no network, no storage. */
(function(root){
"use strict";
function createQuizCountdown({seconds,onTick,onExpire,now,repeat,cancel}={}){
 if(!Number.isInteger(seconds)||seconds<1||seconds>180||
    typeof onTick!=="function"||typeof onExpire!=="function")
   throw new TypeError("Invalid quiz clock");
 const clock=typeof now==="function"?now:()=>Date.now();
 const schedule=typeof repeat==="function"?repeat:(fn,interval)=>setInterval(fn,interval);
 const unschedule=typeof cancel==="function"?cancel:id=>clearInterval(id);
 let interval=null,deadline=0,running=false,expired=false;
 function stop(){
  running=false;
  if(interval!==null){unschedule(interval);interval=null;}
 }
 function tick(){
  if(!running)return;
  const left=Math.max(0,Math.ceil((deadline-clock())/1000));
  onTick(left);
  if(left<=0){
   stop();
   if(!expired){expired=true;onExpire();}
  }
 }
 return Object.freeze({
  start(){
   stop();expired=false;deadline=clock()+seconds*1000;running=true;
   onTick(seconds);
   interval=schedule(tick,100);
   return this;
  },
  stop,
  remaining(){return running?Math.max(0,Math.ceil((deadline-clock())/1000)):0;},
  isActive(){return running;}
 });
}
const exported=Object.freeze({createQuizCountdown});
if(typeof module!=="undefined"&&module.exports)module.exports=exported;
else root.VQQuizClock=exported;
})(typeof window!=="undefined"?window:{});
