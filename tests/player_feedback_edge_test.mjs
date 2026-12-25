import test from 'node:test';
import assert from 'node:assert/strict';
import {handleFeedbackRequest,validateFeedbackRequest,containsSensitiveInformation,validScreenshot,TOPICS,LANGUAGES} from '../supabase/functions/player-feedback/handler.ts';
import {executeRpc,verifyUser,handleRequest} from '../supabase/functions/player-feedback/index.ts';

const origin='https://playviralquiz.com', id='10000000-0000-4000-8000-000000000001';
const reference='VQ-1234567890ABCDEF1234', at='2026-12-13T08:01:02.123456+00:00';
const base={action:'submit',request_id:'20000000-0000-4000-8000-000000000001',topic:'wrong_answer',question_id:'gq-private-fixture-question',locale:'en',mode:'premium-training',platform:'web',version:'3.6',message:'Synthetic problem description.'};
const account={id,role:'authenticated',email_confirmed_at:'2026-12-01',is_anonymous:false,app_metadata:{}};
const receipt={ok:true,ticket_reference:reference,received_at:at,duplicate:false};
const meta={ticket_reference:reference,topic:'wrong_answer',question_id:base.question_id,locale:'en',mode:'premium-training',platform:'web',version:'3.6',verified_account:false,status:'open',received_at:at,updated_at:at};
const request=(body,auth,extra={})=>new Request(origin+'/functions/v1/player-feedback',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(auth===undefined?{}:{Authorization:auth}),...extra},body:JSON.stringify(body)});
const never=()=>assert.fail('forbidden dependency call');
const deps={verifyUser:never,executeRpc:async()=>receipt};

