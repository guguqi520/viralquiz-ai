// Disposable PostgreSQL engine with synthetic receipts only. No provider call,
// deployment, real payment or production-data mutation is performed by this test.
import test, {after,before} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const {PGlite}=await import(process.env.VQ_PGLITE_MODULE||'@electric-sql/pglite');
const {pgcrypto}=await import(process.env.VQ_PGLITE_PGCRYPTO_MODULE||'@electric-sql/pglite/contrib/pgcrypto');
const db=new PGlite({extensions:{pgcrypto}});
const A='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const envelope={keyId:'fixture',nonce:'AAAAAAAAAAAAAAAA',ciphertext:'AAAAAAAAAAAAAAAAAAAAAAAA'};
const read=f=>readFileSync(resolve(root,f),'utf8');
function expand(file){return readFileSync(file,'utf8').split('\n').map(l=>l.startsWith('\\set ')?'':
 l.startsWith('\\ir ')?expand(resolve(dirname(file),l.slice(4))):l).join('\n');}
const q=async(sql,params=[])=>(await db.query(sql,params)).rows;
const state=async(user=A,testMode=false)=>(await q('SELECT public.vq_ad_entitlement_v1($1::uuid,$2) AS state',[user,testMode]))[0].state;
const rpc=async(action,user,token=null,product=null,lease=null,receipt=null,seal=null)=>(await q(
 'SELECT public.vq_google_play_billing_v1($1,$2::uuid,$3,$4,$5::uuid,$6::jsonb,$7) AS result',
 [action,user,token,product,lease,receipt,seal]))[0].result;
