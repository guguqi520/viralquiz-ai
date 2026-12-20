'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {trends,normalize,suggest,copy,categories}=require('../play-picks.js');
const questions=require('../localized-questions.js');
const source=fs.readFileSync(path.join(__dirname,'../play-picks.js'),'utf8');
const now=Date.parse('2026-12-17T13:00:00Z');
const trend={asOf:'2026-12-17',days:7,top:['riddles','trivia','logic']};

test('only fresh public ranking snapshots with distinct free categories qualify',()=>{
 assert.deepEqual(trends(trend,now),['featured','trivia','logic']);
 assert.deepEqual(trends({...trend,asOf:'2026-12-09'},now),['featured','trivia','logic']);
 for(const value of [null,{}, {...trend,days:30},{...trend,asOf:'2026-12-08'},
   {...trend,asOf:'2026-12-18'}, {...trend,asOf:'2026-13-01'}, {...trend,top:['riddles','featured']},
   {...trend,top:['logic','premium']},{...trend,top:['<script>']},{...trend,top:['__proto__']}]){
  assert.deepEqual(trends(value,now),[]);
 }
});

test('rotate a cold start, do not fabricate popularity, de-duplicate ranked interests',()=>{
 const fresh=normalize();
 const cards=suggest(fresh,categories,[],null,now);
 assert.deepEqual(cards.map(c=>c.label),['spotlight','explore','explore']);
 assert.notEqual(cards[0].key,suggest(fresh,categories,[],null,now+86400000)[0].key);
 const ranked=suggest(normalize({pick:'featured'}),categories,trends(trend,now));
 assert.deepEqual(ranked.map(c=>c.key),['featured','trivia','logic']);
 assert.deepEqual(ranked.slice(1).map(c=>c.rank),[2,3]);
 const local=suggest(normalize({pick:'logic',history:['ai','ai','trivia']}),categories,[]);
 assert.equal(local[1].label,'local');assert.equal(local[1].key,'ai');
});

test('recency, explicit interests and related categories affect a real next round',()=>{
 const recent=normalize({history:['logic','logic','visual']});
 assert.equal(suggest(recent,categories,[])[0].key,'visual');
 recent.pick='trivia';
 assert.equal(suggest(recent,categories,[],'logic')[0].key,'trivia');
 assert.equal(suggest(normalize(),categories,[],'logic')[0].key,'featured');
 for(const key of categories){
  const cards=suggest(normalize({pick:key,history:[key]}),categories,[],key);
  assert.equal(cards.length,1);assert.notEqual(cards[0].key,key);
 }
 assert.deepEqual(suggest(recent,['logic'],[],'logic'),[]);
 assert.deepEqual(normalize({pick:'private',history:['premium',null,{},'ai','constructor']}),{pick:null,history:['ai']});
});

