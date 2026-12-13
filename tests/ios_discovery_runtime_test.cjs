'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const asset=name=>fs.readFileSync(path.join(__dirname,'../mobile/native/ios',name),'utf8');
const source=asset('discovery.js'),copy=asset('discovery-copy.js');

// A small DOM fixture tests insertion ownership and lifecycle. Real browser
// layout and the complete native shell are checked separately, without accounts.
class Element{
 constructor(tag,document){this.tagName=tag.toUpperCase();this.document=document;this.children=[];this.parentElement=null;this.dataset={};this.attributes={};this.className='';this.id='';this._text='';}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}
 set textContent(value){this._text=String(value);this.children=[];}
 get classList(){return {contains:value=>this.className.split(/\s+/).includes(value)};}
 setAttribute(key,value){this.attributes[key]=String(value);}
 getAttribute(key){return this.attributes[key]??null;}
 append(...children){for(const child of children){child.parentElement=this;this.children.push(child);}this.document.changed(this);}
 after(child){const parent=this.parentElement;assert(parent);child.parentElement=parent;parent.children.splice(parent.children.indexOf(this)+1,0,child);this.document.changed(parent);}
 replaceChildren(...children){for(const child of this.children)child.parentElement=null;this.children=[];this._text='';this.append(...children);}
 focus(){throw Error('Presentation must not focus a control');}
 scrollIntoView(){throw Error('Presentation must not scroll');}
}
function descendants(node){return node?[node,...node.children.flatMap(descendants)]:[];}
function fixture({locale='en',page='home',compact=true,ready=true,native=true,training=true}={}){
 const observers=[],mutations=new Set(),listeners=new Map();
 const doc={readyState:ready?'complete':'loading',documentElement:{dataset:{localeReady:String(ready)}},
  createElement:tag=>new Element(tag,doc),changed:node=>mutations.add(node),
  getElementById:id=>descendants(doc.body).find(node=>node.id===id)||null,
  querySelector(selector){
   if(selector==='#app > .lobby-hero')return doc.getElementById('app')?.children.find(node=>node.classList.contains('lobby-hero'))||null;
   if(selector==='.training-hero')return descendants(doc.body).find(node=>node.classList.contains('training-hero'))||null;
   throw Error('Unexpected selector: '+selector);
  },
  addEventListener(name,fn,options){const values=listeners.get(name)||[];values.push({fn,once:options?.once});listeners.set(name,values);}
 };
 doc.body=doc.createElement('body');doc.body.className=native?'native-shell':'';doc.body.dataset.nativePage=page;
 const create=(tag,id,className)=>{const element=doc.createElement(tag);element.id=id||'';element.className=className||'';return element;};
 function home(compacted=compact){
  const hero=create('section','','lobby-hero');if(compacted)hero.dataset.nativeCompact='true';
  const title=create('h1','hero-title');title.textContent='ORIGINAL DAILY TITLE';
  const art=create('img','','original-art');hero.append(title,art);
  const games=create('div','','native-featured-games');
  for(let i=0;i<4;i++){const tile=create('button','','tile');tile.onclick=()=>i;games.append(tile);}
  return {hero,title,art,games,tiles:[...games.children]};
 }
 let original=null,app=null,trainingNodes=null;
 if(page==='home'){app=create('div','app');original=home();app.append(original.hero,original.games);doc.body.append(app);}
 if(page==='premium'&&training){
  const hero=create('section','','training-hero'),description=create('p','','hero-description'),action=create('a','','button'),journey=create('div','','journey'),workspace=create('section','training-workspace'),practice=create('button','existing-practice');
  description.textContent='ORIGINAL DESCRIPTION';action.href='#paths';action.onclick=()=>true;practice.onclick=()=>true;
  hero.append(description,action,journey);workspace.append(practice);doc.body.append(hero,workspace);trainingNodes={hero,description,action,journey,workspace,practice};
 }
 const root={document:doc,URL,location:new URL('capacitor://localhost/'+(page==='home'?'index.html':'premium-curriculum.html')+'?lang='+locale)};root.window=root;
 const localize=value=>{const target=new URL(value,root.location.href);target.searchParams.set('lang',locale);return target.href;};
 root.VQLocale={get:()=>locale,withLocale:localize,register(){}};root.VQNative={link:localize};
 for(const name of ['session','readMembership','plugin','controller'])Object.defineProperty(root.VQNative,name,{get(){throw Error('Presentation accessed native '+name);}});
 for(const name of ['localStorage','sessionStorage','VQTrainingAPI','VQPlayer'])Object.defineProperty(root,name,{get(){throw Error('Presentation accessed '+name);}});
 for(const name of ['fetch','scrollTo','setTimeout','requestAnimationFrame'])root[name]=()=>{throw Error('Presentation called '+name);};
 root.MutationObserver=class{constructor(fn){this.fn=fn;}observe(target,options){assert.deepEqual(Object.keys(options),['childList']);assert.equal(options.childList,true);observers.push({target,fn:this.fn});}};
 const context=vm.createContext(root);vm.runInContext(fs.readFileSync(path.join(__dirname,'../i18n-new-locales.js'),'utf8'),context);vm.runInContext(copy,context);mutations.clear();vm.runInContext(source,context);
 function flush(){let budget=10;while(mutations.size&&budget--){const changed=new Set(mutations);mutations.clear();for(const observer of observers)if(changed.has(observer.target))observer.fn();}assert.equal(mutations.size,0,'Mounting must settle without an observer loop');}
 function readyDocument(){doc.readyState='complete';doc.documentElement.dataset.localeReady='true';const calls=listeners.get('DOMContentLoaded')||[];listeners.set('DOMContentLoaded',calls.filter(value=>!value.once));for(const {fn} of calls)fn();flush();}
 return {root,doc,app,original,trainingNodes,home,create,context,flush,readyDocument,observers,
  nodes:()=>descendants(doc.body),card:()=>doc.getElementById('ios-skill-discovery'),sequence:()=>doc.getElementById('ios-learning-sequence')};
}