before(async()=>{
 await db.exec(expand(resolve(root,'supabase/tests/google_play_reviewer_access_fixture.sql')));
 await db.exec(expand(resolve(root,'supabase/tests/google_play_closed_test_maintenance_fixture.sql')));
 // Only the read columns used by the new bridge are modeled here. The existing
 // Stripe writer/attestation constraints have separate fixture suites.
 await db.exec(`
 CREATE TABLE general_billing.live_membership_periods(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,plan_id text,
  stripe_customer_id text,stripe_subscription_id text,stripe_invoice_id text,stripe_checkout_id text,period_start timestamptz,
  period_end timestamptz,payment_verified boolean,access_eligible boolean,adult_access boolean DEFAULT false);
 CREATE TABLE general_billing.live_customer_bindings(user_id uuid,stripe_customer_id text,stripe_account_id text,provider_verified boolean);
 CREATE TABLE general_billing.live_checkout_reservations(user_id uuid,stripe_customer_id text,stripe_subscription_id text,
  plan_id text,customer_charge_authorized boolean,adult_access boolean DEFAULT false);
 CREATE TABLE general_billing.live_webhook_receipts(stripe_event_id text,event_type text,provider_object_id text,subject_user_id uuid,
  verified_livemode boolean,processing_state text,evidence_sha256 text,recorded_at timestamptz DEFAULT now());
 CREATE TABLE general_billing.live_fulfillment_attestations(stripe_event_id text,kind text,user_id uuid,stripe_customer_id text,
  stripe_invoice_id text,evidence_sha256 text);
 CREATE TABLE general_billing.live_membership_suppressions(user_id uuid,stripe_customer_id text,stripe_subscription_id text,
  stripe_invoice_id text,suppression_reason text);
 CREATE TABLE general_billing.test_customer_bindings(user_id uuid,stripe_customer_id text,stripe_account_id text,livemode boolean,verified_source text);
 CREATE TABLE general_billing.test_subscription_invoice_receipts(invoice_id text,event_id text,user_id uuid,plan_id text,
  stripe_account_id text,stripe_customer_id text,stripe_subscription_id text,stripe_charge_id text,amount_minor integer,
  livemode boolean,period_starts_at timestamptz,recorded_at timestamptz DEFAULT now());
 CREATE TABLE general_billing.test_membership_suppressions(user_id uuid,stripe_customer_id text,source_type text,source_object_id text,livemode boolean);
 UPDATE auth.users SET email_confirmed_at=now()-interval '1 day';
 `);
 await db.exec(read('supabase/migrations/20261213110000_ad_entitlements_v1.sql'));
 await db.exec(read('supabase/migrations/20261213110100_remove_ads_billing_v1.sql'));
});
after(async()=>{await db.close();});
async function reset(){
 await db.exec(`TRUNCATE ad_entitlements.permanent_sources,ad_entitlements.google_revocations,
  ad_entitlements.remove_ads_purchases,ad_entitlements.remove_ads_history,
  google_play_billing.purchases,google_play_billing.orders,google_play_billing.receipt_history,
  google_play_billing.pass_consumptions,google_play_billing.order_fences,google_play_billing.token_fences,
  google_play_billing.account_bindings,google_play_billing.verification_rate,
  general_billing.live_membership_periods,general_billing.live_customer_bindings,general_billing.live_checkout_reservations,
  general_billing.live_webhook_receipts,general_billing.live_fulfillment_attestations,general_billing.live_membership_suppressions,
  general_billing.test_customer_bindings,general_billing.test_subscription_invoice_receipts,general_billing.test_membership_suppressions,
  google_play_billing.test_accounts,google_play_billing.test_access_accounts,general_billing.play_review_accounts CASCADE;
  UPDATE google_play_billing.test_access_policy SET enabled=false;
  UPDATE general_billing.play_review_access_policy SET enabled=false;
  UPDATE ad_entitlements.remove_ads_policy SET production_enabled=false,test_enabled=false,purchase_option_id=NULL,catalog_sha256=NULL,reviewed_at=NULL;
  UPDATE google_play_billing.release_policy SET enabled=false,test_enabled=false,worker_enabled=true,
   catalog='{"monthly":{"productId":"general_premium_monthly_google","basePlanId":"monthly"},"annual":{"productId":"general_premium_annual_google","basePlanId":"annual"},"three_day":{"productId":"general_pass_3d_google","purchaseOptionId":"three-day"}}';
  UPDATE google_play_billing.release_policy SET catalog_reviewed_at=now()-interval '2 days',
   catalog_sha256=encode(extensions.digest(convert_to(catalog::text,'UTF8'),'sha256'),'hex'),release_evidence_sha256=repeat('f',64),
   billing_tests_passed=true,device_tests_passed=true,reconciliation_ready=true,enabled=true;
  UPDATE google_play_billing.reconciliation_state SET blocked=false,last_completed_at=now(),cursor_until=now();
  UPDATE auth.users SET is_anonymous=false,banned_until=NULL,deleted_at=NULL,email_confirmed_at=now()-interval '1 day';
 `);
}
async function googleSource({user=A,token='a'.repeat(64),order='GPA.fixture-history',plan='monthly',environment='production',ack=true,expired=true,positive=true}={}){
 const product=plan==='three_day'?'general_pass_3d_google':`general_premium_${plan}_google`;
 await q('INSERT INTO google_play_billing.account_bindings(account_binding,owner_id) VALUES($1,$2::uuid) ON CONFLICT DO NOTHING',[token,user]);
 await q(`INSERT INTO google_play_billing.purchases(token_hash,owner_id,product_id,environment,account_binding,order_id,status,
  period_start,period_end,acknowledged,token_envelope,provider_checked_at,last_reason)
  VALUES($1,$2::uuid,$3,$4,$1,$5,$6,now()-interval '72 hours',CASE WHEN $7 THEN now()-interval '1 second' ELSE now()+interval '1 hour' END,
   $8,$9::jsonb,now(),CASE WHEN $7 THEN 'subscription_not_current' ELSE 'paid' END)`,
  [token,user,product,environment,order,expired?'revoked':'verified',expired,ack,envelope]);
 await q('INSERT INTO google_play_billing.orders(order_id,token_hash,owner_id,environment) VALUES($1,$2,$3::uuid,$4)',[order,token,user,environment]);
 await q(`INSERT INTO google_play_billing.receipt_history(token_hash,evidence) VALUES($1,jsonb_build_object(
  'decision',$2::text,'reason',$3::text,'productId',$4::text,'environment',$5::text,'accountBinding',$1::text,
  'orderId',$6::text,'acknowledged',false,'periodStart',now()-interval '40 days','periodEnd',now()-interval '10 days'))`,
 [token,positive?'verified':'pending',positive?'paid':'payment_pending',product,environment,order]);
}
async function stripeSource({user=A,invoice='in_fixturePaid',plan='monthly',verified=true,attested=true}={}){
 await q(`INSERT INTO general_billing.live_customer_bindings VALUES($1::uuid,'cus_fixture','acct_1Ujciy6Y3OnFo1tH',true);
 `,[user]);
 await q(`INSERT INTO general_billing.live_checkout_reservations(user_id,stripe_customer_id,stripe_subscription_id,plan_id,customer_charge_authorized)
  VALUES($1::uuid,'cus_fixture','sub_fixture',$2,true)`,[user,'general_premium_'+plan]);
 await q(`INSERT INTO general_billing.live_membership_periods(user_id,plan_id,stripe_customer_id,stripe_subscription_id,
  stripe_invoice_id,period_start,period_end,payment_verified,access_eligible) VALUES($1::uuid,$2,'cus_fixture','sub_fixture',$3,
  now()-interval '60 days',now()-interval '30 days',$4,false)`,[user,'general_premium_'+plan,invoice,verified]);
 await q(`INSERT INTO general_billing.live_webhook_receipts VALUES('evt_fixturePaid','invoice.paid',$1,$2::uuid,true,'verified',repeat('e',64),now())`,[invoice,user]);
 if(attested)await q(`INSERT INTO general_billing.live_fulfillment_attestations VALUES('evt_fixturePaid','paid',$1::uuid,'cus_fixture',$2,repeat('e',64))`,[user,invoice]);
}
async function configureRemoveAds(){
 await db.exec(`UPDATE ad_entitlements.remove_ads_policy SET purchase_option_id='remove-ads-lifetime',reviewed_at=now(),production_enabled=false;
  UPDATE ad_entitlements.remove_ads_policy SET catalog_sha256=encode(extensions.digest(convert_to(
   jsonb_build_object('productId',product_id,'purchaseOptionId',purchase_option_id)::text,'UTF8'),'sha256'),'hex'),production_enabled=true;`);
}