class Element{
 constructor(tag){this.tagName=tag;this.className='';this.children=[];this.handlers={};this.attributes={};this._text='';}
 get isConnected(){return this.root||!!this.parent?.isConnected;}
 set textContent(text){this._text=text;}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 setAttribute(name,value){this.attributes[name]=value;}
 append(...children){for(const node of children){node.parent=this;this.children.push(node);}}
 replaceChildren(...children){this.children.forEach(c=>c.parent=null);this.children=[];this.append(...children);}
 remove(){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}
 replaceWith(other){this.parent.append(other);this.remove();}
 querySelector(selector){
  for(const node of this.children){
   if(node.className.split(' ').includes(selector.slice(1)))return node;
   const child=node.querySelector(selector);if(child)return child;
  }
  return null;
 }
 addEventListener(name,handler){this.handlers[name]=handler;}
 focus(){this.focused=true;}
}
function fixture(locale='en',data=trend){
 const body=new Element('main');body.root=true;
 const slot=new Element('div'),result=new Element('section');body.append(slot,result);
 const doc={createElement:tag=>new Element(tag),getElementById:id=>id==='play-picks'?slot:null,querySelector:s=>body.querySelector(s)};
 function storage(){
  const items=new Map();
  return {items,getItem:key=>items.get(key)||null,setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key)};
 }
 const localStorage=storage(),sessionStorage=storage(),hooks={},requests=[];
 const session={token:null,allowed:true};
 const win={document:doc,localStorage,sessionStorage,
  VQPlayer:{identityScope:null},
  VQDailyHabitAPI:{sessionMarker:()=>session.token},
  VQNativeAge:{enabled:true,allowed:()=>session.allowed},
  VQLocale:{get:()=>locale,withLocale:url=>url+'&lang='+locale},
  VQLocalQuestions:questions,addEventListener:(name,fn)=>hooks[name]=fn,
  fetch:async(url,options)=>{requests.push([url,options]);if(!data)throw Error('offline');return {ok:true,json:async()=>data};}
 };
 class Clock extends Date{static now(){return now;}}
 vm.runInNewContext(source,{window:win,Date:Clock});
 const find=cls=>body.querySelector('.vq-pick-'+cls);
 const api=win.VQPlayPicks;api.mount();
 return {api,slot,result,find,win,session,hooks,requests,localStorage,sessionStorage};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('ten languages, valid localized links and only an anonymous snapshot request',async()=>{
 assert.equal(Object.keys(copy).length,10);
 for(const locale of Object.keys(copy)){
  const {api,find,requests,slot}=fixture(locale);api.mount();await settle();
  assert.equal(slot.children.length,1);
  assert.equal(find('title').textContent,copy[locale].title);
  assert(!slot.textContent.includes('undefined'));
  const links=find('row').children;
  assert.equal(links.length,3);
  for(const link of links){
   const url=new URL(link.href,'https://example.test/');
   assert.equal(url.pathname,'/free-library.html');
   assert(categories.includes(url.searchParams.get('category')));
   assert.equal(url.searchParams.get('size'),'5');assert.equal(url.searchParams.get('lang'),locale);
  }
  assert.equal(requests.length,1);
  const [[path,options]]=requests;
  assert.equal(path,'play-trends.json');assert.equal(options.mode,'same-origin');
  assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
  assert.equal(options.redirect,'error');assert(!options.body);
  assert(find('popular'));
 }
});

test('account isolation, choice transfer, clearing and native age/session boundaries',async()=>{
 const {api,find,session,localStorage,sessionStorage,hooks,result,win}=fixture('zh-CN',null);
 await settle();
 assert.equal(find('popular'),null);
 const select=find('select');select.value='trivia';select.handlers.change();
 assert.equal(localStorage.items.size,0);assert.equal(sessionStorage.items.size,1);
 session.token='token-A';api.identify('Alice');
 assert.equal(sessionStorage.items.size,0);
 assert.equal(find('name').textContent,'知识问答');
 win.VQPlayer.identityScope='Alice';
 for(let i=0;i<15;i++)api.complete('logic',result);
 api.complete('visual',result,false);
 assert.equal(result.children.length,2);
 assert.match(result.children.find(n=>n.className==='vq-free-upgrade').children[1].href,/plans\.html/);
 assert.match(find('result').children[0].href,/category=trivia/);
 const stored=[...localStorage.items.values()];
 assert.equal(stored.length,1);assert.equal(JSON.parse(stored[0]).history.length,12);
 assert.deepEqual(JSON.parse(stored[0]).history,Array(12).fill('logic'));
 assert(!stored[0].includes('token-A'));
 win.VQPlayer.identityScope=null;session.token='token-B';hooks['vq:native-session-changed']();
 assert(!find('result'));assert.equal(select.value,'');
 api.identify('Bob');assert.equal(select.value,'');
 session.token='token-A';api.identify('Alice');assert.equal(select.value,'trivia');
 session.allowed=false;hooks['vq:native-age-state']();
 assert.equal(select.value,'');assert(find('prefs').hidden);
 session.allowed=true;hooks['vq:native-age-state']();assert.equal(select.value,'trivia');
 find('reset').handlers.click();assert.equal(localStorage.items.size,0);assert.equal(select.value,'');
});

test('no truncated or repeated localized pools, even while storage is blocked',()=>{
 const {api,win,find,result}=fixture('es');
 win.VQPlayer.identityScope='Alice';
 win.VQFreeQuestionHistory={unseen:rows=>rows[0].question.category==='science'?[]:rows};
 win.localStorage.getItem=win.localStorage.setItem=()=>{throw Error('blocked');};
 api.complete('featured',result);
 assert.match(find('result').children[0].href,/category=(visual|mixed)/);
 win.VQLocalQuestions={count:()=>0};api.complete('mixed',result);assert(!find('result'));
});
