/* Real shipped HTML/controller against synthetic API responses only. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),examples=require('../docs/daily-habit-api-examples.json'),extras=require('../i18n-new-locales.js');
const root=path.resolve(__dirname,'..'),output=process.env.VQ_HABIT_TEST_OUTPUT||'/tmp/vq-daily-journey';fs.mkdirSync(output,{recursive:true});
const copy=require('../daily-habit-copy'),exhaustionCopy=require('../free-exhaustion-copy'),clone=v=>JSON.parse(JSON.stringify(v));
const report={scope:'actual_daily_page_synthetic_service',live_requests:0,feedback_requests:0,layouts:[],scenarios:[]};
function status(locale){const s=clone(examples.status_enrolled);s.progress.current=6;s.progress.best=6;s.progress.lifetimeCompletedDays=6;s.progress.achievements.forEach(a=>{a.earned=a.milestone<=6;});s.availability.locale=locale;return s;}
function question(position){return {position,canonical_id:'free-catalog-v1:'+position.toString(16).padStart(64,'0'),prompt:'1 + '+position+' = ?',options:[String(position+1),'0','8','9']};}
async function assertQuestionTools(page,position){
 await page.waitForFunction(ref=>document.querySelector('#question-panel .vq-question-tools')?.dataset.questionReference===ref,question(position).canonical_id);
 assert.equal(await page.locator('#question-panel > .vq-question-tools').count(),1,'Exactly one report entry per rendered question');
 assert.equal(await page.locator('#question-panel .vq-feedback-trigger').isVisible(),true);
 const help=new URL(await page.locator('#question-panel .vq-feedback-help').getAttribute('href'),page.url());
 assert.equal(help.searchParams.get('question_id'),question(position).canonical_id);assert.equal(help.searchParams.get('mode'),'daily-journey');
}
async function main(){const browser=await chromium.launch({headless:true,...(process.env.VQ_BROWSER_EXECUTABLE?{executablePath:process.env.VQ_BROWSER_EXECUTABLE}:{}),args:['--no-sandbox']});try{
 for(const locale of ['en','zh-CN','de','ja',...extras.ready])for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:980}}),page=await context.newPage(),errors=[],calls=[];let done=false,retryLost=true,position=1,reminderEnabled=false,permissionCalls=0,exhausted=false;
  await context.addInitScript(()=>{sessionStorage.setItem('viralquiz_auth_tab_session',JSON.stringify({token:'synthetic.browser.fixture',refresh:'synthetic-fixture-refresh-only'}));});
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',async route=>{const url=new URL(route.request().url());
   if(url.hostname==='trfnodkchvztuomvvtkm.supabase.co'){
    if(url.pathname==='/auth/v1/user'){assert.equal(route.request().method(),'GET');assert.equal(route.request().headers().authorization,'Bearer synthetic.browser.fixture');await route.fulfill({status:200,json:{email:'synthetic@example.test',email_confirmed_at:'2026-12-16T00:00:00Z',is_anonymous:false}});return;}
    if(url.pathname==='/functions/v1/player-feedback'){report.feedback_requests++;await route.abort();return;}
    assert.equal(url.pathname,'/functions/v1/daily-habit');const body=route.request().postDataJSON();calls.push(body);let data;
    if(body.action==='status'){data=status(locale);if(done){data=clone(examples.answer_fifth_completion);data.completed_today=true;data.progress.current=7;data.progress.best=7;data.progress.lifetimeCompletedDays=7;data.progress.achievements.forEach(a=>{a.earned=a.milestone<=7;});}
     if(exhausted){data.completed_today=false;data.session=null;data.availability={...data.availability,locale,ready:false,available_count:0,reason:'pool_exhausted'};data.supply={...data.supply,state:'active',enabled:true};}}
    else if(body.action==='start'||body.action==='resume'){data=clone(examples.start);data.session.locale=locale;data.question=question(position);}
    else if(body.action==='answer'){
     if(retryLost&&body.position===1){retryLost=false;await route.fulfill({status:503,json:{ok:false,error:'service_unavailable'}});return;}
     position=body.position+1;done=body.position===5;data=clone(done?examples.answer_fifth_completion:examples.answer_mid_round);data.session.locale=locale;data.session.answered_count=body.position;data.session.correct_count=body.position;data.answer={session_id:data.session.id,position:body.position,request_id:body.request_id,selected_index:body.selected_index,correct_index:0,is_correct:body.selected_index===0,explanation:'1 + '+body.position+' = '+(body.position+1)};data.next_question=done?null:question(position);
     if(done){data.progress.current=7;data.progress.best=7;data.progress.lifetimeCompletedDays=7;data.progress.achievements.forEach(a=>{a.earned=a.milestone<=7;});data.completion.newlyEarned=['daily_habit_7'];}
    }else throw Error('Unexpected mutation '+body.action);
    await route.fulfill({status:200,json:data});return;
   }
   const relative=url.pathname.slice(1),file=path.join(root,relative);
   // Serve only the same-origin journey and achievement artwork.
   if(url.origin==='https://journey.invalid' && ['art-streak.webp','art-fox-sprint.webp','art-fox-trophy.webp','art-fox-cheer.webp','art-fox-party.webp','holiday-stars.svg'].includes(relative) && route.request().method()==='GET'){
    await route.fulfill({status:200,contentType:relative.endsWith('.svg')?'image/svg+xml':'image/webp',body:fs.readFileSync(file)});return;
   }
   if(url.origin==='https://journey.invalid'&&/^[a-zA-Z0-9._-]+$/.test(relative)&&fs.existsSync(file)&&['.html','.js','.css','.png'].includes(path.extname(file))){await route.fulfill({status:200,contentType:({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)],body:fs.readFileSync(file)});return;}
   report.live_requests++;console.error('Blocked unexpected test request:',url.origin+url.pathname);await route.abort();
  });
  await page.goto('https://journey.invalid/daily-journey.html?lang='+locale);await page.locator('#dashboard').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),locale);assert.equal(await page.locator('#current').innerText(),'6');
  assert.equal(await page.locator('#reminder-controls').isVisible(),false);assert.equal(await page.locator('h1').innerText(),copy[locale].title);
  assert((await page.evaluate(()=>document.documentElement.scrollWidth))<=width,'Dashboard overflow '+locale);
  await page.screenshot({path:path.join(output,'daily-journey-'+locale+'-'+width+'.png'),fullPage:true});report.layouts.push({locale,width});
  if(width===320){
   exhausted=true;await page.locator('#refresh').click();await page.locator('#supply-panel').waitFor();
   await page.waitForFunction(()=>!document.querySelector('#refresh').disabled);
   const dailyLocale=['en','zh-CN'].includes(locale),body=await page.locator('#supply-body').textContent();
   assert.equal(body,dailyLocale?exhaustionCopy[locale].daily:copy[locale].waitingBody,'Active supply copy must describe the actual locale pool: '+locale);
   if(!dailyLocale)assert.notEqual(body,exhaustionCopy[locale].daily,'Localized pools must not promise daily generation');
   assert.equal(await page.locator('#start').isVisible(),false,'An exhausted pool cannot start a round');
   assert(calls.every(call=>call.action==='status'),'The exhaustion check only reads status');
   await page.screenshot({path:path.join(output,'daily-exhausted-active-'+locale+'-320.png'),fullPage:true});
   report.scenarios.push({locale,active_supply_exhausted:true,supply_copy:dailyLocale?'daily':'neutral',no_round_started:true});
  }
  if(width===390){
   await page.locator('#start').click();await assertQuestionTools(page,1);
   const beforeOpen=calls.length;await page.locator('#question-panel .vq-feedback-trigger').click();await page.locator('dialog[open]').waitFor();
   assert.equal(await page.locator('dialog input[name="question_id"]').inputValue(),question(1).canonical_id);
   assert.equal(await page.locator('dialog .vq-feedback-clock-note').isVisible(),false,'Daily five is not a timed game');
   await page.waitForFunction(()=>document.querySelector('dialog input[name="reply_email"]')?.value==='synthetic@example.test');
   await page.locator('dialog textarea').fill('Synthetic question-one feedback draft.');
   await page.setViewportSize({width:320,height:980});
   const dialogLayout=await page.locator('dialog[open]').evaluate(node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,scroll:node.scrollWidth,client:node.clientWidth,document:document.documentElement.scrollWidth};});
   assert(dialogLayout.left>=-1&&dialogLayout.right<=321&&dialogLayout.scroll<=dialogLayout.client+1&&dialogLayout.document<=321,'Feedback dialog fits 320px: '+locale+' '+JSON.stringify(dialogLayout));
   await page.screenshot({path:path.join(output,'daily-question-feedback-'+locale+'-320.png')});
   await page.locator('.vq-feedback-close').click();await page.setViewportSize({width:390,height:980});
   assert.equal(await page.locator('dialog').count(),0);assert.equal(calls.length,beforeOpen,'Opening and closing feedback does not invoke the daily habit mutation API');
   assert.equal(await page.locator('#question').innerText(),question(1).prompt);assert.equal(await page.locator('#explanation').innerText(),'');
   await page.locator('#options button').first().click();await page.locator('#retry').waitFor();await page.locator('#retry').click();await page.locator('#next').waitFor();
   const retries=calls.filter(x=>x.action==='answer');assert.equal(retries.length,2);assert.equal(retries[0].request_id,retries[1].request_id);assert.deepEqual(retries[0],retries[1]);
   await assertQuestionTools(page,1);await page.locator('#question-panel .vq-feedback-trigger').click();await page.locator('dialog[open]').waitFor();
   assert.equal(await page.locator('dialog textarea').inputValue(),'Synthetic question-one feedback draft.');
   const beforeAdvance=calls.length;
   // Exercise the real next handler while the dialog owns an immutable reference.
   await page.evaluate(()=>document.getElementById('next').click());await assertQuestionTools(page,2);
   assert.equal(await page.locator('dialog input[name="question_id"]').inputValue(),question(1).canonical_id,'An open dialog keeps the question it was opened for');
   assert.equal(await page.locator('dialog textarea').inputValue(),'Synthetic question-one feedback draft.');
   await page.locator('.vq-feedback-close').click();assert.equal(calls.length,beforeAdvance,'Advancing an answered question and closing the dialog does not invoke the daily habit mutation API');
   for(let i=2;i<=5;i++){
    if(i>2)await page.locator('#next').click();await assertQuestionTools(page,i);
    const beforeReport=calls.length;await page.locator('#question-panel .vq-feedback-trigger').click();await page.locator('dialog[open]').waitFor();
    assert.equal(await page.locator('dialog input[name="question_id"]').inputValue(),question(i).canonical_id,'Report follows the newly rendered canonical question');
    assert.equal(await page.locator('dialog textarea').inputValue(),'','A new question does not inherit another question draft');
    await page.locator('.vq-feedback-close').click();assert.equal(calls.length,beforeReport,'Report does not answer or submit');
    await page.locator('#options button').first().click();await page.locator('#next').waitFor();await assertQuestionTools(page,i);
   }
   await page.locator('#next').click();assert.equal(await page.locator('#current').innerText(),'7');assert.equal(await page.locator('#start').isVisible(),false);assert.equal(await page.locator('.milestone.earned').count(),2);assert.equal(await page.locator('#new-reward').innerText(),copy[locale].reward);assert.equal(await page.locator('#round-score').innerText(),copy[locale].score.replace('{correct}','5').replace('{total}','5'));
   await page.locator('#refresh').click();await page.waitForFunction(()=>!document.querySelector('#refresh').disabled);assert.equal(await page.locator('#current').innerText(),'7');assert.equal(calls.filter(x=>x.action==='start').length,1);
   assert((await page.evaluate(()=>document.documentElement.scrollWidth))<=width,'Completed overflow '+locale);await page.screenshot({path:path.join(output,'daily-earned-'+locale+'.png'),fullPage:true});report.scenarios.push({locale,stable_retry_id:true,five_answers:true,milestone_7:true,no_second_daily_award:true,per_question_feedback:true,immutable_open_reference:true,feedback_width:320,feedback_submissions:0});
  }
  assert.deepEqual(errors,[],locale+' runtime errors');await context.close();
 }
 assert.equal(report.live_requests,0);assert.equal(report.feedback_requests,0,'No feedback is submitted by opening, closing or advancing questions');fs.writeFileSync(path.join(output,'journey-browser-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}}
main().catch(e=>{console.error(e);process.exitCode=1;});
