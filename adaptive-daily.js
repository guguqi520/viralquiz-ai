/* ViralQuiz adaptive daily challenge, free/published only. No API, no personal data.
   Difficulty is an estimated challenge intensity, not a validated psychometric rating. */
(function(root){"use strict";
 const ids=["logic","trivia","visual","featured","ai","sprint"];
 const threshold=x=>Math.max(1,Math.min(5,Math.trunc(x)));
 function hash(value){let h=2166136261;for(const c of value)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h>>>0;}
 function random(seed){let state=seed>>>0;return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};}
 function classify(q,category){
  // Observable structural estimate; not claimed verified question hardness.
  const stem=q[0].toLowerCase(),size=q[0].length;
  if(category==="visual")return 2;
  if(category==="sprint")return /three-digit lock|三位密码|shortest paths|最短路线|different players|不同玩家/.test(q[0])?5:4;
  let grade=category==="featured"?3:category==="logic"?3:2;
  if(size>=105)grade++;
  if(size>=175)grade++;
  if(/\b(?:exactly|minimum|maximum|least|must|except|unless|how many|cannot|neither|both|order|pattern|arrange|probability)\b/.test(stem))grade++;
  if(/\b(?:which color|which animal|what is the capital|which planet)\b/.test(stem))grade--;
  if(q[2].length===16)grade=2;
  return threshold(grade);
 }
 function isRote(q){
  // Preserve these as optional quick-play Free content, but not as a core
  // five-question adaptive challenge where problem-solving should matter.
  const stem=q[0].normalize("NFKC").toLowerCase().trim();
  return /^(?:halve \d+, then add \d+\.|what is (?:half of \d+ plus \d+|\d+ squared plus \d+|\d+ × \d+ [−-] \d+)|you have \d+ coins and give away \d+\. then you receive \d+\. how many remain\?|complete the sequence: \d+[,\s\d]+[,，]?\s*\?)/.test(stem);
 }
 function valid(q){return Array.isArray(q)&&q.length===4&&
   typeof q[0]==="string"&&typeof q[1]==="string"&&
   Array.isArray(q[2])&&q[2].length>=2&&Number.isInteger(q[3])&&
   q[3]>=0&&q[3]<q[2].length;}
 function make(groups,day,visitor){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Array.isArray(groups))return null;
  if(typeof visitor!=="string"||visitor.length>80||/[^a-zA-Z0-9_-]/.test(visitor))return null;
  const seen=new Set(),entries=[];
  for(const group of groups){
   if(!group||!ids.includes(group.id)||!Array.isArray(group.q))continue;
   for(const q of group.q){
    if(!valid(q)||isRote(q))continue;
    const key=q[0].normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
    // A changed answer order or category must not replay the same stem in one round.
    if(seen.has(key))continue;
    seen.add(key);
    entries.push({q,category:group.id,level:classify(q,group.id),key});
   }
  }
  if(entries.length<5||new Set(entries.map(x=>x.category)).size<3)return null;
  const rng=random(hash("adaptive-v1:"+day+":"+visitor));
  const tie=new Map(entries.map(item=>[item.key,rng()]));
  const used=new Set(),trace=[];
  let level=4,previous=null,lastCategory=null;
  function next(outcome){
   if(trace.length>=5)return null;
   let signal="opening";
   if(outcome){
    if(typeof outcome.correct!=="boolean"||typeof outcome.elapsed!=="number"||!Number.isFinite(outcome.elapsed)||outcome.elapsed<0||
       (outcome.timeout!==undefined&&typeof outcome.timeout!=="boolean")||
       (outcome.timeout===true&&outcome.correct===true))
     throw Error("Invalid answer signal");
    if(outcome.correct){
      level=threshold(level+(outcome.elapsed<=9?2:1));
      signal=outcome.elapsed<=9?"fast-correct":"correct";
    }else{
      level=threshold(Math.max(2,level-(outcome.timeout?2:1)));
      signal=outcome.timeout?"timeout":"wrong";
    }
   }
   const available=entries.filter(item=>!used.has(item.key));
   if(!available.length)return null;
   // First select a target category other than the preceding one.
   const eligible=available.filter(item=>item.category!==lastCategory);
   const candidates=eligible.length?eligible:available;
   // If there are questions at the requested level, use them rather than a
   // near-level tie: fast success and a miss must lead to real progression.
   const exactLevel=candidates.filter(item=>item.level===level);
   const levelCandidates=exactLevel.length?exactLevel:candidates;
   const score=item=>{
     const gap=Math.abs(level-item.level);
     const same=lastCategory===item.category?6:0;
     const easyPenalty=trace.length===0&&item.level<3?5:0;
     const visualPenalty=item.category==="visual"&&level>=4?4:0;
     const repeatCategory=trace.filter(x=>x.category===item.category).length*1.3;
     const sprintBonus=item.category==="sprint"&&trace.length>=1&&level>=3?-4:0;
     return gap*3+same+repeatCategory+easyPenalty+visualPenalty+sprintBonus;
   };
   levelCandidates.sort((a,b)=>score(a)-score(b)||tie.get(a.key)-tie.get(b.key));
   const item=levelCandidates[0];
   used.add(item.key);lastCategory=item.category;previous=item;
   const result={q:item.q,category:item.category,level:item.level,
     targetLevel:level,signal,ordinal:trace.length+1};
   trace.push(result);return result;
  }
  return {next,trace,remaining:()=>entries.length-used.size};
 }
 root.VQAdaptiveDaily={create:make,classify};
 if(typeof module!=="undefined"&&module.exports)module.exports=root.VQAdaptiveDaily;
})(typeof globalThis!=="undefined"?globalThis:this);
