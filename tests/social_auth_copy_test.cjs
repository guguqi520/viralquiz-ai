/* Public synthetic copy/presentation fixtures. No OAuth, accounts or live providers. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const copy=require('../social-auth-copy.js');
const copySource=fs.readFileSync(path.join(__dirname,'../social-auth-copy.js'),'utf8');
const localeSource=fs.readFileSync(path.join(__dirname,'../i18n-new-locales.js'),'utf8');
const uiSource=fs.readFileSync(path.join(__dirname,'../social-auth-ui.js'),'utf8');
const locales=['en','zh-CN','es','pt-BR','ja','de','fr','zh-TW','id','ko'];
const keys=['methodsTitle','securityTitle','signIn','link','linked','unavailable','cancel','workingSignIn','workingLink',
 'cancelled','signInFailed','linkFailed','existingAccountWarning','linkWarning','accountChanged','linkedElsewhere'];
const brands={google:'Google',facebook:'Facebook',apple:'Apple'};
const base={ready:true,platform:'web',providers:{google:true,facebook:true,apple:true},signedIn:false,linkedProviders:[],pending:null,notice:null,busy:false};
class Element{
 constructor(tag,document){this.tagName=tag.toUpperCase();this.ownerDocument=document;this.children=[];this.parentNode=null;this.attributes={};this.handlers=new Map();this.hidden=false;this.disabled=false;this.open=false;this.className='';this._text='';}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}
 set textContent(value){this.replaceChildren();this._text=String(value);}
 append(...children){for(const child of children){if(child.parentNode){const old=child.parentNode;old.children=old.children.filter(value=>value!==child);}child.parentNode=this;this.children.push(child);}}
 replaceChildren(...children){for(const child of this.children)child.parentNode=null;this.children=[];this._text='';this.append(...children);}
 setAttribute(name,value){this.attributes[name]=String(value);}
 getAttribute(name){return this.attributes[name]??null;}
 addEventListener(type,handler){const set=this.handlers.get(type)||new Set();set.add(handler);this.handlers.set(type,set);}
 removeEventListener(type,handler){this.handlers.get(type)?.delete(handler);}
 click(){if(!this.disabled)for(const handler of this.handlers.get('click')||[])handler({target:this});}
}
const walk=node=>[node,...node.children.flatMap(walk)];
const actions=(host,action)=>walk(host).filter(node=>node.getAttribute('data-social-action')===action);
const provider=(host,action,name)=>actions(host,action).find(node=>node.getAttribute('data-social-provider')===name);
const status=host=>walk(host).find(node=>node.getAttribute('role')==='status');
const cancel=host=>walk(host).find(node=>node.className==='social-auth-cancel');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({locale='en',native=false,controller:overrides={}}={}){
 const document={createElement:tag=>new Element(tag,document)};
 const signInHost=document.createElement('div'),accountHost=document.createElement('div');
 const calls=[],registrations=[],io=[];
 const context={document,location:{protocol:'https:'},
  VQLocale:{get:()=>locale,register:(namespace,catalog)=>registrations.push({namespace,catalog})},
  Capacitor:{isNativePlatform:()=>native,getPlatform:()=>native?'android':'web'},
  fetch(){io.push('fetch');throw Error('Unexpected network call');}};
 for(const key of ['localStorage','sessionStorage'])Object.defineProperty(context,key,{get(){io.push(key);throw Error('Unexpected credential/storage read');}});
 context.window=context;vm.createContext(context);vm.runInContext(localeSource,context);vm.runInContext(copySource,context);vm.runInContext(uiSource,context);
 const controller={beginSignIn:name=>calls.push(['signin',name]),beginLink:name=>calls.push(['link',name]),cancel:()=>calls.push(['cancel']),...overrides};
 const ui=context.VQSocialAuthUI.mount({signInHost,accountHost,controller});
 return {context,signInHost,accountHost,controller,ui,calls,registrations,io};
}
let passed=0;
async function check(name,fn){await fn();passed++;console.log('PASS: '+name);}
(async()=>{
 await check('all ten catalogs have complete plain-text keys and matching interpolation fields',()=>{
  assert.deepEqual(Object.keys(copy).sort(),[...locales].sort());
  for(const locale of locales){
   assert.deepEqual(Object.keys(copy[locale]).sort(),[...keys].sort(),locale);
   for(const key of keys){
    assert.equal(typeof copy[locale][key],'string');assert(copy[locale][key].trim(),locale+'.'+key);
    assert(!/<\/?[A-Za-z][^>]*>/.test(copy[locale][key]),'Copy is text, not markup');
    assert.deepEqual(copy[locale][key].match(/\{[^}]+\}/g)||[],copy.en[key].match(/\{[^}]+\}/g)||[],locale+'.'+key);
    assert(!/Google Play|App Store/.test(copy[locale][key]),'Sign-in copy must not describe store login');
   }
   assert(Object.isFrozen(copy[locale]),locale+' catalog must stay immutable');
  }
 });
 await check('all ten languages render real sign-in labels with explicit button types',()=>{
  for(const locale of locales){
   const f=fixture({locale});f.ui.update(base);
   assert.equal(f.registrations.length,1);assert.equal(f.registrations[0].namespace,'socialAuth');
   assert.equal(f.signInHost.hidden,false);assert.equal(f.accountHost.hidden,true);
   assert.equal(actions(f.signInHost,'signin').length,3);
   for(const [name,brand] of Object.entries(brands)){
    const button=provider(f.signInHost,'signin',name);
    assert.equal(button.type,'button','Provider buttons must not submit the email/age form');
    assert.equal(button.textContent,copy[locale].signIn.replace('{provider}',brand));
   }
   assert(f.signInHost.textContent.includes(copy[locale].existingAccountWarning));
   assert(!f.signInHost.textContent.includes('{provider}'));assert.deepEqual(f.io,[]);f.ui.destroy();
  }
 });
 await check('disabled or unreadable capabilities leave no social block or provider actions',()=>{
  const f=fixture();assert.equal(f.signInHost.hidden,true);assert.equal(f.accountHost.hidden,true);
  for(const view of [{...base,ready:false},{...base,providers:{google:false,facebook:false,apple:false}},
   {...base,providers:{google:'true',facebook:1,apple:null}},{...base,platform:undefined}]){
   f.ui.update(view);assert.equal(f.signInHost.hidden,true);assert.equal(f.accountHost.hidden,true);
   assert.equal(f.signInHost.children.length,0);assert.equal(f.accountHost.children.length,0);
  }
  f.ui.update({...base,providers:{google:true,facebook:false,apple:true}});
  assert.deepEqual(actions(f.signInHost,'signin').map(node=>node.getAttribute('data-social-provider')),['google','apple']);
  const stale=provider(f.signInHost,'signin','google');f.ui.update({...base,providers:{}});stale.click();
  assert.deepEqual(f.calls,[]);assert.deepEqual(f.io,[]);
 });
 await check('native view and native runtime both remain hidden before a dedicated bridge exists',()=>{
  for(const platform of ['android','ios']){
   const f=fixture();f.ui.update({...base,platform});assert.equal(f.signInHost.hidden,true);assert.equal(f.accountHost.hidden,true);
  }
  const f=fixture({native:true});f.ui.update(base);assert.equal(f.signInHost.hidden,true);
  f.ui.update({...base,signedIn:true,linkedProviders:['google']});assert.equal(f.accountHost.hidden,true);assert.deepEqual(f.calls,[]);
 });
 await check('linking and signing in are distinct; linked state and expansion clear at logout',async()=>{
  const f=fixture();f.ui.update(base);provider(f.signInHost,'signin','google').click();await settle();
  assert.deepEqual(f.calls,[['signin','google']]);assert.equal(f.signInHost.hidden,false,'Only the controller may change account state');
  const linked={...base,signedIn:true,linkedProviders:['google']};f.ui.update(linked);
  assert.equal(f.signInHost.hidden,true);assert.equal(f.signInHost.children.length,0);assert.equal(f.accountHost.hidden,false);
  assert.equal(provider(f.accountHost,'link','google'),undefined);
  const row=walk(f.accountHost).find(node=>node.getAttribute('data-social-row')==='google');assert(row.textContent.includes(copy.en.linked));
  const details=f.accountHost.children[0];details.open=true;f.ui.update(linked);assert.equal(details.open,true);
  const apple=provider(f.accountHost,'link','apple');apple.click();await settle();assert.deepEqual(f.calls.at(-1),['link','apple']);
  f.ui.update({...base,linkedProviders:['google'],pending:{action:'link',provider:'apple'},notice:{key:'linkedElsewhere'}});
  assert.equal(f.accountHost.hidden,true);assert.equal(f.accountHost.children.length,0);assert.equal(details.open,false);
  assert.equal(status(f.signInHost).textContent,'','Stale link progress cannot survive sign-out');
  const count=f.calls.length;apple.click();assert.equal(f.calls.length,count);
 });
 await check('email/password/restore busy state blocks social actions without fake working text or Cancel',()=>{
  const f=fixture();f.ui.update({...base,busy:true});
  assert(actions(f.signInHost,'signin').every(button=>button.disabled));
  assert.equal(cancel(f.signInHost).hidden,true);assert.equal(status(f.signInHost).textContent,'');
  provider(f.signInHost,'signin','google').click();assert.deepEqual(f.calls,[]);
  assert.equal(f.signInHost.children[0].getAttribute('aria-busy'),'true');
 });
 await check('a pending social operation disables every provider and exposes only its cancellation action',async()=>{
  let f;f=fixture({controller:{cancel(){f.calls.push(['cancel']);f.ui.update({...base,notice:{key:'cancelled'}});return Promise.resolve();}}});
  f.ui.update({...base,pending:{action:'signin',provider:'google'}});
  assert(actions(f.signInHost,'signin').every(button=>button.disabled));
  assert.equal(status(f.signInHost).textContent,copy.en.workingSignIn.replace('{provider}','Google'));
  assert.equal(status(f.signInHost).getAttribute('aria-live'),'polite');assert.equal(cancel(f.signInHost).hidden,false);
  cancel(f.signInHost).click();await settle();
  assert.deepEqual(f.calls,[['cancel']]);assert.equal(status(f.signInHost).textContent,copy.en.cancelled);
  assert(actions(f.signInHost,'signin').every(button=>!button.disabled));assert.equal(cancel(f.signInHost).hidden,true);
 });
 await check('local dispatch blocks duplicate clicks until the async controller settles',async()=>{
  let release;const wait=new Promise(resolve=>{release=resolve;});
  const f=fixture({controller:{beginSignIn(name){f.calls.push(['signin',name]);return wait;}}});f.ui.update(base);
  provider(f.signInHost,'signin','google').click();provider(f.signInHost,'signin','apple').click();
  assert.deepEqual(f.calls,[['signin','google']]);assert(actions(f.signInHost,'signin').every(button=>button.disabled));
  f.ui.update({...base,pending:{action:'signin',provider:'google'}});release();await settle();
  assert(actions(f.signInHost,'signin').every(button=>button.disabled),'Controller pending state remains authoritative after its action resolves');
  f.ui.update(base);assert(actions(f.signInHost,'signin').every(button=>!button.disabled));
 });
 await check('controller promise rejection is handled and only allowlisted fixed notices are displayed',async()=>{
  const unhandled=[];const onUnhandled=error=>unhandled.push(error);process.on('unhandledRejection',onUnhandled);
  try{
   let f;f=fixture({controller:{beginSignIn(){f.ui.update({...base,notice:{key:'signInFailed',vars:{provider:'<img src=x onerror=bad>'}}});return Promise.reject(Error('SYNTHETIC_SERVER_DETAIL'));}}});
   f.ui.update(base);provider(f.signInHost,'signin','google').click();await settle();await settle();
   assert.equal(status(f.signInHost).textContent,copy.en.signInFailed);assert.deepEqual(unhandled,[]);
   assert(!f.signInHost.textContent.includes('SYNTHETIC_SERVER_DETAIL'));assert(!f.signInHost.textContent.includes('<img'));
   f.ui.update({...base,notice:{key:'<img src=x onerror=bad>'}});assert.equal(status(f.signInHost).textContent,'');
   assert(walk(f.signInHost).every(node=>node.tagName!=='IMG'));assert.deepEqual(f.io,[]);
  }finally{process.removeListener('unhandledRejection',onUnhandled);}
 });
 await check('destroy removes actions and the UI requires an explicit controller',()=>{
  const f=fixture();f.ui.update(base);const old=provider(f.signInHost,'signin','google');f.ui.destroy();old.click();f.ui.update(base);
  assert.deepEqual(f.calls,[]);assert.equal(f.signInHost.hidden,true);assert.equal(f.accountHost.hidden,true);
  assert.equal(f.signInHost.children.length,0);assert.equal(f.accountHost.children.length,0);
  assert.throws(()=>f.context.VQSocialAuthUI.mount({signInHost:f.signInHost,accountHost:f.accountHost}),/social_auth_controller_required/);
 });
 console.log(`social auth copy and controlled DOM fixtures: ${passed} checks PASS; no browser/provider authentication claimed.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