test('new schema is private, policies are OFF and client cannot select an entitlement owner',async()=>{
 await reset();
 const rows=await q(`SELECT relrowsecurity,relforcerowsecurity,has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE') AS exposed
  FROM pg_class WHERE relnamespace='ad_entitlements'::regnamespace AND relkind='r'`);
 assert.equal(rows.length,5);for(const r of rows){assert.equal(r.relrowsecurity,true);assert.equal(r.relforcerowsecurity,true);assert.equal(r.exposed,false);}
 const policy=(await q('SELECT * FROM ad_entitlements.remove_ads_policy'))[0];
 assert.equal(policy.production_enabled,false);assert.equal(policy.test_enabled,false);assert.equal(policy.purchase_option_id,null);
 const context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 await q("SELECT set_config('request.jwt.claim.sub',$1,false)",[A]);assert.equal((await state(B)).ok,false);
 await db.exec("SELECT set_config('request.jwt.claim.sub','',false)");
 assert.equal((await state()).isAdFree,false);
});

test('historical verified paid Google month/year remains ad-free after expiry, cancel or hold; no paid evidence never qualifies',async()=>{
 await reset();await googleSource();
 let result=await state();assert.equal(result.reason,'permanent_monthly');assert.equal(result.activeMembership,false);assert.equal(result.expiresAt,null);
 await state();assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,1);
 await db.exec("UPDATE google_play_billing.purchases SET status='revoked',last_reason='subscription_not_current'");
 assert.equal((await state()).isAdFree,true);
 assert.equal((await state(B)).isAdFree,false);
 await reset();await googleSource({ack:false});assert.equal((await state()).isAdFree,false);
 await reset();await googleSource({positive:false});assert.equal((await state()).isAdFree,false);
});

test('exact-order refund, revocation and chargeback revoke only their source; another paid source survives',async()=>{
 await reset();await googleSource();await googleSource({token:'b'.repeat(64),order:'GPA.fixture-annual',plan:'annual'});
 await state();
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'chargeback')",['GPA.fixture-history','a'.repeat(64)]);
 assert.equal((await state()).reason,'permanent_annual');
 await q('SELECT public.vq_ad_google_revoke_v1($1,$2)',['GPA.fixture-annual','b'.repeat(64)]);
 assert.equal((await state()).isAdFree,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,2);
 await state();assert.equal((await state()).isAdFree,false,'replay must not erase refund fences');
});

