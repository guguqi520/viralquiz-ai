'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../achievement-share.js'),'utf8');
const tick=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};

function setup({deferImage=false,deferBlob=false,native=null,language='en',savePicker=null}={}){
 const events=()=>({listeners:new Map(),addEventListener(type,fn,options){const values=this.listeners.get(type)||[];values.push({fn,capture:options===true||options?.capture===true});this.listeners.set(type,values);},dispatchEvent(event){for(const item of [...(this.listeners.get(event.type)||[])].sort((a,b)=>Number(b.capture)-Number(a.capture))){item.fn(event);if(event.stopped)break;}return !event.defaultPrevented;}});
 class Event{constructor(type,options={}){this.type=type;this.detail=options.detail;this.key=options.key;this.defaultPrevented=false;this.stopped=false;}preventDefault(){this.defaultPrevented=true;}stopImmediatePropagation(){this.stopped=true;}}
 const images=[],canvases=[],blobCallbacks=[],calls=[];let selected=language,scope='account-A',href='https://localhost/index.html',bubbled=0;
 const timers=new Map();let nextTimer=0;
 const window=events(),document=events();document.visibilityState='visible';document.canvases=canvases;
 class Element{
  constructor(tag){Object.assign(this,events());this.tagName=tag.toUpperCase();this.children=[];this.style={overflow:''};this.dataset={};this.attributes={};this.disabled=false;this.isConnected=false;this.open=false;this.textContent='';}
  append(...items){for(const item of items){item.parent=this;this.children.push(item);item.isConnected=this.isConnected;}}
  setAttribute(key,value){this.attributes[key]=value;}
  remove(){if(this.parent){const index=this.parent.children.indexOf(this);if(index>=0)this.parent.children.splice(index,1);}this.isConnected=false;}
  focus(){document.activeElement=this;}
  showModal(){this.open=true;calls.push('modal');}
  close(){this.open=false;this.dispatchEvent(new Event('close'));}
  click(){calls.push(this.tagName==='A'?'download':'click');this.onclick?.();}
  querySelector(){return null;}
 }
 class Canvas extends Element{
  constructor(){super('canvas');this.drawn=[];this.paint=[];const drawn=this.drawn,paint=this.paint;this.ctx={font:'12px sans-serif',beginPath(){},roundRect(){},fill(){},fillRect(){},moveTo(){},lineTo(){},stroke(){},arc(){},drawImage(img,x,y,w,h){paint.push({src:img.source,x,y,w,h});},createLinearGradient:()=>({addColorStop(){}}),measureText(value){const size=Number(this.font.match(/([\d.]+)px/)?.[1]||12);return {width:Array.from(String(value)).reduce((a,c)=>a+(/[\u3000-\u9fffW]/.test(c)?1:.62)*size,0)};},fillText(value,x,y){assert.equal(typeof value,'string','No undefined copy reaches the canvas');drawn.push({value,x,y,width:this.measureText(value).width,font:this.font});}};canvases.push(this);}
  getContext(){return this.ctx;}
  toDataURL(){return 'data:image/png;base64,c3ludGhldGlj';}
  toBlob(cb){if(deferBlob)blobCallbacks.push(cb);else cb({type:'image/png'});}
 }
 document.createElement=tag=>tag==='canvas'?new Canvas():new Element(tag);
 document.body=new Element('body');document.body.isConnected=true;document.activeElement=new Element('button');document.body.append(document.activeElement);
 window.document=document;window.location={get href(){return href;}};window.VQPlayer={get identityScope(){return scope;}};window.VQLocale={get:()=>selected};window.CustomEvent=Event;
 window.Image=class{constructor(){this.naturalWidth=450;this.naturalHeight=500;images.push(this);}set src(value){this.source=value;if(!deferImage)queueMicrotask(()=>this.onload?.());}};
 window.URL={createObjectURL(){calls.push('object-url');return 'blob:synthetic';},revokeObjectURL(){}};window.File=class{constructor(parts,name,options){Object.assign(this,{parts,name,...options});}};
 window.navigator={canShare:()=>false};if(savePicker)window.showSaveFilePicker=savePicker;
 if(native)window.Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'android',registerPlugin:()=>native};
 window.addEventListener('vq:native-back',()=>{bubbled++;});
 vm.runInNewContext(source,{window,globalThis:window,setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},console});
 const dialogs=()=>document.body.children.filter(el=>el.tagName==='DIALOG');
 const controls=()=>{const dialog=dialogs()[0],actions=dialog.children.find(el=>el.className==='vq-achievement-actions');return {dialog,share:actions.children[0],save:actions.children[1],status:dialog.children.find(el=>el.className==='vq-achievement-status')};};
 const loadPair=(start=0)=>images.slice(start,start+2).forEach(img=>img.onload());
 return {api:window.VQAchievementShare,window,document,images,loadPair,timers,canvases,blobCallbacks,calls,dialogs,controls,Event,events,scope:value=>scope=value,href:value=>href=value,locale:value=>selected=value,bubbled:()=>bubbled};
}

