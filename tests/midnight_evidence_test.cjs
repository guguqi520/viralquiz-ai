'use strict';
// Standalone evidence-to-key checks. Usage: node tests/midnight_evidence_test.cjs <prepared web or Android resources>
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const dir=process.argv[2]||path.resolve(__dirname,'..');
const ctx=vm.createContext({window:{addEventListener(){}},document:{documentElement:{dataset:{screen:'index'}}}});
const load=f=>fs.readFileSync(path.join(dir,f),'utf8');
vm.runInContext(load('midnight-adventures.js'),ctx);
vm.runInContext(load('midnight.js').replace(' function inspect(episode,index){',' root.plates=exhibits; function inspect(episode,index){'),ctx);
const A=ctx.window.VQMidnightAdventures,plates=ctx.window.plates;
const only=arr=>{assert.equal(arr.length,1,'Expected a unique matching record: '+JSON.stringify(arr));return arr[0]};
const row=(r,test)=>only(r.filter(test))[0];
const norm=s=>s.replace(/\s+/g,'');
const match=s=>r=>row(r,x=>norm(x.slice(1))===norm(s));
const nums=t=>t.match(/\d+/g).map(Number);
const minutes=t=>{const [h,m]=nums(t);return h*60+m};
const stamp=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
const total=values=>values.reduce((a,b)=>a+b,0);
const sorted=list=>[...list].sort((a,b)=>a.slice(1).trim().localeCompare(b.slice(1).trim())).map(x=>x[0]).join(' ');
const stitch=rows=>{
 const pairs=rows.map(s=>s.split(' → ')),start=only(pairs.filter(([a])=>!pairs.some(p=>p[1]===a)));
 const next=only(pairs.filter(p=>start[1]===p[0]));return [...start,next[1]].join(' ');
};
const cases={
 moonstone:[
  r=>minutes(r[0])-minutes(r[1]),
  (r,sol)=>stamp(minutes(r[0])-Number(sol[0])),
  r=>row(r,x=>x.includes('M-42')&&x.includes('▲')),
  r=>only(r.filter(x=>x.startsWith('M-42'))).split(' → ')[1],
  r=>match(r[0].slice(2))(r.slice(1)),
  r=>total(nums(r[0])),
  (r,sol)=>row(r,x=>{const [_,item,range]=x.trim().split(/\s+/),[a,b]=range.split('–');return item===sol[3]&&a<=sol[1]&&sol[1]<b}),
  match('S-09'),sorted,'舞台主管移走彩排复制品'
 ],
 'blue-envelope':[
  r=>row(r,x=>minutes(x)<18*60+5),
  r=>{const [a,b]=r[0].split(' → ');return minutes(b)-minutes(a)},
  r=>match(r[0].slice(1))(r.slice(1)),
  (r,sol)=>only(r.filter(x=>x.startsWith(sol[2]))).split(' → ')[1],
  r=>row(r,x=>{const [a,b]=nums(x);return a<=217&&217<=b}),
  r=>r[0][0],match('L-217 ☾ 18:03'),match('L-217 R 18:03'),sorted,'图书管理员归还失物'
 ],
 'fourth-bell':[
  r=>only(r.filter(x=>![0,5,10].includes(minutes(x)-20*60))), sorted,
  match('●▲●'),r=>only(r.filter(x=>x.includes(' 3 →'))).split(' → ')[1],
  r=>{const [a,b]=r[0].match(/\d\d:\d\d/g);return minutes(b)-minutes(a)},
  (r,sol)=>match(sol[3]+' '+sol[0])(r),
  (r,sol)=>only(r.filter(x=>x.startsWith(sol[0]))).split(' → ')[1],
  match('↻ 07'),sorted,'重启的扬声器'
 ],
 'empty-corridor':[
  r=>row(r,x=>{const [a,b,c,d]=nums(x);return a!==b&&c===d}),
  match('🖥0→0  🖥1→2'),
  r=>{const [a,b,c]=nums(r[0]);assert.equal(c-b,b-a);return c-b},
  (r,sol)=>row(r,x=>{const [a,b,c]=nums(x);return a===200&&c-b===+sol[2]&&b-a===+sol[2]}),
  r=>total(nums(r[0]))+' m',
  r=>match(r[0])(r.slice(1)),
  match('M→D→O'),
  r=>row(r,x=>{const a=nums(x);return a.length===3&&a[2]-a[1]===a[1]-a[0]}),
  stitch,'互动声音装置'
 ],
 'last-train':[
  r=>only(r.filter(x=>x.includes('B 0'))), match('👤  B=0'),
  r=>only(r[0].match(/[A-D][1-4]/g).filter(k=>r.every(x=>x.includes(k)))),
  (r,sol)=>r.join(' ').split(sol[2])[1].trim()[0],
  r=>row(r,x=>x.slice(1).trim().startsWith('K')&&x.endsWith('F')&&!x.slice(1).includes('B')),
  r=>total(nums(r[0])),match('K 00:17 P 00:20'),match('C3 ▲ B'),sorted,'定时投影'
 ],
 'lantern-window':[
  r=>row(r,x=>{const [a,b,c,d]=nums(x);return a!==b&&c===d}),
  match('🏮0 —  🏮1 →'),
  r=>row(r,x=>x.includes('→')&&total(nums(x))===0),
  match('000'),match('L→M→W'),
  r=>only(r[0].split(/\s+/).filter(x=>x.includes('←'))).split('↔').find(x=>x!=='←'),
  match('B1 B2 B3'),
  r=>{const [h,m,s,a,b,c]=nums(r[0]);return (a-h)*3600+(b-m)*60+c-s},
  stitch,'庭院灯的反光'
 ],
 observatory:[
  r=>row(r,x=>{const [v,c]=nums(x);return v>=12&&c>0}),
  r=>{const [a,b]=nums(r[0]);return a-b},
  r=>row(r,x=>!x.includes('L')),
  r=>row(r,x=>x.endsWith('→1')),match('B→P'),
  r=>nums(r[0]).join(''),match('B=1 321'),stitch,
  (r,sol)=>match(sol[5]+sol[7].replaceAll(' ','→'))(r),'电池、控制台、楼梯'
 ],
 'clockwork-garden':[
  r=>row(r,x=>!x.includes('▯')),
  r=>row(r,x=>total(nums(x))===0),
  r=>row(r,x=>x.endsWith('→I')),
  r=>{let [x,y]=nums(r[0]);for(const k of r[0]){if(k==='→')x++;if(k==='←')x--;if(k==='↑')y++;if(k==='↓')y--}return '('+x+','+y+')'},
  r=>row(r,x=>!x.includes('N-6 ▲')),match('S-4 ◆'),
  r=>nums(r[1]).join(''),
  (r,sol)=>match('S-4 ◆ '+sol[6])(r),
  r=>only(r.filter(x=>!/[WEN]/.test(x))),'南门'
 ],
 'weightless-parcel':[
  r=>{const [a,b]=nums(r[0]);return a-b},
  (r,sol)=>row(r,x=>{const [p,s,g]=nums(x);return p===+sol[0]&&s===4700&&p+s===g}),
  match('Q-76 153'),match('Q-76 ◆●▲'),sorted,match('S-4700 10:21'),
  r=>total(nums(r[0])),match('X-85 ★ 85 g'),
  (r,sol)=>row(r,x=>{const [s,p,t]=nums(x);return x.includes('+')&&s===4700&&p===+sol[6]&&s+p===t}),'展示架另行回收'
 ],
 'silent-applause':[
  r=>row(r,x=>total(nums(x))===12),match('R / S'),
  r=>row(r,x=>total(nums(x))===0),
  r=>{const [a,b]=nums(r[0]);return b-a},
  match('◆▲◆'),
  r=>nums(r[0]).reduce((a,b)=>a*b),
  (r,sol)=>match(sol[4]+' T 3')(r),match('T 12 L 0'),sorted,'试音时播放的掌声录音'
 ]
};
let checked=0,entries=0,views=0,timed=0,labels=0,dials=0,stopwatches=0;
for(const f in A.files)for(let k=0;k<A.files[f].length;k++){
 const st=A.get(f,k,'zh'),id=st.id,sol=[];
 assert.equal(st.total,cases[id].length);
 for(let i=0;i<st.total;i++){
  const fact=cases[id][i],q=A.puzzle(st,i);
  let value=typeof fact==='function'?fact(q.board,sol):only(q.options.filter(x=>x.text===fact)).value;
  sol.push(String(value));
  for(const l of A.locales){
   const e=A.get(f,k,l),p=A.puzzle(e,i);
   assert.equal(p.solution,sol[i],id+' '+(i+1)+' '+l);
   if(i<9)assert(p.prompt?.trim().length>3);
   if(p.kind==='choice')assert.equal(p.options.filter(o=>(o.value??o)===p.solution).length,1);
   if(p.kind==='sequence')assert.equal(p.options.toSorted().join(' '),p.solution.split(' ').sort().join(' '));
   if(p.kind==='code')assert(/^\d+$/.test(p.solution));
   assert(e.ending&&e.evidence.every(x=>x.trim()));
   entries++;
  }
  const p=plates[id][i],slides=p[2].map((_,j)=>p[3](j));views+=slides.length;
  assert(slides.every(s=>!!s&&!/undefined|NaN|Infinity/.test(s)));
  if(id==='weightless-parcel'&&[5,9].includes(i)){
   const cards=i===5?slides:[slides[2]];
   cards.forEach((s,j)=>{
    const [h,m]=(i===5?q.board[j].slice(-5):'10:21').split(':').map(Number);
    assert(s.includes('translate(100 96) rotate('+(h%12*30+m*.5)+')'),'receipt hour');
    assert(s.includes('translate(100 96) rotate('+(m*6)+')'),'receipt minutes');
    timed++;
   });
  }
  if(id==='moonstone'&&i===1)slides.forEach((s,j)=>{
   assert(s.includes('>21:18<')&&s.includes('>'+q.options[j]+'<')&&s.includes('>?<'));
  });
  const visible=slides.map(s=>[...s.matchAll(/<text [^>]*>(.*?)<\/text>/g)].map(m=>m[1]).join(''));
  const perRow=visible.length===q.board.length;
  q.board.forEach((line,j)=>{
   const reference=perRow?visible[j]:visible.join('');
   for(const part of line.match(/[A-Z]?-?\d+(?::\d+)*/g)||[]){
    assert(reference.includes(part),id+' '+(i+1)+' image omits '+part);
    labels++;
   }
  });
  if(id==='moonstone'&&[1,8,9].includes(i)||id==='blue-envelope'&&[1,8].includes(i)){
   let times;
   if(id==='moonstone'&&i===1)times=q.options;
   else if(id==='moonstone'&&i===9)times=['21:10'];
   else times=q.board.join(' ').match(/\d\d:\d\d/g);
   times.forEach((stamp,j)=>{
    const [h,m]=stamp.split(':').map(Number);
    for(const [y,deg] of [[5,30*h+m/2],[7,6*m]]){
     const rot=slides[j].match(new RegExp('rotate\\(([-0-9.]+)\\) scale\\(1\\)"><line x1="0" y1="'+y+'"'));
     assert(rot&&Number(rot[1])%360===deg%360,id+' '+(i+1)+' dial '+stamp);
    }
    dials++;
   });
  }
  if(id==='last-train')slides.forEach((s,j)=>{
    if(!s.includes('>s</text>'))return;
    const clock=i===6?Number(q.board[j].match(/K 00:(\d+)/)[1]):17;
    const hands=[...s.matchAll(/<line x1="0" y1="0" x2="([\d.-]+)" y2="([\d.-]+)" [^>]*stroke-width="2.5"/g)];
    assert(hands.length);
    for(const [,x,y] of hands) {
     const a=(Math.atan2(Number(x),-Number(y))*30/Math.PI+60)%60;
     assert(Math.abs(a-clock)<0.01);
     stopwatches++;
    }
  });
  checked++;
 }
}
assert.equal(checked,100);assert.equal(entries,1000);console.log({checked,entries,views,receiptClocks:timed,labels,dials,stopwatches});
