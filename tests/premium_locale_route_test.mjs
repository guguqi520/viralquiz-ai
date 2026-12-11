import test from 'node:test';
import assert from 'node:assert/strict';
import {premiumActionRoute} from '../supabase/functions/general-premium-game/action-route.ts';
const id='gq-fixture-localization';
test('legacy actions keep the existing RPC and never accept caller identity',()=>{
 assert.deepEqual(premiumActionRoute({action:'list'}),{rpcName:'vq_general_premium_question_index_v1',args:{p_limit:5}});
 assert.deepEqual(premiumActionRoute({action:'get',question_id:id}),{rpcName:'vq_general_premium_question_read_v1',args:{p_question_id:id}});
 assert.equal(premiumActionRoute({action:'list',p_user_id:'caller-controlled'}),null);
});
test('all seven explicit locales select the private localized RPC with original answer position',()=>{
 for(const locale of ['en','zh-CN','es','pt-BR','ja','de','fr']){
  for(const data of [{action:'list'},{action:'get',question_id:id},{action:'answer',question_id:id,selected_index:2}]){
   const routed=premiumActionRoute({...data,locale});
   assert.equal(routed.rpcName,'vq_general_premium_localized_action_v1');
   assert.equal(routed.args.p_locale,locale);
   assert.equal(routed.args.p_action,data.action);
   assert.ok(!Object.hasOwn(routed.args,'p_user_id'));
   if(data.action==='answer')assert.equal(routed.args.p_selected_index,2);
  }
 }
});
test('invalid locales, unknown fields, forged identities and invalid answers fail closed',()=>{
 for(const locale of [null,{},[],true,1,'zh','ES','en-US','fr;drop table',''])
  assert.equal(premiumActionRoute({action:'list',locale}),null);
 for(const body of [
  {action:'list',locale:'es',user_id:'forged'},
  {action:'get',locale:'es',question_id:id,correct_index:1},
  {action:'get',locale:'es',question_id:'bad'},
  {action:'answer',locale:'es',question_id:id,selected_index:-1},
  {action:'answer',locale:'es',question_id:id,selected_index:4},
  {action:'answer',locale:'es',question_id:id,selected_index:1.5},
  {action:'answer',locale:'es',question_id:id,selected_index:'1'},
  {action:'answer',locale:'es',question_id:id,selected_index:NaN},
  {action:'delete',locale:'es'},
 ])assert.equal(premiumActionRoute(body),null);
});
