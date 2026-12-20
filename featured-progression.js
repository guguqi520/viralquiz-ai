/* Curated progression for existing public, all-ages featured riddles.
   Each five-question round has varied difficulty; no API or private data.
   1 easy warmup, 2 intermediate, 2 harder reasoning questions.
   Older share links continue using their original question indices. */
(function(root){
"use strict";
const EASY=new Set([1,3,8,9,10,12,15,19,20,21,22,24,27,31,32,35,38,40,41,42,45,46,47,48,50,51,53,54,55,56,57,58,59,60,61,62,63,64,65,66,68,69,70,76,77,78]);
const HARD=new Set([2,4,7,14,16,17,18,23,25,28,29,30,33,36,43,49,71,72,73,74,75,79,80,81,83]);
// Keep the original 85 indices intact; new growth batch is appended.
const GROWTH_EASY=new Set([86,87,88,89,102,107,112,117]);
const GROWTH_HARD=new Set([96,97,98,99,100,101,105,106,110,111,115,116,120,121]);
function tier(index){
 const n=index+1;
 return (EASY.has(n)||GROWTH_EASY.has(n))?"easy":(HARD.has(n)||GROWTH_HARD.has(n))?"hard":"medium";
}
function choose(bank,deal){
 if(!Array.isArray(bank)||typeof deal!=="function"||bank.length!==121)return [];
 const picks=[];
 for(const [group,amount] of [["easy",1],["medium",2],["hard",2]]){
  const pool=bank.filter((q,i)=>tier(i)===group);
  if(pool.length<amount)return [];
  const next=deal(pool,"featured-"+group);
  if(!Array.isArray(next)||next.length<amount)return [];
  picks.push(...next.slice(0,amount));
 }
 if(new Set(picks.map(q=>q[0])).size!==5)return [];
 return picks;
}
const api=Object.freeze({tier,choose});
root.VQFeaturedProgression=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof window!=="undefined"?window:{});
