/* Fixed, shareable puzzles. Only the question number travels in a link.
   The Puzzle Lab controller owns auth, age, scoring and session lifetime. */
(function(root){
 'use strict';
 const kinds=['foxtrail','parcels','oddcoin','odds'];
 const letters='ABCDEFGHIJKL';
 const maps=[
  [8,'C↓→↓/↑←B↑/→↑→←/→DA←'],
  [10,'↓←C←/A↑↓↓/↑↑←B/D→↑↑'],
  [6,'↓←←↓/↓→↑↓/→D→A/↑BC↑'],
  [24,'→A←←↓/C→→←←/↑D←→↓/→→↑↓↓/B↑←←←'],
  [4,'→A←←⇊/C←B↑←/⇉⇈⇊↑↓/→←←↑←/⇉⇈D↑↑'],
  [24,'↓⇉↓D↓/↑→→↓←/⇊C⇈↓⇈/B→A⇇↑/↑→⇈⇇↑'],
  [11,'CD↓⇇B/↓→→→↑/⇉⇊⇈←⇊/⇈⇉↑↑A/⇈↑↑→⇇'],
  [34,'⇉→⇊⇉A←/→→←⇉↓↓/↑←B←←←/→←D⇇↑C/→⇉←⇉→⇈/→⇈↑←→⇇'],
  [9,'↓→→⇊⇊⇇/→⇊⇇↑B↓/↓↑⇊↓↓⇈/C⇊⇈⇊←A/→⇉↓→⇇⇈/↑←D⇇⇇←'],
  [8,'→→⇇⇉←↓/↓C↓⇊→↓/⇈⇊⇉⇊⇈⇇/⇈⇊↑DB⇈/→↑←←⇇⇇/↑A→⇇←⇇']
 ];
 const orders=['C<B A<C','C+D B+A D+B','B+D C<D D<A','C!B B!A A<C D!C',
  'A+C C+D E+B E!D','E!C D2B E2B C<E','B<C D2A E!D E!C A+E',
  'C2E D!C D2A B!D D<C','D2F D<F B2C D!B E+B','D2A E<F E!C C!D C<E B+A'];
 // Each string puts its first half on the left pan and the rest on the right.
 const weighings=[
  [4,'CA CB','D',1],[5,'DBAE BADC','B',-1],[6,'DEBA ADFEBC','F',1],
  [6,'CBDF DCEBAF','E',-1],[7,'CBAD CAGDBF','F',1],
  [8,'EBADCH CDHB ADHEBF','E',-1],[9,'FHDECG IAGBDF EFIB','C',1],
  [8,'EHFDBC BEGACH BDHGEC','B',-1],[10,'GJFCAHED BGIDEJHC HCGAJI','E',1],
  [12,'BICHFKEJ IDJBEGCL CFLHEABG','B',-1]
 ];
 // Stars, rings, draws, replacement, requested event, conditional sample.
 const bags=[
  [3,2,2,false,'both'],[2,3,2,true,'both'],[3,4,2,false,'one'],
  [4,2,2,true,'any'],[4,3,2,false,'same'],[2,4,3,false,'one'],
  [3,5,3,true,'same'],[4,4,3,false,'any'],[3,3,2,false,'both',true],
  [3,4,3,false,'one',true]
 ];
 function trail(i){
  const [start,map]=maps[i],n=map.indexOf('/'),cells=map.replaceAll('/','');
  const path=[start],options=[...'ABCD'];
  let pos=start;
  while(!options.includes(cells[pos])){
   const d='↑→↓←⇈⇉⇊⇇'.indexOf(cells[pos]);
   if(d<0||path.length>cells.length)throw Error('Invalid trail');
   pos+=[-n,1,n,-1][d%4]*(d<4?1:2);
   path.push(pos);
  }
  return {n,cells,path,options,answer:options.indexOf(cells[pos])};
 }
 function permutations(s){
  if(!s)return [''];
  return [...s].flatMap(x=>permutations(s.replace(x,'')).map(t=>x+t));
 }
 function matches(order,[a,op,b]){
  const gap=order.indexOf(b)-order.indexOf(a);
  return op==='<'?gap>0:op==='+'?gap===1:op==='!'?Math.abs(gap)>1:Math.abs(gap)===2;
 }
 function parcels(i){
  const clues=orders[i].split(' '),boxes=letters.slice(0,[3,4,4,4,5,5,5,5,6,6][i]);
  let remaining=permutations(boxes);
  const counts=[remaining.length];
  for(const c of clues){remaining=remaining.filter(p=>matches(p,c));counts.push(remaining.length);}
  if(remaining.length!==1)throw Error('Ambiguous parcel clues');
  return {clues,boxes,counts,options:[remaining[0],null],answer:0};
 }
 function coins(i){
  const [n,rows,odd,sign]=weighings[i],options=[...letters.slice(0,n)];
  const tests=rows.split(' ').map(w=>{
   const left=w.slice(0,w.length/2),right=w.slice(w.length/2);
   const predict=(x,d)=>d*(left.includes(x)?1:right.includes(x)?-1:0);
   return {left,right,predict,actual:predict(odd,sign)};
  });
  const known=i<7?sign:0;
  let candidates=options.flatMap(x=>(known?[known]:[1,-1]).map(d=>({x,d})));
  const steps=tests.map(t=>{
   candidates=candidates.filter(c=>t.predict(c.x,c.d)===t.actual);
   return candidates.map(c=>c.x+(c.d===1?'+':'−')).join('  ');
  });
  if(candidates.length!==1)throw Error('Ambiguous balance');
  return {options,tests,steps,known,answer:options.indexOf(candidates[0].x)};
 }
 function gcd(a,b){return b?gcd(b,a%b):a;}
 function ratio(a,b){const g=gcd(a,b);return (a/g)+'/'+(b/g);}
 function odds(i){
  const [stars,rings,draws,replace,event,given]=bags[i];
  const terms=[];
  // Count ordered, equally likely draws of individual tokens, not just colours.
  function walk(a,b,word,factors){
   if(word.length===draws){
    const k=word.split('★').length-1;
    const win={both:k===2,one:k===1,any:k>0,same:k===0||k===draws}[event];
    if(!given||k>0)terms.push({word,factors,win,count:factors.reduce((p,v)=>p*v,1)});
    return;
   }
   if(a)walk(a-Number(!replace),b,word+'★',[...factors,a]);
   if(b)walk(a,b-Number(!replace),word+'○',[...factors,b]);
  }
  walk(stars,rings,'',[]);
  const total=terms.reduce((s,t)=>s+t.count,0),hits=terms.reduce((s,t)=>s+(t.win?t.count:0),0);
  const value=ratio(hits,total);
  const options=[...new Set([value,ratio(total-hits,total),ratio(stars,stars+rings),'1/2','1/3','1/4','2/3'])].slice(0,4);
  options.splice([2,1,3,0,2,3,1,0,3,2][i],0,options.shift());
  return {stars,rings,draws,replace,event,given,terms,total,hits,options,answer:options.indexOf(value)};
 }
 function make(kind,level){
  const fn={foxtrail:trail,parcels,oddcoin:coins,odds}[kind];
  if(!kinds.includes(kind)||!Number.isInteger(level)||level<0||level>=10)throw Error('Unknown challenge');
  return {kind,level,...fn(level)};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={make,kinds,matches};
 if(!root.document)return;
 const tr=(key,vars)=>root.VQLocale.message('quizzy.'+key,vars);
 function el(tag,cls,text){
  const node=root.document.createElement(tag);
  node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
 }
 function mount(){
  const host=root.document.getElementById('quizzy-picks');
  if(!host)return;
  const grid=el('div','qz-grid');
  kinds.forEach((kind,i)=>{
   const tile=el('button','qz-card qz-'+kind);
   tile.type='button';
   tile.onclick=()=>root.VQPuzzleLab.start(kind);
   const art=el('span','qz-art',['↱ ↴','🎁','⚖︎','★ ○'][i]);
   if(i===0){const fox=el('img','');fox.src='art-fox-star.webp';fox.alt='';art.replaceChildren(fox);}
   art.setAttribute('aria-hidden','true');
   tile.append(art,el('b','',tr(kind)),el('small','',tr('free')+' →'));
   grid.append(tile);
  });
  host.replaceChildren(el('h2','',tr('title')),grid);
 }
 const arrow=c=>'↑→↓←'['⇈⇉⇊⇇'.indexOf(c)]? '↑→↓←'['⇈⇉⇊⇇'.indexOf(c)].repeat(2):c;
 function board(q,section,answered,action,guard,pick,mark){
  const line=(text,cls='')=>section.append(el('p',cls,text));
  const choices=el('div','puzzle-choices puzzle-number-choices qz-options');
  if(q.kind==='foxtrail'){
   line(tr('trail'));
   const grid=el('div','qz-trail qz-n'+q.n);
   [...q.cells].forEach((c,i)=>{
    const step=q.path.indexOf(i),cell=el('span',letters.includes(c)?'exit':'',arrow(c));
    if(i===q.path[0]){
     const fox=el('img','');fox.alt='🦊';fox.src='art-fox-star.webp';
     cell.prepend(fox);cell.classList.add('start');
    }
    if(answered&&step>=0){cell.classList.add('visited');cell.append(el('small','',step+1));}
    grid.append(cell);
   });
   section.append(grid);
  }else if(q.kind==='parcels'){
   const list=el('ol','qz-clues');
   for(const [a,op,b] of q.clues)list.append(el('li','',tr(op,{a,b})));
   const slots=el('div','qz-order');slots.setAttribute('aria-live','polite');
   const pool=el('div','qz-pool'),actions=el('div','qz-controls');
   const undo=action(tr('undo'),'undo',()=>guard(()=>{q.order=q.order.slice(0,-1);refresh();}));
   const check=action(tr('check'),'check',()=>pick(q.order===q.options[0]?0:1));
   q.order??='';
   function refresh(){
    slots.textContent=q.order.padEnd(q.boxes.length,'·').split('').join(' ');
    for(const node of pool.children)node.disabled=answered||q.order.includes(node.dataset.box);
    undo.disabled=answered||!q.order;check.disabled=answered||q.order.length!==q.boxes.length;
   }
   for(const c of q.boxes){
    const tile=action(c,'gift',()=>guard(()=>{
     if(!answered&&!q.order.includes(c)){q.order+=c;refresh();}
    }));
    tile.dataset.box=c;tile.dataset.puzzleIndex=c;
    pool.append(tile);
   }
   actions.append(undo,check);refresh();section.append(list,slots);
   if(!answered)section.append(pool,actions);
   return;
  }else if(q.kind==='oddcoin'){
   line(q.known?tr(q.known>0?'heavy':'light'):tr('heavy')+' / '+tr('light'),'qz-key');
   for(const t of q.tests){
    const beam=el('div','qz-scale');
    beam.append(el('span','',t.left.split('').join(' ')),el('b','',t.actual===0?'=':t.actual>0?'>':'<'),el('span','',t.right.split('').join(' ')));
    section.append(beam);
   }
   choices.classList.add('qz-coins');
  }else{
   line('★'.repeat(q.stars)+'  '+'○'.repeat(q.rings),'qz-bag');
   line(tr('draw',{n:q.draws})+' · '+tr(q.replace?'replace':'keep'));
   if(q.given)line(tr('given'),'qz-key');
   line(tr(q.event)+'  →  ?','qz-key');
  }
  q.options.forEach((value,i)=>{
   const node=action(value,'answer',()=>pick(i));node.dataset.puzzleIndex=String(i);
   mark(node,i,q);choices.append(node);
  });
  section.append(choices);
 }
 function explain(q,box){
  const line=(text,cls='')=>box.append(el('p',cls,text));
  line('✓  '+q.options[q.answer].split('').join(q.kind==='parcels'?'  ':''),'qz-key');
  if(q.kind==='foxtrail'){
   line('🦊  '+q.path.map(p=>arrow(q.cells[p])).join('  '),'qz-route');
  }else if(q.kind==='parcels'){
   for(const clue of q.clues){
    const [a,op,b]=clue;
    line((matches(q.order,clue)?'✓ ':'✗ ')+tr(op,{a,b}));
   }
   line(tr('possible'));line(q.counts.join(' → '),'qz-key');
  }else if(q.kind==='oddcoin'){
   line(tr('remain'));
   q.steps.forEach((step,i)=>line((i+1)+'.  '+step,'qz-key'));
  }else{
   line(tr('count'));
   q.terms.forEach(t=>line((t.win?'✓ ':'· ')+t.word+'   '+t.factors.join(' × ')+' = '+t.count,t.win?'qz-key':''));
   line(q.hits+' / '+q.total+' = '+q.options[q.answer],'qz-key');
  }
 }
 function share(q,section,action){
  const note=el('p','qz-url');note.setAttribute('role','status');
  const button=action(tr('share'),'share',async()=>{
   const u=new URL('https://playviralquiz.com/');
   u.searchParams.set('quiz','puzzle-'+q.kind);u.searchParams.set('q',q.level+1);u.searchParams.set('lang',root.VQLocale.get());
   const url=u.href;
   try{
    if(root.navigator.share)await root.navigator.share({title:tr(q.kind),url});
    else{await root.navigator.clipboard.writeText(url);note.textContent=tr('copied');}
   }catch(e){if(e.name!=='AbortError')note.textContent=url;}
  });
  button.classList.add('secondary');
  section.append(button,note);
 }
 root.VQQuizzy=Object.freeze({kinds,make,mount,board,explain,share,tr});
})(typeof window==='undefined'?globalThis:window);
