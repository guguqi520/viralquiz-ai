/* Free-only round diversification: spread repeatable math templates across a
   round before reusing the same method. Does not change correct answers. */
(function(root){"use strict";
 function template(item){
  const q=item?.question;
  if(!Array.isArray(q)||typeof q[0]!=="string")return "";
  return q[0].normalize("NFKC").toLowerCase()
   .replace(/\d+(?:[.,]\d+)*/g,"#")
   .replace(/[^\p{L}#]+/gu,"").slice(0,160);
 }
 function pick(items,count,random=Math.random){
  if(!Array.isArray(items)||!Number.isInteger(count)||count<0||
     typeof random!=="function")return [];
  const pool=[...items];
  for(let i=pool.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];
  }
  const selected=[],used=new Set(),methods=new Set();
  // First sweep selects diverse problem-solving methods.
  for(const item of pool){
   if(selected.length>=count)break;
   if(!item||typeof item.id!=="string"||used.has(item.id))continue;
   const method=template(item);
   if(!method||methods.has(method))continue;
   selected.push(item);used.add(item.id);methods.add(method);
  }
  // Then fill the remainder without repeating an exact question.
  for(const item of pool){
   if(selected.length>=count)break;
   if(!item||typeof item.id!=="string"||used.has(item.id))continue;
   selected.push(item);used.add(item.id);
  }
  // Re-shuffle methods so the same type never always occupies first position.
  for(let i=selected.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));[selected[i],selected[j]]=[selected[j],selected[i]];
  }
  return selected;
 }
 const api=Object.freeze({pick,template});
 root.VQFreeRoundSelection=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
