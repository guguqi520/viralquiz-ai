/* All-ages, offline, parameterised reasoning rounds. No API or personal data.
   Answer keys are derived by enumeration / dynamic programming, not AI guesses. */
(function(root){"use strict";
 function hash(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h>>>0;}
 function random(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
 function choices(answer,wrong,randomize){
  const values=[answer,...wrong.filter(n=>n!==answer)];
  const unique=[...new Set(values)];
  if(unique.length!==4)throw Error("Ambiguous or repeated choices");
  for(let i=unique.length-1;i>0;i--){const j=Math.floor(randomize()*(i+1));[unique[i],unique[j]]=[unique[j],unique[i]];}
  return {opts:unique.map(n=>String(n)+"|"+String(n)),correct:unique.indexOf(answer)};
 }
 function code(sum,rng){
  const possible=[];
  for(let a=1;a<=9;a++)for(let b=1;b<=9;b++)for(let c=1;c<=9;c++)
   if(new Set([a,b,c]).size===3&&a===2*c&&b<c&&a+b+c===sum)possible.push(a*100+b*10+c);
  if(possible.length!==1)throw Error("Code clues must yield one solution");
  const v=possible[0],answer=choices(v,[v+10,v-10,v+100],rng);
  return [`A three-digit lock uses distinct nonzero digits. The hundreds digit is twice the units digit, the tens digit is smaller than the units digit, and the digits sum to ${sum}. What is the code?`,
  `三位密码各位数字非零且互不相同。百位是个位的2倍，十位小于个位，三位数字之和是${sum}。密码是多少？`,answer.opts,answer.correct];
 }
 function routes(w,h,bx,by,rng){
  const grid=Array.from({length:h+1},()=>Array(w+1).fill(0));grid[0][0]=1;
  for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
   if(x===0&&y===0)continue;
   if(x===bx&&y===by){grid[y][x]=0;continue;}
   grid[y][x]=(x?grid[y][x-1]:0)+(y?grid[y-1][x]:0);
  }
  const v=grid[h][w],answer=choices(v,[v+3,v+5,v+8],rng);
  return [`From (0,0) to (${w},${h}), move only right or up by one grid edge. You cannot visit (${bx},${by}). How many shortest paths are there?`,
  `从(0,0)走到(${w},${h})，每步只能沿网格向右或向上走一格，且不能经过(${bx},${by})。最短路线有多少条？`,answer.opts,answer.correct];
 }
 function lineups(n,rng){
  // N distinct players A,B,C,D,E,... : A before B, C directly after D, E not first.
  const people=Array.from({length:n},(_,i)=>String.fromCharCode(65+i));
  let count=0;
  function permute(prefix,rest){
   if(!rest.length){if(prefix.indexOf("A")<prefix.indexOf("B")&&prefix.indexOf("C")===prefix.indexOf("D")+1&&prefix[0]!=="E")count++;return;}
   for(let i=0;i<rest.length;i++)permute(prefix.concat(rest[i]),rest.filter((_,j)=>j!==i));
  }
  permute([],people);
  const answer=choices(count,[count+3,count+6,count+9],rng);
  return [`${n} different players A–${people[n-1]} stand in a line. A is before B, C stands immediately after D, and E is not first. How many orders are possible?`,
  `${n}位不同玩家A到${people[n-1]}排成一列。A在B前面，C紧挨着D后面，E不能排第一。共有多少种排法？`,answer.opts,answer.correct];
 }
 function codewheel(start,mult,add,mod,rng){
  let x=start;for(let i=0;i<3;i++)x=(x*mult+add)%mod;
  const answer=choices(x,[(x+1)%mod,(x+2)%mod,(x+3)%mod],rng);
  return [`A digital wheel displays ${start} at first. Repeat these three steps in order for exactly 3 rounds: multiply the current number by ${mult}, add ${add}, then replace it with the remainder after division by ${mod}. Use that remainder as the starting number of the next round. What number is displayed after round 3?`,
  `数字转轮最初显示${start}。每轮依次执行三步：将当前数字乘以${mult}，加上${add}，再用除以${mod}所得的余数替换当前数字。下一轮从上一轮的余数开始。完整重复上述操作3轮后，显示的数字是多少？`,answer.opts,answer.correct];
 }
 const codeSums=[7,10,11,13,14,15];
 function build(seed){
  const rng=random(hash(String(seed).slice(0,120)));
  const generated=[];
  codeSums.forEach(n=>generated.push(code(n,rng)));
  const gridKeys=new Set();
  while(gridKeys.size<6){
   const w=3+Math.floor(rng()*4),h=3+Math.floor(rng()*4);
   const bx=1+Math.floor(rng()*(w-1)),by=1+Math.floor(rng()*(h-1));
   const key=[w,h,bx,by].join(":");
   if(gridKeys.has(key))continue;
   gridKeys.add(key);generated.push(routes(w,h,bx,by,rng));
  }
  for(const n of [5,6])generated.push(lineups(n,rng));
  const wheelKeys=new Set();
  while(wheelKeys.size<6){
   const mod=[11,13,17,19][Math.floor(rng()*4)];
   const start=1+Math.floor(rng()*(mod-1));
   const mult=2+Math.floor(rng()*5),add=1+Math.floor(rng()*7);
   const key=[start,mult,add,mod].join(":");
   if(wheelKeys.has(key))continue;
   wheelKeys.add(key);generated.push(codewheel(start,mult,add,mod,rng));
  }
  // Make each session's ordering unpredictable without changing answer validity.
  for(let i=generated.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[generated[i],generated[j]]=[generated[j],generated[i]];}
  return generated;
 }
 const api=Object.freeze({build,code,routes,lineups,codewheel});
 root.VQSpeedReasoning=api;
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
