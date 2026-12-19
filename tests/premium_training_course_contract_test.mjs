import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {UNITS,validateTrainingRequest,handleTrainingRequest} from '../supabase/functions/premium-training/handler.ts';
const priorUnits=['logic-ordering','logic-exclusion','logic-case-table','numbers-decomposition','numbers-compensation','numbers-cycles'];
const newUnits=['patterns-differences','patterns-interleaving','patterns-rule-check',
 'probability-counting','probability-complement','probability-two-draws',
 'planning-routes','planning-states','planning-scheduling',
 'words-relations','words-quantifiers','words-conditionals'];
const prior=fs.readFileSync(new URL('../supabase/design/premium-training-units-v1.sql',import.meta.url),'utf8');
const extension=fs.readFileSync(new URL('../supabase/design/premium-training-all-tracks-v1.sql',import.meta.url),'utf8');
const functionBlock=(sql,name,delimiter)=>{
 const start=sql.indexOf('CREATE OR REPLACE FUNCTION '+name);
 assert.ok(start>=0,'function exists: '+name);
 const end=sql.indexOf(delimiter+';',sql.indexOf(' AS '+delimiter,start)+delimiter.length+4);
 assert.ok(end>start,'function ends: '+name);
 return sql.slice(start,end+delimiter.length+1);
};
const normalized=sql=>sql.replace(/\s+/g,' ').trim();
test('course extension preserves the exact existing gateway apart from its bounded unit allowlist',()=>{
 const previous=functionBlock(prior,'public.vq_premium_training_gateway_v1','$gateway$');
 const current=functionBlock(extension,'public.vq_premium_training_gateway_v1','$gateway$');
 const oldList=priorUnits.map(id=>`'${id}'`).join(',');
 const newList=[...priorUnits,...newUnits].map(id=>`'${id}'`).join(',');
 assert.equal(normalized(current).replaceAll(', ',','),normalized(previous.replace(oldList,newList)).replaceAll(', ',','));
});
test('review predicate preserves human, daily, revocation and hash checks while adding exactly one course batch',()=>{
 const previous=functionBlock(prior,'general_content.is_current_review_approved_v1','$fn$');
 const current=functionBlock(extension,'general_content.is_current_review_approved_v1','$fn$');
 assert.equal(current,previous.replace("r.batch_id='logic_numbers_starter_v1'","r.batch_id IN ('logic_numbers_starter_v1','four_tracks_starter_v1')"));
});
test('eighteen explicit unit IDs retain old requests and reject inferred or future course names',()=>{
 assert.deepEqual([...UNITS],[...priorUnits,...newUnits]);
 const start={action:'start',track:'patterns',mode:'learn',locale:'en',request_id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'};
 for(const unit_id of UNITS)for(const locale of ['en','zh-CN'])for(const mode of ['learn','checkpoint','review']){
  const track=unit_id.split('-')[0];
  assert.deepEqual(validateTrainingRequest({...start,track,unit_id,locale,mode})?.payload,{track,mode,locale,request_id:start.request_id,unit_id});
 }
 for(const unit_id of ['patterns-next','planning-winning-state','science-memory','words-conditionals-v2','four_tracks_starter_v1']){
  assert.equal(validateTrainingRequest({...start,unit_id}),null);
 }
 assert.equal(validateTrainingRequest({...start,unit_id:'words-conditionals',unit_version:2}),null);
 assert.deepEqual(validateTrainingRequest(start)?.payload,{track:start.track,mode:start.mode,locale:start.locale,request_id:start.request_id});
});
test('every added unit reaches the same authenticated RPC with no invented ownership or score',async()=>{
 const user='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',requestId='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
 for(const unit_id of newUnits){
  const body={action:'start',track:unit_id.split('-')[0],unit_id,mode:'checkpoint',locale:'zh-CN',request_id:requestId};
  const calls=[];
  const response=await handleTrainingRequest(new Request('https://playviralquiz.com/training',{method:'POST',
   headers:{Origin:'https://playviralquiz.com','Content-Type':'application/json',Authorization:'Bearer header.payload.signature'},body:JSON.stringify(body)}),{
   async verifyUser(){return {id:user,email_confirmed_at:'2026-12-11T00:00:00Z'};},
   async executeRpc(...args){calls.push(args);return {ok:false,reason:'unit_content_unavailable'};}
  });
  assert.equal(response.status,409);
  assert.deepEqual(calls,[[user,'start',{track:body.track,unit_id,mode:body.mode,locale:body.locale,request_id:requestId},'web']]);
 }
});