test('all complete authored locales have complete discovery and membership-language copy',()=>{
 const catalog=require('../mobile/native/ios/discovery-copy.js'),locales=['en','zh-CN','es','pt-BR','ja','de','fr',...require('../i18n-new-locales.js').ready];
 assert.deepEqual(Object.keys(catalog).sort(),[...locales].sort());
 const keys=Object.keys(catalog.en).sort();
 for(const locale of locales){assert.deepEqual(Object.keys(catalog[locale]).sort(),keys);for(const value of Object.values(catalog[locale]))assert.equal(typeof value==='string'&&value.trim().length>0,true);}
 assert.equal(Object.isFrozen(catalog),true);
});

test('the home bridge preserves all existing controls and opens the public method with the chosen locale',()=>{
 for(const locale of ['en','zh-CN','es','pt-BR','ja','de','fr',...require('../i18n-new-locales.js').ready]){
  const f=fixture({locale});f.flush();const card=f.card();assert(card);
  assert.equal(f.app.children[0],f.original.hero);assert.equal(f.app.children[1],card);assert.equal(f.app.children[2],f.original.games);
  assert.equal(f.doc.getElementById('hero-title'),f.original.title);assert.equal(f.original.hero.children[1],f.original.art);
  assert.deepEqual(f.original.games.children,f.original.tiles);f.original.tiles.forEach((tile,i)=>assert.equal(tile.onclick(),i));
  const links=descendants(card).filter(node=>node.tagName==='A');assert.equal(links.length,2);
  const method=new URL(links[0].href),all=new URL(links[1].href);
  assert.equal(method.protocol,'capacitor:');assert.equal(method.hostname,'localhost');assert.equal(method.pathname,'/premium-curriculum.html');
  assert.equal(method.searchParams.get('track'),'logic');assert.equal(method.searchParams.get('unit'),'logic-ordering');assert.equal(method.searchParams.get('lang'),locale);
  assert.equal(all.pathname,'/premium-curriculum.html');assert.equal(all.hash,'#paths');assert.equal(all.searchParams.get('lang'),locale);
  const catalog=f.root.VQIOSDiscoveryCopy[locale];assert.equal(f.doc.getElementById('ios-discovery-title').textContent,catalog.headline);assert.equal(links[0].textContent,catalog.tryMethod);
  assert.equal(descendants(card).some(node=>node.attributes.role==='progressbar'||node.attributes['aria-valuenow']),false);
 }
});

test('home re-rendering and a game transition add exactly one bridge only after shared compaction',()=>{
 const f=fixture({compact:false});f.flush();assert.equal(f.card(),null);assert.equal(f.observers.length,1);
 f.original.hero.dataset.nativeCompact='true';f.doc.changed(f.app);f.flush();assert(f.card());
 f.doc.changed(f.app);f.flush();assert.equal(f.nodes().filter(node=>node.id==='ios-skill-discovery').length,1);
 f.app.replaceChildren(f.create('section','','game-panel'));f.flush();assert.equal(f.card(),null);
 const next=f.home(true);f.app.replaceChildren(next.hero,next.games);f.flush();
 assert.equal(f.nodes().filter(node=>node.id==='ios-skill-discovery').length,1);assert.equal(f.app.children[1],f.card());assert.equal(f.app.children[0],next.hero);
});

test('curriculum explains four stages without replacing the description, lesson controls or workspace',()=>{
 for(const locale of ['en','zh-CN','es','pt-BR','ja','de','fr',...require('../i18n-new-locales.js').ready]){
  const f=fixture({page:'premium',locale});f.flush();const sequence=f.sequence();assert(sequence);assert.equal(f.card(),null);assert.equal(f.observers.length,0);
  assert.equal(descendants(sequence).find(node=>node.tagName==='OL').getAttribute('role'),'list');
  const steps=descendants(sequence).filter(node=>node.tagName==='LI');assert.equal(steps.length,4);
  const expected=['example','guided','solo','review'].map(key=>f.root.VQIOSDiscoveryCopy[locale][key+'Title']);
  assert.deepEqual(steps.map(step=>descendants(step).find(node=>node.tagName==='H3').textContent),expected);
  assert.equal(sequence.children.at(-1).textContent,f.root.VQIOSDiscoveryCopy[locale].languageNote);
  const n=f.trainingNodes;assert.deepEqual(n.hero.children.slice(0,3),[n.description,n.action,n.journey]);assert.equal(n.description.textContent,'ORIGINAL DESCRIPTION');assert.equal(n.action.onclick(),true);
  assert.equal(f.doc.getElementById('training-workspace'),n.workspace);assert.equal(n.workspace.children[0],n.practice);assert.equal(n.practice.onclick(),true);
  vm.runInContext(source,f.context);f.flush();assert.equal(f.nodes().filter(node=>node.id==='ios-learning-sequence').length,1);
 }
});

test('loading waits for the existing locale lifecycle and unrelated pages are untouched',()=>{
 const loading=fixture({ready:false});assert.equal(loading.card(),null);loading.readyDocument();assert(loading.card());loading.readyDocument();assert.equal(loading.nodes().filter(node=>node.id==='ios-skill-discovery').length,1);
 for(const options of [{native:false},{page:'account'},{page:'premium',training:false}]){const f=fixture(options);f.flush();assert.equal(f.card(),null);assert.equal(f.sequence(),null);assert.equal(f.observers.length,0);}
});
