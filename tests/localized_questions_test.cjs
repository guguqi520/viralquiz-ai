/* Content tests: solve generated puzzles independently and verify locale isolation. */
const assert=require('node:assert/strict');
const bank=require('../localized-questions.js');
const expectedLocales=['en','zh-CN','es','pt-BR','ja','de','fr',...Object.keys(require('../localized-content-new-locales.js').free)];
assert.deepEqual(bank.locales,expectedLocales);
function solution(p){
 switch(p.kind){
  case'multiply':return p.a*p.b;
  case'subtract':return p.a-p.b;
  case'divide':return p.a/p.b;
  case'perimeter':return p.a+p.b+p.a+p.b;
  case'mean':return(p.a+p.b+p.c)/3;
  case'discount':return p.a-p.a/10;
  case'inverse':return(p.total-p.b)/p.a;
  case'clock':{const d=new Date(Date.UTC(2026,0,1,0,p.start+p.minutes));return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');}
  case'pigeonhole':return p.colours+1;
  case'coins':{const matches=[];for(let n=0;n<=p.coins;n++)if(2*n+(p.coins-n)===p.total)matches.push(n);assert.equal(matches.length,1);return matches[0];}
  case'difference':return p.b-p.a;
  case'overlap':{const n=p.a+p.b-p.total;assert.ok(n>=0&&n<=Math.min(p.a,p.b));return n;}
  case'toggle':{let on=false,count=0;for(let n=0;n<p.presses;n++){on=!on;if(on)count++;}return count;}
  case'inclusive':{let count=0;for(let n=p.a;n<=p.b;n++)count++;return count;}
  case'balance':return p.total/p.blocks;
  case'step':return p.sequence.at(-1)+p.step;
  case'geometric':return p.sequence.at(-1)*p.factor;
  case'alternate':{let n=p.sequence[0];for(let i=0;i<5;i++)n+=i%2?p.b:p.a;return n;}
  case'repeat':return p.block[0];
  case'machine':return p.a+p.a+p.b;
  case'reverse':return[p.symbols[2],p.symbols[1],p.symbols[0]].join(' ');
  case'stars':return Array.from({length:p.count},()=> '★').join(' ');
  case'wordLength':assert.equal(Array.from(p.answer).length,p.count);return p.answer;
  case'antonym':case'categoryWord':return p.answer;
  case'fact':return null;
  case'secondLook':case'curatedTwist':return p.answer; // independently cross-checked against bilingual bank below
  default:throw Error('Unreviewed proof kind: '+p.kind);
 }
}
let checked=0,generated=0;
const en=bank.list('en');
const twistIndexes=[0,1,2,3,0,1,2,3,0,1,3,2,1,3,0,2];
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const vq=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../featured-free.js'),'utf8'),vq);
const original=vm.runInContext('FREE_FEATURED_QUESTIONS.slice(85,101)',vq);
assert.equal(original.length,16);
for(const [i,q] of original.entries()){
 assert.equal(q[3],twistIndexes[i]);
 for(const [locale,l] of [['en',0],['zh-CN',1]]){
  const translated=bank.list(locale,'featured').find(row=>row.proof.kind==='curatedTwist'&&row.proof.index===i);
  assert.ok(translated);assert.equal(translated[0],q[l]);
  assert.equal(translated[2][translated[3]],q[2][q[3]].split('|')[l]);
 }
}
for(const locale of bank.locales){
 const all=bank.list(locale);
 assert.equal(all.length,194);
 assert.equal(new Set(all.map(q=>q.id)).size,all.length);
 assert.equal(new Set(all.map(q=>q[0])).size,all.length);
 assert.ok(new Set(all.map(q=>q.mechanism)).size>=22);
 for(const category of bank.categories)assert.ok(bank.count(locale,category)>=20);
 for(let index=0;index<all.length;index++){
  const q=all[index];checked++;
  assert.equal(q.locale,locale);assert.equal(q.canonicalSourceId,en[index].canonicalSourceId);assert.equal(q[0],q[1]);assert.equal(q.length,4);
  assert.equal(q[2].length,4);assert.equal(new Set(q[2]).size,4);
  assert.ok(Number.isInteger(q[3])&&q[3]>=0&&q[3]<4);
  for(const value of[q[0],...q[2],q.explanation,...q.hints]){
   assert.equal(typeof value,'string');assert.ok(value.trim());assert.ok(value.length<=500);
   assert.ok(!/[{}<>|]/.test(value),'Unexpanded variable or unsafe text: '+q.id);
  }
  if(q.proof.kind==='step'){
   assert.ok(q[0].includes(String(q.proof.step)),q.id);
   assert.match(q[0],/[?？]/,q.id);
   if(locale==='zh-TW')assert.match(q[0],/每一項都比前一項大/);
  }
  const solved=solution(q.proof);
  if(solved!==null){generated++;assert.equal(q[2][q[3]],String(solved),q.id);}
  if(q.proof.kind==='wordLength')assert.equal(q[2].filter(word=>Array.from(word).length===q.proof.count).length,1);
  if(locale!=='en'){
   assert.notEqual(q[0],en[index][0],q.id+' has an English prompt');
   assert.notEqual(q.explanation,en[index].explanation,q.id+' has an English explanation');
  }
  if(['zh-CN','zh-TW'].includes(locale))assert.ok(/[\u4e00-\u9fff]/.test(q[0]));
  if(locale==='ko')assert.ok(/[가-힣]/.test(q[0]));
  if(locale==='ja')assert.ok(/[\u3040-\u30ff\u4e00-\u9fff]/.test(q[0]));
  if(['en','es','pt-BR','de','fr','id'].includes(locale))assert.ok(!/[\u3040-\u30ff\u4e00-\u9fff]/.test(q[0]+q.explanation));
 }
 for(const category of[...bank.categories,'trivia','visual','featured','ai','daily','random']){
  const round=bank.getRound(locale,category,20,'same-seed');
  assert.equal(round.length,20);assert.equal(new Set(round.map(q=>q.id)).size,20);
  assert.deepEqual(round,bank.getRound(locale,category,20,'same-seed'));
  assert.ok(round.every(q=>q.locale===locale));
 }
 assert.equal(new Set(bank.getRound(locale,'daily',5,42).map(q=>q.category)).size,5);
 const row=bank.getRows(locale,'trivia')[0];assert.equal(row.free_only,true);assert.ok(row.id.startsWith('trivia-'));
 const before=bank.list(locale,'math')[0];const changed=bank.list(locale,'math')[0];changed[0]='bad';changed[2][0]='bad';changed.hints[0]='bad';changed.proof.a=-100;
 assert.deepEqual(bank.list(locale,'math')[0],before,'Caller changed the cached catalog');
}
assert.deepEqual(bank.list('xx','math'),[]);assert.deepEqual(bank.getRound('xx','math',5),[]);
assert.deepEqual(bank.getRound('en','unknown',5),[]);assert.deepEqual(bank.getRound('en','math',-1),[]);
assert.deepEqual(bank.getRound('en','math',101),[]);assert.deepEqual(bank.getRound('en','math',NaN),[]);
assert.deepEqual(bank.list('zh','logic'),bank.list('zh-CN','logic'));
assert.notDeepEqual(bank.getRound('es','math',5,1),bank.getRound('es','math',5,2));
console.log('PASS: '+checked+' locale-complete question rows; '+generated+' independently solved computed/word cases; deterministic varied rounds and no locale fallback.');