test('fresh purchase context hides lifetime product for expired paid members and retains protection until every paid source is revoked',async()=>{
 await reset();await configureRemoveAds();
 let context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,true);assert.ok(context.catalog.remove_ads);
 await googleSource();await googleSource({token:'b'.repeat(64),order:'GPA.fixture-second-source',plan:'annual'});
 context=await rpc('context',A);
 assert.equal(context.active,false,'membership expired');assert.equal(context.purchasesEnabled,true,'other membership products remain available');
 assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 assert.deepEqual(Object.keys(context.catalog).sort(),['annual','monthly','three_day']);
 assert.equal(context.removeAdsOwned,true);assert.equal(context.removeAdsRestoreCatalog.productId,'general_remove_ads_google');
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'provider_refund')",['GPA.fixture-history','a'.repeat(64)]);
 context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'provider_refund')",['GPA.fixture-second-source','b'.repeat(64)]);
 context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,true);assert.ok(context.catalog.remove_ads);
});

test('benefit lookup failures close only the standalone purchase gate and preserve the three existing products',async()=>{
 await reset();await configureRemoveAds();
 const original=(await q("SELECT pg_get_functiondef('ad_entitlements.refresh_sources_v1(uuid,text)'::regprocedure) AS definition"))[0].definition;
 try{
  await db.exec(`CREATE OR REPLACE FUNCTION ad_entitlements.refresh_sources_v1(p_user_id uuid,p_environment text)
   RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION 'synthetic lookup unavailable'; END $$;`);
  const context=await rpc('context',A);assert.equal(context.ok,true);assert.equal(context.purchasesEnabled,true);
  assert.equal(context.removeAdsPurchasesEnabled,false);assert.equal(context.catalog.remove_ads,undefined);
  assert.deepEqual(Object.keys(context.catalog).sort(),['annual','monthly','three_day']);
 }finally{await db.exec(original);}
});

test('three-day card loses ad removal at expiry and reviewer access never creates a permanent source',async()=>{
 await reset();await googleSource({plan:'three_day',expired:false});
 let result=await state();assert.equal(result.reason,'three_day');assert.equal(result.activeMembership,true);assert.ok(result.expiresAt);
 await db.exec("UPDATE google_play_billing.purchases SET provider_checked_at=now()-interval '6 minutes'");
 result=await state();assert.equal(result.ok,false);assert.equal(result.reason,'entitlement_unavailable');
 await db.exec("UPDATE google_play_billing.purchases SET period_end=now()-interval '1 second',status='revoked',last_reason='period_expired'");
 result=await state();assert.equal(result.isAdFree,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
 await db.exec(`UPDATE general_billing.play_review_access_policy SET enabled=true,approved_at=now()-interval '1 hour',
  expires_at=now()+interval '1 hour',approval_evidence_sha256=repeat('f',64);
  INSERT INTO general_billing.play_review_accounts(user_id,approved_at,expires_at,approval_evidence_sha256)
   VALUES('${A}',now()-interval '1 hour',now()+interval '1 hour',repeat('f',64));`);
 result=await state();assert.equal(result.reason,'active_membership');assert.equal(result.activeMembership,true);
 await db.exec("UPDATE general_billing.play_review_access_policy SET enabled=false");
 assert.equal((await state()).isAdFree,false);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,0);
});

test('Stripe permanent sources require paid verified invoice and independent attestation; renewal cancellation does not revoke',async()=>{
 await reset();await stripeSource();
 assert.equal((await state()).reason,'permanent_monthly');
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture','sub_fixture',NULL,'cancellation')`,[A]);
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture','sub_fixture',NULL,'failed_renewal')`,[A]);
 assert.equal((await state()).isAdFree,true);
 await q(`INSERT INTO general_billing.live_membership_suppressions VALUES($1::uuid,'cus_fixture',NULL,'in_fixturePaid','dispute')`,[A]);
 assert.equal((await state()).isAdFree,false);
 await reset();await stripeSource({verified:false});assert.equal((await state()).isAdFree,false);
 await reset();await stripeSource({attested:false});assert.equal((await state()).isAdFree,false);
});

