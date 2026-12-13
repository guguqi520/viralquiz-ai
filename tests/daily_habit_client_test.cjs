'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(){
 const storage=new Map([['viralquiz_auth_tab_session',JSON.stringify({token:'original.fixture.token',refresh:'synthetic-refresh-only'})]]),calls=[];let reply=()=>({ok:true,status:200,json:async()=>({ok:true,account_id:'synthetic-account',server_now:'2026-12-13T05:00:00Z'})});
 const box={AbortController,setTimeout,clearTimeout,sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});return reply(url,options);},addEventListener(){}};box.window=box;vm.createContext(box);vm.runInContext(fs.readFileSync('daily-habit-api.js','utf8'),box);
 return {api:box.VQDailyHabitAPI,storage,calls,reply(fn){reply=fn;}};
}
test('daily state is read from authenticated service without sending client identity or clock',async()=>{const f=fixture();await f.api.request('status',{locale:'zh-TW'});assert.deepEqual(f.calls[0].body,{locale:'zh-TW',action:'status'});assert.equal(f.calls[0].options.cache,'no-store');assert.equal(f.calls[0].options.headers.Authorization,'Bearer original.fixture.token');assert.equal(f.storage.size,1);});
test('an answer 401 is not automatically refreshed or replayed',async()=>{const f=fixture();f.reply(()=>({ok:false,status:401,json:async()=>({ok:false,error:'session_expired'})}));await assert.rejects(f.api.request('answer',{session_id:'synthetic',position:1,selected_index:0,request_id:'same-on-retry'}),/session_expired/);assert.equal(f.calls.length,1);});
test('a read refreshes only the same existing session then uses its new token',async()=>{const f=fixture();let reads=0;f.reply(url=>url.includes('/auth/')?{ok:true,status:200,json:async()=>({access_token:'renewed.fixture.token',refresh_token:'new-synthetic-refresh'})}:++reads===1?{ok:false,status:401,json:async()=>({error:'session_expired'})}:{ok:true,status:200,json:async()=>({ok:true,account_id:'synthetic-account',server_now:'2026-12-13T05:00:00Z'})});await f.api.request('status',{locale:'en'});assert.equal(f.calls.length,3);assert.equal(f.calls[2].options.headers.Authorization,'Bearer renewed.fixture.token');});
test('late success from a previous account is rejected and cannot overwrite new state',async()=>{const f=fixture();let resolve;f.reply(()=>new Promise(r=>resolve=r));const pending=f.api.request('status',{locale:'en'});f.storage.set('viralquiz_auth_tab_session',JSON.stringify({token:'another.fixture.token',refresh:'another-refresh-only'}));resolve({ok:true,status:200,json:async()=>({ok:true,account_id:'old-account',server_now:'2026-12-13T05:00:00Z'})});await assert.rejects(pending,/session_changed/);assert.match(f.storage.get('viralquiz_auth_tab_session'),/another/);});
test('forget fences an in-flight response even when transport ignores abort',async()=>{const f=fixture();let resolve;f.reply(()=>new Promise(r=>resolve=r));const pending=f.api.request('status',{locale:'en'});f.api.forget();resolve({ok:true,status:200,json:async()=>({ok:true,account_id:'old-account',server_now:'2026-12-13T05:00:00Z'})});await assert.rejects(pending,/session_changed/);});
test('public question history never recycles and canonical history crosses category and language',()=>{
 const storage=new Map(),box={localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};box.window=box;vm.createContext(box);vm.runInContext(fs.readFileSync('free-question-history.js','utf8'),box);const h=box.VQFreeQuestionHistory;
 const a={id:'logic-logic-local-es-order-0',canonicalSourceId:'logic-local-order-0'},b={id:'ai-logic-local-ko-order-0',canonicalSourceId:'logic-local-order-0'},c={id:'logic-unique-new'};
 assert.equal(h.unseen([a,b,c],'account-one').length,2);h.reserve([a],'account-one');assert.equal(h.unseen([b,c],'account-one').length,1);h.reserve([c],'account-one');assert.equal(h.unseen([a,b,c],'account-one').length,0);assert.equal(h.unseen([a,b,c],'account-two').length,2);
 assert.equal(h.identity({id:'featured-words-local-zh-TW-anagram-12'}),'words-local-anagram-12');
});
test('daily and exhaustion catalogs are complete for ten locales, including variable placeholders',()=>{const daily=require('../daily-habit-copy'),ex=require('../free-exhaustion-copy');assert.equal(Object.keys(daily).length,10);for(const code of Object.keys(daily)){assert.deepEqual(Object.keys(daily[code]),Object.keys(daily.en));assert.deepEqual(Object.keys(ex[code]),Object.keys(ex.en));for(const key of Object.keys(daily.en))assert.deepEqual([...daily[code][key].matchAll(/\{\w+\}/g)].map(x=>x[0]).sort(),[...daily.en[key].matchAll(/\{\w+\}/g)].map(x=>x[0]).sort());}});

test('quick daily and public shards share the same canonical exclusion',async()=>{
 const storage=new Map(),box={TextEncoder,crypto:require('node:crypto').webcrypto,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};box.window=box;vm.createContext(box);vm.runInContext(fs.readFileSync('free-question-history.js','utf8'),box);const h=box.VQFreeQuestionHistory;
 const q=['A token moves east, then west. Where is it?','代币先向东再向西移动相同距离，现在在哪里？',['Start|原点','East|东边','West|西边','North|北边'],0];
 const fingerprint=require('node:crypto').createHash('sha256').update(JSON.stringify([q[0].toLowerCase().trim(),q[2],q[3]])).digest('hex');const rows=await h.prepareQuestions([q]);
 h.reserve([{id:'logic-'+fingerprint.slice(0,20),question:q}],'account-one');assert.equal(h.unseen(rows,'account-one').length,0);assert.equal(h.unseen(rows,'account-two').length,1);
 h.reserveQuestions([q],'account-two');assert.equal(h.unseen([{id:'ai-'+fingerprint.slice(0,20),question:q}],'account-two').length,0);
});

test('two tabs merge newer persisted history before reserving another round',()=>{
 const storage=new Map(),make=()=>{const box={localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};box.window=box;vm.createContext(box);vm.runInContext(fs.readFileSync('free-question-history.js','utf8'),box);return box.VQFreeQuestionHistory;};
 const a=make(),b=make(),one={id:'logic-first-source'},two={id:'visual-second-source'};
 assert.equal(a.unseen([one,two],'same-account').length,2);assert.equal(b.unseen([one,two],'same-account').length,2);
 a.reserve([one],'same-account');b.reserve([two],'same-account');assert.equal(a.unseen([one,two],'same-account').length,0);assert.equal(b.unseen([one,two],'same-account').length,0);assert.equal(JSON.parse(storage.get('vqFreeSeenV2:same-account')).length,2);
});

test('mixed rounds rotate actual localized question categories as well as shard categories',()=>{
 const select=require('../free-round-selection');const rows=['logic','math','science','patterns','words'].flatMap((category,index)=>Array.from({length:4},(_,i)=>({id:'all-'+index+'-'+i,question:Object.assign(['Question '+index+' variant '+i,'中文',['A','B'],0],{category})})));
 const selected=select.pickMixed(rows,5,()=>0.3);assert.equal(selected.length,5);assert.equal(new Set(selected.map(row=>row.question.category)).size,5);assert.equal(new Set(selected.map(row=>row.id)).size,5);
});
