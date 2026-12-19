import test from 'node:test';
import assert from 'node:assert/strict';
import {handlePlayerAnalytics} from '../supabase/functions/player-analytics/index.ts';
import {handleDailyHabit,executeHabitRpc} from '../supabase/functions/daily-habit/index.ts';
import {handleTrainingRequest} from '../supabase/functions/premium-training/handler.ts';

const uid='11111111-1111-4111-8111-111111111111';
const sid='22222222-2222-4222-8222-222222222222';
const rid='33333333-3333-4333-8333-333333333333';
const user={id:uid,authSessionId:sid,email_confirmed_at:'2026-01-01',app_metadata:{}};
const start={type:'start',round_id:rid,sequence:0,category:'logic',surface:'home',active_seconds:0,answered_count:0,correct_count:0,timeouts_count:0,question_count:5};
const flows=[
 ['round',handlePlayerAnalytics,{action:'event_batch',events:[start]}],
 ['daily',handleDailyHabit,{action:'start',locale:'en',request_id:rid}],
 ['training',handleTrainingRequest,{action:'start',track:'logic',mode:'learn',locale:'en',request_id:rid}],
];
const req=(body,origin,authorization='Bearer fixturehead.fixturebody.fixturesignature')=>new Request('https://example.invalid',{
 method:'POST',headers:{Origin:origin,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(body)});

for(const [name,handle,body] of flows){
 test(name+' observes allowlisted Origin independently of body fields',async()=>{
  for(const [origin,platform] of [['https://playviralquiz.com','web'],['https://localhost','android'],['capacitor://localhost','ios']]){
   let call;
   const deps={verifyUser:async()=>user,executeRpc:async(...args)=>{call=args;return {ok:true,account_id:uid};}};
   const result=await handle(req(body,origin),deps);
   assert.equal(result.status,200);
   assert.equal(name==='daily'?call[0].id:call[0],uid);
   assert.deepEqual(call[2],Object.fromEntries(Object.entries(body).filter(([k])=>k!=='action')));
   assert.deepEqual(call[3],name==='daily'?{platform}:platform);
   const forged=await handle(req({...body,platform:'ios',observed_platform:'ios'},origin),deps);
   assert.equal(forged.status,400,'caller cannot supply platform metadata');
  }
 });
 test(name+' never records source before existing Origin and identity checks',async()=>{
  const never=async()=>assert.fail('must not reach private RPC');
  const blocked=await handle(req(body,'https://localhost.evil.invalid'),{verifyUser:never,executeRpc:never});
  assert.equal(blocked.status,403);
  const noIdentity=await handle(req(body,'https://localhost'),{verifyUser:async()=>null,executeRpc:never});
  assert.equal(noIdentity.status,401);
 });
}
test('round-level payload platform also remains forbidden',async()=>{
 const never=async()=>assert.fail('forged event must fail before Auth');
 const result=await handlePlayerAnalytics(req({action:'event_batch',events:[{...start,platform:'android'}]},'https://playviralquiz.com'),{verifyUser:never,executeRpc:never});
 assert.equal(result.status,400);
});
test('daily RPC wrapper preserves verified Auth session and sends source separately',async()=>{
 await executeHabitRpc(user,'start',{locale:'en',request_id:rid},{platform:'android',serverKey:'synthetic-secret',fetcher:async(url,options)=>{
  assert.equal(url,'https://trfnodkchvztuomvvtkm.supabase.co/rest/v1/rpc/vq_daily_habit_observed_v1');
  assert.deepEqual(JSON.parse(options.body),{p_user_id:uid,p_auth_session_id:sid,p_action:'start',p_payload:{locale:'en',request_id:rid},p_platform:'android'});
  return Response.json({ok:true});
 }});
});
