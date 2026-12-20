'use strict';
// Independent witnesses for the 20 originals and parity across all 10 languages.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const local=require('../localized-questions.js'),progression=require('../featured-progression.js');
const env=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../featured-free.js'),'utf8'),env);
const bank=JSON.parse(vm.runInContext('JSON.stringify(FREE_FEATURED_QUESTIONS.slice(101,121))',env));
const notes=vm.runInContext('FREE_FEATURED_EXPLANATIONS',env);
const metadata=local.secondLook;
assert.equal(new Set(metadata.map(row=>row.id)).size,20);
assert.equal(local.locales.length,10);
const options=i=>bank[i][2].map(v=>v.split('|')[0]);
const answer=i=>options(i)[bank[i][3]];
const only=items=>{assert.equal(new Set(items).size,1,JSON.stringify(items));return items[0];};
const perm=s=>s.length?[...s].flatMap(k=>perm(s.replace(k,'')).map(rest=>k+rest)):[''];
const reverse=s=>[...s].reverse().join('');
const nums=n=>Array.from({length:n},(_,i)=>i);
const matches=(i,v)=>assert.equal(answer(i),String(v),'Question '+(i+1));
matches(0,only(options(0).filter(s=>s!==reverse(s))));
matches(1,((11+3)-(6-4))+' min');
matches(2,only(perm('ABCD').filter(s=>s[0]==='B'&&s[2]==='A'&&[...s].every((v,i)=>v!=='ABCD'[i])).map(s=>'ABCD'[s.indexOf('D')])));
const bill='341789',repairs=[];
for(const pos of nums(6))for(const digit of nums(10)){
 const row=bill.slice(0,pos)+digit+bill.slice(pos+1);
 if(row.slice(0,2)*row.slice(2,4)+Number(row.slice(4))===565){
  const from=pos-pos%2;repairs.push(bill.slice(from,from+2)+' → '+row.slice(from,from+2));
 }
}
matches(3,only(repairs));
// Permute symbols into three opposing pairs. A corner needs three distinct axes.
const cubes=perm('●▲■★◆○').filter(s=>['●▲■','●▲★','●★◆'].every(corner=>new Set([...corner].map(c=>s.indexOf(c)>>1)).size===3));
matches(4,only(cubes.map(s=>s[s.indexOf('○')^1])));
const times=['00:02','23:56','23:59','00:00'];
const nearMidnight=t=>(Number(t.slice(0,2))*60+Number(t.slice(-2))+720)%1440;
matches(5,times.sort((a,b)=>nearMidnight(a)-nearMidnight(b))[1]);
matches(6,[...'ABDACB'].reduce((s,c)=>s.replace(c,''),'BDACDAB'));
matches(7,only(nums(10).filter(d=>407+10*d+100*d+68===1135)));
matches(8,only(nums(6).filter(flip=>{
 let pos=0;const seen=new Set([pos]);
 for(const [i,move] of [10,1,10,-10,-1,10].entries()){
  pos+=(flip===i?-1:1)*move;
  if(i===5)return pos===0;
  if(seen.has(pos))return false;
  seen.add(pos);
 }
}).map(i=>i+1)));
matches(9,'21:0'+only(nums(10).filter(t=>t>4&&t<9&&[4,5,6].includes(11-2-t))));
const layers={R:'Red sticker',G:'Gold stamp',B:'Blue tape'};
matches(10,layers[only(perm('RGB').filter(s=>s.indexOf('R')<s.indexOf('G')&&s.indexOf('G')<s.indexOf('B')).map(s=>s[1]))]);
matches(11,only(nums(6).map(starsBack=>(8-starsBack)-(5-starsBack))));
matches(12,[...'●●●○●○○○○'].filter((c,i,a)=>i>0&&c===a[i-1]).length);
const readings=[2,8,4],delay=[4,9,6],send=readings.map((t,i)=>t-delay[i]);
const actual=only(send.filter(t=>send.filter(u=>u===t).length===2));
matches(13,'21:00:0'+(actual+delay[send.findIndex(t=>t!==actual)]));
const fakes=[];
for(const i of nums(4))for(const delta of [-1,1]){
 const [a,b,c,d]=nums(4).map(j=>10+(j===i?delta:0));
 if(a+b>c+d&&a+c<b+d&&a+d>b+c)fakes.push('ABCD'[i]+' is '+(delta<0?'lighter':'heavier'));
}
matches(14,only(fakes));
matches(15,24-6);
matches(16,reverse('← ↑ → →').replace(/[←→]/g,c=>c==='←'?'→':'←'));
matches(17,((48-12)/1.5)+' s');
matches(18,only(perm('ABCDEF').filter(s=>['DAF','BEF','EBC'].every(t=>s.includes(t)||s.includes(reverse(t)))).map(s=>[...s.slice(2,4)].sort().join(' and '))));
const starts=[];
for(let a=0;a<=72;a++)for(let b=0;b<=72-a;b++){
 const c=72-a-b;
 if(2*(a-b)===24&&2*b-c===24&&2*c-(a-b)===24)starts.push(a);
}
matches(19,only(starts));
for(const [i,q] of bank.entries()){
 const id='public:'+crypto.createHash('sha256').update(JSON.stringify([q[0].toLowerCase().trim(),q[2],q[3]])).digest('hex').slice(0,20);
 assert.equal(metadata[i].id,id);
 assert.equal(metadata[i].tier,progression.tier(i+101));
 assert.equal(metadata[i].tier,['easy','medium','medium','hard','hard'][i%5]);
}
for(const locale of local.locales){
 const rows=local.list(locale,'featured').filter(q=>q.proof?.kind==='secondLook');
 assert.equal(rows.length,20);
 assert.equal(new Set(rows.map(q=>q[0])).size,20);
 assert.equal(new Set(rows.map(q=>q.proof.index)).size,20);
 for(const q of rows){
  const i=q.proof.index;
  assert.equal(q.canonicalSourceId,metadata[i].id);
  assert.equal(q.proof.tier,metadata[i].tier);
  assert.equal(q[2][q[3]],q.proof.answer);
  assert.equal(new Set(q[2]).size,4);
  assert(q.explanation.length>12);
  const field=['en','zh-CN'].indexOf(locale);
  if(field!==-1){
   assert.equal(q[0],bank[i][field]);
   assert.equal(q.proof.answer,bank[i][2][bank[i][3]].split('|')[field]);
   assert.equal(q.explanation,notes.get(bank[i][0])[field]);
  }
 }
}
console.log('PASS: Second Look, 20 independent checks + 200 localizations with canonical identities.');
