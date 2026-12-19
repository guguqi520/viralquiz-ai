import test from 'node:test';
import assert from 'node:assert/strict';
import { handleDailyHabit, validateHabitRequest, verifyHabitUser, executeHabitRpc, LOCALES } from '../supabase/functions/daily-habit/index.ts';

const origin='https://playviralquiz.com';
const id='10000000-0000-4000-8000-000000000001', sid='10000000-0000-4000-8000-000000000002';
const requestId='10000000-0000-4000-8000-000000000003';
const user={id,authSessionId:sid,email_confirmed_at:'2026-01-01'};
const authUser={id,role:'authenticated',email:'fixture@example.invalid',email_confirmed_at:'2026-01-01',is_anonymous:false};
const token=(claims={sub:id,session_id:sid})=>'synthetic.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.signature';
const never=()=>assert.fail('Dependency must not run');
const request=(body,extra={})=>new Request(origin+'/functions/v1/daily-habit',{
 method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token(),'Content-Type':'application/json',...extra},body:JSON.stringify(body)});
const status={action:'status',locale:'en'};
const success={ok:true,account_id:id,enrolled:false,time_zone:null,server_now:'2030-01-01T00:00:00.000Z',today:null};
const deps={verifyUser:async()=>user,executeRpc:async()=>success};