test('test receipts remain test-only and no status on a stale worker is permission to show ads',async()=>{
 await reset();await googleSource({environment:'test'});
 assert.equal((await state()).isAdFree,false);
 await db.exec(`UPDATE google_play_billing.release_policy SET test_enabled=true;
  INSERT INTO google_play_billing.test_accounts VALUES('${A}',now()-interval '1 hour',now()+interval '1 hour');
  UPDATE google_play_billing.test_access_policy SET enabled=true,run_id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
   approved_at=now()-interval '1 hour',expires_at=now()+interval '1 hour',catalog_sha256=(SELECT catalog_sha256 FROM google_play_billing.release_policy),
   build_artifact_sha256=repeat('d',64),approval_evidence_sha256=repeat('f',64);
  INSERT INTO google_play_billing.test_access_accounts SELECT run_id,'${A}'::uuid,approved_at,expires_at,approval_evidence_sha256,NULL
   FROM google_play_billing.test_access_policy;`);
 let result=await state(A,true);assert.equal(result.environment,'test');assert.equal(result.isAdFree,true);
 result=await state(A,false);assert.equal(result.environment,'production');assert.equal(result.isAdFree,false);
 await db.exec("UPDATE google_play_billing.test_access_policy SET enabled=false");
 result=await state(A,true);assert.equal(result.environment,'production');assert.equal(result.isAdFree,false);
 await db.exec("UPDATE google_play_billing.reconciliation_state SET last_completed_at=now()-interval '10 minutes'");
 result=await state();assert.equal(result.ok,false);assert.equal(result.verified,false);assert.equal(result.reason,'entitlement_unavailable');
});

test('standalone product commits before acknowledgement, is non-expiring, restores idempotently, never grants Premium, and refunds cannot replay',async()=>{
 await reset();
 const token='e'.repeat(64),product='general_remove_ads_google';
 await rpc('bind',A,null,null,null,{accountBinding:token});
 let result=await rpc('claim',A,token,product,null,null,'e'.repeat(64));assert.equal(result.ok,false);
 await configureRemoveAds();
 const seal=(await q('SELECT catalog_sha256 FROM ad_entitlements.remove_ads_policy'))[0].catalog_sha256;
 const context=await rpc('context',A);assert.equal(context.removeAdsPurchasesEnabled,true);assert.equal(context.catalog.remove_ads.productId,product);
 const oldSeal=(await q('SELECT catalog_sha256 FROM google_play_billing.release_policy'))[0].catalog_sha256;
 assert.notEqual(seal,oldSeal);assert.equal(context.catalogHash,oldSeal);
 let lease=(await rpc('claim',A,token,product,null,null,seal)).leaseId;
 const times=(await q('SELECT clock_timestamp() AS observed,clock_timestamp()-interval \'3 years\' AS purchased'))[0];
 const receipt={decision:'verified',reason:'paid',productId:product,environment:'production',observedAt:times.observed,
  periodStart:times.purchased,orderId:'GPA.fixture-remove-ads',accountBinding:token,acknowledged:false,autoRenew:false,tokenEnvelope:envelope};
 result=await rpc('commit',A,token,product,lease,receipt,seal);assert.equal(result.durablyCommitted,true);
 assert.equal((await state()).isAdFree,false);
 result=await rpc('acknowledged',A,token,product,lease,null,seal);assert.equal(result.isAdFree,true);assert.equal(result.active,false);
 assert.equal((await state()).reason,'permanent_purchase');assert.equal((await state()).expiresAt,null);
 const ownedContext=await rpc('context',A);assert.equal(ownedContext.removeAdsPurchasesEnabled,false);assert.equal(ownedContext.catalog.remove_ads,undefined);
 result=await rpc('claim',B,token,product,null,null,seal);assert.equal(result.ok,false);
 lease=(await rpc('claim',A,token,product,null,null,seal)).leaseId;
 receipt.observedAt=(await q('SELECT clock_timestamp() AS t'))[0].t;receipt.acknowledged=true;
 assert.equal((await rpc('commit',A,token,product,lease,receipt,seal)).ok,true);
 assert.equal((await rpc('acknowledged',A,token,product,lease,null,seal)).isAdFree,true);
 assert.equal((await q('SELECT count(*)::int AS n FROM ad_entitlements.permanent_sources'))[0].n,1);
 await q("SELECT public.vq_google_play_fence_order_v1($1,$2,'voided_order')",[receipt.orderId,token]);
 assert.equal((await state()).isAdFree,false);
 lease=(await rpc('claim',A,token,product,null,null,seal)).leaseId;
 receipt.observedAt=(await q('SELECT clock_timestamp() AS t'))[0].t;
 result=await rpc('commit',A,token,product,lease,receipt,seal);assert.equal(result.reason,'receipt_suppressed');
});
