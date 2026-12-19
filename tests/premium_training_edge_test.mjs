import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTrainingRequest,handleTrainingRequest,TRACKS,UNITS} from '../supabase/functions/premium-training/handler.ts';
const member='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',qid='gq-training-test-question';
const origin='https://playviralquiz.com';
const request=body=>new Request(origin+'/training',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer header.payload.signature'},body:JSON.stringify(body)});
const start={action:'start',track:'logic',mode:'learn',locale:'en',request_id:sid};
test('all six tracks, three modes and seven locales use bounded explicit requests',()=>{
 for(const track of TRACKS)for(const mode of ['learn','checkpoint','review'])for(const locale of ['en','zh-CN','es','pt-BR','ja','de','fr']){
  const valid=validateTrainingRequest({...start,track,mode,locale});
  assert.equal(valid.action,'start');assert.equal(valid.payload.track,track);assert.equal(valid.payload.locale,locale);
 }
 for(const action of ['get','hint','answer']){
  const data={action,session_id:sid,question_id:qid,...action==='hint'?{hint_index:1}:action==='answer'?{selected_index:1,confidence:'sure'}:{}};
  assert.equal(validateTrainingRequest(data)?.action,action);
 }
 assert.equal(validateTrainingRequest({action:'reset',confirmation:'RESET_MY_TRAINING'})?.action,'reset');
});
test('only start accepts an optional explicit course unit; old track-only requests remain unchanged',()=>{
 for(const unit_id of UNITS)for(const mode of ['learn','checkpoint','review']){
  const routed=validateTrainingRequest({...start,mode,unit_id});
  assert.equal(routed?.action,'start');assert.equal(routed?.payload.unit_id,unit_id);
 }
 for(const unit_id of [null,[],{},1,'','logic-unknown'])assert.equal(validateTrainingRequest({...start,unit_id}),null);
 assert.equal(validateTrainingRequest({...start,unit_id:UNITS[0],unit_version:1}),null);
 assert.equal(validateTrainingRequest({action:'overview',locale:'en',unit_id:UNITS[0]}),null);
 assert.equal(validateTrainingRequest({action:'get',session_id:sid,question_id:qid,unit_id:UNITS[0]}),null);
 assert.deepEqual(validateTrainingRequest(start).payload,{track:'logic',mode:'learn',locale:'en',request_id:sid});
});
test('course start forwards unit selection only after Auth and retains a precise unavailable response',async()=>{
 const calls=[];
 const res=await handleTrainingRequest(request({...start,unit_id:'logic-ordering'}),{
  async verifyUser(){return {id:member,email_confirmed_at:'2026-12-11'};},
  async executeRpc(...args){calls.push(args);return {ok:false,reason:'unit_locale_unavailable'};}
 });
 assert.equal(res.status,409);assert.equal(calls[0][0],member);
 assert.equal(calls[0][2].unit_id,'logic-ordering');
});
test('forged ownership, scores, raw answers, incorrect types and unknown actions fail closed',()=>{
 const invalid=[null,[],true,{}, {...start,user_id:member},{...start,score:100},{...start,track:'science'},
  {...start,mode:'iq'},{...start,locale:'EN'},{...start,request_id:'bad'},{...start,locale:['en']},
  {action:'get',session_id:sid,question_id:qid,user_id:member},
  {action:'hint',session_id:sid,question_id:qid,hint_index:0},
  {action:'hint',session_id:sid,question_id:qid,hint_index:'1'},
  {action:'answer',session_id:sid,question_id:qid,selected_index:1.5,confidence:'sure'},
  {action:'answer',session_id:sid,question_id:qid,selected_index:4,confidence:'sure'},
  {action:'answer',session_id:sid,question_id:qid,selected_index:'1',confidence:'sure'},
  {action:'answer',session_id:sid,question_id:qid,selected_index:1,confidence:['sure']},
  {action:'answer',session_id:sid,question_id:qid,selected_index:1,confidence:'sure',is_correct:true},
  {action:'reset'},{action:'reset',confirmation:true},{action:'reset',confirmation:'RESET_MY_TRAINING',user_id:member},
  {action:'delete'},{action:'overview',locale:'en',limit:100000}];
 for(const body of invalid)assert.equal(validateTrainingRequest(body),null,JSON.stringify(body));
});
test('edge injects Auth identity and forwards no user-supplied identity or score',async()=>{
 const calls=[];
 const res=await handleTrainingRequest(request(start),{
  async verifyUser(token){assert.equal(token,'header.payload.signature');return {id:member,email_confirmed_at:'2026-12-11T00:00:00Z'};},
  async executeRpc(...args){calls.push(args);return {ok:true,session:{id:sid}};}
 });
 assert.equal(res.status,200);assert.equal(calls.length,1);assert.equal(calls[0][0],member);
 assert.deepEqual(calls[0][2],{track:'logic',mode:'learn',locale:'en',request_id:sid});
 assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.equal(res.headers.get('access-control-allow-origin'),origin);
});
test('invalid origin, malformed payload and oversized streamed body stop before Auth or RPC',async()=>{
 let calls=0;const deps={async verifyUser(){calls++;return null;},async executeRpc(){calls++;return {};}};
 const badOrigin=new Request('https://example.org',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json',Authorization:'Bearer header.payload.signature'},body:JSON.stringify(start)});
 assert.equal((await handleTrainingRequest(badOrigin,deps)).status,403);
 assert.equal((await handleTrainingRequest(request({...start,user_id:member}),deps)).status,400);
 const large=new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer header.payload.signature'},body:'x'.repeat(801)});
 assert.equal((await handleTrainingRequest(large,deps)).status,413);
 const wrongLength=new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer header.payload.signature','Content-Length':'1'},body:JSON.stringify(start)});
 assert.equal((await handleTrainingRequest(wrongLength,deps)).status,400);
 assert.equal(calls,0);
});
test('unverified or forged Auth response never reaches privileged RPC',async()=>{
 for(const user of [null,{id:member},{id:member,email_confirmed_at:null},{id:'forged',email_confirmed_at:'2026-12-11'}]){
  let writes=0;
  const res=await handleTrainingRequest(request(start),{async verifyUser(){return user;},async executeRpc(){writes++;return {ok:true};}});
  assert.equal(res.status,401);assert.equal(writes,0);
 }
});
test('precise business errors survive without disguising missing locale content as lost membership',async()=>{
 for(const [reason,status] of [['track_content_unavailable',409],['unit_content_unavailable',409],['unit_locale_unavailable',409],['entitlement_not_available',403],['rate_limited',429],['answer_conflict',409],['session_not_available',404]]){
  const res=await handleTrainingRequest(request(start),{async verifyUser(){return {id:member,email_confirmed_at:'2026-12-11'};},async executeRpc(){return {ok:false,reason,available_count:0};}});
  assert.equal(res.status,status);assert.equal((await res.json()).reason,reason);
 }
});
test('network/provider failures expose no internal exception or credential',async()=>{
 const authFail=await handleTrainingRequest(request(start),{async verifyUser(){throw Error('secret auth diagnostic');},async executeRpc(){assert.fail('must not execute');}});
 assert.equal(authFail.status,503);assert.equal((await authFail.json()).reason,'authentication_unavailable');
 const rpcFail=await handleTrainingRequest(request(start),{async verifyUser(){return {id:member,email_confirmed_at:'2026-12-11'};},async executeRpc(){throw Error('secret SQL diagnostic');}});
 assert.equal(rpcFail.status,503);assert.deepEqual(await rpcFail.json(),{ok:false,reason:'training_unavailable'});
});
test('exact native origins preserve Auth identity and the private entitlement gate',async()=>{
 for(const nativeOrigin of ['https://localhost','capacitor://localhost']){
  const headers={Origin:nativeOrigin,'Content-Type':'application/json'};
  const blocked={async verifyUser(){assert.fail('missing token');},async executeRpc(){assert.fail('missing token');}};
  const preflight=await handleTrainingRequest(new Request(origin,{method:'OPTIONS',headers}),blocked);
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),nativeOrigin);
  const req=new Request(origin,{method:'POST',headers,body:JSON.stringify(start)});
  const res=await handleTrainingRequest(req,blocked);
  assert.equal(res.status,401);assert.equal(res.headers.get('access-control-allow-origin'),nativeOrigin);
  const calls=[];
  const signed=new Request(origin,{method:'POST',headers:{...headers,Authorization:'Bearer header.payload.signature'},body:JSON.stringify(start)});
  const denied=await handleTrainingRequest(signed,{
   async verifyUser(token){assert.equal(token,'header.payload.signature');return {id:member,email_confirmed_at:'2026-12-11'};},
   async executeRpc(...args){calls.push(args);return {ok:false,reason:'entitlement_not_available'};}
  });
  assert.equal(denied.status,403);assert.equal(denied.headers.get('access-control-allow-origin'),nativeOrigin);
  assert.deepEqual(await denied.json(),{ok:false,reason:'entitlement_not_available'});
  assert.deepEqual(calls,[[member,'start',{track:'logic',mode:'learn',locale:'en',request_id:sid},nativeOrigin==='https://localhost'?'android':'ios']]);
 }
 for(const invalidOrigin of ['http://localhost','https://localhost:444','https://localhost.attacker.invalid','capacitor://localhost:444','capacitor://localhost.attacker.invalid','capacitor://127.0.0.1','capacitor://localhost/','null']){
  const req=new Request(origin,{method:'OPTIONS',headers:{Origin:invalidOrigin}});
  const res=await handleTrainingRequest(req,{async verifyUser(){assert.fail('invalid origin');},async executeRpc(){assert.fail('invalid origin');}});
  assert.equal(res.status,403);assert.notEqual(res.headers.get('access-control-allow-origin'),invalidOrigin);
 }
});