test('all ten locales, platforms and bounded opaque question references support described anonymous reports',()=>{
 for(const locale of LANGUAGES)for(const platform of ['web','android','ios']) {
  const parsed=validateFeedbackRequest({...base,locale,platform});
  assert.equal(parsed.action,'submit');assert.equal(parsed.payload.locale,locale);assert.equal(parsed.payload.platform,platform);
  assert.equal(parsed.payload.message,base.message);assert.equal(parsed.payload.reply_email,null);
 }
 for(const question_id of ['puzzle-lab:v1:ordering:seed_1:2','visual-arcade:v1:odd-1','legacy:v1:abcdef0123456789abcdef','legacy:v1:abc4242424242424242def','gq-private-not-existing']) {
  assert.equal(validateFeedbackRequest({...base,question_id}).payload.question_id,question_id);
 }
});
test('only question topics require a question reference; general contact and complaints never require an account',()=>{
 for(const topic of TOPICS){
  const data={...base,topic};delete data.question_id;
  const parsed=validateFeedbackRequest(data);
  if(['wrong_answer','unclear_question','broken_question','translation_issue'].includes(topic))assert.equal(parsed.error,'invalid_request');
  else assert.equal(parsed.action,'submit');
 }
});
test('strict field whitelist rejects answers, identities, payment details and arbitrary metadata',()=>{
 for(const key of ['question_text','question','answer','correct_answer','options','user_id','ip','user_agent','token','card_number','password','status','confirmed','email_sent']) {
  assert.deepEqual(validateFeedbackRequest({...base,[key]:'not accepted'}),{error:'invalid_request'});
 }
 for(const body of [null,[],true,1,{}, {...base,action:'delete'}, {...base,action:'send_email'}])assert.deepEqual(validateFeedbackRequest(body),{error:'invalid_request'});
 for(const key of ['request_id','topic','locale','mode','platform','version'])for(const val of [null,undefined,1,true,[],{}]) {
  assert.deepEqual(validateFeedbackRequest({...base,[key]:val}),{error:'invalid_request'});
 }
 for(const key of ['question_id','message','reply_email'])for(const val of [1,true,[],{}])assert.equal(validateFeedbackRequest({...base,[key]:val}).error,'invalid_request');
});
test('optional values normalize consistently; Unicode message cap and ASCII email/reference bounds are enforced',()=>{
 const parsed=validateFeedbackRequest({...base,request_id:base.request_id.toUpperCase(),message:' Synthetic report \t\n',reply_email:'',question_id:' '+base.question_id+'\t'});
 assert.equal(parsed.payload.message,"Synthetic report");assert.equal(parsed.payload.reply_email,null);assert.equal(parsed.payload.question_id,base.question_id);
 assert.equal(parsed.payload.request_id,base.request_id.toLowerCase());
 assert.equal(validateFeedbackRequest({...base,message:'😀'.repeat(1500)}).action,'submit');
 assert.equal(validateFeedbackRequest({...base,message:'😀'.repeat(1501)}).error,'invalid_request');
 for(const body of [{message:'\u0000'},{message:'\u0001'},{message:'\uD800'},{reply_email:'玩家@example.invalid'}, {reply_email:'Name <user@example.invalid>'}, {reply_email:'x@y'},
  {reply_email:'x'.repeat(244)+'@example.invalid'},{question_id:'x'.repeat(161)},{question_id:'../bad'},{mode:'A'},{mode:'a'.repeat(41)},{version:'a'.repeat(33)},{version:'3.6\n'},{platform:'desktop'},{locale:'EN'}]) {
  assert.equal(validateFeedbackRequest({...base,...body}).error,'invalid_request',JSON.stringify(body));
 }
 assert.equal(validateFeedbackRequest({...base,message:'Line one\nLine two\tTabbed',reply_email:' player@example.invalid '}).payload.reply_email,'player@example.invalid');
});
test('structured secrets and Luhn-valid cards are rejected without banning ordinary password/help complaints',()=>{
 for(const message of ['Bearer abcdefghijklmnop','eyJabcdef.abcdefghi.abcdefghi','sk_live_abcdefgh12345678','sb_secret_abcdefgh12345678','password: a-private-value','CVV=123','密码：示例秘密','4242 4242 4242 4242','4012888888881881','378282246310005']) {
  assert.equal(containsSensitiveInformation(message),true);assert.equal(validateFeedbackRequest({...base,message}).error,'sensitive_information');
 }
 for(const message of ['Forgot password','I cannot receive a verification code','密码重置失败','验证码一直收不到','The password reset page does not load.','Order reference 1234567890123','Reference abc4242424242424242def']) {
  assert.equal(containsSensitiveInformation(message),false);assert.equal(validateFeedbackRequest({...base,message}).action,'submit');
 }
 assert.equal(validateFeedbackRequest({...base,mode:'sk_live_abcdefgh12345678'}).error,'sensitive_information');
});
test('guest reporting skips Auth completely and forwards only normalized whitelisted data',async()=>{
 const calls=[];
 const result=await handleFeedbackRequest(request({...base,reply_email:''}),{verifyUser:never,executeRpc:async(...args)=>{calls.push(args);return {...receipt,message:'never expose',reply_email:'private@example.invalid',user_id:id};}});
 assert.equal(result.status,200);assert.deepEqual(await result.json(),receipt);
 assert.deepEqual(calls,[[null,'submit',validateFeedbackRequest(base).payload]]);
 assert.equal(result.headers.get('cache-control'),'private, no-store');assert.equal(result.headers.get('pragma'),'no-cache');
 assert.equal(result.headers.get('referrer-policy'),'no-referrer');assert.equal(result.headers.get('access-control-allow-origin'),origin);
});
test('optional valid Auth is verified then injected, never accepted from request data',async()=>{
 const calls=[];
 const result=await handleFeedbackRequest(request(base,'Bearer header.payload.signature'),{verifyUser:async token=>{assert.equal(token,'header.payload.signature');return account;},executeRpc:async(...args)=>{calls.push(args);return receipt;}});
 assert.equal(result.status,200);assert.equal(calls[0][0],id);
});
test('present invalid or expired Authorization is not silently converted to guest submission',async()=>{
 for(const auth of ['', 'Bearer publishable_key', 'Basic header.payload.signature', 'Bearer a.b.c','Bearer '+'a'.repeat(8193)]){
  const result=await handleFeedbackRequest(request(base,auth),{verifyUser:never,executeRpc:never});
  assert.equal(result.status,401);assert.equal((await result.json()).error,'invalid_session');
 }
 for(const user of [null,{id}, {...account,is_anonymous:true},{...account,role:'service_role'},{...account,email_confirmed_at:''},{...account,id:'forged'}]){
  const result=await handleFeedbackRequest(request(base,'Bearer header.payload.signature'),{verifyUser:async()=>user,executeRpc:never});
  assert.equal(result.status,401);
 }
});
test('exact web/native origin allowlist, OPTIONS and methods stop before all side effects',async()=>{
 for(const allowed of [origin,'https://guguqi520.github.io','https://localhost','capacitor://localhost']){
  const options=new Request(origin,{method:'OPTIONS',headers:{Origin:allowed}});
  const result=await handleFeedbackRequest(options,{verifyUser:never,executeRpc:never});
  assert.equal(result.status,204);assert.equal(result.headers.get('access-control-allow-origin'),allowed);
  assert.equal((await handleFeedbackRequest(request(base,undefined,{Origin:allowed}),deps)).status,200);
 }
 for(const blocked of ['https://localhost:444','http://localhost','null','https://playviralquiz.com.evil.invalid','capacitor://localhost/','https://localhost/','']){
  const result=await handleFeedbackRequest(request(base,undefined,{Origin:blocked}),{verifyUser:never,executeRpc:never});
  assert.equal(result.status,403);assert.equal(result.headers.get('access-control-allow-origin'),'null');
 }
 assert.equal((await handleFeedbackRequest(new Request(origin,{method:'GET',headers:{Origin:origin}}),deps)).status,405);
});
test('byte-bounded streaming JSON rejects malformed, oversized, mismatched and invalid UTF-8 before Auth/RPC',async()=>{
 const cases=[
  new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'x'.repeat(220001)}),
  request(base,undefined,{'Content-Length':'999999'}),request(base,undefined,{'Content-Length':'invalid'}),
  request(base,undefined,{'Content-Length':'1'}),request(base,undefined,{'Content-Type':'application/json-unsafe'}),
  request(base,undefined,{'Content-Type':'text/plain'}),
  new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{broken'}),
  new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:new Uint8Array([0xc3,0x28])}),
 ];
 for(let i=0;i<cases.length;i++){
  const result=await handleFeedbackRequest(cases[i],{verifyUser:never,executeRpc:never});
  assert.equal(result.status,i<3?413:400);assert.equal((await result.json()).error,'invalid_request');
 }
 const oversized=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(110000));controller.enqueue(new Uint8Array(110001));controller.close();}});
 assert.equal((await handleFeedbackRequest(new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:oversized,duplex:'half'}),{verifyUser:never,executeRpc:never})).status,413);
 assert.equal((await handleFeedbackRequest(request({...base,message:'😀'.repeat(1500)}),deps)).status,200);
});
test('receipts need a real ticket and timestamp; false or incomplete success never reaches the user',async()=>{
 for(const data of [{ok:true},{...receipt,ticket_reference:'predictable'}, {...receipt,received_at:'tomorrow'}, {...receipt,duplicate:'false'}]){
  const result=await handleFeedbackRequest(request(base),{...deps,executeRpc:async()=>data});
  assert.equal(result.status,503);assert.deepEqual(await result.json(),{ok:false,error:'service_unavailable'});
 }
 const repeated=await handleFeedbackRequest(request(base),{...deps,executeRpc:async()=>({...receipt,duplicate:true})});
 assert.equal((await repeated.json()).duplicate,true);
});
test('business errors keep precise status and Retry-After but never expose SQL/request diagnostics',async()=>{
 for(const [error,status] of [['invalid_request',400],['sensitive_information',400],['invalid_session',401],['request_conflict',409],['rate_limited',429],['admin_required',403],['ticket_not_found',404],['status_conflict',409],['internal_error',503]]){
  const result=await handleFeedbackRequest(request(base),{...deps,executeRpc:async()=>({ok:false,error,reply_email:'private@example.invalid',sql:'hidden',retry_after_seconds:37})});
  assert.equal(result.status,status);const data=await result.json();assert.equal(data.error,error==='internal_error'?'service_unavailable':error);
  assert.equal('sql' in data,false);assert.equal('reply_email' in data,false);
  if(status===429){assert.equal(result.headers.get('retry-after'),'37');assert.equal(data.retry_after_seconds,37);}
 }
});
test('provider/network exceptions are generic and never logged',async()=>{
 const original=console.log;console.log=never;
 try {
  let result=await handleFeedbackRequest(request(base,'Bearer header.payload.signature'),{verifyUser:async()=>{throw Error('private auth secret');},executeRpc:never});
  assert.equal(result.status,503);assert.deepEqual(await result.json(),{ok:false,error:'service_unavailable'});
  result=await handleFeedbackRequest(request(base),{...deps,executeRpc:async()=>{throw Error('private SQL message');}});
  assert.equal(result.status,503);assert.deepEqual(await result.json(),{ok:false,error:'service_unavailable'});
 }finally{console.log=original;}
});
test('manager actions require fresh verified server metadata; guests and forged user metadata cannot read',async()=>{
 for(const action of ['admin_list','admin_get','admin_set_status']){
  const body=action==='admin_list'?{action}:{action,ticket_reference:reference,...action==='admin_set_status'?{status:'resolved',expected_updated_at:at}:{}};
  assert.equal((await handleFeedbackRequest(request(body),{verifyUser:never,executeRpc:never})).status,403);
  for(const user of [account,{...account,user_metadata:{premium_editor:true}}, {...account,app_metadata:{premium_editor:'true'}}]){
   assert.equal((await handleFeedbackRequest(request(body,'Bearer header.payload.signature'),{verifyUser:async()=>user,executeRpc:never})).status,403);
  }
 }
});
test('manager list, detail and status output are projected and optimistic timestamps preserve microseconds',async()=>{
 const manager={...account,app_metadata:{premium_editor:true}};
 const list={action:'admin_list',limit:2,offset:1,status:'open',topic:'wrong_answer'};
 let calls=[];
 let result=await handleFeedbackRequest(request(list,'Bearer header.payload.signature'),{verifyUser:async()=>manager,executeRpc:async(...args)=>{calls.push(args);return {ok:true,items:[{...meta,has_message:true,has_reply_email:true,message:'strip',reply_email:'strip@example.invalid',user_id:id}],has_more:true};}});
 assert.equal(result.status,200);let data=await result.json();assert.equal(data.items[0].message,undefined);assert.equal(data.items[0].reply_email,undefined);assert.equal(data.items[0].user_id,undefined);
 assert.deepEqual(calls[0],[id,'admin_list',{limit:2,offset:1,status:'open',topic:'wrong_answer'}]);
 result=await handleFeedbackRequest(request({action:'admin_get',ticket_reference:reference},'Bearer header.payload.signature'),{verifyUser:async()=>manager,executeRpc:async()=>({ok:true,ticket:{...meta,message:'<script>unsafe</script>',reply_email:'x@example.invalid',request_sha256:'strip'}})});
 data=await result.json();assert.equal(data.ticket.message,'<script>unsafe</script>');assert.equal(data.ticket.request_sha256,undefined);assert.equal(data.ticket.reply_email,'x@example.invalid');
 const update={action:'admin_set_status',ticket_reference:reference,status:'resolved',expected_updated_at:at};
 calls=[];
 result=await handleFeedbackRequest(request(update,'Bearer header.payload.signature'),{verifyUser:async()=>manager,executeRpc:async(...args)=>{calls.push(args);return {ok:true,ticket_reference:reference,status:'resolved',updated_at:at,message:'strip'};}});
 assert.equal(result.status,200);assert.equal(calls[0][2].expected_updated_at,at);assert.equal((await result.json()).message,undefined);
});
test('admin filters/status actions have bounded explicit shapes and no arbitrary mutation',()=>{
 assert.deepEqual(validateFeedbackRequest({action:'admin_list'}),{action:'admin_list',payload:{limit:20,offset:0}});
 for(const extra of [{limit:0},{limit:21},{limit:null},{limit:'2'},{limit:1.2},{offset:-1},{offset:10001},{offset:null},{status:'all'},{status:null},{topic:'unknown'},{message:'x'}])assert.equal(validateFeedbackRequest({action:'admin_list',...extra}).error,'invalid_request');
 for(const extra of [{status:'deleted'},{status:null},{expected_updated_at:'tomorrow'},{expected_updated_at:'2026-99-99T00:00:00Z'},{message:'overwrite'},{reply_email:'overwrite@example.invalid'},{ticket_reference:'bad'}])assert.equal(validateFeedbackRequest({action:'admin_set_status',ticket_reference:reference,status:'resolved',expected_updated_at:at,...extra}).error,'invalid_request');
 for(const extra of [{message:'x'},{status:'resolved'},{ticket_reference:'bad'}])assert.equal(validateFeedbackRequest({action:'admin_get',ticket_reference:reference,...extra}).error,'invalid_request');
});
test('malformed manager provider results fail closed instead of leaking unexpected fields',async()=>{
 const manager={...account,app_metadata:{premium_editor:true}};
 for(const [body,data] of [[{action:'admin_list'},{ok:true,items:[{...meta,has_message:'yes',has_reply_email:true}],has_more:false}],
  [{action:'admin_list'},{ok:true,items:Array.from({length:21},()=>({...meta,has_message:false,has_reply_email:false})),has_more:false}],
  [{action:'admin_get',ticket_reference:reference},{ok:true,ticket:{...meta,message:{private:true},reply_email:null}}]]) {
  assert.equal((await handleFeedbackRequest(request(body,'Bearer header.payload.signature'),{verifyUser:async()=>manager,executeRpc:async()=>data})).status,503);
 }
});
test('real transport uses Auth for user JWT and only server credentials for RPC, with no credential/body cache',async()=>{
 const originalFetch=globalThis.fetch, originalDeno=globalThis.Deno;const calls=[];
 globalThis.Deno={env:{get:name=>name==='SUPABASE_SECRET_KEYS'?JSON.stringify({default:'sb_secret_fixture_only_not_a_real_key'}):undefined}};
 globalThis.fetch=async(url,options)=>{calls.push([url,options]);return Response.json(url.endsWith('/auth/v1/user')?{...account,user_metadata:{private:'must omit'}}:receipt);};
 try {
  assert.deepEqual(await verifyUser('header.payload.signature'),account);
  assert.equal(calls[0][0],'https://trfnodkchvztuomvvtkm.supabase.co/auth/v1/user');
  assert.equal(calls[0][1].headers.Authorization,'Bearer header.payload.signature');assert.equal(calls[0][1].cache,'no-store');
  await executeRpc(null,'submit',validateFeedbackRequest(base).payload);
  const [,rpc]=calls[1];assert.equal(calls[1][0],'https://trfnodkchvztuomvvtkm.supabase.co/rest/v1/rpc/vq_player_feedback_gateway_v3');
  assert.equal(rpc.headers.apikey,'sb_secret_fixture_only_not_a_real_key');assert.equal(rpc.headers.Authorization,undefined);
  assert.equal(JSON.parse(rpc.body).p_user_id,null);assert.equal(rpc.cache,'no-store');assert.equal(rpc.redirect,'error');assert.ok(rpc.signal);
  calls.length=0;
  assert.equal((await handleRequest(request(base))).status,200);assert.equal(calls.length,1);assert.match(calls[0][0],/\/rest\/v1\/rpc\//);
  calls.length=0;
  globalThis.Deno={env:{get:name=>name==='SUPABASE_SERVICE_ROLE_KEY'?'eyJfixture.server.signature':undefined}};
  await executeRpc(id,'submit',validateFeedbackRequest(base).payload);
  assert.equal(calls[0][1].headers.Authorization,'Bearer eyJfixture.server.signature');assert.equal(JSON.parse(calls[0][1].body).p_user_id,id);
 }finally{globalThis.fetch=originalFetch;globalThis.Deno=originalDeno;}
});
test('transport refuses malformed Auth, RPC and missing credentials without fake receipt',async()=>{
 const originalFetch=globalThis.fetch, originalDeno=globalThis.Deno;
 globalThis.Deno={env:{get:name=>name==='SUPABASE_SECRET_KEYS'?JSON.stringify({default:'sb_secret_fixture_only'}):undefined}};
 try {
  for(const data of [null,{},[],{...account,is_anonymous:true},{...account,id:'bad'},{...account,email_confirmed_at:null}]){
   globalThis.fetch=async()=>Response.json(data);assert.equal(await verifyUser('header.payload.signature'),null);
  }
  globalThis.fetch=async()=>new Response('',{status:401});assert.equal(await verifyUser('header.payload.signature'),null);
  globalThis.fetch=async()=>new Response('',{status:503});await assert.rejects(()=>verifyUser('header.payload.signature'));
  for(const data of [null,{},[],{ok:'true'}]){globalThis.fetch=async()=>Response.json(data);await assert.rejects(()=>executeRpc(null,'submit',{}));}
  globalThis.fetch=async()=>new Response('',{status:500});await assert.rejects(()=>executeRpc(null,'submit',{}));
  globalThis.fetch=never;globalThis.Deno={env:{get:()=>undefined}};await assert.rejects(()=>executeRpc(null,'submit',{}));
 }finally{globalThis.fetch=originalFetch;globalThis.Deno=originalDeno;}
});

test('private evidence is optional, bounded, question-only and never echoed in anonymous receipts',async()=>{
 const publicBase={...base,mode:"free-library",question_id:"public-fixture-question"};
 const evidence={prompt:'Choose the next number: 2, 5, 8, 11',options:['14','12','16','13'],selected_index:1,revealed_index:0,limit_seconds:45};
 assert.equal(validateFeedbackRequest({...base,question_snapshot:evidence}).error,'invalid_request');
 assert.deepEqual(validateFeedbackRequest({...publicBase,question_snapshot:evidence}).payload.question_snapshot,evidence);
 assert.equal(validateFeedbackRequest({...publicBase,topic:'contact',question_snapshot:evidence}).error,'invalid_request');
 for(const bad of [{...evidence,reply_email:'x@example.invalid'},{...evidence,scope:'account'},{...evidence,prompt:'password: secret'},{...evidence,prompt:'Player x@example.invalid'},{...evidence,options:['x@example.invalid','2']},{...evidence,prompt:'x'.repeat(1001)},{...evidence,options:['x'.repeat(161),'2']},{...evidence,selected_index:4},{...evidence,limit_seconds:301}])assert.equal(validateFeedbackRequest({...publicBase,question_snapshot:bad}).error,'invalid_request');
 assert.equal(validateFeedbackRequest({...publicBase,topic:'contact',question_id:null,question_snapshot:evidence}).error,'invalid_request');
 const result=await handleFeedbackRequest(request({...publicBase,question_snapshot:evidence}),{verifyUser:never,executeRpc:async(_id,_action,payload)=>{assert.deepEqual(payload.question_snapshot,evidence);return {...receipt,question_snapshot:evidence};}});
 assert.deepEqual(await result.json(),receipt);
 const manager={...account,app_metadata:{premium_editor:true}};
 const detail=await handleFeedbackRequest(request({action:'admin_get',ticket_reference:reference},'Bearer header.payload.signature'),{verifyUser:async()=>manager,executeRpc:async()=>({ok:true,ticket:{...meta,mode:publicBase.mode,question_id:publicBase.question_id,message:null,reply_email:null,question_snapshot:evidence}})});
 assert.deepEqual((await detail.json()).ticket.question_snapshot,evidence);
 for(const override of [{mode:"premium-training"},{topic:"complaint"},{question_id:null}]){
  const invalidDetail=await handleFeedbackRequest(request({action:"admin_get",ticket_reference:reference},"Bearer header.payload.signature"),{verifyUser:async()=>manager,executeRpc:async()=>({ok:true,ticket:{...meta,mode:publicBase.mode,question_id:publicBase.question_id,message:null,reply_email:null,question_snapshot:evidence,...override}})});
  assert.equal(invalidDetail.status,503);
  assert(!JSON.stringify(await invalidDetail.json()).includes(evidence.prompt));
 }
 const list=await handleFeedbackRequest(request({action:'admin_list'},'Bearer header.payload.signature'),{verifyUser:async()=>manager,executeRpc:async()=>({ok:true,items:[{...meta,mode:publicBase.mode,question_id:publicBase.question_id,has_message:false,has_reply_email:false,question_snapshot:evidence}],has_more:false})});
 assert.equal((await list.json()).items[0].question_snapshot,undefined);
});


test('empty, invisible-only, reference-only and email-only submissions never reach the database',async()=>{
 for(const topic of TOPICS)for(const message of [undefined,"","  \t\n","\u3000\u00a0","\u200b"]){
  const payload={...base,topic,message,reply_email:"reply@example.invalid"};
  assert.equal(validateFeedbackRequest(payload).error,"missing_evidence");
  const result=await handleFeedbackRequest(request(payload),{verifyUser:never,executeRpc:never});
  assert.equal(result.status,400);assert.equal((await result.json()).error,"missing_evidence");
 }
});
const sampleJpeg="/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCABAAGADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDxmiius8FeCv8AhMPt3/Ew+yfZfL/5Y+Zu3bv9oYxt/WtK9enQpupUdkiIQlOXLHc5OivWP+FK/wDUwf8Akn/9so/4Ur/1MH/kn/8AbK8/+28B/wA/Pwf+Rv8AUq/8v4o8nor1j/hSv/Uwf+Sf/wBso/4Ur/1MH/kn/wDbKP7bwH/Pz8H/AJB9Sr/y/ijyeivWP+FK/wDUwf8Akn/9so/4Ur/1MH/kn/8AbKP7bwH/AD8/B/5B9Sr/AMv4o8nor1j/AIUr/wBTB/5J/wD2yj/hSv8A1MH/AJJ//bKP7bwH/Pz8H/kH1Kv/AC/ijyeivQvE3wv/AOEd8PXWq/2x9o8jZ+6+zbN25wvXecdc9K89rtw2KpYmHPRd1t1/UxqUp03aasFesfBX/mOf9sP/AGpXk9esfBX/AJjn/bD/ANqVxZ3/ALhU+X5o2wX8ePz/ACPWKKKK/Pz3gooooAKKKKACiiigDk/iX/yT7VP+2X/o1K+e6+hPiX/yT7VP+2X/AKNSvnuvteHP91l/if5I8bMP4q9P8wr1j4K/8xz/ALYf+1K8nr1j4K/8xz/th/7Urrzv/cKny/NGWC/jx+f5HrFFFFfn57wUUUUAFFFFABRRRQByfxL/AOSfap/2y/8ARqV8919CfEv/AJJ9qn/bL/0alfPdfa8Of7rL/E/yR42YfxV6f5hXQ+F/GOoeEvtf2CG1k+07N/nqxxt3Yxhh/eNc9RXuVaUKsHCorpnFGTg+aO56F/wuLxD/AM+el/8AfqT/AOLo/wCFxeIf+fPS/wDv1J/8XXntFcf9lYP/AJ9o2+tVv5j0L/hcXiH/AJ89L/79Sf8AxdH/AAuLxD/z56X/AN+pP/i689oo/srB/wDPtB9arfzHoX/C4vEP/Pnpf/fqT/4uj/hcXiH/AJ89L/79Sf8Axdee0Uf2Vg/+faD61W/mPQv+FxeIf+fPS/8Av1J/8XR/wuLxD/z56X/36k/+Lrz2ij+ysH/z7QfWq38x2OufErWdf0efTLu2sEgn27mijcMNrBhjLEdQO1cdRRXVQw9KhHlpRsjKdSU3eTuf/9k=";
test('a real selected JPEG alone satisfies intake; malformed, oversized and executable data do not',async()=>{
 assert.equal(validScreenshot(sampleJpeg),true);
 const payload={...base,topic:"technical_issue",mode:"contact",question_id:null,message:undefined,screenshot_jpeg:sampleJpeg};
 assert.equal(validateFeedbackRequest(payload).payload.screenshot_jpeg,sampleJpeg);
 let writes=0;
 const response=await handleFeedbackRequest(request(payload),{verifyUser:never,executeRpc:async(id,action,data)=>{writes++;assert.equal(data.screenshot_jpeg,sampleJpeg);assert.equal(data.message,null);return {...receipt,screenshot_jpeg:sampleJpeg};}});
 assert.equal(response.status,200);assert.equal((await response.json()).screenshot_jpeg,undefined);assert.equal(writes,1);
 for(const bad of ["",sampleJpeg.slice(0,-4),sampleJpeg+"AAAA","data:image/jpeg;base64,"+sampleJpeg,btoa("<svg onload=alert(1)>"),"A".repeat(192004),btoa("\xff\xd8\xff\xe1\x00\x04AA\xff\xd9")]){
  const r=await handleFeedbackRequest(request({...payload,screenshot_jpeg:bad}),{verifyUser:never,executeRpc:never});assert.ok([400,413].includes(r.status));assert.equal(validateFeedbackRequest({...payload,screenshot_jpeg:bad}).error,"invalid_screenshot");
 }
 const manager={...account,app_metadata:{premium_editor:true}};
 const detail=await handleFeedbackRequest(request({action:"admin_get",ticket_reference:reference},"Bearer header.payload.signature"),{verifyUser:async()=>manager,executeRpc:async()=>({ok:true,ticket:{...meta,topic:"technical_issue",mode:"contact",question_id:null,message:null,reply_email:null,screenshot_jpeg:sampleJpeg}})});
 assert.equal((await detail.json()).ticket.screenshot_jpeg,sampleJpeg);
 const list=await handleFeedbackRequest(request({action:"admin_list"},"Bearer header.payload.signature"),{verifyUser:async()=>manager,executeRpc:async()=>({ok:true,items:[{...meta,has_message:false,has_reply_email:false,screenshot_jpeg:sampleJpeg}],has_more:false})});
 assert.equal((await list.json()).items[0].screenshot_jpeg,undefined);
});


test("optional device diagnostics are constrained and never substitute for evidence",()=>{
 const diagnostics={page:"contact.html",model:"Pixel 7",os:"15"};
 assert.deepEqual(validateFeedbackRequest({...base,diagnostics}).payload.diagnostics,diagnostics);
 assert.equal(validateFeedbackRequest({...base,diagnostics,message:" "}).error,"missing_evidence");
 for(const bad of [{page:"contact.html?token=secret"},{model:"https://example.invalid"},{serial:"12345"},{os:"x".repeat(81)},{}])assert.equal(validateFeedbackRequest({...base,diagnostics:bad}).error,"invalid_request");
});
