'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '..', 'guest-practice.js'), 'utf8');
for (const shell of ['Capacitor','VQNative','VQNativeSession']) {
  const window = {[shell]:{}};
  vm.runInNewContext(src, {window});
  assert.equal(window.VQGuestPractice, undefined);
}
// Inject access in the test sandbox only. No public answer key in the runtime API.
const ctx = {window:{}};
vm.runInNewContext(src.replace('  function draw(host,s,focus=false) {',
  '  window.testData = {copy,round,languages,targets,sets,shareText,view,readWeek,writeWeek,nextSet,complete}; return; function draw(host,s,focus=false){'),ctx);
const {copy,round,languages,targets,sets,shareText,view,readWeek,writeWeek,nextSet,complete} = ctx.window.testData;
assert.equal(new Set(languages).size,10);
for (const [key,row] of Object.entries(copy)) {
  assert.equal(row.length,languages.length,key);
  assert.ok(row.every(s => s.trim()),key);
}
const guide = fs.readFileSync(path.join(__dirname,'..','field-guide.html'),'utf8');
for (const slug of Object.values(targets)) assert.ok(guide.includes('id="'+slug+'"'),slug);

// Reconstruct the answers from visible clues, independently of the option builder.
const sorted = a=>[...a].sort().join('');
function solveIQ(q) {
  const lines=q.prompt.split('\n');
  const rows=lines.map(line=>Array.from(line.replaceAll(' ','')));
  switch(q.variant){
    case 'tiles': {
      const symbols=[...new Set(rows.flat().filter(x=>x!=='?'&&x!=='·'))];
      const holes=rows.flatMap((row,i)=>row.flatMap((x,j)=>x==='?'||x==='·'?[[i,j,x]]:[]));
      assert.equal(symbols.length,4);assert.equal(holes.length,3);
      let solution=[];
      for(let n=0;n<64;n++){
        holes.forEach(([i,j],k)=>rows[i][j]=symbols[Math.floor(n/(4**k))%4]);
        if(rows.some(row=>sorted(row)!==sorted(symbols)))continue;
        if(rows.some((_,i)=>sorted(rows.map(row=>row[i]))!==sorted(symbols)))continue;
        const [r,c]=holes.find(h=>h[2]==='?'); solution.push(rows[r][c]);
      }
      assert.equal(solution.length,1);return solution[0];
    }
    case 'dial': {
      const count=parseInt(lines.pop())/90;
      let pad=rows.slice(0,3);
      for(let i=0;i<count;i++)pad=pad.map((_,r)=>pad.map((_,c)=>pad[2-c][r]));
      return pad[0].join('');
    }
    case 'lights': {
      return rows[0].map((_,col)=>rows.reduce((state,row)=>row[col]==='●'?!state:state,false)?'●':'○').join('');
    }
    case 'maze': {
      let row=1,col=1;assert.equal(rows[row][col],'★');
      for(const arrow of rows.pop()){
        if(arrow==='↑')row--;if(arrow==='↓')row++;
        if(arrow==='←')col--;if(arrow==='→')col++;
        assert(row>=0&&col>=0&&row<3&&col<3);
      }
      return rows[row][col];
    }
    case 'race': {
      const before=rows.map(([f])=>f),after=rows.map(([,,s])=>s);
      const first=before.filter(x=>!after.includes(x));assert.equal(first.length,1);
      const order=[first[0]];
      for(let i=0;i<4;i++)order.push(after[before.indexOf(order.at(-1))]);
      assert.equal(new Set(order).size,5);
      return order[2];
    }
    case 'cube': {
      const [first,second,[front]]=rows;
      assert.equal(first.filter(x=>second.includes(x)).length,2);
      assert(first.includes(front)&&!second.includes(front));
      return second.find(x=>!first.includes(x));
    }
    case 'code': {
      const [from,to]=lines[0].split('→');
      const second=lines[1].split('→')[0];
      assert.equal(new Set(from).size,4);
      assert.equal(sorted(from),sorted(to));
      return Array.from(to).map(x=>second[from.indexOf(x)]).join('');
    }
    case 'scales': {
      const symbol=rows[3][0];const vals=rows.slice(0,3);
      let solutions=[];
      for(let weight=1;weight<=40;weight++){
        const other=vals.filter(row=>row.includes(symbol)).map(row=>+row.join('').split('=')[1]-weight);
        if(other.every(x=>x>0)&&other[0]+other[1]===+vals.find(row=>!row.includes(symbol)).join('').split('=')[1])solutions.push(weight);
      }
      assert.equal(solutions.length,1);return String(solutions[0]);
    }
  }
  assert.fail('unknown family');
}
const number = q=>q.match(/[0-9]+/g).map(Number);
function solveStory({variant,question,prompt}) {
  const [a,b,c,d] = number(question);
  switch (variant) {
    case 'sprint': return (a-1)+1+b;
    case 'beacon': {
      const [origin,n,s,restart,m]=number(prompt);
      assert.equal(origin,1);assert.equal(restart,1);
      let x=0;for(let i=1;i<m;i++)x+=s/(n-1);return x;
    }
    case 'blind': return [ ...Array(b).fill(false), ...Array(a).fill(true) ].findIndex((_,i,seq)=>seq.slice(0,i+1).filter(Boolean).length>=3)+1;
    case 'tickets': {let digits='';for(let i=a;i<=b;i++)digits+=String(i);return digits.length;}
    case 'ribbon': {let pieces=1;for(let i=0;i<a;i++)pieces+=b;return pieces;}
    case 'origami': return c*d/d;
    case 'birthdays': {let ages=[a,b];while(ages[0]<b) ages=ages.map(v=>v+1);return ages[1];}
    case 'costumes':return (a-c)+(b-c)+c;
    case 'snail': {let steps=0;for(let h=0;;h-=c){h+=b;steps++;if(h>=a)return steps;}}
    case 'knockout': {let out=a-b,j=0;while(out>1){out--;j++;}return j;}
    case 'lantern': {let pos=d;for(let i=1;i<number(question)[4];i++){pos++;if(pos>b)pos=1;}return pos;}
    case 'wrappers': {let paper=0,ate=0,stock=a;while(stock>0){stock--;ate++;paper++;if(paper===b){stock++;paper=0;}}return ate;}
    default: throw Error(variant);
  }
}
function solve(q){
  const text=q.prompt;
  const nums=()=>text.match(/\d+/g).map(Number);
  switch(q.kind){
    case 'iq':return solveIQ(q);
    case 'lateral':return solveStory(q);
    case 'trick':{
      const a=Array.from(text.split('\n')[0]);
      switch(q.variant){
        case 'facing':return a.at(-1);
        case 'passing':return a[1];
        case 'photo':return a.find(icon=>!text.split('\n')[1].includes(icon));
        case 'queue':a.unshift(a.pop());a.unshift(a.pop());return a[0];
      }
      assert.fail('unknown trick');
    }
    case 'hunt':return text.match(/◆/g).length;
    case 'frame':return text.match(/■/g).length;
    case 'spin':{
      const dirs='↑→↓←';
      const turns=[...text.matchAll(/([↻↺])(\d+)°/gu)];
      assert.equal(turns.length,4);
      const path=turns.reduce((sum,[,d,n])=>sum+(d==='↻'?1:-1)*Number(n)/90,dirs.indexOf(text[0]));
      return dirs[(path+16)%4];
    }
    case 'sequence':{
      const a=nums();
      assert.equal(a.length,5);
      assert.equal(a[1]-a[0],a[3]-a[2]);
      assert.equal(a[2]-a[1],a[4]-a[3]);
      assert.notEqual(a[1]-a[0],a[2]-a[1]);
      return a[4]+a[3]-a[2];
    }
    case 'balance':{
      const values=nums(),k=values.length===3?values.shift():1;
      const [total,difference]=values;
      const matches=q.choices.map(Number).filter(n=>n+difference+k*n===total);
      assert.equal(matches.length,1);
      return matches[0];
    }
    case 'pairs':{
      const [a,b,done]=nums();
      let left=-done;
      for(let i=0;i<a;i++)left+=b;
      return left;
    }
    case 'mirror':return [...text.split(' ')[0]].reverse().map(x=>x==='←'?'→':x==='→'?'←':x).join('');
    default:assert.fail(q.kind);
  }
}
// All languages must carry both legends, including on all-off lamp rounds.
// A centred dot between equations can look like multiplication.
const wording=new Set();
for(let day=20400;day<20432;day++)for(let deck=0;deck<3;deck++){
 for(const [index,locale] of languages.entries())for(const q of round(day,deck,index)){
  const label=locale+'/'+q.variant;
  wording.add(label);
  assert.ok(!/[@~|{}�]/u.test(q.question+q.tip),label);
  if(q.variant==='lights')for(const sign of ['●','○']){
    assert.ok(q.question.split(sign).length>=3,label+' needs a command key and an answer key');
  }
  if(q.variant==='tiles')assert.ok(q.question.includes('·'),label);
  if(q.kind==='pairs'){
    assert.match(q.prompt,/^A = [0-9]+ +B = [0-9]+\n✓ [0-9]+$/);
    assert.ok(q.question.includes('✓'),label);
  }
  if(['beacon','blind','ribbon','origami','lantern','wrappers'].includes(q.variant)){
    assert.doesNotMatch(q.prompt,/×/,label+' ordinal and count cues must not use multiplication');
  }
  if(['beacon','birthdays','snail','wrappers'].includes(q.variant)){
    assert.ok(q.steps.includes('\n')&&!q.steps.includes(' · '),label);
  }
 }
}
assert.equal(wording.size,31*languages.length);
const previous=new Map(), seen=new Set();
let minGap=Infinity,count=0;
for(let day=20400;day<24100;day++){
  const kinds=new Set(),methods=new Set();
  for(let deck=0;deck<3;deck++){
    const cards=round(day,deck);
    assert.equal(cards.length,5);
    if(!deck)assert.equal(new Set(cards.map(card=>card.kind)).size,5);
    else assert.equal(cards.filter(c=>deck===1?c.kind==='iq':['lateral','trick'].includes(c.kind)).length,3);
    for(const q of cards){
      const method=q.kind+'/'+q.variant;
      assert.ok(!methods.has(method),method);
      kinds.add(q.kind);methods.add(method);seen.add(method);
      assert.equal(q.choices.length,4);
      assert.equal(new Set(q.choices).size,4);
      assert.equal(q.choices[q.answerSlot],String(solve(q)),JSON.stringify(q));
      assert.ok(q.question&&q.prompt&&q.tip&&q.steps);
      // Ignore choice order, day number, interface language and set name.
      const key=q.prompt.normalize('NFKC').replace(/\s+/g,'');
      if(previous.has(key)){
        const gap=day-previous.get(key);
        minGap=Math.min(minGap,gap);
        assert.ok(gap>=1440,'same visible clue '+key+' within '+gap+' days');
      }
      previous.set(key,day);count++;
    }
    if(day<20400+1440)for(let lang=1;lang<10;lang++){
      const translated=round(day,deck,lang);
      for(const [i,q] of translated.entries()){
        assert.ok(q.question&&q.tip&&!/undefined|NaN|@[0-9]|\{[0-9]\}|\|/.test(q.question+q.tip));
        assert.equal(q.prompt,cards[i].prompt);
        assert.deepEqual(q.choices,cards[i].choices);
        assert.equal(q.answerSlot,cards[i].answerSlot);
      }
    }
  }
  assert.equal(kinds.size,10);
  assert.equal(methods.size,15);
}
assert.equal(seen.size,31);
const api=ctx.window.testData, today=20900;
let saved;
ctx.window.localStorage={getItem(){return saved;},setItem(_,v){saved=v;}};
const history={[today]:['10','11010','',0],[today-7]:['11111','','',0]};
api.writeWeek(history);
assert.equal(api.view(today,today).at,2);
assert.equal(api.view(today,today,0,true).at,0);
assert.equal(api.readWeek(today)[today-7],undefined);
assert.equal(api.complete(api.readWeek(today),today),true);
assert.equal(api.nextSet(history,today,0),2);
assert.equal(api.view(today+1,today+1).at,0);
const summary=api.shareText(api.view(today,today,1),1);
assert.ok(summary.includes('3/5')&&summary.includes('https://playviralquiz.com/'));
assert.ok(!summary.includes('11010'));
saved='{bad';
assert.equal(api.view(today,today).at,0);
console.log({puzzles:count,methods:seen.size,minGap,languageEditions:languages.length});