(async()=>{
 let cases=0,s=setup();
 assert.throws(()=>s.api.normalise(null),/invalid_achievement/);assert.throws(()=>s.api.normalise({score:6,total:5}),/invalid_achievement/);assert.throws(()=>s.api.normalise({score:1.5,total:5}),/invalid_achievement/);assert.throws(()=>s.api.normalise({days:0}),/invalid_achievement/);cases++;
 const model=s.api.normalise({score:0,total:5,title:' A\nB ',url:'https://playviralquiz.com/private?email=secret@example.invalid#token'});
 assert.equal(model.score,0);assert.equal(model.title,'A B');assert.equal(model.url,'https://playviralquiz.com/');assert.equal(Object.isFrozen(model),true);cases++;
 const long=await s.api.render({score:5,total:5,title:'W'.repeat(70)}),titles=long.canvas.drawn.filter(row=>row.y===330||row.y===390);
 assert.equal(titles.length,2);assert.equal(titles[1].value.endsWith('…'),true);assert.equal(titles.every(row=>row.width<=562),true);
 const fox=long.canvas.paint.find(item=>item.src==='art-fox-trophy.webp');
 assert.ok(fox&&fox.x>640&&fox.x+fox.w<=1080&&fox.y>0&&fox.y+fox.h<430);
 assert.ok(Math.abs(fox.w/fox.h-.9)<1e-6);cases++;
 const wrapped=await s.api.render({score:4,total:5,title:'Detective story challenge'});
 assert.deepEqual(wrapped.canvas.drawn.filter(row=>[330,390].includes(row.y)).map(row=>row.value),['Detective story','challenge']);cases++;
 const retry=await s.api.render({score:0,total:5});
 assert.deepEqual(retry.canvas.paint.map(item=>item.src),['art-fox-cheer.webp','brand-mark-192.png']);
 assert.ok(retry.canvas.drawn.some(row=>row.value==='0 / 5'));cases++;
 // The holiday look follows the host page, including on the same app instance
 // when the player returns after New Year. Artwork must never change the result.
 let seasonalChecks=0;
 const holiday=setup();
 holiday.document.documentElement={dataset:{}};
 const theme=holiday.document.documentElement.dataset;
 const score={title:'Daily challenge',score:4,total:5,streak:3};
 for(const language of ['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko']){
  holiday.locale(language);
  delete theme.vqSeason;
  const baseline=await holiday.api.render(score);
  for(const [season,portrait] of [['christmas','gift'],['newyear','party'],['other','cheer']]){
   theme.vqSeason=season;
   const card=await holiday.api.render(score);
   assert.deepEqual(card.canvas.paint.map(image=>image.src),['art-fox-'+portrait+'.webp','brand-mark-192.png']);
   assert.deepEqual(card.model,baseline.model);
   assert.deepEqual(card.canvas.drawn,baseline.canvas.drawn);
   assert.deepEqual([card.canvas.width,card.canvas.height],[1080,1350]);
   seasonalChecks++;
  }
 }
 const winter=setup({deferImage:true});
 winter.document.documentElement={dataset:{vqSeason:'christmas'}};
 const absent=winter.api.render({days:14});
 assert.equal(winter.images[1].source,'art-fox-gift.webp');
 winter.images.forEach(img=>img.onerror());
 const plain=await absent;
 assert.equal(plain.canvas.paint.length,0);
 assert.ok(plain.canvas.drawn.some(row=>row.value==='14'));
 seasonalChecks++;
 const offline=setup({deferImage:true});
 const missing=offline.api.render({score:2,total:5,title:'W'.repeat(70)});
 offline.images[0].onload();offline.images[1].onerror();
 const fallback=await missing;
 assert.deepEqual(fallback.canvas.paint.map(item=>item.src),['brand-mark-192.png']);
 assert.ok(fallback.canvas.drawn.some(row=>row.y===330&&row.width>562&&row.width<=920));cases++;
 const slow=offline.api.render({days:7});
 for(const timer of offline.timers.values())timer();
 const withoutArt=await slow;
 assert.equal(withoutArt.canvas.paint.length,0);assert.ok(withoutArt.canvas.drawn.some(row=>row.value==='7'));cases++;
 for(const language of ['en','zh-CN','zh-TW','es','pt-BR','ja','de','fr','id','ko']){s.locale(language);const rendered=await s.api.render({days:7,title:'Milestone'});assert.ok(rendered.canvas.paint.some(item=>item.src==='art-fox-trophy.webp'));const label=rendered.canvas.drawn.find(row=>row.y===252);assert.equal(typeof label.value,'string');assert.equal(/Image ready|图片已生成/.test(label.value),false);}
 cases++;
 s=setup({deferImage:true});let operation=s.api.open({score:5,total:5});assert.equal(s.images.length,2);s.window.dispatchEvent(new s.Event('vq:game-state',{detail:{type:'start'}}));s.loadPair();await operation;assert.equal(s.dialogs().length,0);cases++;
 s=setup({deferImage:true});operation=s.api.open({score:5,total:5});s.scope('account-B');s.loadPair();await operation;assert.equal(s.dialogs().length,0);cases++;
 s=setup({deferImage:true});operation=s.api.open({score:5,total:5});s.href('https://localhost/free-library.html');s.loadPair();await operation;assert.equal(s.dialogs().length,0);cases++;
 s=setup({deferImage:true});const first=s.api.open({score:5,total:5});s.window.dispatchEvent(new s.Event('vq:home'));const second=s.api.open({score:2,total:5});s.loadPair();await first;assert.equal(s.dialogs().length,0);s.loadPair(2);await second;assert.equal(s.dialogs().length,1);assert.equal(s.canvases[1].drawn.some(row=>row.value==='2 / 5'),true);cases++;
 s=setup({deferImage:true});operation=s.api.open({score:5,total:5});await s.api.open({score:1,total:5});assert.equal(s.images.length,2);s.loadPair();await operation;assert.equal(s.dialogs().length,1);cases++;
 s=setup();const trigger=s.document.activeElement;await s.api.open({score:5,total:5});let event=new s.Event('vq:native-back');s.window.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(s.bubbled(),0);assert.equal(s.dialogs().length,0);assert.equal(s.document.body.style.overflow,'');assert.equal(s.document.activeElement,trigger);s.window.dispatchEvent(new s.Event('vq:native-back'));assert.equal(s.bubbled(),1);cases++;
 s=setup({deferBlob:true});operation=s.api.open({score:5,total:5});await tick();assert.equal(s.dialogs().length,1);s.window.dispatchEvent(new s.Event('vq:native-back'));s.blobCallbacks[0]({type:'image/png'});await operation;assert.equal(s.dialogs().length,0);assert.equal(s.document.body.style.overflow,'');cases++;
 s=setup({deferImage:true});operation=s.api.open({score:5,total:5});s.document.visibilityState='hidden';s.document.dispatchEvent(new s.Event('visibilitychange'));s.loadPair();await operation;assert.equal(s.dialogs().length,0);cases++;
 s=setup({native:{saveImage:async()=>({saved:false}),shareImage:async()=>({})}});await s.api.open({score:5,total:5});let c=s.controls();await c.save.onclick();assert.equal(c.status.textContent,'Sharing is unavailable. Try saving the image.');assert.equal(c.save.disabled,false);cases++;
 s=setup({native:{saveImage:async()=>({saved:true}),shareImage:async()=>({})}});await s.api.open({days:7});c=s.controls();await c.save.onclick();assert.equal(c.status.textContent,'Image saved.');cases++;
 s=setup();await s.api.open({score:2,total:5});c=s.controls();await c.share.onclick();assert.equal(c.status.textContent,'Image ready. Save it to share.');await c.save.onclick();assert.equal(s.calls.includes('download'),true);assert.equal(c.status.textContent,'Image ready. Save it to share.');cases++;
 const write=deferred();let written=false;s=setup({savePicker:async()=>({createWritable:async()=>({write:async()=>{written=true;},close:()=>write.promise})})});await s.api.open({score:3,total:5});c=s.controls();operation=c.save.onclick();await tick();assert.equal(written,true);assert.notEqual(c.status.textContent,'Image saved.');write.resolve();await operation;assert.equal(c.status.textContent,'Image saved.');cases++;
 console.log(JSON.stringify({achievementShareRuntimeCases:cases,seasonalChecks,localesChecked:10,lateDialogs:0,falseSaveConfirmations:0}));
})().catch(error=>{console.error(error);process.exitCode=1;});
