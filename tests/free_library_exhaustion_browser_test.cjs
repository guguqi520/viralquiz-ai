/* Actual free-library HTML, player, history and selectors in Chromium.
 * Every request is fulfilled from local assets or synthetic fixtures. Nothing
 * reaches a live service; no real account, feedback, payment or content write.
 * Run --check-fixtures for offline fixture checks without launching Chromium. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),origin='https://free-library.invalid';
const output=path.resolve(process.env.VQ_FREE_LIBRARY_TEST_OUTPUT||'/tmp/vq-free-library-exhaustion');
const copy=require('../free-exhaustion-copy.js');
const SESSION='viralquiz_auth_tab_session';
const accounts={
 A:{id:'11111111-1111-4111-8111-111111111111',token:'synthetic.account_a.signature',refresh:'synthetic-refresh-a'},
 B:{id:'22222222-2222-4222-8222-222222222222',token:'synthetic.account_b.signature',refresh:'synthetic-refresh-b'}
};
const report={scope:'actual_free_library_with_intercepted_synthetic_services',production_requests:0,scenarios:[],unexpected_requests:[],route_errors:[]};
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const save=(name,value)=>fs.writeFileSync(path.join(output,name),JSON.stringify(value,null,2)+'\n');
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r;});return{promise,resolve};}
function held(){return{arrived:deferred(),release:deferred(),fulfilled:deferred()};}
async function bounded(promise,label){
 let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Timed out: '+label)),12000);})]);}
 finally{clearTimeout(timer);}
}
function question(key,{grid=false}={}){
 const prompt=grid?'Synthetic grid '+key+': read both rows.\n1 0 1\n0 1 0':'Synthetic check '+key+': choose the exact word '+key+'.';
 const zh=grid?'合成网格 '+key+'：请读完两行。\n1 0 1\n0 1 0':'合成检查 '+key+'：选择完全相同的单词 '+key+'。';
 const options=grid?['1 0 1\n0 1 0','1 1 1\n0 0 0','0 1 0\n1 0 1','0 0 0\n1 1 1']:[key,'WRONG-ONE','WRONG-TWO','WRONG-THREE'];
 return[prompt,zh,options,0];
}
function publishedRow(category,q){
 // Use the production public identity shape. The same source under different
 // category aliases has the same 20-hex suffix, not a made-up new identity.
 const suffix=digest(Buffer.from(JSON.stringify([q[0].toLowerCase().trim(),q[2],q[3]]))).slice(0,20);
 return{id:category+'-'+suffix,free_only:true,question:q,explanation:{en:'Read one row at a time.\nThis is synthetic test content.', 'zh-CN':'逐行阅读。\n这是合成测试内容。'}};
}
function catalog(groups){
 const files=new Map(),byPrompt=new Map(),categories={};let count=0;
 for(const [category,questions]of Object.entries(groups)){
  assert(questions.length>=5,'A category fixture must meet the real manifest minimum');
  const rows=questions.map(q=>publishedRow(category,q)),name=category+'-0001.json';
  const bytes=Buffer.from(JSON.stringify({schema_version:1,audience:'free',category,rows}));
  files.set('/free-catalog/'+name,{contentType:'application/json',body:bytes});
  categories[category]={question_count:rows.length,shards:[{name,count:rows.length,sha256:digest(bytes)}]};count+=rows.length;
  for(const row of rows){
   assert(row.question.length===4&&row.question[0].length<=350&&row.question[1].length<=350);
   const canonical='public:'+row.id.split('-').at(-1),existing=byPrompt.get(row.question[0]);
   if(existing)assert.equal(existing.canonical,canonical);
   else byPrompt.set(row.question[0],{...row,canonical});
  }
 }
 const manifest={schema_version:1,status:'PUBLIC_ONLY_CATALOG_STAGE_NOT_DEPLOYED',audience:'free',contains_premium:false,contains_adult:false,publication_authorized:false,question_count:count,categories};
 files.set('/free-catalog/manifest.json',{contentType:'application/json',body:Buffer.from(JSON.stringify(manifest))});
 for(const spec of Object.values(categories))for(const pointer of spec.shards)assert.equal(digest(files.get('/free-catalog/'+pointer.name).body),pointer.sha256);
 return{files,byPrompt,manifest};
}
const words=['ALPHA','BRAVO','CHARLIE','DELTA','ECHO'];
function overlappingCatalog(){
 const shared=question('SHARED');
 return catalog({logic:[shared,...words.map(w=>question('LOGIC-'+w))],trivia:[shared,...words.map(w=>question('TRIVIA-'+w))]});
}
function simpleCatalog(){return catalog({logic:words.map(w=>question('LOGIC-'+w)),trivia:words.map(w=>question('TRIVIA-'+w))});}
function validateFixtures(){
 const fixture=overlappingCatalog();
 assert.equal(fixture.manifest.question_count,12);assert.equal(fixture.byPrompt.size,11);
 const logic=JSON.parse(fixture.files.get('/free-catalog/logic-0001.json').body),trivia=JSON.parse(fixture.files.get('/free-catalog/trivia-0001.json').body);
 assert.notEqual(logic.rows[0].id,trivia.rows[0].id);
 assert.equal(logic.rows[0].id.slice('logic-'.length),trivia.rows[0].id.slice('trivia-'.length));
 assert.deepEqual(logic.rows[0].question,trivia.rows[0].question);
 assert.equal(simpleCatalog().manifest.question_count,10);
 const grid=catalog({visual:words.map(w=>question(w,{grid:true}))});
 assert([...grid.byPrompt.values()].every(row=>row.question[0].includes('\n')&&row.question[2].every(v=>v.includes('\n'))));
 return fixture;
}
async function createHarness(browser,name,fixture,{locale='en',category=null,size=5,gates=new Map()}={}){
 const context=await browser.newContext({viewport:{width:320,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[],calls=[],shards=new CounterMap();let closing=false;
 page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 await context.addInitScript(({key,account})=>{
  if(!sessionStorage.getItem('vq.synthetic.free.initialized')){
   sessionStorage.setItem(key,JSON.stringify({token:account.token,refresh:account.refresh}));
   sessionStorage.setItem('vq.synthetic.free.initialized','1');
  }
 },{key:SESSION,account:accounts.A});
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  try{
   if(url.origin===origin){
    assert(['GET','HEAD'].includes(request.method()),'Local asset requests are read-only');
    const source=fixture.files.get(url.pathname);
    if(source){
     const gate=gates.get(url.pathname);
     if(url.pathname!=='/free-catalog/manifest.json')shards.increment(url.pathname);
     if(gate){gate.arrived.resolve();await gate.release.promise;}
     await route.fulfill({status:200,headers:{'Cache-Control':'no-store'},...source});
     gate?.fulfilled.resolve();return;
    }
    const relative=url.pathname.slice(1),file=path.resolve(root,relative),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
    if(/^[A-Za-z0-9._/-]+$/.test(relative)&&file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()&&mime[path.extname(file)]){
     await route.fulfill({status:200,contentType:mime[path.extname(file)],headers:{'Cache-Control':'no-store'},body:fs.readFileSync(file)});return;
    }
   }else if(url.origin==='https://trfnodkchvztuomvvtkm.supabase.co'){
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type'};
    if(request.method()==='OPTIONS'){await route.fulfill({status:204,headers});return;}
    const bearer=request.headers().authorization,account=Object.values(accounts).find(a=>bearer==='Bearer '+a.token);
    assert(account,'Only explicitly synthetic accounts may reach the service fixture');
    if(url.pathname==='/auth/v1/user'&&request.method()==='GET'){
     calls.push({path:url.pathname,account:account.id});
     await route.fulfill({status:200,headers,json:{id:account.id,email:'synthetic-'+account.id.slice(0,1)+'@example.invalid',email_confirmed_at:'2026-12-13T00:00:00Z'}});return;
    }
    const body=request.postDataJSON();
    if(url.pathname==='/functions/v1/player-analytics'&&request.method()==='POST'){
     assert.equal(body.action,'event_batch');assert(Array.isArray(body.events));
     for(const event of body.events){
      assert(['start','progress','finish'].includes(event.type));
      for(const forbidden of ['question_id','question_ids','answer','answers','email'])assert.equal(Object.hasOwn(event,forbidden),false);
     }
     calls.push({path:url.pathname,account:account.id,body});
     await route.fulfill({status:200,headers,json:{ok:true}});return;
    }
    if(url.pathname==='/functions/v1/daily-habit'&&request.method()==='POST'){
     assert.equal(body.action,'status','Exhaustion may read supply; it must not enroll, answer or start');
     calls.push({path:url.pathname,account:account.id,body});
     await route.fulfill({status:200,headers,json:{ok:true,account_id:account.id,server_now:'2026-12-13T12:00:00Z',supply:{state:'disabled',enabled:false}}});return;
    }
   }
   report.unexpected_requests.push({scenario:name,method:request.method(),url:url.origin+url.pathname});
   await route.abort();
  }catch(error){
   // Closing a context can cancel an otherwise valid intercepted keepalive.
   // Assertion failures and unexpected requests are never ignored.
   if(!closing||error.code==='ERR_ASSERTION')report.route_errors.push({scenario:name,url:url.origin+url.pathname,error:String(error)});
   await route.abort().catch(()=>{});
  }
 });
 const url=new URL('/free-library.html',origin);url.searchParams.set('lang',locale);url.searchParams.set('size',String(size));if(category)url.searchParams.set('category',category);
 await page.goto(url.href);await page.locator('#category-list [data-category]').first().waitFor({state:'attached'});
 assert.equal(await page.locator('html').getAttribute('lang'),locale);
 return{context,page,name,fixture,locale,errors,calls,shards,gates,async close(){closing=true;for(const gate of gates.values())gate.release.resolve();await context.close();}};
}
class CounterMap extends Map{increment(key){this.set(key,(this.get(key)||0)+1);}}
async function frames(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function history(page,account=accounts.A.id){return page.evaluate(id=>JSON.parse(localStorage.getItem('vqFreeSeenV2:'+id)||'[]'),account);}
async function correctButton(page,row,locale='en'){
 const text=row.question[2][row.question[3]].split('|')[locale==='zh-CN'?1:0]||row.question[2][row.question[3]].split('|')[0];
 const buttons=page.locator('#choices button'),index=await buttons.evaluateAll((nodes,expected)=>nodes.findIndex(n=>n.textContent===expected),text);
 assert(index>=0,'The actual rendered answer text is present');return buttons.nth(index);
}
async function playRound(h,expectedSize){
 const {page}=h,seen=[];
 await page.locator('#quiz').waitFor();
 for(let index=0;index<expectedSize;index++){
  const progress=await page.locator('#progress').textContent();
  assert(progress.startsWith((index+1)+'/'+expectedSize+' · '),'Exact actual round length: '+progress);
  const prompt=await page.locator('#question').textContent(),row=h.fixture.byPrompt.get(prompt);
  assert(row,'Rendered prompt comes from the supplied SHA-verified fixture');seen.push(row.canonical);
  await(await correctButton(page,row,h.locale)).click();
  await page.locator('#next').waitFor();await page.locator('#next').click();
 }
 await page.locator('#result').waitFor();
 assert((await page.locator('#score').textContent()).endsWith(expectedSize+'/'+expectedSize));
 assert.equal(new Set(seen).size,seen.length,'A round never repeats a canonical question');
 return seen;
}
async function assertExhausted(h,{premium=true}={}){
 const {page,locale}=h;await page.locator('#exhausted').waitFor();
 assert.equal(await page.locator('#quiz').isVisible(),false);assert.equal(await page.locator('#result').isVisible(),false);
 assert.equal(await page.locator('#exhausted-title').textContent(),copy[locale].title);
 assert.equal(await page.locator('#exhausted-other').textContent(),copy[locale].other);
 assert.equal(await page.locator('#exhausted-premium').isVisible(),premium);
 assert.equal(await page.locator('#exhausted-premium-note').textContent(),copy[locale][premium?'premiumBody':'languageNote']);
 assert.equal(await page.locator('#exhausted-note').textContent(),copy[locale].body,'A disabled supply does not promise daily publication');
 if(premium){
  const link=new URL(await page.locator('#exhausted-premium').getAttribute('href'),page.url());
  assert.equal(link.pathname,'/plans.html');assert.equal(link.searchParams.get('lang'),locale);
 }
}
async function assertLobby(page){
 await page.locator('#category-list').waitFor();assert.equal(await page.locator('#quiz').isVisible(),false);assert.equal(await page.locator('#result').isVisible(),false);
 assert.equal(await page.locator('#lobby').isVisible(),true);
}
async function captureFailure(h,error){
 const details={scenario:h.name,error:String(error),page_errors:h.errors,url:h.page.url()};
 try{details.dom=await h.page.evaluate(()=>({quizHidden:document.querySelector('#quiz').hidden,resultHidden:document.querySelector('#result').hidden,exhaustedHidden:document.querySelector('#exhausted').hidden,message:document.querySelector('#message').textContent,progress:document.querySelector('#progress').textContent,question:document.querySelector('#question').textContent,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth}));await h.page.screenshot({path:path.join(output,h.name+'-failure.png'),fullPage:true,timeout:5000});}catch(capture){details.capture_error=String(capture);}
 save(h.name+'-failure.json',details);
}
async function scenario(browser,name,fixture,options,work){
 let h;try{
  h=await createHarness(browser,name,fixture,options);await work(h);assert.deepEqual(h.errors,[],name+' browser errors');
  assert.deepEqual(report.route_errors,[],name+' route errors');assert.deepEqual(report.unexpected_requests,[],name+' unexpected network');
  report.scenarios.push({name,status:'PASS',synthetic_service_requests:h.calls.length,shard_requests:Object.fromEntries(h.shards)});
 }catch(error){if(h)await captureFailure(h,error);throw error;}
 finally{if(h)await h.close();}
}
async function finitePool(browser){
 await scenario(browser,'six_then_one_then_exhausted',overlappingCatalog(),{category:'logic'},async h=>{
  const first=await playRound(h,5);assert.equal((await history(h.page)).length,5);
  await h.page.locator('#more').click();const last=await playRound(h,1);
  assert.equal(new Set([...first,...last]).size,6);assert.equal((await history(h.page)).length,6);
  await h.page.locator('#more').click();await assertExhausted(h);
  await h.page.screenshot({path:path.join(output,'exhausted-en-320.png'),fullPage:true});
  // Reload through the user's actual control: persistent history must prevent a loop.
  await Promise.all([h.page.waitForNavigation(),h.page.locator('#exhausted-check').click()]);
  await assertExhausted(h);assert.equal((await history(h.page)).length,6);
  await h.page.locator('#exhausted-other').click();await assertLobby(h.page);
  await h.page.locator('[data-category="mixed"]').click();
  const rest=await playRound(h,5);assert(rest.every(id=>![...first,...last].includes(id)),'Mixed skips the six source identities already played singly');
  assert.equal((await history(h.page)).length,11);
  await h.page.locator('#more').click();await assertExhausted(h);
 });
}
async function mixedDedup(browser){
 await scenario(browser,'mixed_canonical_then_single',overlappingCatalog(),{category:'mixed',size:20},async h=>{
  const all=await playRound(h,11);
  assert.equal(new Set(all).size,11,'Twelve category rows contain eleven canonical questions');
  assert.equal(all.filter(id=>id===h.fixture.byPrompt.get(question('SHARED')[0]).canonical).length,1);
  await h.page.locator('#return').click();await assertLobby(h.page);
  for(const category of ['logic','trivia']){
   await h.page.locator('[data-category="'+category+'"]').click();await assertExhausted(h);
   await h.page.locator('#exhausted-other').click();await assertLobby(h.page);
  }
  assert.equal((await history(h.page)).length,11,'Single aliases do not add or recycle completed mixed questions');
 });
}
async function delayedCategory(browser){
 const old=held(),current=held(),gates=new Map([['/free-catalog/logic-0001.json',old],['/free-catalog/trivia-0001.json',current]]);
 await scenario(browser,'late_category_fetch_keeps_new_owner',simpleCatalog(),{gates},async h=>{
  assert.equal(await h.page.evaluate(()=>VQPlayer.ensure()),true);
  const oldResponse=h.page.waitForResponse(response=>response.url()===origin+'/free-catalog/logic-0001.json');
  await h.page.locator('[data-category="logic"]').click();await bounded(old.arrived.promise,'old category request');
  await h.page.locator('[data-category="trivia"]').click();await bounded(current.arrived.promise,'new category request while old request is pending');
  old.release.resolve();await bounded(old.fulfilled.promise,'late old response');await(await oldResponse).finished();await frames(h.page);
  assert.equal(await h.page.locator('#quiz').isVisible(),false,'A stale response cannot display its old category');
  // A queued duplicate action can still target the previous round button.
  // Use the real DOM listener while the new owner's fetch remains pending.
  await h.page.locator('#more').dispatchEvent('click');await frames(h.page);
  current.release.resolve();await bounded(current.fulfilled.promise,'new category response');
  await h.page.locator('#quiz').waitFor();await frames(h.page);
  assert.equal(h.shards.get('/free-catalog/trivia-0001.json'),1,'The stale finally must not release the newer loading owner');
  assert.match(await h.page.locator('#question').textContent(),/TRIVIA-/);
  assert.match(await h.page.locator('#progress').textContent(),/Trivia/);
  assert.equal((await history(h.page)).length,5,'The superseded category reserves no questions');
  const chosen=await playRound(h,5);assert(chosen.every(id=>[...h.fixture.byPrompt.values()].some(r=>r.canonical===id&&r.id.startsWith('trivia-'))));
 });
}
async function accountBoundary(browser,action){
 await scenario(browser,'account_switch_before_'+action,simpleCatalog(),{category:'logic'},async h=>{
  await h.page.locator('#quiz').waitFor();const original=await history(h.page);
  assert.equal(original.length,5);assert.equal(await h.page.evaluate(()=>VQPlayer.identityScope),accounts.A.id);
  if(action==='advance'){
   const row=h.fixture.byPrompt.get(await h.page.locator('#question').textContent());await(await correctButton(h.page,row)).click();await h.page.locator('#next').waitFor();
  }
  await h.page.evaluate(async({key,account})=>{sessionStorage.setItem(key,JSON.stringify({token:account.token,refresh:account.refresh}));if(!await VQPlayer.ensure())throw Error('Synthetic replacement account was not verified');},{key:SESSION,account:accounts.B});
  assert.equal(await h.page.evaluate(()=>VQPlayer.identityScope),accounts.B.id);
  assert.deepEqual(await history(h.page,accounts.B.id),[]);
  if(action==='answer')await h.page.locator('#choices button').first().click();else await h.page.locator('#next').click();
  await assertLobby(h.page);assert.deepEqual(await history(h.page,accounts.B.id),[],'A stale A round cannot reserve history for B');
  assert.deepEqual(await history(h.page),original,'Switching accounts never rewrites A history');
  assert.equal(h.calls.filter(c=>c.path.endsWith('/player-analytics')&&c.account===accounts.B.id).length,0,'The stale round cannot submit B analytics');
  await h.page.locator('[data-category="trivia"]').click();await h.page.locator('#quiz').waitFor();
  assert.equal((await history(h.page,accounts.B.id)).length,5,'A deliberate new B round owns its own reservation');
  const completed=await playRound(h,5);assert.equal(completed.length,5);
  await frames(h.page);
  const bEvents=h.calls.filter(c=>c.path.endsWith('/player-analytics')&&c.account===accounts.B.id).flatMap(c=>c.body.events);
  assert(bEvents.some(e=>e.type==='start'));assert(bEvents.every(e=>e.category==='trivia'),'No old logic answers or completion become B activity');
 });
}
async function gridLayout(browser){
 await scenario(browser,'multiline_grid_at_320',catalog({visual:words.map(w=>question(w,{grid:true}))}),{category:'visual'},async h=>{
  await h.page.locator('#quiz').waitFor();
  const layout=await h.page.evaluate(()=>{
   const describe=node=>{
    const style=getComputedStyle(node),rect=node.getBoundingClientRect(),text=node.firstChild,lines=[];
    let offset=0;for(const part of node.textContent.split('\n')){
     if(part.length){const range=document.createRange();range.setStart(text,offset);range.setEnd(text,offset+1);const box=range.getBoundingClientRect();lines.push({top:box.top,bottom:box.bottom});}
     offset+=part.length+1;
    }
    return{selector:node.id?'#'+node.id:'#choices button',text:node.textContent,whiteSpace:style.whiteSpace,fontFamily:style.fontFamily,lineHeight:parseFloat(style.lineHeight),left:rect.left,right:rect.right,width:rect.width,height:rect.height,scroll:node.scrollWidth,client:node.clientWidth,lines};
   };
   return{viewport:innerWidth,document:document.documentElement.scrollWidth,question:describe(document.getElementById('question')),options:[...document.querySelectorAll('#choices button')].map(describe)};
  });
  // Persist actual computed styles and line geometry even when an assertion fails.
  save('grid-320-layout.json',layout);
  assert(layout.document<=layout.viewport+1,'No horizontal page overflow at 320px');
  for(const item of [layout.question,...layout.options]){
   assert(['pre','pre-wrap','break-spaces'].includes(item.whiteSpace),'Explicit newlines stay visible: '+item.selector+' computed white-space='+item.whiteSpace);
   assert(item.lines.length>=2&&item.lines.every((line,index)=>!index||line.top>=item.lines[index-1].top+item.lineHeight-1),'Grid lines occupy distinct readable rows: '+item.selector);
   assert(item.left>=-1&&item.right<=layout.viewport+1&&item.scroll<=item.client+1,'Grid fits without clipping: '+item.selector);
  }
  assert(layout.options.every(item=>/monospace/i.test(item.fontFamily)),'Grid columns use a monospace font');
  await h.page.locator('#quiz').screenshot({path:path.join(output,'grid-320.png')});
 });
}
async function unavailablePremiumLanguages(browser){
 for(const locale of ['zh-TW','id','ko'])await scenario(browser,'exhausted_member_unavailable_'+locale,simpleCatalog(),{locale},async h=>{
  assert.equal(await h.page.evaluate(()=>VQPlayer.ensure()),true);
  // Seed genuine canonical identities through the real history module. The
  // page still uses its actual bundled translated questions and real empty UI.
  await h.page.evaluate(code=>{const rows=VQLocalQuestions.getRows(code,'logic');if(rows.length<5)throw Error('Missing public locale questions');VQFreeQuestionHistory.reserve(rows,VQPlayer.identityScope);},locale);
  await h.page.locator('[data-category="logic"]').click();await assertExhausted(h,{premium:false});
  await h.page.locator('#exhausted-other').click();await assertLobby(h.page);
  assert.equal(h.shards.size,0,'Extended locales use their bundled translated content');
 });
}
async function main(){
 validateFixtures();fs.mkdirSync(output,{recursive:true});
 report.source_sha256=Object.fromEntries(['free-library.html','free-library-player.js','free-question-history.js','free-round-selection.js','player-client.js'].map(file=>[file,digest(fs.readFileSync(path.join(root,file)))]));
 const {chromium}=require('playwright'),executable=process.env.VQ_BROWSER_EXECUTABLE||process.env.PLAYWRIGHT_CHROMIUM_PATH;
 const browser=await chromium.launch({headless:true,...(executable?{executablePath:executable}:{}),args:['--no-sandbox']});
 try{
  await finitePool(browser);await mixedDedup(browser);await delayedCategory(browser);
  await accountBoundary(browser,'answer');await accountBoundary(browser,'advance');await gridLayout(browser);await unavailablePremiumLanguages(browser);
  assert.deepEqual(report.route_errors,[]);assert.deepEqual(report.unexpected_requests,[]);
  report.status='PASS';save('summary.json',report);
  console.log('PASS: '+report.scenarios.length+' real-browser exhaustion, canonical identity, request-owner, account and multiline-layout scenarios; zero live requests.');
 }finally{await browser.close();}
}
if(process.argv.includes('--check-fixtures')){
 validateFixtures();console.log('PASS: SHA-bound synthetic fixtures, production-shaped canonical aliases, category minimums and multiline options. Browser scenarios were not run.');
}else main().catch(error=>{fs.mkdirSync(output,{recursive:true});report.status='FAIL';report.error=String(error);save('summary.json',report);console.error(error);process.exitCode=1;});