test('only five explicit player actions and ten actual locale labels are accepted',()=>{
 for(const locale of LOCALES)assert.deepEqual(validateHabitRequest({action:'status',locale}),{action:'status',payload:{locale}});
 const allowed=[{action:'enroll',time_zone:'America/Argentina/Buenos_Aires'},
  {action:'start',locale:'ko',request_id:requestId},{action:'resume',session_id:sid},
  {action:'answer',session_id:sid,position:5,selected_index:15,request_id:requestId}];
 for(const body of allowed)assert.equal(validateHabitRequest(body)?.action,body.action);
 for(const value of [null,[],true,'status',{}, {action:'complete'}, {action:'import'}, {action:'award'}, {action:'start',locale:'EN',request_id:requestId}])
  assert.equal(validateHabitRequest(value),null);
});
test('body cannot inject owner, session clock, outcomes, premium fields or an unissued completion',()=>{
 for(const key of ['user_id','account_id','auth_session_id','clock','server_now','completed_at','score','is_correct','answers','reward','tier','time_zone'])
  assert.equal(validateHabitRequest({...status,[key]:'forged'}),null,key);
 const base={action:'answer',session_id:sid,position:1,selected_index:0,request_id:requestId};
 for(const position of [0,6,1.5,'1',null])assert.equal(validateHabitRequest({...base,position}),null);
 for(const selected_index of [-1,16,0.5,'0',null])assert.equal(validateHabitRequest({...base,selected_index}),null);
 for(const request_id of ['',1,{},'not-a-uuid'])assert.equal(validateHabitRequest({...base,request_id}),null);
});
test('origin and HTTP gates reject before Auth or SQL; allowed preflight has no mutation',async()=>{
 for(const allowed of [origin,'https://guguqi520.github.io','https://localhost','capacitor://localhost']){
  const result=await handleDailyHabit(new Request(origin,{method:'OPTIONS',headers:{Origin:allowed}}),{verifyUser:never,executeRpc:never});
  assert.equal(result.status,204);assert.equal(result.headers.get('access-control-allow-origin'),allowed);
 }
 for(const blocked of ['', 'null','http://localhost','https://localhost:1234',origin+'.evil.invalid']){
  const result=await handleDailyHabit(request(status,{Origin:blocked}),{verifyUser:never,executeRpc:never});
  assert.equal(result.status,403);assert.equal(result.headers.get('access-control-allow-origin'),'null');
 }
 assert.equal((await handleDailyHabit(new Request(origin,{method:'GET',headers:{Origin:origin}}),{verifyUser:never,executeRpc:never})).status,405);
});
test('anonymous, publishable, malformed or oversized Bearer tokens cannot reach SQL',async()=>{
 for(const auth of ['', 'Bearer publishable', 'Basic '+token(), 'Bearer a.b.c', 'Bearer '+'x'.repeat(8193)]){
  const response=await handleDailyHabit(request(status,{Authorization:auth}),{verifyUser:never,executeRpc:never});
  assert.equal(response.status,401);assert.equal((await response.json()).error,'login_required');
 }
 for(const invalid of [null,{...user,id:'forged'},{...user,authSessionId:''},{...user,email_confirmed_at:''}]){
  const response=await handleDailyHabit(request(status),{verifyUser:async()=>invalid,executeRpc:never});
  assert.equal(response.status,401);
 }
});
test('bounded streaming bodies and content type reject before authority lookup',async()=>{
 for(const [body,headers,wanted] of [
  [JSON.stringify(status),'text/plain',400],['{invalid','application/json',400],
  [JSON.stringify({...status,padding:'x'.repeat(2100)}),'application/json',413]]){
  const response=await handleDailyHabit(new Request(origin,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token(),'Content-Type':headers},body}),{verifyUser:never,executeRpc:never});
  assert.equal(response.status,wanted);
 }
 const response=await handleDailyHabit(request(status,{'Content-Length':'999999'}),{verifyUser:never,executeRpc:never});
 assert.equal(response.status,413);
});
test('fresh Auth identity and signed session claim are checked together; claims alone never authorize',async()=>{
 let calls=0;
 const good=async(url,options)=>{calls++;assert.equal(url,'https://trfnodkchvztuomvvtkm.supabase.co/auth/v1/user');
  assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer '+token());
  return Response.json(authUser);};
 assert.deepEqual(await verifyHabitUser(token(),good),user);assert.equal(calls,1);
 for(const claims of [{sub:sid,session_id:sid},{sub:id},{sub:id,session_id:'forged'}])
  assert.equal(await verifyHabitUser(token(claims),async()=>Response.json(authUser)),null);
 for(const body of [{...authUser,is_anonymous:true},{...authUser,email_confirmed_at:null},{...authUser,email:''},{id}])
  assert.equal(await verifyHabitUser(token(),async()=>Response.json(body)),null);
 for(const code of [401,403])assert.equal(await verifyHabitUser(token(),async()=>new Response('',{status:code})),null);
 await assert.rejects(verifyHabitUser(token(),async()=>new Response('',{status:503})),/auth_unavailable/);
});
test('SQL receives verified subject/session and only a normalized whitelisted action payload',async()=>{
 let call;
 const response=await handleDailyHabit(request({action:'start',locale:'ja',request_id:requestId}),{
  verifyUser:async input=>{assert.equal(input,token());return user;},
  executeRpc:async(...args)=>{call=args;return success;}});
 assert.equal(response.status,200);assert.deepEqual(call,[user,'start',{locale:'ja',request_id:requestId},{platform:'web'}]);
 assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(response.headers.get('referrer-policy'),'no-referrer');
});
test('real RPC adapter binds fresh user and Auth session without forwarding the player token',async()=>{
 const output=await executeHabitRpc(user,'answer',{session_id:sid,position:1,selected_index:0,request_id:requestId},{
  serverKey:'synthetic-server-key-not-a-credential',
  fetcher:async(url,options)=>{
   assert.equal(url,'https://trfnodkchvztuomvvtkm.supabase.co/rest/v1/rpc/vq_daily_habit_observed_v1');
   assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
   assert.equal(options.headers.Authorization,'Bearer synthetic-server-key-not-a-credential');
   assert.deepEqual(JSON.parse(options.body),{p_user_id:id,p_auth_session_id:sid,p_action:'answer',
    p_payload:{session_id:sid,position:1,selected_index:0,request_id:requestId},p_platform:'web'});
   assert(!options.body.includes(token()));return Response.json(success);
  }});
 assert.deepEqual(output,success);
});
test('rate, missing content and expired session preserve fixed codes without leaking database messages',async()=>{
 for(const [error,code] of [['rate_limited',429],['content_unavailable',409],['session_expired',401],['age_confirmation_required',403],['session_not_found',404]]){
  const result=await handleDailyHabit(request(status),{...deps,executeRpc:async()=>({ok:false,error,details:'private-error',token:token(),message:'never-return',locale:'en',available_count:3,required:5})});
  assert.equal(result.status,code);
  assert.deepEqual(await result.json(),{ok:false,error,locale:'en',available_count:3,required:5});
  if(code===429)assert.equal(result.headers.get('retry-after'),'300');
 }
});
test('upstream failure and a wrong-owner RPC result fail closed with a fixed public error',async()=>{
 for(const executeRpc of [async()=>{throw Error('private token '+token());},async()=>({...success,account_id:sid}),async()=>({ok:false,error:'SQL secret'})]){
  const result=await handleDailyHabit(request(status),{...deps,executeRpc});assert.equal(result.status,503);
  assert.deepEqual(await result.json(),{ok:false,error:'service_unavailable'});
 }
 const result=await handleDailyHabit(request(status),{verifyUser:async()=>{throw Error('private Auth error');},executeRpc:never});
 assert.equal(result.status,503);
});
