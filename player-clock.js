/* Foreground engagement estimate. No wall-clock, input values or device IDs. */
(function(root,factory){
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.VQPlayerClock=api;
})(typeof window!=="undefined"?window:globalThis,function(){
 "use strict";
 function create({now=()=>performance.now(),idleMs=60000}={}){
  let total=0,last=now(),activity=last,running=false,visible=true,focused=true;
  function settle(){
   const next=now();
   if(running&&visible&&focused){
    total+=Math.max(0,Math.min(next,activity+idleMs)-last);
   }
   last=next;
   return Math.floor(total/1000);
  }
  return Object.freeze({
   start(){settle();running=true;activity=last;},
   stop(){settle();running=false;return Math.floor(total/1000);},
   input(){settle();activity=last;},
   visibility(value){settle();visible=value===true;},
   focus(value){settle();focused=value===true;},
   seconds:settle,
  });
 }
 return Object.freeze({create});
});
