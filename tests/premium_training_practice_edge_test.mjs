import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTrainingRequest,handleTrainingRequest,UNITS} from '../supabase/functions/premium-training/handler.ts';

const user='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const requestId='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const start={action:'start',track:'logic',unit_id:'logic-ordering',mode:'practice',locale:'en',request_id:requestId};
const request=body=>new Request('https://playviralquiz.com/training',{
 method:'POST',headers:{Origin:'https://playviralquiz.com','Content-Type':'application/json',Authorization:'Bearer header.payload.signature'},body:JSON.stringify(body)
});

test('ongoing practice requires an existing explicit unit and keeps the exact start request',()=>{
 for(const unit_id of UNITS)for(const locale of ['en','zh-CN']){
  const body={...start,unit_id,track:unit_id.split('-')[0],locale};
  const routed=validateTrainingRequest(body);
  assert.deepEqual(routed,{action:'start',payload:{track:body.track,unit_id,mode:'practice',locale,request_id:requestId}});
 }
 const {unit_id,...withoutUnit}=start;
 for(const body of [withoutUnit,{...start,unit_id:null},{...start,unit_id:'logic-unreviewed'},
  {...start,family_id:'forced-family'},{...start,base_problem_id:'forced-base'},
  {...start,question_ids:['gq-practice-forced']},{...start,unit_version:2},
  {...start,fresh_count:5},{...start,allow_repeats:false},{...start,mode:'followup'}]){
  assert.equal(validateTrainingRequest(body),null,JSON.stringify(body));
 }
});

test('verified server identity is used and a depleted practice pool is a recoverable conflict',async()=>{
 const calls=[];
 const response=await handleTrainingRequest(request(start),{
  async verifyUser(){return {id:user,email_confirmed_at:'2026-12-11'};},
  async executeRpc(...args){calls.push(args);return {ok:false,reason:'practice_content_unavailable',unit_id:'logic-ordering',available_count:3};}
 });
 assert.equal(response.status,409);
 assert.deepEqual(calls,[[user,'start',{track:'logic',unit_id:'logic-ordering',mode:'practice',locale:'en',request_id:requestId},'web']]);
 assert.equal((await response.json()).reason,'practice_content_unavailable');
});

test('invalid practice cannot consume Auth/RPC work or supply an answer key',async()=>{
 let calls=0;
 const response=await handleTrainingRequest(request({...start,correct_index:0}),{
  async verifyUser(){calls++;return {id:user,email_confirmed_at:'2026-12-11'};},
  async executeRpc(){calls++;return {ok:true};}
 });
 assert.equal(response.status,400);assert.equal(calls,0);
});

test('unverified practice request remains denied before a database call',async()=>{
 let calls=0;
 const response=await handleTrainingRequest(request(start),{
  async verifyUser(){return {id:user,email_confirmed_at:null};},
  async executeRpc(){calls++;return {ok:true};}
 });
 assert.equal(response.status,401);assert.equal(calls,0);
});
