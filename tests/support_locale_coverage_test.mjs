import test from 'node:test';
import assert from 'node:assert/strict';
import {validateFeedbackRequest} from '../supabase/functions/player-feedback/handler.ts';
import {validateDeletionRequest} from '../supabase/functions/account-deletion-request/index.ts';
const feedback={action:'submit',request_id:'20000000-0000-4000-8000-000000000001',topic:'translation_issue',question_id:'logic-local-zh-TW-order-1',mode:'daily-journey',platform:'web',version:'3.6'};
const deletion={action:'submit',confirmed:true,confirmation_version:'2026-12-11'};
test('new display locales retain their real support and deletion metadata',()=>{
 for(const locale of ['zh-TW','id','ko']){
  assert.equal(validateFeedbackRequest({...feedback,locale}).payload.locale,locale);
  assert.equal(validateDeletionRequest({...deletion,locale}).payload.locale,locale);
 }
 for(const locale of ['zh','xx','en<script>','']){
  assert.equal(validateFeedbackRequest({...feedback,locale}).error,'invalid_request');
  assert.equal(validateDeletionRequest({...deletion,locale}),null);
 }
});
test('language expansion preserves confirmation and caller-controlled identity rejection',()=>{
 assert.equal(validateDeletionRequest({...deletion,locale:'ko',confirmed:false}),null);
 assert.equal(validateDeletionRequest({...deletion,locale:'id',user_id:'forged'}),null);
 assert.equal(validateFeedbackRequest({...feedback,locale:'zh-TW',user_id:'forged'}).error,'invalid_request');
});
