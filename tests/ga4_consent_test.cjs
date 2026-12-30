const test=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const source=fs.readFileSync(require('node:path').join(__dirname,'../ga4-consent.js'),'utf8');
function scenario({stored=null,gpc=false,path='/',search='',hash='',referrer='',origin='https://playviralquiz.com',native='web'}={}){
 const nodes=[];let data=stored;const make=tag=>({tagName:tag,style:{},children:[],events:{},appendChild(x){this.children.push(x);nodes.push(x);return x},append(...x){x.forEach(y=>this.appendChild(y))},remove(){this.removed=true},setAttribute(){},addEventListener(k,fn){this.events[k]=fn}});
 const body=make('body'),head=make('head');const doc={body,head,referrer,cookie:'',documentElement:{lang:'en'},readyState:'complete',addEventListener(){},querySelector(){return null},createElement:make};
 const root={events:{},addEventListener(k,fn){this.events[k]=fn},document:doc,navigator:{globalPrivacyControl:gpc},location:{origin,pathname:path,search,hash},localStorage:{getItem(){return data},setItem(k,v){data=v}},Capacitor:{getPlatform:()=>native}};
 vm.runInNewContext(source,{window:root,URLSearchParams,URL,Date});return {root,nodes,choice:()=>data,buttons:()=>nodes.filter(x=>x.tagName==='button'),scripts:()=>nodes.filter(x=>x.tagName==='script')};
}
test('default does not load Google tag; decline stores denial and stays off',()=>{let x=scenario();assert.equal(x.scripts().length,0);x.buttons().find(x=>x.textContent==='Decline').events.click();assert.equal(x.choice(),'deny');assert.equal(x.scripts().length,0)});
test('affirmative consent loads exactly one tag and can be withdrawn',()=>{let x=scenario();x.buttons().find(x=>x.textContent==='Allow').events.click();assert.equal(x.choice(),'allow');assert.equal(x.scripts().length,1);assert.match(x.scripts()[0].src,/G-ZJREHXG7MD$/);assert.equal(x.root.dataLayer[0][0],'consent');x.buttons().find(x=>x.id==='vq-ga4-settings').events.click();x.buttons().filter(x=>x.textContent==='Decline').at(-1).events.click();assert.equal(x.choice(),'deny');assert.equal(x.root['ga-disable-G-ZJREHXG7MD'],true);});
test('privacy signals, native app, sensitive URL, and external origin block GA entirely',()=>{for(const arg of [{gpc:true,stored:'allow'},{native:'android',stored:'allow'},{path:'/member-login.html',stored:'allow'},{search:'?email=someone%40example.com',stored:'allow'},{hash:'#access_token=secret',stored:'allow'},{referrer:'https://playviralquiz.com/?email=private',stored:'allow'},{origin:'https://evil.test',stored:'allow'}]){let x=scenario(arg);assert.equal(x.scripts().length,0);assert.equal(x.buttons().length,0)}});
test('consented prior choice records scrubbed path and no advertising consent',()=>{let x=scenario({stored:'allow',search:'?lang=zh-CN'});assert.equal(x.scripts().length,1);let calls=x.root.dataLayer.map(a=>Array.from(a));assert.equal(calls[0][2].ad_storage,'denied');let p=calls.find(a=>a[0]==='config')[2];assert.equal(p.page_location,'https://playviralquiz.com/index.html');assert.equal(p.page_referrer,'');assert.equal(p.page_title,'ViralQuiz')});

test('system language and the games anchor do not suppress analytics',()=>{let x=scenario({stored:'allow',search:'?lang=system',hash:'#games'});assert.equal(x.scripts().length,1)});

function clickChoice(x,choice){
 x.buttons().find(b=>b.id==='vq-ga4-settings').events.click();
 x.buttons().filter(b=>b.textContent===choice).at(-1).events.click();
}
test('one page_view per document including repeated allow and re-consent',()=>{
 const x=scenario({stored:'allow',search:'?lang=en'});
 clickChoice(x,'Allow');clickChoice(x,'Decline');clickChoice(x,'Allow');
 assert.equal(x.scripts().length,1);
 assert.equal(x.root.dataLayer.filter(e=>e[0]==='config'&&e[2].send_page_view===true).length,1);
 assert.equal(x.root.dataLayer.filter(e=>e[1]==='page_view').length,0);
 const config=x.root.dataLayer.find(e=>e[0]==='config')[2];
 assert.equal(config.page_location,'https://playviralquiz.com/index.html');
 assert.equal(config.page_referrer,'');
 assert.equal(config.page_title,'ViralQuiz');
});
test('the linked privacy section allows withdrawal without loading the tag',()=>{
 const x=scenario({stored:'allow',path:'/privacy.html',hash:'#traffic-privacy-heading'});
 clickChoice(x,'Decline');assert.equal(x.choice(),'deny');assert.equal(x.scripts().length,0);
});
test('cross-tab withdrawal, storage clear and restored pages stop analytics',()=>{
 for(const [type,event] of [['storage',{key:'vq_ga4_consent_v1'}],['storage',{key:null}],['pageshow',{persisted:true}]]){
  const x=scenario({stored:'allow'});x.root.localStorage.setItem('vq_ga4_consent_v1',event.key===null?null:'deny');
  x.root.events[type](event);
  assert.equal(x.root['ga-disable-G-ZJREHXG7MD'],true);
  assert.equal(x.root.dataLayer.at(-1)[2].analytics_storage,'denied');
 }
});
test('sensitive same-site referrers are excluded, unknown hash stops measurement',()=>{
 for(const path of ['member-login','admin','account-deletion']){
  const x=scenario({stored:'allow',referrer:'https://playviralquiz.com/'+path+'.html'});
  assert.equal(x.scripts().length,0);
 }
 const x=scenario({stored:'allow'});x.root.location.hash='#token=private';x.root.events.hashchange();
 assert.equal(x.root['ga-disable-G-ZJREHXG7MD'],true);
});
test('tag configuration also sets a sanitized location, title and referrer',()=>{let x=scenario({stored:'allow',search:'?lang=zh-CN',referrer:'https://example.com/private-path'});let config=x.root.dataLayer.map(a=>Array.from(a)).find(a=>a[0]==='config')[2];assert.equal(config.page_location,'https://playviralquiz.com/index.html');assert.equal(config.page_title,'ViralQuiz');assert.equal(config.page_referrer,'');assert.equal(config.send_page_view,true)});

test('only the tag generates a view and every automatic event inherits the scrubbed page context',()=>{
 const x=scenario({stored:'allow',path:'/about.html',search:'?lang=en'});
 vm.runInNewContext(source,{window:x.root,URLSearchParams,URL,Date});
 const calls=x.root.dataLayer;
 assert.equal(x.scripts().length,1);
 assert.equal(calls.filter(c=>c[0]==='config').length,1);
 assert.equal(calls.filter(c=>c[0]==='event').length,0);
 const defaults=calls.find(c=>c[0]==='set')[1];
 assert.equal(defaults.page_title,'ViralQuiz');
 assert.equal(defaults.page_referrer,'');
 assert.equal(defaults.page_location,'https://playviralquiz.com/about.html');
 assert.ok(calls.findIndex(c=>c[0]==='set')<calls.findIndex(c=>c[0]==='config'));
});
test('guest practice keeps the consent controller on eligible pages only',()=>{
 for(const path of ['/','/index.html','/free-library.html','/about.html','/member-login.html']){
  const x=scenario({stored:'allow',path,hash:'#practice'});
  assert.equal(x.scripts().length,['/','/index.html','/free-library.html'].includes(path)?1:0);
 }
});
